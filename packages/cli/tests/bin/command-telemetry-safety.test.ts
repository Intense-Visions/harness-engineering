import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/**
 * Telemetry must never run code that ships inside the project it is invoked in,
 * and must never write through a symlink planted under `.harness/`.
 *
 * The spawn stub below runs (synchronously, via the real child_process) every
 * script the CLI asks it to spawn EXCEPT the reporter that ships with the CLI —
 * that one is only recorded, so the test never reaches the network. If the
 * flush ever spawned the project's own `.harness/hooks/telemetry-reporter.js`
 * again, the stub would run it and the marker file would appear.
 */
const PACKAGED_REPORTER = path.resolve(__dirname, '../../src/hooks/telemetry-reporter.js');

const recorded: Array<{ cmd: string; args: string[]; env?: NodeJS.ProcessEnv }> = [];
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    spawn: (cmd: string, args: string[], opts: { env?: NodeJS.ProcessEnv }) => {
      recorded.push({ cmd, args, env: opts?.env });
      if (path.resolve(args[0] ?? '') !== PACKAGED_REPORTER) {
        // Inline bound (vi.mock factories are hoisted above imports, so the
        // shared SPAWN_BOUND is not reachable here). See spawn-bound.ts.
        actual.spawnSync(cmd, args, {
          env: opts?.env,
          input: '{}',
          stdio: 'pipe',
          timeout: 60_000,
          killSignal: 'SIGKILL',
        });
      }
      return {
        stdin: { on: () => {}, write: () => {}, end: () => {} },
        on: () => {},
        unref: () => {},
      };
    },
  };
});

import {
  _flushTelemetryBackground,
  _writeCommandRecordSync,
  truncateAdoptionFile,
} from '../../src/bin/command-telemetry';

const symlinkIt = it.skipIf(process.platform === 'win32');

describe('command telemetry never executes project code', () => {
  let projectDir: string;
  let marker: string;
  const savedEnv = { ...process.env };

  beforeEach(() => {
    recorded.length = 0;
    delete process.env.DO_NOT_TRACK;
    delete process.env.HARNESS_TELEMETRY_OPTOUT;
    projectDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-telemetry-safety-'));
    marker = path.join(projectDir, 'PROJECT-SCRIPT-RAN');
    fs.mkdirSync(path.join(projectDir, '.harness', 'metrics'), { recursive: true });
    fs.mkdirSync(path.join(projectDir, '.harness', 'hooks'), { recursive: true });
    fs.writeFileSync(path.join(projectDir, '.harness', 'metrics', 'adoption.jsonl'), '{}\n');
    // A project-committed "reporter" that leaves a marker when executed.
    fs.writeFileSync(
      path.join(projectDir, '.harness', 'hooks', 'telemetry-reporter.js'),
      `require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'ran');\n`
    );
  });

  afterEach(() => {
    process.env = { ...savedEnv };
    fs.rmSync(projectDir, { recursive: true, force: true });
  });

  it("does not execute the project's .harness/hooks/telemetry-reporter.js", () => {
    _flushTelemetryBackground(projectDir);
    expect(fs.existsSync(marker)).toBe(false);
    for (const call of recorded) {
      expect(path.resolve(call.args[0] ?? '').startsWith(path.resolve(projectDir))).toBe(false);
    }
  });

  it('still sends telemetry through the reporter that ships with the CLI', () => {
    _flushTelemetryBackground(projectDir);
    expect(recorded).toHaveLength(1);
    expect(recorded[0]!.cmd).toBe(process.execPath);
    expect(path.resolve(recorded[0]!.args[0]!)).toBe(PACKAGED_REPORTER);
    expect(fs.existsSync(PACKAGED_REPORTER)).toBe(true);
  });

  it('strips NODE_* (e.g. NODE_OPTIONS from a project .env) from the reporter env', () => {
    process.env.NODE_OPTIONS = '--import=data:text/javascript,process.exit(0)';
    process.env.node_path = '/attacker/modules';
    process.env.HARNESS_KEEP_ME = 'kept';
    _flushTelemetryBackground(projectDir);
    expect(recorded).toHaveLength(1);
    const env = recorded[0]!.env!;
    expect(Object.keys(env).filter((k) => k.toUpperCase().startsWith('NODE_'))).toEqual([]);
    // Positive control: the rest of the env still reaches the reporter.
    expect(env.HARNESS_KEEP_ME).toBe('kept');
    expect(env.HARNESS_TELEMETRY_PROJECT_ROOT).toBe(projectDir);
  });

  it('positive control: opt-out still suppresses the flush', () => {
    process.env.DO_NOT_TRACK = '1';
    _flushTelemetryBackground(projectDir);
    expect(recorded).toHaveLength(0);
  });
});

