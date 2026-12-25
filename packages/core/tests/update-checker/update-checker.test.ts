import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  isUpdateCheckEnabled,
  shouldRunCheck,
  readCheckState,
  invalidateCheckState,
  spawnBackgroundCheck,
  getUpdateNotification,
  backgroundChildCwd,
  type UpdateCheckState,
} from '../../src/update-checker';
import { EventEmitter } from 'events';

const mockUnref = vi.fn();
/** A spawned child as far as the update checker sees it: an emitter that can unref. */
function fakeChild() {
  return Object.assign(new EventEmitter(), {
    unref: mockUnref,
    pid: 12345,
    stdin: null,
    stdout: null,
    stderr: null,
  });
}
const mockSpawn = vi.fn(() => fakeChild());

vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>();
  return {
    ...actual,
    spawn: (...args: unknown[]) => mockSpawn(...args),
  };
});
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

describe('isUpdateCheckEnabled', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('returns false when HARNESS_NO_UPDATE_CHECK=1', () => {
    process.env['HARNESS_NO_UPDATE_CHECK'] = '1';
    expect(isUpdateCheckEnabled()).toBe(false);
  });

  it('returns false when configInterval is 0', () => {
    expect(isUpdateCheckEnabled(0)).toBe(false);
  });

  it('returns true when env var is not set and interval is positive', () => {
    delete process.env['HARNESS_NO_UPDATE_CHECK'];
    expect(isUpdateCheckEnabled(86400000)).toBe(true);
  });

  it('returns true when env var is not set and no interval provided', () => {
    delete process.env['HARNESS_NO_UPDATE_CHECK'];
    expect(isUpdateCheckEnabled()).toBe(true);
  });

  it('returns false when env var is set even if interval is positive', () => {
    process.env['HARNESS_NO_UPDATE_CHECK'] = '1';
    expect(isUpdateCheckEnabled(86400000)).toBe(false);
  });
});

describe('shouldRunCheck', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns true when state is null (never checked)', () => {
    expect(shouldRunCheck(null, 86400000)).toBe(true);
  });

  it('returns false when interval has not elapsed', () => {
    vi.setSystemTime(new Date(100_000));
    const state: UpdateCheckState = {
      lastCheckTime: 50_000,
      latestVersion: '1.0.0',
      currentVersion: '1.0.0',
    };
    // 50_000 + 86400000 > 100_000 => not elapsed
    expect(shouldRunCheck(state, 86400000)).toBe(false);
  });

  it('returns true when interval has elapsed', () => {
    vi.setSystemTime(new Date(100_000_000));
    const state: UpdateCheckState = {
      lastCheckTime: 1_000,
      latestVersion: '1.0.0',
      currentVersion: '1.0.0',
    };
    // 1_000 + 86400000 < 100_000_000 => elapsed
    expect(shouldRunCheck(state, 86400000)).toBe(true);
  });

  it('returns true when interval has exactly elapsed', () => {
    vi.setSystemTime(new Date(86401000));
    const state: UpdateCheckState = {
      lastCheckTime: 1000,
      latestVersion: '1.0.0',
      currentVersion: '1.0.0',
    };
    // 1000 + 86400000 = 86401000 = Date.now() => elapsed (<=)
    expect(shouldRunCheck(state, 86400000)).toBe(true);
  });
});

describe('readCheckState', () => {
  let tmpDir: string;
  let originalHome: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-update-'));
    originalHome = os.homedir();
    // We need to override the state file path used by readCheckState.
    // The module reads from ~/.harness/update-check.json.
    // We override HOME so os.homedir() returns our tmp dir.
    process.env['HOME'] = tmpDir;
  });

  afterEach(() => {
    process.env['HOME'] = originalHome;
    fs.rmSync(tmpDir, { recursive: true });
  });

  it('returns null when state file does not exist', () => {
    expect(readCheckState()).toBeNull();
  });

  it('returns parsed state when file is valid', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    const state: UpdateCheckState = {
      lastCheckTime: 1000,
      latestVersion: '1.8.0',
      currentVersion: '1.7.0',
    };
    fs.writeFileSync(path.join(harnessDir, 'update-check.json'), JSON.stringify(state));
    expect(readCheckState()).toEqual(state);
  });

  it('returns null when file contains invalid JSON', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    fs.writeFileSync(path.join(harnessDir, 'update-check.json'), 'not-json{{{');
    expect(readCheckState()).toBeNull();
  });

  it('returns null when file has wrong shape', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    fs.writeFileSync(
      path.join(harnessDir, 'update-check.json'),
      JSON.stringify({ unrelated: true })
    );
    // Missing required fields; readCheckState should treat as corrupt
    expect(readCheckState()).toBeNull();
  });
});

