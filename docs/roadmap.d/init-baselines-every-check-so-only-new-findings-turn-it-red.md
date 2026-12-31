---
slug: "init-baselines-every-check-so-only-new-findings-turn-it-red"
milestone: "v5.0 — Enforcement Hardening"
order: 48
---

### Init baselines every check so only new findings turn it red

- **Status:** planned
- **Spec:** —
- **Summary:** A check that is red from its first run is ignored as surely as one that cannot fail. In one adoption's usage log `check-docs` failed 30 of 30 runs, `cleanup` 26 of 26, `check-perf` 11 of 11, `check-arch` 6 of 6 and `check-security` 24 of 28; `harness validate` failed every run for five separate months; across 71 maintenance runs nothing was fixed and no PR was opened while the reported counts sat in the thousands; and a CLI upgrade that began scanning one more file type flipped `ci check` from passing to failing with no way to baseline the new findings. Make `harness init` and `harness update` record a baseline for every check that supports one, so that existing findings are a counted, shrinking debt and only a new finding fails; give every remaining check a ratchet; print "N baselined, M new" on each run; and when an upgrade widens what a check scans, offer the baseline update explicitly instead of failing. Done when a freshly initialised project with pre-existing findings passes every check, a single new finding fails the relevant one, and an upgrade that widens a scan reports the new findings as baseline candidates. Documentation coverage is the clearest case: `check-docs` was red, set to advisory or given a zero threshold in all five other projects measured (red in 60 of 65 local runs) because its default of 80 is far above any first measurement and its metric counts links from documentation, not comments in code. Baseline the threshold at the measured value and ratchet it, and print what the metric counts whenever it fails. Architecture volume has the opposite defect: gating on the repository-wide sum of module size and dependency depth made every pull request need an allowance (40 allowance changes in 211 commits, two red default-branch runs because allowances were keyed by branch), so gate those per module and fold an allowance into the baseline on merge.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2886
