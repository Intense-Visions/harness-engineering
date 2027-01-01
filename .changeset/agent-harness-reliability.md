---
'@harness-engineering/core': patch
'@harness-engineering/cli': patch
'@harness-engineering/intelligence': patch
'@harness-engineering/orchestrator': patch
---

Make agent runs report failures and lost output accurately.

- Agent sessions that hit the turn cap or fail are retried or handed to a human instead of being recorded as complete.
- Only a rejected rate-limit event counts as a limit, and its reset time is used to wait.
- MCP results that are cut say how much was kept, and the full text is saved.
- An MCP tool that throws is no longer run a second time.
- The format hooks check the edited file and return problems to the agent. The strict gate now blocks on real Prettier problems.
- Chat reports a crashed CLI and no longer repeats the answer. Timed-out judge calls say so.
