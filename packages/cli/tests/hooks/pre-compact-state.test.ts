import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { spawnSync } from 'node:child_process';
import { exitStatusOf } from '../e2e/support/spawn-bound';
import { resolve, join } from 'node:path';
import { mkdtempSync, mkdirSync, rmSync, existsSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const HOOK_PATH = resolve(__dirname, '../../src/hooks/pre-compact-state.js');

function runHook(
  stdinData: string,
  cwd?: string
): { exitCode: number; stdout: string; stderr: string } {
  const dir = cwd ?? process.cwd();
  // History: a temp-file `cat <file> | node` pipe replaced spawnSync's `input`
  // option because `input` + readFileSync(0) was once thought unreliable on
  // macOS CI. That pipe was the actual culprit (issue 619): under v8 coverage it
  // intermittently delivered empty/partial stdin to the piped node process,
  // tripping the hook's fail-open path and flaking the suite. We now pass stdin
  // directly via `input`; macOS CI is the validation gate for readFileSync(0).
  const result = spawnSync('node', [HOOK_PATH], {
    input: stdinData,
    encoding: 'utf-8',
    cwd: dir,
    timeout: 60000,
  });
  return {
    exitCode: exitStatusOf(result, 'pre-compact-state hook'),
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

const INPUT = JSON.stringify({ hook_event_name: 'PreCompact' });
const TWO_DAYS_AGO = new Date(Date.now() - 48 * 60 * 60 * 1000);

describe('pre-compact-state', { timeout: 60000 }, () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = mkdtempSync(join(tmpdir(), 'pre-compact-'));
    // ESM hooks require "type": "module" to be resolvable from cwd
    writeFileSync(join(tmpDir, 'package.json'), '{"type":"module"}\n');
  });

  afterEach(() => {
    rmSync(tmpDir, { recursive: true, force: true });
  });

  function writeSession(slug: string, state: unknown, mtime?: Date): void {
    const dir = join(tmpDir, '.harness', 'sessions', slug);
    mkdirSync(dir, { recursive: true });
    const file = join(dir, 'autopilot-state.json');
    writeFileSync(file, typeof state === 'string' ? state : JSON.stringify(state));
    if (mtime) utimesSync(file, mtime, mtime);
  }

  function writeSnapshot(coreState: unknown, mtime?: Date): void {
    mkdirSync(join(tmpDir, '.harness'), { recursive: true });
    const file = join(tmpDir, '.harness', 'state.snapshot.json');
    writeFileSync(file, JSON.stringify({ schemaVersion: 2, coreState }));
    if (mtime) utimesSync(file, mtime, mtime);
  }

  it('prints nothing and creates nothing when the project has no harness state', () => {
    const { exitCode, stdout } = runHook(INPUT, tmpDir);
    expect(exitCode).toBe(0);
    expect(stdout).toBe('');
    expect(existsSync(join(tmpDir, '.harness'))).toBe(false);
  });

  it('prints the unfinished session, its phase and the file to resume from', () => {
    writeSession('my-session', {
      currentState: 'EXECUTE',
      currentPhase: 1,
      phases: [{ name: 'Types' }, { name: 'Routes' }],
    });
    const { stdout } = runHook(INPUT, tmpDir);
    expect(stdout).toContain(
      'my-session is at EXECUTE, phase 1: Routes (.harness/sessions/my-session/autopilot-state.json)'
    );
  });

  it('ignores finished, day-old and unreadable sessions', () => {
    writeSession('finished', { currentState: 'DONE' });
    writeSession('completed', { currentState: 'COMPLETE' });
    writeSession('abandoned', { currentState: 'EXECUTE' }, TWO_DAYS_AGO);
    writeSession('broken', '{not json');
    const { exitCode, stdout } = runHook(INPUT, tmpDir);
    expect(exitCode).toBe(0);
    expect(stdout).toBe('');
  });

  it('lists every unfinished session, since it cannot tell which one is compacting', () => {
    writeSession('first', { currentState: 'PLAN' });
    writeSession('second', { currentState: 'VERIFY' });
    const { stdout } = runHook(INPUT, tmpDir);
    expect(stdout).toContain('first is at PLAN');
    expect(stdout).toContain('second is at VERIFY');
  });

  it('prints position, the last five decisions and blockers from the state snapshot', () => {
    writeSnapshot({
      position: { phase: 'execute', task: 'Task 2' },
      decisions: ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'].map((decision) => ({ decision })),
      blockers: ['waiting on review'],
    });
    const { stdout } = runHook(INPUT, tmpDir);
    expect(stdout).toContain('Recorded position: phase execute, Task 2');
    expect(stdout).not.toContain('- d1\n');
    expect(stdout).toContain('- d2\n');
    expect(stdout).toContain('- d6\n');
    expect(stdout).toContain('- waiting on review');
  });

  it('ignores a snapshot from earlier work', () => {
    writeSnapshot({ position: { phase: 'execute' } }, TWO_DAYS_AGO);
    expect(runHook(INPUT, tmpDir).stdout).toBe('');
  });

  it('keeps long, multi-line entries to one bounded line', () => {
    writeSnapshot({ decisions: [{ decision: `line one\nline two ${'x'.repeat(5000)}` }] });
    const { stdout } = runHook(INPUT, tmpDir);
    expect(stdout).toContain('- line one line two');
    expect(stdout.length).toBeLessThan(600);
  });

  it('fails open on malformed JSON', () => {
    const { exitCode } = runHook('not json', tmpDir);
    expect(exitCode).toBe(0);
  });

  it('fails open on empty stdin', () => {
    const { exitCode } = runHook('', tmpDir);
    expect(exitCode).toBe(0);
  });

  it('always exits 0', () => {
    const input = JSON.stringify({ hook_type: 'PreCompact' });
    const { exitCode } = runHook(input, tmpDir);
    expect(exitCode).toBe(0);
  });
});
