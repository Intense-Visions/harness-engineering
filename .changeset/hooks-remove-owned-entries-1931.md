---
'@harness-engineering/cli': patch
---

fix(cli): `harness hooks remove` now removes only the hook entries harness installed and keeps the user's own `.claude/settings.json` hook entries; it no longer deletes the settings file. `harness hooks init` likewise preserves user-authored hook entries instead of replacing the whole `hooks` key (#1931).
