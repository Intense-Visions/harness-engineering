---
slug: "adopter-lifecycle-review-as-a-repeatable-skill-that-files-findings-upstream"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 53
---

### Adopter lifecycle review as a repeatable skill that files findings upstream

- **Status:** planned
- **Spec:** —
- **Summary:** The toolkit learns what is wrong with it from whoever happens to file an issue. A structured review of one adopter's full history, done by hand over several rounds, produced about seventy findings that no issue had reported, and running the same measurements on six other projects reproduced the main ones (hooks failing open, skill telemetry recording nothing, checks red from the first run, gates switched off and never restored, scripts written to replace a toolkit command). That review is a procedure, not an insight, and it can be run on any project that uses the toolkit. Package it as a skill with a fixed set of readers, each over one source with stated measurements: what the project built for itself (check scripts, workflows, local skills, lint rules, instruction-file rules and when each was added); commit effort by category and what was switched off; CI run history (soft gates, red stretches, runs that never ran); the tracker (defect reports that name the toolkit, why defects went unnoticed, backlog growth); session transcripts (hook health, tool errors, toolkit tool usage, what the human had to type); and the toolkit's own artifacts in the project (telemetry, learnings, sessions, overrides). Every reader checks its candidates against the current toolkit and against open upstream issues, reports what it did not read, and separates counts from inference. The output is a local report for the project plus, with the owner's consent, anonymised upstream findings deduplicated against existing rows, limited to a stated number per run. Report the yield of new findings per run so the review stops when it stops paying. Done when the skill run on a fixture project produces the per-source report with denominators, and a second run reports its findings as already known.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2931
