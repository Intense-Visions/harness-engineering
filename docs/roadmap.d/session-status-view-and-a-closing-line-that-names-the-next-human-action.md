---
slug: "session-status-view-and-a-closing-line-that-names-the-next-human-action"
milestone: "Fleet Family — Batch Orchestration"
order: 43
---

### Session status view and a closing line that names the next human action

- **Status:** planned
- **Spec:** —
- **Summary:** In eight weeks of recorded long-running sessions the operator's most frequent typed messages were not corrections but scheduling: "what's next?" about 48 times, a status request about 39 times, a nudge to keep going with budget left about 37 times, and a typed confirmation of an out-of-band step (a secret set, a token added, a console setting changed) about 37 times. The agent ended turns with a summary and no single next action, had no view of what was in flight, and could only learn that a human step was finished by being told. Add three things shared by autopilot and the fleet family. A closing contract: every turn that stops ends with one line saying what the human must do next, if anything, and what continues without them. A session status command and tool that lists lanes, open PRs, pending decisions and what is blocked on the human, with a short resume brief on re-entry after a gap. And a human-step primitive: the agent posts a checklist item with a probe it can run itself (does the secret resolve, does the setting read back) and polls the probe instead of waiting for a chat message. Done when a stopped fleet turn names exactly one next human action or says none is needed, status lists blocked-on-human items, and a human step completes on its probe with no typed confirmation.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2894
