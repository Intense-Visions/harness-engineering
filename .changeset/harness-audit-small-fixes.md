---
'@harness-engineering/cli': patch
'@harness-engineering/graph': patch
'@harness-engineering/orchestrator': patch
'@harness-engineering/types': patch
---

- `knowledge-pipeline --analyze-images` sends the image to the model. Before, every image failed before the model was called, and the error was not shown. Image errors now appear in the result.
- The MCP injection guard no longer marks a session as tainted because of text the agent wrote in a tool input. Tool output is still scanned.
- The `turnTimeoutMs` and `readTimeoutMs` agent settings are optional and deprecated. Nothing ever read them.
- The local orchestrator template lists a realistic cost and context window for the Claude backend. The old cost was over 700 times too high.
