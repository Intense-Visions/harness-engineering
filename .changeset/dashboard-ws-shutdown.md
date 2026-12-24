---
'@harness-engineering/dashboard': patch
---

The dashboard server now exits 0 promptly on SIGINT or SIGTERM with a browser tab open while the orchestrator is running. Every page holds a `/ws` socket through the orchestrator proxy, and `server.close()` waited for it, so shutdown hung for 5 s and exited 1. Shutdown now ends every connection the proxy holds open: upgraded `/ws` sockets (both ends, and an upgrade still in its handshake) and proxied responses still streaming.
