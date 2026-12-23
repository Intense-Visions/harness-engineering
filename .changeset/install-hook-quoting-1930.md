---
'@harness-engineering/cli': patch
---

fix(cli): `harness roadmap install-hook` now embeds the `--command` value in the pre-commit hook exactly once, as a single-quoted literal run via `sh -c`, so the value can no longer be re-evaluated as shell text by the hook's failure message. Multi-line commands, control characters and the managed-block markers are refused with exit 1 instead of being written into a durable hook (#1930).
