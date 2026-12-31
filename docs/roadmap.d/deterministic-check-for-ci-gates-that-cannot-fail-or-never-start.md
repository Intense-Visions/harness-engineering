---
slug: "deterministic-check-for-ci-gates-that-cannot-fail-or-never-start"
milestone: "v5.0 — Enforcement Hardening"
order: 57
---

### Deterministic check for CI gates that cannot fail or never start

- **Status:** planned
- **Spec:** —
- **Summary:** The same defect was rediscovered in five separate months of one adoption: a CI gate that is wired so it cannot produce a red. One audit found eight across 4,992 job rows, including a test job on the default branch that replayed 23 cached tasks and executed zero tests, a test glob that matched no files and exited zero, a linter run with its auto-fix flag in CI, a build script that was an `echo`, and a ratchet that passed on zero inputs. The adopter wrote 24 scripts to guard its own wiring (does the gate dispatch, does it reach files, does it fail closed, do the required-check names match real jobs) and two sirens for PRs that received no runs at all, after two PRs sat 19 hours with nothing running. Fifteen bug reports trace to a workflow that never started and eleven to a cache serving a green for work that did not run; 226 fix commits describe a check that passed without checking. `harness-workflow-audit` is an on-demand judgment skill and checks none of these mechanically; the planned gate-cavitation row is broader and unbuilt. Add `harness check-workflows` with deterministic rules: `continue-on-error` or `|| true` on a gating step, job-level conditions or path filters that skip the real step while reporting success, test commands whose glob matches nothing, fix-mode linters, cache-restored test tasks with no execution, ratchets with no input, required-check names that match no job, and expected workflows that produced no run for a recent commit. Add the same rules to `check-harness-strength`. Done when each pattern in a fixture workflow set is reported and a clean set passes. Re-scoped by the toolkit's own history: fixes to checks that pass without checking do not converge when made one at a time (33 such issues in one month, still 7 and 8 in the two months after; the abstention exit code is used in 13 of 149 command files). So also make the property structural: one result type for every check, MCP tool and collector that requires the count examined and distinguishes pass, fail and abstained, with a test that no command returns a pass on an empty input. Add the workflow hazards recorded since: a frozen pull-request base commit used as the diff base; consumers of a path filter that skip when the filter job itself fails; a branch filter that leaves stacked pull requests with no checks; a missing ready-for-review trigger; a failed diff hidden by a pipe; renames hiding a moved file; a review-triggered run creating a second check of the same name; automation pull requests that start no checks; step-level continue-on-error shown as green; and cached test results replayed as a run.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2906
