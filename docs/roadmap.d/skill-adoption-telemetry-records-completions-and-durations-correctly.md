---
slug: "skill-adoption-telemetry-records-completions-and-durations-correctly"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 40
---

### Skill adoption telemetry records completions and durations correctly

- **Status:** planned
- **Spec:** —
- **Summary:** In an eight-month adoption every one of 102 skill rows in `.harness/metrics/adoption.jsonl` was marked `abandoned`, 91 with `duration: 0` and `phasesReached: ["start"]`, and autopilot showed 2 rows against 48 session directories on disk. The adoption-tracker hook reports `completed` only when it sees a handoff or a final-phase event, which real runs (fleets, subagent-driven skills, runs spanning sessions or worktrees) rarely produce where the hook looks. Every measurement built on this file (skill value, shelf-ware retirement, effectiveness scoring) is therefore wrong. Fix the outcome and duration derivation so a skill that ran to its end is recorded as completed with a real duration, wherever it ran; add a fixture-based test per skill family; and have the reader report the share of rows with zero duration so a broken feed is visible. Done when a completed autopilot, code-review and fleet run each produce a `completed` row with non-zero duration, and a feed that is more than a set share zero-duration is flagged rather than aggregated.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2869
