---
'@harness-engineering/cli': minor
---

Corrected gates in thirteen skills. `harness-pre-commit-review` scans docs and config commits for secrets. `cicd-fleet`, `roadmap-fleet` and `security-fleet` accept a bug fix's own evidence instead of a plan folder. `cleanup-fleet` applies only fixes rated safe and parks the rest. `pr-fleet` allows landing over a red check only when it is proven unrelated and the human names it. Autopilot can no longer skip verification, and `harness-verification` no longer pauses on a pass. `harness-perf` flags fan-out above 15, matching the code. `adr-fleet`, `harness-auth`, `harness-repo-hygiene` and `harness-workflow-audit` have smaller fixes.
