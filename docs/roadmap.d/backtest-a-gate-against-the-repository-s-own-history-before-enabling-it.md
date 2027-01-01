---
slug: "backtest-a-gate-against-the-repository-s-own-history-before-enabling-it"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 48
---

### Backtest a gate against the repository's own history before enabling it

- **Status:** planned
- **Spec:** —
- **Summary:** A new check, reviewer prompt or lint rule is enabled on opinion and disabled on annoyance, because nothing measures what it would have done. A project's own history already holds the labels: merged changes later named as introducing a defect, changes that were followed by a fix to the same files, review findings that were fixed and review findings that were rejected, and the large majority of changes that were fine. In one adoption 45 bug reports named the PR that introduced them, 30 of those PRs had been green and 26 approved; a scanner turned on without measurement reported 1,614 findings and was switched off; another was later measured at one real finding in 65. Add `harness backtest`: given a candidate gate (a check command, a lint rule, a review-floor rule or a reviewer configuration) and a labelled set of historical changes, run the candidate against each change at its own commit and report how many known-bad changes it would have caught, how many known-good changes it would have flagged, the runtime, and the examples behind each number. Build the labelled set from history with stated rules (defect reports that cite a change, fix-follows-change within a window on shared files, reverted changes, dismissed and fixed review findings) and keep a held-out portion that is reported separately and never used for tuning. Make a backtest result the evidence attached to a proposal that adds or tightens a gate, and ship a public labelled set built from this repository's history so the command has a corpus on day one. Done when a candidate rule backtested on a fixture history reports catch and false-flag counts with examples, and a held-out split is reported apart from the tuning split.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2925
