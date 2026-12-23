---
'@harness-engineering/cli': patch
---

fix(cli): hooks follow-ups

- `harness hooks remove` and `harness hooks init` no longer drop a user's own empty matcher group, or a user's own empty hook event on an event harness does not write to (for example `"Notification": []`), from `.claude/settings.json`, and `remove` no longer rewrites the file when it held no harness entries. An event is dropped only when removing the harness entries emptied it, so an empty event on an event harness writes to (such as `Stop`) is still dropped by an `init` then `remove` round trip.
- `harness roadmap install-hook --command` refuses a command that starts with `-` or `+`. The hook runs it with `sh -c`, which reads such a value as shell options, so the hook would block every shard commit.
- The hooks guide no longer says the `hooks` key is fully managed by harness.
