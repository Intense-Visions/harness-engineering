---
slug: "compound-candidate-scan-ignores-generated-churn-and-categorises-honestly"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 43
---

### Compound candidate scan ignores generated churn and categorises honestly

- **Status:** planned
- **Spec:** —
- **Summary:** The weekly candidate scan that is meant to surface undocumented learnings produced mostly noise in a real adoption: its hotspot list was dominated by files rewritten by automation (baselines, timelines, the generated roadmap aggregate, lockfiles), and every candidate that matched no rule was filed as a logic error because `suggestCategory` falls back to `bug-track/logic-errors`. The scan has no exclusion for bot authors or generated paths. Exclude commits by bot authors and paths marked generated or matched by the project's ignore lists from hotspot and churn inputs, replace the fallback category with an explicit `uncategorised` that the report counts, and have the scan report how many inputs it examined and excluded. Done when a fixture history made mostly of bot commits to generated files yields no candidates from them, and no candidate is given a category by default.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2883
