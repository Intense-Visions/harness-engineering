---
slug: "shipped-code-and-skills-do-not-assume-this-repository-s-own-layout"
milestone: "v5.0 — Enforcement Hardening"
order: 231
---

### Shipped code and skills do not assume this repository's own layout

- **Status:** planned
- **Spec:** —
- **Summary:** Defaults written for this repository fail quietly elsewhere: its decision-record directory, a `src/index.ts` entry point, a workspace task runner, one token file path, a single default branch, and one language. Reporters outside the primary authors filed 44% of environment-class bugs against 30% of all bugs. Add a lint over shipped source, templates and skills that flags literal paths, package names, branch names and task-runner commands which exist in this repository and are not read from configuration, with a reasoned allow list, and run the core commands against fixture projects of other shapes (single package, other languages, documentation-heavy, no default `main`). A command that finds nothing because of a layout assumption must say what it looked for. Done when a new hard-coded repository path in a shipped skill fails the lint and each fixture shape gets a result or an explicit abstention from every core command.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2953
