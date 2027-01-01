---
slug: "soft-gates-record-their-true-verdict-and-expire"
milestone: "v5.0 — Enforcement Hardening"
order: 52
---

### Soft gates record their true verdict and expire

- **Status:** planned
- **Spec:** —
- **Summary:** The shipped CI templates introduce a check as advisory with `continue-on-error`, which turns a failing job into a green run and leaves no record of the real result. In one adoption `harness ci check` failed at the job level on every sampled default-branch push for four months (33 of 33) while about 1,230 runs showed green, and the cause never changed: an architecture regression against a frozen baseline. The required-review job had the same shape, with a failed gate step inside 6 of 40 sampled green runs. The check was introduced as "non-blocking during bake-in" and was still advisory 185 days later. Replace the pattern with a soft-gate mode the CLI owns: the command always exits zero in soft mode but publishes its true verdict as a separate check run or commit status and in the step summary, keeps a count of consecutive red verdicts on the default branch, carries a declared end date after which soft mode refuses to run without renewal, and feeds the exceptions ledger. Update both templates to use it and remove job-level `continue-on-error`. Done when a soft-gated failing check shows a red advisory status alongside a green run, the streak is visible, and an expired soft gate fails with a message naming the renewal step.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2898
