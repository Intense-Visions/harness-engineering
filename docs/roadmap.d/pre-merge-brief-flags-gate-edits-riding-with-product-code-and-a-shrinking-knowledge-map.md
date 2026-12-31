---
slug: "pre-merge-brief-flags-gate-edits-riding-with-product-code-and-a-shrinking-knowledge-map"
milestone: "v5.0 — Trust & Security Model"
order: 19
---

### Pre-merge brief flags gate edits riding with product code and a shrinking knowledge map

- **Status:** planned
- **Spec:** —
- **Summary:** Two kinds of change pass review unnoticed because they sit inside a larger diff. Gate edits: in one adoption 642 commits (8% overall, 15% in the last month) changed product code together with CI workflows, check scripts, baselines, quarantine lists or agent configuration, so the change that weakens a check ships inside the change the check was meant to judge; 314 commits exceeded 2,000 changed lines. Knowledge-map loss: a merge from a stale base silently removed nine sections (103 lines) of the project's agent instruction file, and it stayed that way for ten weeks; nothing compares the map against its previous shape. Add two sections to `harness pre-merge-brief` and matching review-floor rules. One lists every changed file that is a gate, baseline, exceptions or quarantine file, a workflow, a hook, or agent configuration, says for each whether the edit tightens or loosens (rules removed, thresholds lowered, baseline counts raised, skips added), and recommends splitting when such files change alongside product code. The other compares headings and section sizes of the agent instruction files and the knowledge map against the base and reports removed sections and large shrinkage, with a `harness validate` rule that fails on removed top-level sections unless the PR says so. Done when a fixture PR that raises a baseline count next to a product change is flagged as loosening, and one that drops a section of the instruction file is reported.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2915
