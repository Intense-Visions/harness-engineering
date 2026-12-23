# Plan — Stop discarding startup and tick promises in the orchestrator and dashboard

Date: 2026-12-22
Slug: `orchestrator-start-floating-promise`
Branch: `fix/orch-listen-promise-1868`
Base SHA: `2ca84aea2`
Pipeline: `harness-debugging` (investigate -> analyze -> hypothesize -> fix), dispatched by `cicd-fleet`
Refs: #1868 (sibling generator fix: #1827 / PR #1866)

---

## 1. Trigger

CI run `33905194260`, job `101128702125` (`build-and-test (windows-latest, 22)`): every test file
passed, and the job still failed on one unhandled rejection,
`Orchestrator API failed to bind 127.0.0.1:49853: listen EACCES`. Nothing owned the rejection.

## 2. Root cause

`OrchestratorServer.start()` rejects on a bind failure by design (#1249). `Orchestrator.start()`
called it as `void this.server.start()`, which threw that promise away. The CLI then called
`daemon.start()` without awaiting it, so even an awaited rejection would have been dropped there.

The same class (a promise started on a timer or in `start()` and then dropped, with no `catch`)
showed up at four more sites in the sweep:

| Site                                    | Shape                                        |
| --------------------------------------- | -------------------------------------------- |
| `orchestrator.ts` start(): initial tick | `void this.tick()` (`tick` has no `catch`)   |
| `orchestrator.ts` scheduleNextTick      | `void this.tick().finally(...)`              |
| `gateway/webhooks/delivery.ts` start()  | `setInterval(() => void this.tick())`        |
| `dashboard/src/server/sse.ts` start()   | `setInterval(() => { void this.tick(ctx) })` |

## 3. Design decision (the issue's fork)

The issue parked this as `needs-design` and listed three options. This fix takes **option 1,
fail fast**, for the server bind:

- `Orchestrator.start()` now awaits `server.start()`. A bind failure rejects `start()` with the
  server's attributable message, before any poll tick is scheduled.
- `harness orchestrator run` awaits `daemon.start()`. On failure it logs
  `Orchestrator failed to start: ...`, stops the daemon, and exits with `ExitCode.ERROR`.

Options 2 (log and degrade) and 3 (retry) were rejected. Degrading leaves a daemon running with no
API, which the dashboard cannot reach and which shows no error. A retry hides the cause that #1827
removed on purpose.

Periodic ticks are handled differently on purpose. A failed tick is **logged with its cause**, and
the next interval runs. A single bad poll should not kill a long-running loop. The tick error is
not hidden: it is logged at error level with its message and stack.

## 4. Verification

- New tests (each was red with the source fixes reverted, and green once they were restored):
  - `packages/orchestrator/tests/core/start-floating-promises.test.ts`: a real port held by a
    second listener makes `start()` reject with the bind error, leaves no unhandled rejection and
    arms no poll timer. A tracker that throws makes the tick log the error instead of leaking it.
  - `packages/orchestrator/src/gateway/webhooks/delivery-tick-rejection.test.ts`
  - `packages/dashboard/tests/server/sse-manager-tick-rejection.test.ts`
- Not changed: `packages/dashboard/src/server/serve.ts` calls `serve()`, which returns an event
  emitter, not a promise. It is not in this class. An `'error'` on it crashes the process with a
  Node stack that names `listen`, so the failure is loud and attributable.