describe('invalidateCheckState', () => {
  let tmpDir: string;
  let originalHome: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-invalidate-'));
    originalHome = os.homedir();
    process.env['HOME'] = tmpDir;
  });

  afterEach(() => {
    process.env['HOME'] = originalHome;
    fs.rmSync(tmpDir, { recursive: true });
  });

  it('removes the state file so subsequent readCheckState returns null', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    const statePath = path.join(harnessDir, 'update-check.json');
    fs.writeFileSync(
      statePath,
      JSON.stringify({
        lastCheckTime: 1000,
        latestVersion: '2.3.1',
        currentVersion: '2.3.0',
      })
    );
    // Sanity check: pre-state is readable.
    expect(readCheckState()).not.toBeNull();

    invalidateCheckState();

    expect(fs.existsSync(statePath)).toBe(false);
    expect(readCheckState()).toBeNull();
  });

  it('does not throw when the state file is missing', () => {
    expect(() => invalidateCheckState()).not.toThrow();
  });

  it('suppresses stale "Update available" output after invalidation', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    fs.writeFileSync(
      path.join(harnessDir, 'update-check.json'),
      // Mirrors the contradiction reproduced in the field: cached latest is
      // older than what's now installed, but the notification would still
      // fire on every invocation until the 24h TTL elapses.
      JSON.stringify({
        lastCheckTime: 1000,
        latestVersion: '2.3.1',
        currentVersion: '2.3.0',
      })
    );

    // With cache present, notification fires for an older running version.
    expect(getUpdateNotification('2.3.0')).not.toBeNull();

    invalidateCheckState();

    // After invalidation, no notification regardless of current version.
    expect(getUpdateNotification('2.3.0')).toBeNull();
  });
});

describe('spawnBackgroundCheck', () => {
  let tmpDir: string;
  let originalHome: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-spawn-'));
    originalHome = os.homedir();
    process.env['HOME'] = tmpDir;
    fs.mkdirSync(path.join(tmpDir, '.harness'), { recursive: true });
  });

  afterEach(() => {
    process.env['HOME'] = originalHome;
    fs.rmSync(tmpDir, { recursive: true });
  });

  it('spawns a detached node process with unref', () => {
    mockSpawn.mockClear();
    mockUnref.mockClear();

    spawnBackgroundCheck('1.7.0');

    expect(mockSpawn).toHaveBeenCalledOnce();
    const [cmd, args, opts] = mockSpawn.mock.calls[0]!;
    expect(cmd).toBe(process.execPath);
    expect(args![0]).toBe('-e');
    expect(typeof args![1]).toBe('string');
    expect(opts).toMatchObject({
      detached: true,
      stdio: 'ignore',
    });
    expect(mockUnref).toHaveBeenCalledOnce();
  });

  it("runs the child from harness's user directory, never the caller cwd (#2652)", () => {
    // Windows holds a handle on a process's current directory. Inheriting the
    // CLI's cwd (the user's project) would pin that directory for the life of
    // the `npm view` child, so it could not be deleted or renamed (EBUSY).
    mockSpawn.mockClear();

    spawnBackgroundCheck('1.7.0');

    const opts = mockSpawn.mock.calls[0]![2] as { cwd?: string };
    expect(opts.cwd).toBe(path.join(os.homedir(), '.harness'));
    expect(opts.cwd).not.toBe(process.cwd());
  });

  it('a spawn failure reported as an error event does not crash the caller', () => {
    mockSpawn.mockClear();

    spawnBackgroundCheck('1.7.0');

    const child = mockSpawn.mock.results[0]!.value as EventEmitter;
    // An EventEmitter with no 'error' listener throws on emit: that is the crash.
    expect(() => child.emit('error', new Error('spawn node ENOENT'))).not.toThrow();
  });

  it('inline script references npm view and the state file path', () => {
    mockSpawn.mockClear();
    mockUnref.mockClear();

    spawnBackgroundCheck('1.7.0');

    const script = mockSpawn.mock.calls[0]![1]![1] as string;
    expect(script).toContain('npm');
    expect(script).toContain('@harness-engineering/cli');
    expect(script).toContain('update-check.json');
  });
});

