---
'@harness-engineering/orchestrator': patch
'@harness-engineering/dashboard': patch
'@harness-engineering/cli': patch
---

Shutdown and teardown fixes:

- `harness orchestrator run` now waits for the orchestrator's `stop()` (up to 60 s) before it exits, on Ctrl+C or SIGTERM and after the TUI closes. Before, it exited right after starting the stop, so the webhook drain and the API server close never ran. A second Ctrl+C exits at once.
- The TUI no longer stops the orchestrator itself: `q` and Ctrl+C (Ink's) close it, and `harness orchestrator run` then stops the orchestrator once. A Ctrl+C after the TUI has closed exits at once, and `stop()` runs at most once per process on every exit path, including a failed start.
- `MaintenanceScheduler.stop()` and the dashboard's `SSEManager.stop()` now return a promise that waits (up to 10 s) for a run already in progress, as `Orchestrator.stop()` does for its tick. `Orchestrator.stop()` waits for the maintenance scheduler.
- `PlanWatcher.start()` is idempotent, and `OrchestratorServer.start()` stops the plan watcher of an earlier start. `LocalModelResolver.start()` no longer arms a second probe timer when called again during its first probe, and arms none when `stop()` lands during that probe.
- A plan file now resolves an interaction only when the interaction's issue id appears in the file name as a whole token: the plan for `CORE-42` no longer resolves `CORE-4`.
- `Orchestrator.start()` removes interaction-queue temp files that a crashed process left behind, once they are more than a minute old.
- On Linux and macOS, an EPERM or EACCES from the interaction queue's rename now fails at once. These codes are retried only on Windows, where they mean another handle has the file open. Before, a real permission error cost about 1.27 s of retries per write. EBUSY is still retried on every platform.
