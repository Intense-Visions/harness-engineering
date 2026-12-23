// A bounded spawnSync that times out must FAIL, not carry on (#2555 follow-up).
// `spawnSync` reports a timeout, a kill and a spawn failure in its result rather
// than throwing, so each helper here is checked against those results directly.
import { describe, it, expect, afterEach } from 'vitest';
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { commandSucceeds, exitStatusOf, probeOutcome, spawnSyncOrThrow } from './spawn-bound';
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

describe('probeOutcome', () => {
  const einval = Object.assign(new Error('spawnSync tool.cmd EINVAL'), { code: 'EINVAL' });

  it('treats EINVAL on win32 as not installed (a .cmd/.bat-only tool)', () => {
    expect(probeOutcome({ status: null, signal: null, error: einval }, 'rg', 'win32')).toBe(false);
  });

  it('still throws on EINVAL elsewhere, where it is not a shim', () => {
    expect(() =>
      probeOutcome({ status: null, signal: null, error: einval }, 'rg', 'linux')
    ).toThrow(/failed to run/);
  });

  it('still throws on a timeout on win32', () => {
    expect(() => probeOutcome({ status: 0, signal: null, error: timedOut }, 'rg', 'win32')).toThrow(
      /timed out/
    );
  });

  // The real case: Node refuses to spawn a .cmd without a shell on win32.
  (process.platform === 'win32' ? it : it.skip)('reports a .cmd-only tool as unavailable', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'probe-cmd-'));
    try {
      const tool = path.join(dir, 'tool.cmd');
      writeFileSync(tool, '@echo off\r\nexit /b 0\r\n');
      expect(commandSucceeds(tool, ['--version'])).toBe(false);
    } finally {
      cleanup(dir);
    }
  });
});

describe('initGitRepo', () => {
  let dir: string | undefined;
  afterEach(() => cleanup(dir));

  it('throws when a git step fails instead of leaving a half-initialised repo', () => {
    // An empty tree: `git commit` has nothing to commit and exits 1.
    dir = mkdtempSync(path.join(tmpdir(), 'init-git-repo-'));
    expect(() => initGitRepo(dir!)).toThrow(/commit -q -m init exited with status 1/);
  });

  describe('is hermetic against the global git config', () => {
    const saved = process.env.GIT_CONFIG_GLOBAL;
    let home: string | undefined;
    afterEach(() => {
      cleanup(home);
      if (saved === undefined) delete process.env.GIT_CONFIG_GLOBAL;
      else process.env.GIT_CONFIG_GLOBAL = saved;
    });

    /** A global config whose `extra` would break the fixture commit. */
    function withGlobalConfig(extra: string): void {
      home = mkdtempSync(path.join(tmpdir(), 'init-git-global-'));
      const cfg = path.join(home, 'gitconfig');
      writeFileSync(cfg, extra.replace(/\$HOME/g, home.split(path.sep).join('/')));
      process.env.GIT_CONFIG_GLOBAL = cfg;
    }

    it('commits with global signing on and no usable signer', () => {
      withGlobalConfig('[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = harness-no-such-gpg-2555\n');
      dir = mkdtempSync(path.join(tmpdir(), 'init-git-repo-'));
      writeFileSync(path.join(dir, 'a.txt'), 'a');
      expect(() => initGitRepo(dir!)).not.toThrow();
    });

    posixIt('commits past a failing global pre-commit hook', () => {
      withGlobalConfig('[core]\n\thooksPath = $HOME/hooks\n');
      const hooks = path.join(home!, 'hooks');
      mkdirSync(hooks);
      writeFileSync(path.join(hooks, 'pre-commit'), '#!/bin/sh\nexit 1\n');
      chmodSync(path.join(hooks, 'pre-commit'), 0o755);
      dir = mkdtempSync(path.join(tmpdir(), 'init-git-repo-'));
      writeFileSync(path.join(dir, 'a.txt'), 'a');
      expect(() => initGitRepo(dir!)).not.toThrow();
    });
  });
});