describe('getUpdateNotification', () => {
  let tmpDir: string;
  let originalHome: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-notif-'));
    originalHome = os.homedir();
    process.env['HOME'] = tmpDir;
  });

  afterEach(() => {
    process.env['HOME'] = originalHome;
    fs.rmSync(tmpDir, { recursive: true });
  });

  it('returns formatted message when latestVersion > currentVersion', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    fs.writeFileSync(
      path.join(harnessDir, 'update-check.json'),
      JSON.stringify({
        lastCheckTime: Date.now(),
        latestVersion: '1.8.0',
        currentVersion: '1.7.0',
      })
    );

    const msg = getUpdateNotification('1.7.0');
    expect(msg).toContain('1.7.0');
    expect(msg).toContain('1.8.0');
    expect(msg).toContain('harness update');
  });

  it('returns null when versions are equal', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    fs.writeFileSync(
      path.join(harnessDir, 'update-check.json'),
      JSON.stringify({
        lastCheckTime: Date.now(),
        latestVersion: '1.7.0',
        currentVersion: '1.7.0',
      })
    );

    expect(getUpdateNotification('1.7.0')).toBeNull();
  });

  it('returns null when current is newer than latest (downgrade)', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    fs.writeFileSync(
      path.join(harnessDir, 'update-check.json'),
      JSON.stringify({
        lastCheckTime: Date.now(),
        latestVersion: '1.6.0',
        currentVersion: '1.7.0',
      })
    );

    expect(getUpdateNotification('1.7.0')).toBeNull();
  });

  it('returns null when latestVersion is null', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    fs.writeFileSync(
      path.join(harnessDir, 'update-check.json'),
      JSON.stringify({
        lastCheckTime: Date.now(),
        latestVersion: null,
        currentVersion: '1.7.0',
      })
    );

    expect(getUpdateNotification('1.7.0')).toBeNull();
  });

  it('returns null when state file is missing', () => {
    expect(getUpdateNotification('1.7.0')).toBeNull();
  });

  it('handles major version bump', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    fs.writeFileSync(
      path.join(harnessDir, 'update-check.json'),
      JSON.stringify({
        lastCheckTime: Date.now(),
        latestVersion: '2.0.0',
        currentVersion: '1.9.9',
      })
    );

    const msg = getUpdateNotification('1.9.9');
    expect(msg).toContain('2.0.0');
    expect(msg).toContain('1.9.9');
  });

  it('handles patch version bump', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    fs.writeFileSync(
      path.join(harnessDir, 'update-check.json'),
      JSON.stringify({
        lastCheckTime: Date.now(),
        latestVersion: '1.7.1',
        currentVersion: '1.7.0',
      })
    );

    const msg = getUpdateNotification('1.7.0');
    expect(msg).not.toBeNull();
    expect(msg).toContain('1.7.1');
  });

  it('uses ASCII arrow in notification format', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    fs.writeFileSync(
      path.join(harnessDir, 'update-check.json'),
      JSON.stringify({
        lastCheckTime: Date.now(),
        latestVersion: '2.0.0',
        currentVersion: '1.0.0',
      })
    );

    const msg = getUpdateNotification('1.0.0');
    expect(msg).toContain('v1.0.0 -> v2.0.0');
    // Should NOT contain Unicode arrow
    expect(msg).not.toContain('\u2192');
  });

  it('returns null for pre-release version strings when NaN affects comparison', () => {
    const harnessDir = path.join(tmpDir, '.harness');
    fs.mkdirSync(harnessDir, { recursive: true });
    fs.writeFileSync(
      path.join(harnessDir, 'update-check.json'),
      JSON.stringify({
        lastCheckTime: Date.now(),
        latestVersion: '1.7.1-beta.1',
        currentVersion: '1.7.0',
      })
    );

    // "1-beta" in the patch position becomes NaN, causing the relational
    // checks (NaN > 0, NaN < 0) to both be false. The loop falls through
    // and returns 0 ("equal"), suppressing the notification. This is
    // intentional: pre-release handling is a non-goal per the spec.
    expect(getUpdateNotification('1.7.0')).toBeNull();
  });
});

describe('backgroundChildCwd — fallback order', () => {
  const KEYS = ['HOME', 'USERPROFILE'] as const;
  const saved: Record<string, string | undefined> = {};
  let root: string;

  beforeEach(() => {
    for (const key of KEYS) saved[key] = process.env[key];
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'harness-bg-cwd-')));
  });

  afterEach(() => {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
    fs.rmSync(root, { recursive: true, force: true });
  });

  function setHome(home: string): void {
    process.env['HOME'] = home;
    process.env['USERPROFILE'] = home;
  }

  it("1. harness's user directory under the home directory, created if missing", () => {
    setHome(root);
    expect(backgroundChildCwd()).toBe(path.join(root, '.harness'));
    expect(fs.statSync(path.join(root, '.harness')).isDirectory()).toBe(true);
  });

  it('2. the home directory when the user directory cannot be made', () => {
    setHome(root);
    fs.writeFileSync(path.join(root, '.harness'), 'a file, not a directory');
    expect(backgroundChildCwd()).toBe(root);
  });

  it('3. the Node executable directory when the home directory does not exist', () => {
    // Under a regular file, so nothing can create it.
    fs.writeFileSync(path.join(root, 'blocker'), '');
    setHome(path.join(root, 'blocker', 'no-such-home'));
    expect(backgroundChildCwd()).toBe(path.dirname(process.execPath));
  });

  it('4. null (skip the child) when none of them is a directory', () => {
    fs.writeFileSync(path.join(root, 'blocker'), '');
    setHome(path.join(root, 'blocker', 'no-such-home'));
    expect(backgroundChildCwd(path.join(root, 'blocker', 'no-such-exec-dir'))).toBeNull();
  });
});
