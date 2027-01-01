---
slug: "learnings-entries-are-stored-one-per-file-and-the-template-stops-recording-successes"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 45
---

### Learnings entries are stored one per file and the template stops recording successes

- **Status:** planned
- **Spec:** —
- **Summary:** Two faults in how learnings are written, separate from recurrence detection. Storage: `.harness/learnings.md` is one append-only file that every branch edits at the end, and in one adoption it was the single most conflicted file in the repository, appearing in 55 of the 295 merges that needed manual resolution; writes then stopped. The CLI installs merge drivers for the roadmap aggregate and the comprehension store but not for learnings. Content: the execution skill's template tags each entry with an outcome, and about a third of tagged entries (64 of 359 in the main log, 141 of 448 in session logs) are `success` entries saying all tasks completed, which is status, not a lesson. The `failure` tag that execution is told to read for dead ends was written zero times, and the separate failures file it mentions existed nowhere. Entries were corrected in place despite the append-only rule, because there is no way to supersede one. Store learnings as one small file per entry (or install a union merge driver for the single file), drop the success tag and the completion recap from the template, write dead ends and failed approaches to the place the reader actually looks, allow a dated supersede that links old to new, and add a conflict-frequency signal to the hotspot detector so the next such file is noticed. Done when two branches adding learnings merge without conflict, the template produces no success entries, and a failed approach recorded in one session is read at the start of the next.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2913
