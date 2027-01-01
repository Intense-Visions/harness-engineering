---
slug: "away-mode-ask-everything-up-front-keep-working-and-queue-the-rest"
milestone: "Fleet Family — Batch Orchestration"
order: 151
---

### Away mode: ask everything up front, keep working, and queue the rest

- **Status:** planned
- **Spec:** —
- **Summary:** Leaving an agent to work unattended does not work today. After nine messages of the form "I'm away, keep going" in one adoption, the agent stopped within 48 minutes in six, and there were 13 stalls of four hours or more on a single pending question. Median run length between human inputs was under a minute in six of eight weeks. Add an away mode started by the human with a return time and a scope. Before the human leaves, the session looks ahead over the queued work, collects every question it can foresee into one batch with a recommended default for each, and lists the actions it will not take without them. While away, a blocked item is parked with its question and the next independent item starts; reversible judgment calls take the default and are logged; irreversible actions and gates are queued, never taken. When the queue runs dry it pulls the next ready item within the declared scope and budget. On return the human gets one screen: what finished, decisions taken with their defaults, questions waiting in order of what they unblock, and what was not attempted. Away mode does not raise autonomy; it only changes what happens after a stop. Done when a fixture queue with one blocked and two independent items finishes the two, parks the first with its question, takes no irreversible action, and produces the return report.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2938
