---
slug: "commands-that-read-a-remote-list-say-when-the-list-was-cut-off"
milestone: "v5.0 — Enforcement Hardening"
order: 230
---

### Commands that read a remote list say when the list was cut off

- **Status:** planned
- **Spec:** —
- **Summary:** Bug. `harness rollback` decides whether a later merge depends on the change being reverted by listing merged pull requests with a limit of 100 and treating the result as complete (`packages/cli/src/rollback/io.ts`). A busy repository merges more than that in a few days, so a dependent merge can be missed and a revert proposed as clean. The roadmap tracker adapter reads milestones the same way, one page of 100. The rule adopted elsewhere is that a list which fills its limit is an abstention. Page until the target date is passed or the list ends; where a hard cap is kept, return a truncated marker that callers must handle, and have rollback classify as not ready with that reason. Sweep the other `gh` and REST list calls for the same shape. Done when a fixture with more than 100 later merges finds the dependent one, a capped list makes rollback refuse with the reason, and milestones past the first page resolve.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2951
