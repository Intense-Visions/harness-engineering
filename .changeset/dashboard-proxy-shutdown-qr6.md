---
'@harness-engineering/dashboard': patch
---

Dashboard shutdown no longer turns a proxied request that is still waiting for the orchestrator's answer into a 502. The orchestrator may already have acted on it (a dispatch), so the request is left to finish and the real answer is passed on; its socket is then closed so it cannot hold the server open. Only event streams (chat, analysis, `/api/v1/events`) are cut short. The proxy also stops forwarding the orchestrator's `Connection` and `Keep-Alive` headers, which describe its own connection, not the client's.
