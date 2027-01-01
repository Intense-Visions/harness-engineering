---
slug: "hooks-self-test-and-tell-a-strengthening-edit-from-a-weakening-one"
milestone: "v5.0 — Enforcement Hardening"
order: 46
---

### Hooks self-test and tell a strengthening edit from a weakening one

- **Status:** planned
- **Spec:** —
- **Summary:** Hooks fail in two silent ways and one loud one. Silent: a hook that is installed but cannot fire (a missing hook directory in a fresh worktree, so a push runs nothing and prints nothing), and a hook that fires on the wrong tree (git passes the git directory but not the work tree, producing dozens of blocking findings that a direct run does not show). Loud: `protect-config` blocks by file basename in both directions, so in one adoption it stopped three edits that made a config stricter, including registering a new lint rule, and the no-verify block was routinely sidestepped by disabling the hook runner entirely. Add `harness hooks self-test` (also run by `harness doctor`) that proves each installed hook fires and blocks on a known-bad input and passes a known-good one, and that refuses to report healthy when the hook directory is absent. Give `protect-config` a human-approved, logged edit path and let it pass an edit that only adds rules or raises severity. Give the no-verify block a sanctioned, logged, expiring skip so bypasses are recorded instead of hidden. Done when self-test fails on a worktree with no hook directory, a rule-adding config edit passes, and every bypass appears in one log. The configuration guard also covers only the edit tools: one project's learnings log records overwriting the linter configuration with a shell heredoc as the standard way around it. Cover shell redirects and in-place edits of protected files with the same strengthening-or-weakening test.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2881
