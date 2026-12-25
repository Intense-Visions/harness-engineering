import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import type { ChildProcess, SpawnOptions } from 'child_process';

/**
 * The skill-freshness probe's background child must not load code named by a
 * NODE_OPTIONS it was not meant to have (the CLI has loaded the project's
 * .env into process.env by then). This spawns the real child, `process.execPath`
 * with the options the freshness checker chose, with a harmless `--import` in
 * NODE_OPTIONS that writes a marker file. Only the `-e` script is swapped for
 * one that records that the child ran, so the test makes no network call.
 */
const h = vi.hoisted(() => ({
  script: '',
  child: null as ChildProcess | null,
  calls: [] as Array<{ cmd: string; opts: SpawnOptions }>,
}));

vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();
  return {
    ...actual,
    spawn: (cmd: string, _args: string[], opts: SpawnOptions) => {
      h.calls.push({ cmd, opts });
      h.child = actual.spawn(cmd, ['-e', h.script], opts);
      return h.child;
    },
  };
});

import { spawnBackgroundFreshnessCheck } from '../../src/registry/freshness-checker';
import { spawn as realSpawn } from 'child_process';

function exited(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) resolve();
    else child.once('exit', () => resolve());
  });
}

describe('spawnBackgroundFreshnessCheck — code-loading variables', () => {
  let tmpDir: string;
  let loadedMarker: string;
  let ranMarker: string;
  let nodeOptions: string;
  const saved = { NODE_OPTIONS: process.env['NODE_OPTIONS'], HOME: process.env['HOME'] };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-freshness-env-'));
    loadedMarker = path.join(tmpDir, 'preload-ran');
    ranMarker = path.join(tmpDir, 'child-ran');
    const preload = path.join(tmpDir, 'preload.mjs');
    fs.writeFileSync(
      preload,
      `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(loadedMarker)}, 'x');\n`
    );
    nodeOptions = `--import=${pathToFileURL(preload).href}`;
    h.script = `require('fs').writeFileSync(${JSON.stringify(ranMarker)}, 'x')`;
    h.child = null;
    h.calls = [];
    process.env['HOME'] = tmpDir;
    process.env['USERPROFILE'] = tmpDir;
  });

  afterEach(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('control: a node child given this NODE_OPTIONS does run the preload', async () => {
    const child = realSpawn(process.execPath, ['-e', h.script], {
      stdio: 'ignore',
      env: { ...process.env, NODE_OPTIONS: nodeOptions },
    });
    await exited(child);
    expect(fs.existsSync(ranMarker)).toBe(true);
    expect(fs.existsSync(loadedMarker)).toBe(true);
  });

  it('runs its child without NODE_OPTIONS from process.env', async () => {
    process.env['NODE_OPTIONS'] = nodeOptions;

    spawnBackgroundFreshnessCheck([path.join(tmpDir, 'skills-lock.json')]);

    expect(h.calls).toHaveLength(1);
    expect(h.calls[0]!.cmd).toBe(process.execPath);
    await exited(h.child!);
    // The child ran (so an absent marker means something) ...
    expect(fs.existsSync(ranMarker)).toBe(true);
    // ... and did not load the code NODE_OPTIONS named.
    expect(fs.existsSync(loadedMarker)).toBe(false);
    const env = h.calls[0]!.opts.env ?? {};
    expect(Object.keys(env).filter((k) => k.toUpperCase().startsWith('NODE_'))).toEqual([]);
    // Everything else is passed on.
    expect(env['PATH'] ?? env['Path']).toBe(process.env['PATH'] ?? process.env['Path']);
  });
});

describe('spawnBackgroundFreshnessCheck — working directory', () => {
  // The child must not start in a directory the environment's TMPDIR / TMP /
  // TEMP names (a project .env could once set them), nor in the caller's cwd:
  // it runs from harness's user directory under HOME.
  const KEYS = ['HOME', 'USERPROFILE', 'TMPDIR', 'TMP', 'TEMP'] as const;
  const saved: Record<string, string | undefined> = {};
  let home: string;
  let elsewhere: string;
  let cwdFile: string;

  beforeEach(() => {
    for (const key of KEYS) saved[key] = process.env[key];
    home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'harness-bg-home-')));
    elsewhere = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'harness-bg-tmp-')));
    cwdFile = path.join(home, 'child-cwd');
    h.script = `require('fs').writeFileSync(${JSON.stringify(cwdFile)}, process.cwd())`;
    h.child = null;
    h.calls = [];
    process.env['HOME'] = home;
    process.env['USERPROFILE'] = home;
    process.env['TMPDIR'] = elsewhere;
    process.env['TMP'] = elsewhere;
    process.env['TEMP'] = elsewhere;
  });

  afterEach(() => {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    fs.rmSync(home, { recursive: true, force: true });
    fs.rmSync(elsewhere, { recursive: true, force: true });
  });

  it('control: os.tmpdir() follows the temporary-directory variables here', () => {
    expect(fs.realpathSync(os.tmpdir())).toBe(elsewhere);
  });

  it("runs its child from harness's user directory, not the temporary directory", async () => {
    spawnBackgroundFreshnessCheck([path.join(home, 'skills-lock.json')]);

    expect(h.calls).toHaveLength(1);
    await exited(h.child!);
    // The child ran and reported where it started.
    const cwd = fs.realpathSync(fs.readFileSync(cwdFile, 'utf-8'));
    expect(cwd).not.toBe(elsewhere);
    expect(cwd).toBe(path.join(home, '.harness'));
  });
});
