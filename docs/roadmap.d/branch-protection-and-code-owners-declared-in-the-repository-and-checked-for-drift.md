---
slug: "branch-protection-and-code-owners-declared-in-the-repository-and-checked-for-drift"
milestone: "v5.0 — Enforcement Hardening"
order: 47
---

### Branch protection and code owners declared in the repository and checked for drift

- **Status:** planned
- **Spec:** —
- **Summary:** The checks a project runs and the checks it requires drift apart, and nothing in the repository shows it. In one adoption only 2 of about 37 pull-request checks were required for most of the project, more than half of merged PRs had no approving review, 64 of 100 consecutive merges were unreviewed at one point, and a fleet round read approvers from a stale local owners file and framed a non-required red check as blocking eleven PRs. The `ci-required-review` template renders one ruleset, but there is no declared source for the whole protection policy and no comparison with what the host actually enforces. Let `harness.config.json` declare the intended policy (required checks, required reviews, who may bypass, owners for the gate and policy files themselves), add `harness check-protection` to diff it against the live host settings, exit with the abstain code when the settings cannot be read, and have `pr-fleet` read live protection instead of local files. Flag any check that runs on every PR, has never been required and has no exceptions-ledger entry. Done when a removed required check or an unowned gate file is reported as drift, and the command abstains rather than passes without host access.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2882
