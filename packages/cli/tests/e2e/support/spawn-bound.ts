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
// `timeout`.
export const SPAWN_BOUND = { timeout: 60_000, killSignal: 'SIGKILL' } as const;
