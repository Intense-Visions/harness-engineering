---
'@harness-engineering/cli': patch
'@harness-engineering/dashboard': patch
'@harness-engineering/orchestrator': patch
---

Hygiene follow-ups from the quality rounds:

- `harness burn install` quotes the HUD binary path when it holds a space, quote or backslash, so the statusline and hooks start for a home directory like `/Users/Jane Doe`. Ordinary paths are written as before.
- code-craft lists a Python, Go, Rust or Java file whose tree-sitter outline failed in `summary.unanalyzable`, as it already did for TS/JS, instead of reading it as a file with no units.
- The background roadmap tracker sync behind `manage_roadmap` logs the writes the sync engine withheld (suppressed inbound writes, refused reopens, withheld creates) with their reasons, instead of dropping them.
- The dashboard's declared `hono` floor is raised to `^4.13.26` and the CLI's `semver` floor to `^7.8.6`, the patched versions the repository already pins through overrides, so adopters resolve them too.
- Orchestrator: test-only. The v1 route tests share one `endedSignal` helper instead of four copies; no runtime change.
