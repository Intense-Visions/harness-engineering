---
slug: "cost-and-session-state-are-recorded-on-the-default-hook-profile-and-from-worktrees"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 44
---

### Cost and session state are recorded on the default hook profile and from worktrees

- **Status:** planned
- **Spec:** —
- **Summary:** Two gaps left an eight-month adoption with almost no record of what its agent work cost or did. The `cost-tracker` hook is installed only on the `strict` profile, so on the default profile `.harness/metrics/costs.jsonl` never existed and cost per session, skill or merged change could not be answered. And once work moved to git worktrees, session directories, autopilot state and review artifacts were written inside the worktree's own gitignored `.harness/` and removed with it: the newest session record was five months older than the last session. The graph directory already resolves to the main worktree; sessions, state events and metrics do not. Move `cost-tracker` to the standard profile, resolve session, state and metrics directories to the main worktree the way the review-attribution log already does (with the same refusals for symlinks and bare repositories), and have `harness doctor` report when the newest session record is much older than the newest commit. Done when a session run entirely in a linked worktree leaves its state, receipts and cost rows in the main worktree after the linked one is removed.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2885
