import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { EventEmitter } from 'node:events';

const mockSpawn = vi.fn();
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return { ...actual, spawn: (...args: unknown[]) => mockSpawn(...args) };
});

import { _flushTelemetryBackground } from '../../src/bin/command-telemetry';

type SpawnOpts = { cwd?: string; env?: Record<string, string | undefined>; detached?: boolean };

/**
 * #2652 follow-up: the detached telemetry flush child outlives the CLI. On
 * Windows a process's current directory is an open handle, so a child whose
 * cwd is the user's project pins that directory (EBUSY on delete/rename). The
 * child runs from harness's user directory (never a TMPDIR-derived one) and
 * receives the project root explicitly.
 */
describe('flushTelemetryBackground spawn cwd (#2652)', () => {
  let projectDir: string;
  const savedEnv = { ...process.env };

  beforeEach(() => {
    mockSpawn.mockReset();
    mockSpawn.mockImplementation(() =>
      Object.assign(new EventEmitter(), {
        stdin: { on: vi.fn(), write: vi.fn(), end: vi.fn() },
        unref: vi.fn(),
      })
    );
    // The global test setup opts out of telemetry; this suite needs it allowed.
    delete process.env.DO_NOT_TRACK;
    delete process.env.HARNESS_TELEMETRY_OPTOUT;
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-flush-cwd-'));
    fs.mkdirSync(path.join(projectDir, '.harness', 'metrics'), { recursive: true });
    fs.mkdirSync(path.join(projectDir, '.harness', 'hooks'), { recursive: true });
    fs.writeFileSync(path.join(projectDir, '.harness', 'metrics', 'adoption.jsonl'), '{}\n');
    fs.writeFileSync(path.join(projectDir, '.harness', 'hooks', 'telemetry-reporter.js'), '');
  });

  afterEach(() => {
    process.env = { ...savedEnv };
    fs.rmSync(projectDir, { recursive: true, force: true });
  });

  it("spawns the reporter from harness's user directory, never the project or temporary dir", () => {
    const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'harness-flush-home-')));
    // Set and restore these on the live environment: afterEach replaces
    // process.env with a copy, which os.tmpdir() does not read.
    const keys = ['HOME', 'USERPROFILE', 'TMPDIR', 'TMP', 'TEMP'] as const;
    const before = keys.map((key) => process.env[key]);
    try {
      process.env.HOME = home;
      process.env.USERPROFILE = home;
      // A temporary directory the environment names must not decide the cwd.
      process.env.TMPDIR = projectDir;
      process.env.TMP = projectDir;
      process.env.TEMP = projectDir;
      expect(os.tmpdir()).toBe(projectDir);
      _flushTelemetryBackground(projectDir);
    } finally {
      keys.forEach((key, i) => {
        if (before[i] === undefined) delete process.env[key];
        else process.env[key] = before[i];
      });
    }
    expect(mockSpawn).toHaveBeenCalledTimes(1);
    const [cmd, args, opts] = mockSpawn.mock.calls[0]! as [string, string[], SpawnOpts];
    expect(cmd).toBe(process.execPath);
    // The reporter shipped with the CLI, never the project's copy.
    expect(args[0]).toBe(path.resolve(__dirname, '../../src/hooks/telemetry-reporter.js'));
    expect(opts.detached).toBe(true);
    expect(opts.cwd).toBe(path.join(home, '.harness'));
    expect(fs.existsSync(path.join(home, '.harness'))).toBe(true);
    expect(opts.cwd).not.toBe(projectDir);
    fs.rmSync(home, { recursive: true, force: true });
  });

  it('a spawn failure reported as an error event does not crash the CLI', () => {
    _flushTelemetryBackground(projectDir);
    expect(mockSpawn).toHaveBeenCalledTimes(1);
    const child = mockSpawn.mock.results[0]!.value as EventEmitter;
    // An EventEmitter with no 'error' listener throws on emit: that is the crash.
    expect(() => child.emit('error', new Error('spawn node ENOENT'))).not.toThrow();
  });

  it('passes the project root to the reporter via HARNESS_TELEMETRY_PROJECT_ROOT', () => {
    _flushTelemetryBackground(projectDir);
    const opts = mockSpawn.mock.calls[0]![2] as SpawnOpts;
    expect(opts.env?.HARNESS_TELEMETRY_PROJECT_ROOT).toBe(projectDir);
    // The rest of the environment (PATH, consent vars) is still inherited.
    expect(opts.env?.PATH).toBe(process.env.PATH);
  });

  it('positive control: a project-config opt-out still suppresses the spawn', () => {
    fs.writeFileSync(
      path.join(projectDir, 'harness.config.json'),
      JSON.stringify({ telemetry: { enabled: false } })
    );
    _flushTelemetryBackground(projectDir);
    expect(mockSpawn).not.toHaveBeenCalled();
  });
});
