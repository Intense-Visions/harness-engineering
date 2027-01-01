---
slug: "requests-to-other-people-are-tracked-so-the-operator-stops-relaying"
milestone: "Planning & Process"
order: 141
---

### Requests to other people are tracked so the operator stops relaying

- **Status:** planned
- **Spec:** —
- **Summary:** In an agent-first project the operator becomes the message bus. In one adoption 75 of 929 human turns relayed something between the agent and another person, 41 acknowledged a step done elsewhere (28 of them observable through an API), and 34 asked the agent to draft a message; about 75 agent turns ended waiting on a named third party. One relayed fact was wrong and was acted on after a compliance record had been changed. Add an outbound request record: the role asked, the question, the evidence that would answer it, a due date, the work it blocks, and where it was posted (an issue or pull-request comment the agent can read back). Session status lists waiting-on by role with age, a probe checks for the reply or the observable effect before the operator is asked, and a relayed fact is recorded with its source and marked unverified until the evidence is seen. Posting is an outward action and keeps its pause. Done when a fixture request answered in an issue comment unblocks its item without operator input, an overdue one appears in session status, and a relayed fact without evidence is shown as unverified.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2939
