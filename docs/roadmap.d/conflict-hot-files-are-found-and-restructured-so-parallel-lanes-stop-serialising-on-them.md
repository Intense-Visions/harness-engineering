---
slug: "conflict-hot-files-are-found-and-restructured-so-parallel-lanes-stop-serialising-on-them"
milestone: "Parallel Execution & State"
order: 27
---

### Conflict hot files are found and restructured so parallel lanes stop serialising on them

- **Status:** planned
- **Spec:** —
- **Summary:** Parallel lanes are limited less by how many agents can run than by a handful of files every change edits. In one adoption, 295 merge resolutions were done by hand and a small set of files accounted for most of them: an append-only learnings log (55 of 295), the generated roadmap aggregate, two locale catalogues, architecture baselines, root barrel exports and a per-file debt map. The toolkit's own history shows the same shape: 453 of 1,734 merged pull requests were automated baseline refreshes, a quarter of all commits touch its state directory, and generated comprehension summaries were the only conflicts in two observed merges. Every one of these is an artifact of how a file is stored, not a real disagreement between changes. Add a report that ranks files by conflict and co-edit frequency from merge history, classifies each by cause (append-only log, generated aggregate, sorted registry, counter, barrel), and names the standard remedy for the class: one file per entry, a union or regenerate-on-merge driver that is actually installed in each clone and in CI, generation outside the tracked tree, or storage outside the default branch. Apply the remedies to the artifacts the toolkit itself writes (baselines, trend ledgers, comprehension units, the roadmap aggregate), since those conflict in every adopter. `concurrent-change-coordination-at-scale` handles semantic collisions between lanes; this row removes the textual ones that need no coordination at all. Done when the report on a fixture history names the top files with their class and remedy, and two lanes that both write each toolkit-owned artifact merge without a manual resolution.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2933
