---
slug: "plans-are-checked-against-the-repository-and-their-assumptions-are-closed"
milestone: "Planning & Process"
order: 22
---

### Plans are checked against the repository and their assumptions are closed

- **Status:** planned
- **Spec:** —
- **Summary:** Plans state things about the repository that are not true, and the executor finds out one failure at a time. In one adoption's session learnings, 61 entries across 16 of 18 sessions record a plan with a wrong path, package name, API or filename, and 64 more record a task tripping one of the project's own lint rules that the planner never saw (one documentation rule alone, 24 entries across 11 sessions). The same plans carry 844 `[ASSUMPTION]`, 508 `[DEFERRABLE]` and 24 `[BLOCKING]` markers against 74 resolved and 12 falsified: planning writes the markers and nothing reads them back, while false assumptions about a backend appear in 115 change directories and only 9% of proposals were ever amended. `harness-planning` does not mention lint, and soundness review checks existence by prose instruction. Add a mechanical grounding pass run by planning and soundness review: every path, package name, import specifier, script name and exported symbol a plan cites resolves in the tree at the planning commit or is marked as created by a named task; the project's active lint rules and their options are loaded into planner context; commands are emitted in a shell-neutral form that stops on the first failure. Then make verification resolve or falsify each assumption marker for the phase and write falsified ones back to the spec as an amendment. Done when a fixture plan citing a non-existent file fails grounding with the line named, and a phase cannot verify with an open blocking assumption.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2902
