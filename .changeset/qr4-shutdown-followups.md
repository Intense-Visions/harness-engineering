---
'@harness-engineering/dashboard': patch
'@harness-engineering/cli': patch
---

Shutdown follow-ups:

- The dashboard server's SIGINT/SIGTERM shutdown now stops the SSE polling loop and waits (up to 4 s) for a poll already running, while it closes the HTTP server. Before, it only closed the server, so `SSEManager.stop()`'s drain never ran in production. The 5 s force exit is unchanged.
- `harness orchestrator run` no longer brings up the TUI (or the headless wait) when Ctrl+C or SIGTERM arrived while the orchestrator was starting. Before, the TUI mounted anyway and took the next Ctrl+C as a keypress, so that Ctrl+C waited for the shutdown (up to 60 s) instead of exiting at once.
