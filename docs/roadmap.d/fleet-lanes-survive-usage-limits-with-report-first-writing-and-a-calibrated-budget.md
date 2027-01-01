---
slug: "fleet-lanes-survive-usage-limits-with-report-first-writing-and-a-calibrated-budget"
milestone: "Fleet Family — Batch Orchestration"
order: 41
---

### Fleet lanes survive usage limits with report-first writing and a calibrated budget

- **Status:** planned
- **Spec:** —
- **Summary:** Unattended runs were ended by the account usage limit, not by the fleet's own budget envelope, at least eight times in one adoption, and lanes killed mid-run lost their reports: one sweep lost all 20 first-wave agents and later 3 of 4. Where lanes had been told to write the report skeleton first and append after each item, the reports of killed lanes survived. Separately, `harness fleet budget-check` read about 1.6 times the operator's real usage meter on one run and lagged far behind it on another, so a run was stopped early with budget left and another ran into the hard limit. The fleet spine says nothing about usage limits. Make report-first writing and commit-per-wave a spine rule, persist lane briefs under `.harness/` so a run can resume after a reset, let the operator supply their real usage percentage so `budget-check` rescales its envelope, label its output as a pacing proxy, and require any stop "for budget" to say which number it is based on. Also accept an explicit spend or deadline target so a run keeps taking rounds until the target instead of winding down after one. Done when a lane killed mid-run leaves a usable partial report, a resumed run picks up from persisted briefs, and `budget-check` accepts a calibration input.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2876
