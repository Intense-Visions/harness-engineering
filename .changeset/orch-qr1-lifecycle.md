---
'@harness-engineering/orchestrator': patch
---

Fix lifecycle latches in the orchestrator. A `stop()` called while `start()` was still running used to leave the poll timer and the heartbeat armed. Now `start()` notices the stop, tears down whatever it had already started, arms nothing, and resolves, including when the stop closes the API server mid-bind (`OrchestratorServer.start()` used to hang there; it now rejects, and `Orchestrator.start()` treats that as the stop). An older `start()` that is still unwinding no longer tears down a newer one. The `MaintenanceScheduler` no longer dispatches queued tasks after `stop()`. A `WebhookDelivery` worker restarted after `stop()` delivers again. `InteractionQueue.push()` now writes through a temp file and rename, like `updateStatus()` already did, so a concurrent `list()` never reads a half-written file. `InteractionQueue` accepts an optional third constructor argument, `{ writeFile }`, as an I/O seam.
