---
'@harness-engineering/cli': minor
---

The `protect-config` hook now also blocks agent edits to `harness.config.json` and `.claude/settings.json`. To allow one, a person adds an entry to `.harness/config-overrides.json`. The `harness-codebase-cleanup` skill now requires a clean working tree before fixing and commits each verified batch, so undoing a failed batch cannot remove earlier fixes or your own changes.
