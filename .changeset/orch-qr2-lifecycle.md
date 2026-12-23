---
'@harness-engineering/orchestrator': patch
---

A `start()` called while a `stop()` is still tearing down now waits for that stop to finish. Before, the stop's teardown ran over the new start: the maintenance scheduler and resolvers were torn down behind a live poll loop, and a configured API server failed with "Listen method has been called more than once". `OrchestratorServer.start()` also ignores a late `'close'` event left over from an earlier `stop()`, which made a restarted server's bind reject. A plan resolution cut off by `PlanWatcher.stop()` is retried only when its plan file next changes, the same limit that applies to plans written while the orchestrator is down. `PlanWatcher.start()` after `stop()` resolves plans again.
