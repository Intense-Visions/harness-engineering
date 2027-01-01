---
slug: "one-configured-base-branch-honoured-by-commands-hooks-and-skills"
milestone: "v1.0 Distribution"
order: 2
---

### One configured base branch honoured by commands, hooks and skills

- **Status:** planned
- **Spec:** —
- **Summary:** Harness assumes the default branch is where work integrates. `packages/cli/src/config/schema.ts` has no base-branch setting, sixteen shipped skills name `origin/main` literally, and one command reads a base ref from an environment variable that adopters must discover. When one adopter moved to an integration branch with staged promotion to a test and a production branch, 140 of that month's 796 commits (18%) were branch-model work: re-pointing skills and scripts, 32 promotion PRs, 9 back-merges and 28 fixes for things that still compared against the wrong branch. Add one setting for the integration branch and an optional ordered promotion chain; resolve it through a single helper used by every command that takes a base (review tier and receipts, arch baselines, affected-scope checks, roadmap auto-done, the fleets' base-freshness rules, the pre-push hook) and expose it to skills as a value they read, not a literal; make promotion PRs a recognised kind so review and attribution treat them as promotions, not as features; and have `harness doctor` report any skill or workflow in the project that still names a literal default branch different from the setting. Done when a fixture project with a non-default integration branch passes review, arch and fleet base checks with only the one setting changed.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2914
