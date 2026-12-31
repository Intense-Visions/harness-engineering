---
slug: "review-ci-prints-its-findings-and-abstains-on-an-empty-diff"
milestone: "v5.0 — Enforcement Hardening"
order: 55
---

### review-ci prints its findings and abstains on an empty diff

- **Status:** planned
- **Spec:** —
- **Summary:** Two gaps in `harness review-ci` beyond the open report that a floor-only run with nothing examined returns approve. First, the command reports counts and not findings: `summarize()` in `packages/core/src/review/ci/orchestrator.ts` emits totals only, so a failing run reads "findings: 1 (blocking: 1)" with no file, line or message. An adopter wrote a 500-line script to render the findings and, before that, merged a PR with a red review check because nobody could see what it objected to; reviewers then told authors the red check was a false positive in 14 sampled PRs. Second, an empty diff and a requested tier that did not run are both reported as a clean approval. Print each blocking finding (rule, file, line, message, and how to suppress with a reason) in the log and the step summary by default; when the requested model tier did not run for any reason report `skipped: true` for that tier and exit with the abstain code unless the caller passed an explicit floor-only flag; treat an empty or unresolvable diff as an abstention; and add a policy setting under which the mechanical floor can object but cannot clear. Done when a failing run shows the finding text, a run with no credential exits with the abstain code and says which tier was skipped, and an empty diff does not approve.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2904
