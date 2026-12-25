// The launch environment must be recorded before the project's `.env` is loaded
// (#2841). tests/bin/launch-env-order.test.ts pins the bins' SOURCE import
// order, but the bundler reorders chunks and runs modules through lazy init
// wrappers, so the source order does not prove what runs first. This checks
// the BUILT bins: a preload traps the first write of the shared launch-env slot
// (whichever writes it, the bin's own snapshot or core's) and records whether
// a variable that only the `.env` sets was already in `process.env` then.
//
// Each run is paired with a positive control read at exit: the `.env` WAS
// loaded, so "not loaded at the snapshot" cannot come from a run that never
// loaded it. Spawned as `process.execPath --import <probe> <bin>` (no shim).
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { HARNESS_BIN, skipUnlessBin } from './support';

const MCP_BIN = path.join(path.dirname(HARNESS_BIN), 'harness-mcp.js');

/** Records, at the first write of the launch-env slot, whether the `.env` was loaded yet. */
const PROBE = `
import { writeFileSync } from 'node:fs';
const SLOT = Symbol.for('harness-engineering.launch-env');
let value;
let first = true;
Object.defineProperty(globalThis, SLOT, {
  configurable: true,
  get() { return value; },
  set(v) {
    if (first) {
      first = false;
      writeFileSync(process.env.PROBE_SNAPSHOT, JSON.stringify({
        dotenvLoaded: process.env.PROBE_FROM_DOTENV !== undefined,
        ivworkUrl: v && v.IVWORK_URL,
      }));
    }
    value = v;
  },
});
process.on('exit', () => {
  writeFileSync(process.env.PROBE_EXIT, JSON.stringify({
    dotenvLoaded: process.env.PROBE_FROM_DOTENV !== undefined,
  }));
});
`;

describe.skipIf(skipUnlessBin)(
  'built bins record the launch environment before the .env load',
  () => {
    let dir: string;
    let probe: string;
    let snapshotFile: string;
    let exitFile: string;

    beforeEach(() => {
      dir = fs.mkdtempSync(path.join(os.tmpdir(), 'launch-env-order-'));
      probe = path.join(dir, 'probe.mjs');
      fs.writeFileSync(probe, PROBE);
      snapshotFile = path.join(dir, 'snapshot.json');
      exitFile = path.join(dir, 'exit.json');
      fs.writeFileSync(
        path.join(dir, '.env'),
        'PROBE_FROM_DOTENV=1\nIVWORK_URL=https://from-dotenv.example\n'
      );
    });

    afterEach(() => {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    });

    function run(bin: string, args: string[]): void {
      const env: NodeJS.ProcessEnv = {};
      for (const [k, v] of Object.entries(process.env)) {
        const upper = k.toUpperCase();
        if (upper === 'IVWORK_URL' || upper === 'PROBE_FROM_DOTENV') continue;
        env[k] = v;
      }
      const res = spawnSync(
        process.execPath,
        ['--import', pathToFileURL(probe).href, bin, ...args],
        {
          cwd: dir,
          env: {
            ...env,
            HOME: dir,
            USERPROFILE: dir,
            HARNESS_NO_UPDATE_CHECK: '1',
            PROBE_SNAPSHOT: snapshotFile,
            PROBE_EXIT: exitFile,
          },
          input: '', // the MCP server reads stdin; end it so the server exits
          encoding: 'utf-8',
          timeout: 60_000,
        }
      );
      expect(res.error).toBeUndefined();
    }

    function read(file: string): Record<string, unknown> {
      expect(fs.existsSync(file), `${path.basename(file)} was written`).toBe(true);
      return JSON.parse(fs.readFileSync(file, 'utf-8')) as Record<string, unknown>;
    }

    it.each([
      ['harness', () => HARNESS_BIN, ['--version']],
      ['harness-mcp', () => MCP_BIN, []],
    ] as const)('%s', (_name, bin, args) => {
      run(bin(), [...args]);
      // Positive control: the .env was loaded by the time the process exited.
      expect(read(exitFile)['dotenvLoaded']).toBe(true);
      // The snapshot was taken before that load, so the .env's IVWORK_URL is not in it.
      const snapshot = read(snapshotFile);
      expect(snapshot['dotenvLoaded']).toBe(false);
      expect(snapshot['ivworkUrl']).toBeUndefined();
    });
  }
);
