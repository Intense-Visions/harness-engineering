---
slug: "ci-check-gets-a-diff-scoped-pr-mode-verdict-first-output-and-a-memory-bound"
milestone: "v5.0 — Enforcement Hardening"
order: 51
---

### ci check gets a diff-scoped PR mode, verdict-first output and a memory bound

- **Status:** planned
- **Spec:** —
- **Summary:** `harness ci check` could not become a required check in a large adopter repository, so it stayed advisory for six months. Measured there: the step took a median of 343 seconds and 508 at the 90th percentile on push; the dependency, entropy and performance dimensions each took 400 to 500 seconds; each log ran to about 27,000 lines with the verdict cut off; the dependency pass ran out of memory at the default heap; and the findings were thousands of lines about files the PR did not touch. The adopter skipped five of nine dimensions on PRs, wrote a wrapper to print the verdict first and raised the heap to 6 GB. `harness validate` already has changed-surface scope; `packages/cli/src/commands/ci/check.ts` offers only `--skip`, `--fail-on` and `--stage`. Add `--base <ref>` / `--changed` that restricts the repo-wide dimensions (arch, deps, entropy, perf, docs) to findings introduced by or touching the diff while still reporting the whole-repo count as context; print the verdict and per-dimension counts first and write a step summary when running in CI; cap printed findings with a stated remainder; bound memory in the dependency pass; and ship a PR preset in the CI template with the full run left to push and schedule. Done when a PR run on a large fixture finishes within a stated budget, reports only diff-attributable findings as failures, and the first screen of output states the verdict.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2897
