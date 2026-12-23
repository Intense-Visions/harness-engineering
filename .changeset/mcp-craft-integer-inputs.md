---
'@harness-engineering/cli': patch
---

fix(mcp): craft tools refuse invalid numeric inputs

The craft MCP tools (`api_craft`, `cli_ergonomics_craft`, `code_craft`, `copy_craft`, `docs_craft`, `knowledge_craft`, `naming_craft`, `security_craft`, `spec_craft`, `test_craft`) now return a tool error when `maxFiles`, a per-file cap, `promptBudget` or `prLimit` is not an integer at or above its minimum (1, or 0 for `prLimit`), the same bound the matching CLI flag enforces. Before, `maxFiles: -1` silently dropped the last file, `1.5` was truncated, and `0` critiqued nothing, each reported as a normal critique. A number sent as a string, such as `"5"`, was coerced and used; it is now refused with the same error (the schema always said `number`). The tool schemas now declare these inputs as `integer` with a `minimum`.
