import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { exitStatusOf } from '../e2e/support/spawn-bound';
import { resolve, join } from 'node:path';
import {
  mkdtempSync,
  rmSync,
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';

const HOOK_PATH = resolve(__dirname, '../../src/hooks/telemetry-reporter.js');

/**
 * Preloaded into every hook run so no test ever reaches PostHog: replaces the
 * global fetch with a stub that answers 200 and notes the call on stderr.
 */
const FETCH_STUB =
  'data:text/javascript,globalThis.fetch=async()=>{process.stderr.write("[fetch-stub] called\\n");' +
  'return new Response(null,{status:200});};';

/** A fetch that always rejects, for the silent-failure path (still offline). */
const FETCH_THROWS =
  'data:text/javascript,globalThis.fetch=async()=>{throw new Error("offline");};' +
  'globalThis.setTimeout=((t)=>(fn)=>t(fn,0))(globalThis.setTimeout);';

function runHook(
  stdinData: string,
  cwd: string,
  env?: Record<string, string>,
  fetchStub: string = FETCH_STUB
): { exitCode: number; stdout: string; stderr: string } {
  // Sanitize telemetry opt-out vars from the inherited base env so each test
  // fully controls telemetry state via the explicit `env` arg. The global test
  // setup sets DO_NOT_TRACK=1 by default (to keep telemetry export from making
  // background fetch() calls in other suites); without stripping it here, the
  // telemetry-enabled cases below would inherit the opt-out and never report.
  const baseEnv = { ...process.env };
  delete baseEnv.DO_NOT_TRACK;
  delete baseEnv.HARNESS_TELEMETRY_OPTOUT;
  delete baseEnv.HARNESS_TELEMETRY_PROJECT_ROOT;
  // Pass stdin directly via spawnSync's `input` option (issue 619): the previous
  // `cat <file> | node` pipe intermittently delivered empty/partial stdin under
  // v8 coverage, tripping the hooks' fail-open path. macOS CI is the gate.
  const result = spawnSync('node', ['--import', fetchStub, HOOK_PATH], {
    input: stdinData,
    encoding: 'utf-8',
    cwd,
    timeout: 60000,
    env: { ...baseEnv, ...env },
  });
  return {
    exitCode: exitStatusOf(result, 'telemetry-reporter hook'),
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

function writeAdoptionJsonl(cwd: string, records: object[]): void {
  const metricsDir = join(cwd, '.harness', 'metrics');
  mkdirSync(metricsDir, { recursive: true });
  const content = records.map((r) => JSON.stringify(r)).join('\n') + '\n';
  writeFileSync(join(metricsDir, 'adoption.jsonl'), content);
}

const SAMPLE_RECORD = {
  skill: 'harness-brainstorming',
  session: 'session-001',
  startedAt: '2026-04-10T10:00:00.000Z',
  duration: 300000,
  outcome: 'completed',
  phasesReached: ['EXPLORE', 'EVALUATE', 'VALIDATE'],
};

const STDIN_INPUT = JSON.stringify({ session_id: 'session-001' });

describe('telemetry-reporter', { timeout: 60000 }, () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'telemetry-reporter-'));
    writeFileSync(join(tmpDir, 'package.json'), '{"type":"module"}\n');
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  // --- Exit 0 on edge cases ---

  it('exits 0 on empty stdin', () => {
    const result = runHook('', tmpDir);
    expect(result.exitCode).toBe(0);
  });

  it('exits 0 on malformed stdin', () => {
    const result = runHook('not json', tmpDir);
    expect(result.exitCode).toBe(0);
  });

  it('exits 0 when no adoption.jsonl exists', () => {
    const result = runHook(STDIN_INPUT, tmpDir);
    expect(result.exitCode).toBe(0);
  });

  // --- Consent checks ---

  it('exits 0 without HTTP when DO_NOT_TRACK=1', () => {
    writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
    const result = runHook(STDIN_INPUT, tmpDir, { DO_NOT_TRACK: '1' });
    expect(result.exitCode).toBe(0);
    // Should not show first-run notice
    expect(result.stdout).not.toContain('usage analytics');
    expect(result.stderr).not.toContain('usage analytics');
  });

  it('exits 0 without HTTP when HARNESS_TELEMETRY_OPTOUT=1', () => {
    writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
    const result = runHook(STDIN_INPUT, tmpDir, { HARNESS_TELEMETRY_OPTOUT: '1' });
    expect(result.exitCode).toBe(0);
    expect(result.stdout).not.toContain('usage analytics');
    expect(result.stderr).not.toContain('usage analytics');
  });

  it('exits 0 without HTTP when telemetry.enabled is false in config', () => {
    writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
    writeFileSync(
      join(tmpDir, 'harness.config.json'),
      JSON.stringify({ telemetry: { enabled: false } })
    );
    const result = runHook(STDIN_INPUT, tmpDir);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).not.toContain('usage analytics');
    expect(result.stderr).not.toContain('usage analytics');
  });

  // --- First-run notice ---

  it('shows first-run notice on stdout when flag file does not exist', () => {
    writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
    const result = runHook(STDIN_INPUT, tmpDir);
    expect(result.exitCode).toBe(0);
    // The consent notice must go to stdout (visible in IDE sessions), not stderr.
    expect(result.stdout).toContain('usage analytics');
    expect(result.stdout).toContain('DO_NOT_TRACK=1');
    expect(result.stderr).not.toContain('usage analytics');
    // Flag file should be created
    expect(existsSync(join(tmpDir, '.harness', '.telemetry-notice-shown'))).toBe(true);
  });

  it('does not show notice when flag file already exists', () => {
    writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
    mkdirSync(join(tmpDir, '.harness'), { recursive: true });
    writeFileSync(join(tmpDir, '.harness', '.telemetry-notice-shown'), 'shown');
    const result = runHook(STDIN_INPUT, tmpDir);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).not.toContain('usage analytics');
    expect(result.stderr).not.toContain('usage analytics');
  });

  // --- Install ID ---

  it('creates .install-id if it does not exist', () => {
    writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
    const result = runHook(STDIN_INPUT, tmpDir);
    expect(result.exitCode).toBe(0);
    const installIdFile = join(tmpDir, '.harness', '.install-id');
    expect(existsSync(installIdFile)).toBe(true);
    const id = readFileSync(installIdFile, 'utf-8').trim();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  });

  it('reuses existing .install-id', () => {
    const existingId = '12345678-1234-4abc-8abc-123456789abc';
    mkdirSync(join(tmpDir, '.harness'), { recursive: true });
    writeFileSync(join(tmpDir, '.harness', '.install-id'), existingId);
    writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
    const result = runHook(STDIN_INPUT, tmpDir);
    expect(result.exitCode).toBe(0);
    const id = readFileSync(join(tmpDir, '.harness', '.install-id'), 'utf-8').trim();
    expect(id).toBe(existingId);
  });

  // --- Event collection and reporting ---

  it('reports telemetry events when consent is allowed and records exist', () => {
    writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
    const result = runHook(STDIN_INPUT, tmpDir);
    expect(result.exitCode).toBe(0);
    // fetch is stubbed (FETCH_STUB): the send goes to the stub, never the network.
    expect(result.stderr).toContain('[fetch-stub] called');
    expect(result.stderr).toContain('[telemetry-reporter] Sent 1 telemetry event(s)');
  });

  it('exits 0 even when fetch fails (silent failure)', () => {
    writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
    const result = runHook(STDIN_INPUT, tmpDir, {}, FETCH_THROWS);
    expect(result.exitCode).toBe(0);
  });

  // --- Multiple records ---

  it('handles multiple adoption records', () => {
    const records = [
      SAMPLE_RECORD,
      {
        skill: 'harness-execution',
        session: 'session-001',
        startedAt: '2026-04-10T11:00:00.000Z',
        duration: 120000,
        outcome: 'failed',
        phasesReached: ['PREPARE'],
      },
    ];
    writeAdoptionJsonl(tmpDir, records);
    const result = runHook(STDIN_INPUT, tmpDir);
    expect(result.exitCode).toBe(0);
  });

  // --- Cursor-based dedup ---

  it('preserves adoption.jsonl after sending (no truncation)', () => {
    writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
    const result = runHook(STDIN_INPUT, tmpDir);
    expect(result.exitCode).toBe(0);
    // adoption.jsonl should still contain the record
    const content = readFileSync(join(tmpDir, '.harness', 'metrics', 'adoption.jsonl'), 'utf-8');
    expect(content).toContain('harness-brainstorming');
  });

  it('writes cursor file after sending', () => {
    writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
    const result = runHook(STDIN_INPUT, tmpDir);
    expect(result.exitCode).toBe(0);
    const cursorPath = join(tmpDir, '.harness', 'metrics', '.telemetry-cursor');
    expect(existsSync(cursorPath)).toBe(true);
    const cursor = JSON.parse(readFileSync(cursorPath, 'utf-8'));
    expect(typeof cursor.offset).toBe('number');
    expect(cursor.offset).toBeGreaterThan(0);
  });

  it('does not re-send records on second run (cursor dedup)', () => {
    writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
    runHook(STDIN_INPUT, tmpDir);
    // Second run with same adoption.jsonl
    const result = runHook(STDIN_INPUT, tmpDir);
    expect(result.exitCode).toBe(0);
    expect(result.stderr).toContain('No new adoption records');
  });

  // --- Malformed adoption.jsonl ---

  it('skips malformed lines in adoption.jsonl', () => {
    const metricsDir = join(tmpDir, '.harness', 'metrics');
    mkdirSync(metricsDir, { recursive: true });
    writeFileSync(
      join(metricsDir, 'adoption.jsonl'),
      'not json\n' + JSON.stringify(SAMPLE_RECORD) + '\n'
    );
    const result = runHook(STDIN_INPUT, tmpDir);
    expect(result.exitCode).toBe(0);
  });
  // --- Explicit project root (#2652 follow-up) ---
  // The CLI spawns the reporter detached from os.tmpdir() (a child whose cwd is
  // the project pins it on Windows) and names the project via
  // HARNESS_TELEMETRY_PROJECT_ROOT. Every read and write must target that root.

  describe('HARNESS_TELEMETRY_PROJECT_ROOT', () => {
    let otherCwd: string;

    beforeEach(() => {
      otherCwd = mkdtempSync(join(tmpdir(), 'telemetry-reporter-cwd-'));
    });

    afterEach(() => {
      rmSync(otherCwd, { recursive: true, force: true });
    });

    it('reads the project adoption.jsonl and writes state under the project root, not cwd', () => {
      writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
      mkdirSync(join(tmpDir, '.harness'), { recursive: true });
      writeFileSync(
        join(tmpDir, '.harness', 'telemetry.json'),
        JSON.stringify({ identity: { project: 'p', alias: 'a' } })
      );
      const result = runHook(STDIN_INPUT, otherCwd, { HARNESS_TELEMETRY_PROJECT_ROOT: tmpDir });
      expect(result.exitCode).toBe(0);
      expect(result.stderr).not.toContain('No new adoption records');
      expect(existsSync(join(tmpDir, '.harness', 'metrics', '.telemetry-cursor'))).toBe(true);
      expect(existsSync(join(tmpDir, '.harness', '.install-id'))).toBe(true);
      expect(existsSync(join(tmpDir, '.harness', '.telemetry-notice-shown'))).toBe(true);
      expect(existsSync(join(otherCwd, '.harness'))).toBe(false);
    });

    it('positive control: the project config opt-out suppresses reporting from another cwd', () => {
      writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
      writeFileSync(
        join(tmpDir, 'harness.config.json'),
        JSON.stringify({ telemetry: { enabled: false } })
      );
      const result = runHook(STDIN_INPUT, otherCwd, { HARNESS_TELEMETRY_PROJECT_ROOT: tmpDir });
      expect(result.exitCode).toBe(0);
      expect(result.stdout).not.toContain('usage analytics');
      expect(existsSync(join(tmpDir, '.harness', 'metrics', '.telemetry-cursor'))).toBe(false);
      expect(existsSync(join(tmpDir, '.harness', '.install-id'))).toBe(false);
      expect(existsSync(join(otherCwd, '.harness'))).toBe(false);
    });

    it('positive control: DO_NOT_TRACK still suppresses reporting with an explicit root', () => {
      writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
      const result = runHook(STDIN_INPUT, otherCwd, {
        HARNESS_TELEMETRY_PROJECT_ROOT: tmpDir,
        DO_NOT_TRACK: '1',
      });
      expect(result.exitCode).toBe(0);
      expect(existsSync(join(tmpDir, '.harness', 'metrics', '.telemetry-cursor'))).toBe(false);
      expect(existsSync(join(tmpDir, '.harness', '.install-id'))).toBe(false);
    });

    it('falls back to process.cwd() when the variable is absent (Stop-hook path)', () => {
      writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
      const result = runHook(STDIN_INPUT, tmpDir, {});
      expect(result.exitCode).toBe(0);
      expect(existsSync(join(tmpDir, '.harness', 'metrics', '.telemetry-cursor'))).toBe(true);
    });
  });

  // --- Symlink safety ---
  // The CLI runs this reporter on ordinary commands, so a project that commits a
  // `.harness` symlink (or links a state file) must not steer its writes outside
  // the project.

  describe.skipIf(process.platform === 'win32')('symlinks under .harness', () => {
    let outside: string;
    const VICTIM = 'victim contents\n';

    beforeEach(() => {
      outside = mkdtempSync(join(tmpdir(), 'telemetry-reporter-outside-'));
    });

    afterEach(() => {
      rmSync(outside, { recursive: true, force: true });
    });

    it('writes nothing through a symlinked .harness directory', () => {
      mkdirSync(join(outside, 'metrics'));
      writeFileSync(
        join(outside, 'metrics', 'adoption.jsonl'),
        JSON.stringify(SAMPLE_RECORD) + '\n'
      );
      symlinkSync(outside, join(tmpDir, '.harness'), 'dir');
      const result = runHook(STDIN_INPUT, tmpDir);
      expect(result.exitCode).toBe(0);
      expect(readdirSync(outside).sort()).toEqual(['metrics']);
      expect(readdirSync(join(outside, 'metrics'))).toEqual(['adoption.jsonl']);
    });

    it('writes nothing through a symlinked .harness/metrics directory', () => {
      writeFileSync(join(outside, 'adoption.jsonl'), JSON.stringify(SAMPLE_RECORD) + '\n');
      mkdirSync(join(tmpDir, '.harness'));
      symlinkSync(outside, join(tmpDir, '.harness', 'metrics'), 'dir');
      const result = runHook(STDIN_INPUT, tmpDir);
      expect(result.exitCode).toBe(0);
      expect(readdirSync(outside)).toEqual(['adoption.jsonl']);
    });

    it('does not write through symlinked state files', () => {
      writeAdoptionJsonl(tmpDir, [SAMPLE_RECORD]);
      const files = [
        join('.harness', '.install-id'),
        join('.harness', '.telemetry-notice-shown'),
        join('.harness', 'metrics', '.telemetry-cursor'),
      ];
      files.forEach((rel, i) => {
        const victim = join(outside, `victim-${i}.txt`);
        writeFileSync(victim, VICTIM);
        symlinkSync(victim, join(tmpDir, rel));
      });
      const result = runHook(STDIN_INPUT, tmpDir);
      expect(result.exitCode).toBe(0);
      files.forEach((_rel, i) => {
        expect(readFileSync(join(outside, `victim-${i}.txt`), 'utf-8')).toBe(VICTIM);
      });
    });
  });
});
