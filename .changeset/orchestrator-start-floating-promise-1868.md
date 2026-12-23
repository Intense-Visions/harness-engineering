---
'@harness-engineering/orchestrator': patch
'@harness-engineering/dashboard': patch
'@harness-engineering/cli': patch
---

Fix #1868: a bind failure on the orchestrator API port now rejects `Orchestrator.start()` with an attributable error, and `harness orchestrator run` exits with that error. Before, the rejection was discarded and surfaced as an unhandled rejection that nothing owned. The orchestrator poll tick, the webhook delivery tick and the dashboard SSE tick now log a failed tick with its cause instead of leaking an unhandled rejection.
