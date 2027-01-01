---
slug: "workflow-skills-run-their-own-gates-so-they-hold-up-inside-subagents"
milestone: "v5.0 — Catalog Rationalization"
order: 9
---

### Workflow skills run their own gates so they hold up inside subagents

- **Status:** planned
- **Spec:** —
- **Summary:** In 773 session transcripts from one adoption's last two months (78,196 tool calls), agents made 24 harness MCP calls, none of them from a subagent; `harness review-tier` and `harness check-review-receipt` were never run; and of 20 invocations of the code-review skill, calibration and dedup were never referenced, reviewer fan-out was absent in 17, and the 13 that ran inside subagents dispatched no reviewers at all, so the review receipt gate was never exercised. The causes are mechanical. Harness MCP tools sit behind deferred tool search and subagents rarely load them. A subagent cannot dispatch reviewers, and the skill has no path written for that case beyond a note. The generated slash-command stub (`packages/cli/src/slash-commands/normalize.ts`) tells the agent to call `run_skill` first even though the skill text is already attached, and one such call returned a 63,000-character error. `search_skills` returned nothing for three of six sentence-shaped queries. Changes: give every gate a one-line CLI form and have skills state that form, not the MCP tool, as the default; have code-review run the tier and receipt commands as numbered steps with their output pasted into the result; write an explicit single-reviewer path for sessions that cannot dispatch; drop the `run_skill` step from the stub when SKILL.md is attached; and make `search_skills` rank by any-term match. Done when a subagent-run review on a fixture produces a gated `light` receipt, and a sentence query returns ranked results.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2901