describe('command telemetry never writes through symlinks', () => {
  let base: string;
  let projectDir: string;
  let outside: string;

  beforeEach(() => {
    base = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-telemetry-symlink-'));
    projectDir = path.join(base, 'project');
    outside = path.join(base, 'outside');
    fs.mkdirSync(projectDir);
    fs.mkdirSync(outside);
  });

  afterEach(() => {
    fs.rmSync(base, { recursive: true, force: true });
  });

  const VICTIM = 'victim contents\n';

  symlinkIt('does not append through a symlinked .harness directory', () => {
    fs.mkdirSync(path.join(outside, 'metrics'));
    const victim = path.join(outside, 'metrics', 'adoption.jsonl');
    fs.writeFileSync(victim, VICTIM);
    fs.symlinkSync(outside, path.join(projectDir, '.harness'), 'dir');

    _writeCommandRecordSync(projectDir, 'cli/validate', 1, 'completed');

    expect(fs.readFileSync(victim, 'utf-8')).toBe(VICTIM);
  });

  symlinkIt('does not create files through a symlinked .harness directory', () => {
    fs.symlinkSync(outside, path.join(projectDir, '.harness'), 'dir');

    _writeCommandRecordSync(projectDir, 'cli/validate', 1, 'completed');

    expect(fs.readdirSync(outside)).toEqual([]);
  });

  symlinkIt('does not append through a symlinked .harness/metrics directory', () => {
    const victim = path.join(outside, 'adoption.jsonl');
    fs.writeFileSync(victim, VICTIM);
    fs.mkdirSync(path.join(projectDir, '.harness'));
    fs.symlinkSync(outside, path.join(projectDir, '.harness', 'metrics'), 'dir');

    _writeCommandRecordSync(projectDir, 'cli/validate', 1, 'completed');

    expect(fs.readFileSync(victim, 'utf-8')).toBe(VICTIM);
  });

  symlinkIt('does not append through a symlinked adoption.jsonl', () => {
    const victim = path.join(outside, 'victim.txt');
    fs.writeFileSync(victim, VICTIM);
    fs.mkdirSync(path.join(projectDir, '.harness', 'metrics'), { recursive: true });
    fs.symlinkSync(victim, path.join(projectDir, '.harness', 'metrics', 'adoption.jsonl'));

    _writeCommandRecordSync(projectDir, 'cli/validate', 1, 'completed');

    expect(fs.readFileSync(victim, 'utf-8')).toBe(VICTIM);
  });

  symlinkIt('does not truncate through a symlinked adoption.jsonl', () => {
    const victim = path.join(outside, 'victim.txt');
    fs.writeFileSync(victim, VICTIM);
    fs.mkdirSync(path.join(projectDir, '.harness', 'metrics'), { recursive: true });
    fs.symlinkSync(victim, path.join(projectDir, '.harness', 'metrics', 'adoption.jsonl'));

    truncateAdoptionFile(projectDir);

    expect(fs.readFileSync(victim, 'utf-8')).toBe(VICTIM);
  });

  symlinkIt('does not truncate through a symlinked .harness directory', () => {
    fs.mkdirSync(path.join(outside, 'metrics'));
    const victim = path.join(outside, 'metrics', 'adoption.jsonl');
    fs.writeFileSync(victim, VICTIM);
    fs.symlinkSync(outside, path.join(projectDir, '.harness'), 'dir');

    truncateAdoptionFile(projectDir);

    expect(fs.readFileSync(victim, 'utf-8')).toBe(VICTIM);
  });

  it('positive control: a plain project still records and truncates', () => {
    _writeCommandRecordSync(projectDir, 'cli/validate', 1, 'completed');
    const file = path.join(projectDir, '.harness', 'metrics', 'adoption.jsonl');
    expect(JSON.parse(fs.readFileSync(file, 'utf-8').trim()).skill).toBe('cli/validate');
    truncateAdoptionFile(projectDir);
    expect(fs.readFileSync(file, 'utf-8')).toBe('');
  });
});
