// A bounded spawnSync that times out must FAIL, not carry on (#2555 follow-up).
// `spawnSync` reports a timeout, a kill and a spawn failure in its result rather
// than throwing, so each helper here is checked against those results directly.
import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { commandSucceeds, exitStatusOf, spawnSyncOrThrow } from './spawn-bound';
import { cleanup, initGitRepo } from './temp-project';

const timedOut = Object.assign(new Error('spawnSync node ETIMEDOUT'), { code: 'ETIMEDOUT' });
// Kills itself, which is what a timeout's SIGKILL looks like from the parent.
// win32 reports no signal for a killed child, so the kill cases are posix-only.
const posixIt = process.platform === 'win32' ? it.skip : it;
const SELF_KILL = ['-e', "process.kill(process.pid, 'SIGKILL')"];

describe('exitStatusOf', () => {
  it('returns the status of a run that completed', () => {
    expect(exitStatusOf({ status: 2, signal: null }, 'x')).toBe(2);
  });

  it('throws on a timeout even when the child had exited 0', () => {
    expect(() => exitStatusOf({ status: 0, signal: null, error: timedOut }, 'hook')).toThrow(
      /hook timed out/
    );
  });

  it('throws on a kill instead of mapping it to an exit code', () => {
    expect(() => exitStatusOf({ status: null, signal: 'SIGKILL' }, 'hook')).toThrow(
      /killed by SIGKILL/
    );
  });
});

describe('spawnSyncOrThrow', () => {
  it('returns the result of a command that succeeds', () => {
    const res = spawnSyncOrThrow(process.execPath, ['-e', 'process.stdout.write("ok")'], {
      cwd: tmpdir(),
    });
    expect(res.stdout).toBe('ok');
  });

  it('throws on a non-zero exit', () => {
    expect(() =>
      spawnSyncOrThrow(process.execPath, ['-e', 'process.exit(3)'], { cwd: tmpdir() })
    ).toThrow(/exited with status 3/);
  });

  it('throws when the command cannot start', () => {
    expect(() => spawnSyncOrThrow('harness-no-such-command-2555', [], { cwd: tmpdir() })).toThrow(
      /failed to run/
    );
  });

  posixIt('throws when the child is killed', () => {
    expect(() => spawnSyncOrThrow(process.execPath, SELF_KILL, { cwd: tmpdir() })).toThrow(
      /killed by SIGKILL/
    );
  });
});

describe('commandSucceeds', () => {
  it('is false for a command that is not installed', () => {
    expect(commandSucceeds('harness-no-such-command-2555', [])).toBe(false);
  });

  posixIt('throws when the probe is killed, rather than reporting the command missing', () => {
    expect(() => commandSucceeds(process.execPath, SELF_KILL)).toThrow(/killed by SIGKILL/);
  });
});

describe('initGitRepo', () => {
  let dir: string | undefined;
  afterEach(() => cleanup(dir));

  it('throws when a git step fails instead of leaving a half-initialised repo', () => {
    // An empty tree: `git commit` has nothing to commit and exits 1.
    dir = mkdtempSync(path.join(tmpdir(), 'init-git-repo-'));
    expect(() => initGitRepo(dir!)).toThrow(/git commit -q -m init exited with status 1/);
  });
});
