---
slug: "worktree-readiness-probe-before-any-fleet-or-parallel-lane-trusts-a-red"
milestone: "Parallel Execution & State"
order: 23
---

### Worktree readiness probe before any fleet or parallel lane trusts a red

- **Status:** planned
- **Spec:** —
- **Summary:** A fresh git worktree has no installed dependencies, no environment file, no built workspace packages and often no hook directory. In one adoption this produced about two months of repeated false failures (module-resolution errors, floods of project-reference errors, a lint config that would not load) and pushes that ran no hooks and printed nothing. It is also biased toward false-clean: `bug-fleet` rightly rejects a reproducing test that fails with a module-resolution error at the pinned base, so in an uninstalled scratch worktree 24 genuinely reproduced defects would have been rejected. The orchestrator has `hooks.afterCreate` and ecosystem detection, but host-managed worktrees used by fleets and `harness-parallel-agents` do not go through it, and `docs/guides/agent-worktree-patterns.md` has no bootstrap step. Add a shared readiness probe (dependencies installed, declared env present, one known-good test green, hook directory present) that every lane runs before it trusts any failure, and a distinct `environment-blocked` verdict so an unprepared tree is never reported as a code failure or as a clean result. Done when a lane in an unprepared worktree reports `environment-blocked` with the missing piece named, and the fleet spine and worktree guide state the probe.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2873
