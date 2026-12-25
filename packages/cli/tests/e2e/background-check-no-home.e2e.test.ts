// A missing home directory must not crash harness. Service users (`nobody`,
// home `/nonexistent`), containers run with `--user` and some CI jobs have a
// HOME that does not exist. The startup update check spawns a detached child;
// if its working directory does not exist, Node reports the failed spawn as an
// 'error' event, and with no listener that takes the whole process down.
//
// Node delivers that failure from the child's exit callback, a moment after
// the spawn. A fast command (`harness --version`) has already called
// process.exit() by then, which hides it, while a real one (`validate` on a
// repository) has not. So this runs the BUILT update check the way the CLI
// does, in a real Node process that then stays alive for a second and a half.
// It must finish normally.
//
// HOME is a directory one level under the filesystem root (like
// `/nonexistent`): it does not exist and cannot be created. Skipped on Windows
// and when running as root, where it could be created. The update check's
// child, if it starts, is pointed at a closed local port, so it makes no
// external network call.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';

const require_ = createRequire(import.meta.url);
const CORE_DIST = require_.resolve('@harness-engineering/core');
const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;

describe.skipIf(!fs.existsSync(CORE_DIST) || process.platform === 'win32' || isRoot)(
  'the update check with a home directory that does not exist',
  () => {
    let dir: string;
    let missingHome: string;

    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-no-home-'));
      missingHome = path.join(
        path.parse(dir).root,
        `harness-no-such-home-${randomBytes(6).toString('hex')}`
      );
    });

    afterEach(() => {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    });

    function run(script: string): ReturnType<typeof spawnSync> {
      const env: NodeJS.ProcessEnv = {};
      for (const [key, value] of Object.entries(process.env)) {
        if (key.toUpperCase() === 'HARNESS_NO_UPDATE_CHECK') continue;
        env[key] = value;
      }
      return spawnSync(process.execPath, ['-e', script], {
        cwd: dir,
        env: {
          ...env,
          HOME: missingHome,
          USERPROFILE: missingHome,
          npm_config_registry: 'http://127.0.0.1:9/',
        },
        encoding: 'utf-8',
        timeout: 60_000,
      });
    }

    const STAY_ALIVE = `setTimeout(() => process.stdout.write('finished'), 1500);`;

    it("control: a spawn whose cwd does not exist, with no 'error' listener, crashes its parent", () => {
      const res = run(
        `require('child_process').spawn(process.execPath, ['-e', '0'], { cwd: ${JSON.stringify(missingHome)}, detached: true, stdio: 'ignore' }).unref(); ${STAY_ALIVE}`
      );
      expect(res.status).not.toBe(0);
      expect(String(res.stderr)).toMatch(/Unhandled 'error' event/);
    });

    it('a process that runs the update check finishes normally', () => {
      const res = run(
        `require(${JSON.stringify(CORE_DIST)}).spawnBackgroundCheck('1.0.0'); ${STAY_ALIVE}`
      );
      expect(res.error).toBeUndefined();
      expect(String(res.stderr)).not.toMatch(/Unhandled 'error' event/);
      expect(res.stdout).toBe('finished');
      expect(res.status).toBe(0);
      // The home really stayed missing, so the run above exercised that case.
      expect(fs.existsSync(missingHome)).toBe(false);
    });
  }
);
