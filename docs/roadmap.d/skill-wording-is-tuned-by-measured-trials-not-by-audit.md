---
slug: "skill-wording-is-tuned-by-measured-trials-not-by-audit"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 51
---

### Skill wording is tuned by measured trials, not by audit

- **Status:** planned
- **Spec:** —
- **Summary:** Skill text is the largest lever harness has over agent behaviour and it is changed by reading and judgment. The golden-fixture regression evaluator exists and a behaviour eval harness is planned, but there is no loop that proposes a wording change, measures it and keeps it only if it wins. Observed behaviour gives concrete targets: in one adoption's transcripts the code-review skill's calibration and dedup phases were never referenced in 20 invocations and its fan-out was absent in 17; a generated stub instruction was followed once in about 50 invocations; and 89% of verification commands discarded their exit status despite skills saying otherwise. Build the loop on the planned eval harness. For a skill, assemble a task set from recorded sessions and harvested cases with a held-out split. A trial changes one thing in the skill text, runs the task set several times on both versions, and compares a small fixed scorecard: whether each required phase and gate command actually ran, whether the result passed its gate, tokens used, tool errors, and human interventions needed. Use the existing sequential test from the stats package to stop a trial early, and the bandit to choose which candidate to try next. A change is accepted only if the primary measure improves on the held-out split and no guarded measure worsens; accepted and rejected trials are both recorded with their numbers, and accepted ones flow through the skill proposal queue for human approval. Done when a trial on a fixture skill reports a decision with its scorecard and sample count, and a change that improves the tuning split but not the held-out split is rejected.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2928
