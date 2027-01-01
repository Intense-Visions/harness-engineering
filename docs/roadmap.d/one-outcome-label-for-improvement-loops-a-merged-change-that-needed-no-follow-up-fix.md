---
slug: "one-outcome-label-for-improvement-loops-a-merged-change-that-needed-no-follow-up-fix"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 52
---

### One outcome label for improvement loops: a merged change that needed no follow-up fix

- **Status:** planned
- **Spec:** —
- **Summary:** Routing, gate backtests, review recall, rule precision and skill tuning each need something to optimise, and today each would pick its own proxy: gate pass rate, findings raised, tokens spent, PRs merged. Proxies chosen one at a time get gamed one at a time; a gate that never fails has a perfect pass rate, and one adoption recorded 95 of 95 phase verifications passing while roughly 15% of its merged changes were followed by a fix to the same files within 48 hours. Define one outcome label and compute it in one place. A merged change is clean when, inside a window (default 14 days), no later change repairs it: no fix that cites it, no fix sharing most of its files, no revert, no defect report naming it, no reopened issue it closed. Join the label to cost per merged PR, which already exists, and to human effort for the session that produced it (typed messages, decisions, typed approvals), and publish three numbers per period and per skill, model tier and fleet: clean-merge rate, tokens per clean merge and human interventions per clean merge. State the denominators and the share of changes still inside the window. Require every improvement loop to name this as its primary measure or say why not, to name the counter-measure it must not worsen (findings raised per change, time to merge, suppressions added), and to report on a held-out portion it never tunes against. Done when the label is computed for a fixture history with a known set of repaired changes, the three numbers print with denominators, and a loop definition without a counter-measure fails validation.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2929
