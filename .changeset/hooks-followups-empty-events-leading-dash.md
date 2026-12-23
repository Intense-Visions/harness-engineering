---
'@harness-engineering/cli': patch
---

fix(cli): hooks follow-ups

- `harness hooks remove` and `harness hooks init` no longer drop a user's own empty hook event (for example `"Notification": []`) or empty matcher group from `.claude/settings.json`, and `remove` no longer rewrites the file when it held no harness entries. An event is dropped only when removing the harness entries emptied it.
- `harness roadmap install-hook --command` refuses a command that starts with `-` or `+`. The hook runs it with `sh -c`, which reads such a value as shell options, so the hook would block every shard commit.
- The hooks guide no longer says the `hooks` key is fully managed by harness.
