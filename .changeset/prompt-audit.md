---
'@harness-engineering/cli': minor
'@harness-engineering/graph': patch
'@harness-engineering/intelligence': minor
'@harness-engineering/orchestrator': minor
---

Correct outdated and conflicting instructions in 134 skills and the agent prompts, and replace a retired default model.

- The Anthropic API routes default to Claude Sonnet 5.6; the previous default model has been retired.
- The Anthropic analysis provider uses structured outputs, because current models reject a forced tool call.
- Skills no longer name retired state files, deprecated commands, or flags the CLI rejects.
