---
'@harness-engineering/cli': patch
---

fix(cli): settings writers keep the user's hook groups

- `harness burn install` no longer drops a user's empty matcher group, or a group it does not understand, from the `SessionStart` and `Stop` hooks in `~/.claude/settings.json`, and no longer throws on a group whose `hooks` is not a list. It removes only the burn HUD's own entries and drops a group only when that emptied it. A `hooks` value that is not an object, or a `SessionStart`/`Stop` value that is not a list, is refused (exit 1, file untouched) instead of replaced.
- `harness hooks add` no longer throws on a matcher group whose `hooks` is not a list, and refuses, before copying or writing anything, a `.claude/settings.json` whose `hooks` value or target event has a shape it cannot add to.
- The session-retrospect wiring for Gemini CLI and Cursor reports a `conflict` and leaves the file untouched when `hooks`, or an event it writes to, has a shape it cannot add to, instead of replacing that value with an empty one.
