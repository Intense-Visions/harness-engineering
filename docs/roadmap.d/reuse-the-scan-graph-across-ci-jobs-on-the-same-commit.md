---
slug: "reuse-the-scan-graph-across-ci-jobs-on-the-same-commit"
milestone: "Intake"
order: 61
---

### Reuse the scan graph across CI jobs on the same commit

- **Status:** planned
- **Spec:** —
- **Summary:** `harness scan` rebuilds the knowledge graph from nothing every time a CI job calls it, and several jobs call it for the same commit. In this repository's own PR runs the scan step averaged 9.8 minutes and ran 28 times in a week across two advisory workflows (275 job-minutes, the largest single step after tests). Give CI a supported way to build the graph once per commit and reuse it: a documented cache recipe keyed on the tree hash plus the graph schema version, and a scan mode that verifies a restored graph against that key and skips the rebuild when it matches (and rebuilds, saying so, when it does not). A restored graph of a different schema version or a different tree must never be served as fresh. Done when a second job on the same commit restores the graph in seconds, the scan output states whether it rebuilt or reused and how many files it examined, and the shipped CI templates use the recipe.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2866
