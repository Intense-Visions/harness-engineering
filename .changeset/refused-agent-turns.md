---
'@harness-engineering/types': patch
'@harness-engineering/orchestrator': patch
---

The Anthropic API backend sends the whole conversation on every turn, so later turns no longer lose the task. A refused request ends the session instead of being resent, and a reply cut off at the output limit is no longer reported as finished. `TurnResult` gains an optional `retryable` field.
