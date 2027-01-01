---
slug: "every-configuration-key-and-command-flag-has-a-reader"
milestone: "v5.0 — Enforcement Hardening"
order: 228
---

### Every configuration key and command flag has a reader

- **Status:** planned
- **Spec:** —
- **Summary:** Twenty-two issues in the toolkit's history have the same cause: a configuration key or flag is accepted, validated and documented, and nothing reads it. Five were negated flags whose parsed name differs from the one the command checks. The user sets it, sees no error, and gets the default. Add a test that enumerates every key in the configuration schemas and every declared command option and requires each to have a reader in source, with an explicit list of accepted exceptions carrying a reason; cover negated flags by asserting the parsed value changes. At run time, warn on unknown configuration keys with the closest known name instead of dropping them, and have any command that rewrites a file refuse when the input holds keys it does not know: a stale build silently removed 116 lines from a generated file this way. Done when adding an unread key or flag fails the test, a misspelt key produces a warning that names the right one, and a rewrite of a file with an unknown key stops without writing.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2949
