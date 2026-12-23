// Shared bound for synchronous child-process spawns in the cli test suite.
//
// `spawnSync` / `execFileSync` / `execSync` block the vitest worker's event
// loop, so the package `testTimeout` cannot fire while the child runs: a spawn
// with no `timeout` can stall a test (and the pre-push gate) indefinitely
// (#2555). Spread this into every synchronous spawn's options:
//
//   execFileSync('git', args, { ...SPAWN_BOUND, cwd });
//
// `execFileSync` / `execSync` throw `ETIMEDOUT` when the bound is hit;
// `spawnSync` returns it in `result.error`. `SIGKILL` because a child that
// ignores `SIGTERM` would otherwise keep `spawnSync` blocked past the timeout.
// `spawn-bounds.test.ts` fails on any synchronous spawn in the suite without a
// `timeout`. For a setup step whose result would otherwise be ignored, use
// {@link spawnSyncOrThrow}, which turns a timeout into a failure.
import { spawnSync, type SpawnSyncOptions, type SpawnSyncReturns } from 'node:child_process';

export const SPAWN_BOUND = { timeout: 60_000, killSignal: 'SIGKILL' } as const;

type SpawnOutcome = Pick<SpawnSyncReturns<string | Buffer>, 'error' | 'signal' | 'status'>;

/** Why a `spawnSync` did not run to completion, or null when it did. */
function incomplete(res: SpawnOutcome): string | null {
  const code = (res.error as NodeJS.ErrnoException | undefined)?.code;
  if (code === 'ETIMEDOUT') return 'timed out';
  if (res.error) return `failed to run: ${res.error.message}`;
  if (res.signal) return `was killed by ${res.signal}`;
  return null;
}

/**
 * The exit status of a `spawnSync` that ran to completion. THROWS when it timed
 * out, was killed, or failed to start: `spawnSync` reports those as a null
 * status plus `error`/`signal` (or, for a timed-out child whose grandchild held
 * its pipes, as `status: 0`), and mapping them to an exit code would let a hung
 * run read as a pass or as an ordinary failure (#2555).
 */
export function exitStatusOf(res: SpawnOutcome, label: string): number {
  const why = incomplete(res);
  if (why !== null || res.status === null) {
    throw new Error(`${label} ${why ?? 'returned no exit status'}`);
  }
  return res.status;
}

/**
 * Run a command that must succeed (test setup: `git init`, `git commit`, ...),
 * bounded by {@link SPAWN_BOUND}. Throws when it times out, is killed, fails to
 * start, or exits non-zero. `spawnSync` reports all of those in its result
 * instead of throwing, so a setup step that ignores the result carries on with a
 * half-built fixture, and a timed-out child that had already exited 0 (a
 * grandchild holding its pipes) even reports `status: 0` (#2555).
 */
export function spawnSyncOrThrow(
  command: string,
  args: readonly string[],
  options: Omit<SpawnSyncOptions, 'encoding' | 'timeout' | 'killSignal'> = {}
): SpawnSyncReturns<string> {
  const res = spawnSync(command, args, { ...options, ...SPAWN_BOUND, encoding: 'utf8' });
  const why = incomplete(res) ?? (res.status === 0 ? null : `exited with status ${res.status}`);
  if (why === null) return res;
  throw new Error(
    `${command} ${args.join(' ')} ${why} (cwd: ${String(options.cwd ?? process.cwd())})\n${res.stderr ?? ''}`
  );
}

/**
 * Whether `command args` runs and exits 0: an availability probe (`git --version`,
 * `which claude`). A command that is not installed is `false`; one that times out
 * or is killed THROWS, so a hung probe fails the run instead of quietly skipping
 * the suites it gates.
 */
export function commandSucceeds(command: string, args: readonly string[]): boolean {
  const res = spawnSync(command, args, { ...SPAWN_BOUND, encoding: 'utf8', stdio: 'pipe' });
  return probeOutcome(res, `${command} ${args.join(' ')}`);
}

/**
 * The verdict of an availability probe's result. `ENOENT` is "not installed".
 * So is `EINVAL` on win32: there a tool that exists only as a `.cmd`/`.bat` shim
 * cannot be spawned without a shell (CVE-2024-27980), and a probe run at module
 * load (`ripgrepAvailable()`) must skip its tests, not fail the whole file.
 */
export function probeOutcome(
  res: SpawnOutcome,
  label: string,
  platform: NodeJS.Platform = process.platform
): boolean {
  const code = (res.error as NodeJS.ErrnoException | undefined)?.code;
  if (code === 'ENOENT' || (code === 'EINVAL' && platform === 'win32')) return false;
  const why = incomplete(res);
  if (why !== null) throw new Error(`${label} ${why}`);
  return res.status === 0;
}
