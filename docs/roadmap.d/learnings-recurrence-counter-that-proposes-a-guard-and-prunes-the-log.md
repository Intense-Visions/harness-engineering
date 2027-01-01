---
slug: "learnings-recurrence-counter-that-proposes-a-guard-and-prunes-the-log"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 41
---

### Learnings recurrence counter that proposes a guard and prunes the log

- **Status:** planned
- **Spec:** —
- **Summary:** The learnings log is written far more than it is read. In one adoption `.harness/learnings.md` reached about 230 KB and 480 entries; the same lesson was recorded about 30 times (unprepared worktrees) and 18 times (pre-existing validate findings); and writes fell from 81 commits a month to none. `pruneLearnings` is reachable only from the manual `harness learnings prune` command, the budgeted loader reads 1,000 tokens by default, and nothing notices that an entry repeats an earlier one. Add recurrence detection at append time (content-hash plus similarity against existing entries), keep a count on the entry instead of appending a duplicate, and on the second or third recurrence emit a proposal for a mechanical guard (a check, hook, lint rule or skill edit) through the existing proposal queue, retiring the prose entry when the guard lands. Run pruning from a maintenance task. The one learnings file that stayed alive in that adoption was read by a named skill phase and written when a finding was rejected, which is the model to copy. Done when a repeated lesson increments a counter instead of growing the file, a third recurrence produces a proposal, and the log size is bounded without manual pruning.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2872
