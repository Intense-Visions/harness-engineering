---
slug: "escaped-defects-become-replayable-cases-that-measure-review-recall"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 49
---

### Escaped defects become replayable cases that measure review recall

- **Status:** planned
- **Spec:** —
- **Summary:** Review attribution records, for each blocking finding, the earliest stage that should have caught it, and the roadmap plans to harvest agent trajectories into evals. Neither turns a defect that escaped into a case the review pipeline is re-run against, so review recall is unmeasured and a change to a reviewer brief, a tier rule or a model can lower it without anyone knowing. Add an escape case store. When a defect is traced to the change that introduced it (from attribution's `escapedFrom`, a defect report citing a change, or a fix that names what it repairs), record a case: the introducing change's base and head, the defect's location and class, and the stage that should have caught it. `harness review-recall` replays the review pipeline, at a chosen tier and configuration, over the stored cases and reports the share in which a blocking finding lands on the defect's location, by class and by stage, alongside the count of other blocking findings raised (the cost side). Run it in CI for any PR that changes reviewer briefs, tier selection, review-floor rules or the default model, and fail on a drop beyond a stated margin. Keep a held-out portion of cases. Report recall next to the per-PR measure that attribution already prints. Done when a fixture store of cases yields a recall figure by class, and a deliberately weakened reviewer brief fails the CI check.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2926
