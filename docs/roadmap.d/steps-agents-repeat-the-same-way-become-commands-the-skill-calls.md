---
slug: "steps-agents-repeat-the-same-way-become-commands-the-skill-calls"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 54
---

### Steps agents repeat the same way become commands the skill calls

- **Status:** planned
- **Spec:** —
- **Summary:** Agents re-derive routine procedure on every run. In one adoption's 740 subagent transcripts, 438 ran a dependency install and 310 copied an environment file, each reasoning its way to the same commands; 89% of verification commands were piped through a truncating filter that hid the exit status; and about a third of command time was spent polling for a remote result. Each of these is a fixed procedure paid for in tokens, time and variance every time, and each failure of one (a wrong flag, a missed step) looks like a new problem to the agent that hits it. Skills today describe such steps in prose. Add a mechanical pass over session transcripts that finds command sequences repeated across many sessions with little variation, ranks them by frequency times tokens spent reaching them, and proposes each as a script or CLI subcommand that the owning skill calls in one step, through the existing skill-proposal queue so a reviewer approves it. Ship the obvious ones directly: worktree preparation (the readiness probe row), run-and-report-exit-status, and wait-for-remote-result (the run and wait row) are the first three instances and should be cited as such. Measure the effect per compiled step as tokens and wall time per invocation before and after. Done when the pass run on a fixture transcript set proposes the repeated sequence with its count and cost, and a compiled step reports its before and after figures.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2932
