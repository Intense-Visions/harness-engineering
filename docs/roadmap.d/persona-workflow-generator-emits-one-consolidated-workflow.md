---
slug: "persona-workflow-generator-emits-one-consolidated-workflow"
milestone: "Intake"
order: 60
---

### Persona workflow generator emits one consolidated workflow

- **Status:** planned
- **Spec:** —
- **Summary:** The persona-workflow generator emits one GitHub Actions workflow per persona, and each one checks out, installs, builds and runs its commands on its own. On a pull request several fire for the same commit and repeat the same work: over one week of this repository's own PR runs (260 runs, 20 commits) two advisory persona workflows each ran `harness scan` for about 10 minutes per commit (275 of 1,285 job-minutes, 21%), and `pnpm build` ran in every one of about 12 jobs (110 job-minutes, 9%). Change the generator to emit one consolidated workflow in which a single job installs and builds once, runs each shared command (scan, validate, check-docs) once, and reports each persona's verdict as its own step or summary line, so an advisory finding for one persona stays visible and attributable. Keep per-persona triggers (paths, schedule) expressible. Done when a PR commit builds once and scans once across all personas, the generated workflows stay fresh under `generate:persona-workflows:check`, and job-minutes per PR commit are reported before and after.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2865
