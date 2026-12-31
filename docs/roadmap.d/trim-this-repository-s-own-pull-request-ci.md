---
slug: "trim-this-repository-s-own-pull-request-ci"
milestone: "Intake"
order: 63
---

### Trim this repository's own pull-request CI

- **Status:** planned
- **Spec:** —
- **Summary:** Over one week of this repository's PR runs (260 runs, 20 commits) pull-request workflows used about 1,285 job-minutes, roughly 64 per pushed commit, and several parts repeat work that the change did not need. `ci.yml` has no change detection, so a docs-only PR runs the full suite on three operating systems, and the `changeset-release/main` branch alone triggered 8 full CI runs in the week. `pnpm format:check` checks the whole repository on every PR commit (2.5 minutes). The test step averages 7 to 11 minutes per operating system (448 job-minutes, 35%) and the Turbo cache hit rate behind it has not been measured; only `ci.yml` restores that cache. macOS jobs waited 9.6 minutes on average for a runner, which makes them the wall-clock long pole. Scope: add a detect-changes job that short-circuits the matrix when nothing testable changed while still reporting every required check; run the format check on changed files on PRs and the whole repository on main; measure and record the Turbo cache hit rate and fix what keeps it low. Open decision, not to be taken without the maintainer: whether macOS and Windows run on every push or only after Ubuntu passes, given that ADR 0075 makes the full three-OS matrix authoritative in CI. Done when job-minutes and median wall time per PR commit are reported before and after and no required check is ever left unreported.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2868
