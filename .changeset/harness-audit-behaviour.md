---
'@harness-engineering/cli': minor
'@harness-engineering/intelligence': minor
'@harness-engineering/orchestrator': minor
'@harness-engineering/types': minor
---

- The orchestrator's `claude` backend accepts `model` and `effort`. Without them the CLI still uses its own defaults.
- The `pre-compact-state` hook prints current harness state, which Claude Code adds to its compaction instructions. It no longer writes `.harness/state/pre-compact-summary.json`, which nothing read.
- Analysis calls made through the `claude` CLI no longer load the project's settings, hooks, MCP servers or tools.
