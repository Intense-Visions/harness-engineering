---
'@harness-engineering/dashboard': patch
'@harness-engineering/orchestrator': patch
'@harness-engineering/cli': patch
---

Lifecycle follow-ups:

- The dashboard server now exits 0 on SIGINT/SIGTERM with a browser tab open. After the SSE drain it ends every open SSE stream and closes idle keep-alive sockets. Before, `server.close()` waited on the stream, so every shutdown with a client connected hit the 5 s force exit and exited 1.
- `harness dashboard` forwards SIGINT and SIGTERM to the dashboard server it starts. Before, a SIGTERM killed the command and left the server running, holding its port. Nothing is forwarded on Windows, where the console already delivers Ctrl+C to the server and `child.kill()` would terminate it outright.
- A recurring tick that keeps failing (the orchestrator's poll tick, the webhook delivery tick, the dashboard's SSE poll) no longer logs on every interval. It logs the 1st, 2nd, 4th, 8th, ... failure of a streak, and logs once when it recovers. The streak is reported in the orchestrator's state (`tickFailures: { poll, webhookDelivery }`) and in the dashboard's `GET /api/health-check` (`sseTickFailures`).
