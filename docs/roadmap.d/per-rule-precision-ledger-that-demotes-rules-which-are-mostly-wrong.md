---
slug: "per-rule-precision-ledger-that-demotes-rules-which-are-mostly-wrong"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 50
---

### Per-rule precision ledger that demotes rules which are mostly wrong

- **Status:** planned
- **Spec:** —
- **Summary:** Every finding a human or a later review dismisses, and every one that is fixed, is a label on the rule that produced it, and none of those labels is kept. The result in one adoption: a drift scan reporting 9,870 findings of which about 34 were real, a dead-code detector measured 98.7% wrong, a mutation audit that classified 65 sampled scanner findings as 1 real and 55 false, a secret rule reported three times in four months for the same false positive, and an external reviewer whose threads were rejected as false, intended or unreachable about a third of the time. In each case the noise was discovered by a person, late, and the response was to switch the whole check off. Keep a precision ledger per rule and per reviewer: count findings raised, fixed, dismissed with a reason, suppressed inline, and left untouched, from review receipts and their dismissal records, from inline suppressions that cite the rule, from baseline additions, and from an explicit `harness finding label` command. Report precision with its sample size on every run and in `harness doctor`. Below a configured floor with enough samples, demote the rule to advisory automatically, say so in the output, and open a proposal with the dismissed examples as a false-positive corpus the rule must pass before it can block again. Never promote automatically. Done when a fixture rule with mostly dismissed findings is demoted with its examples attached, and a rule with too few samples is reported as unmeasured. Source the labels from review-thread dispositions as well as receipts: automated reviewers were least reliable where they rated severity highest (47% pushback on major correctness findings against none on vacuous-test findings), so precision must be reported per class, not only per rule.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2927
