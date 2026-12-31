---
slug: "offers-and-questions-that-end-a-turn-follow-the-pause-protocol"
milestone: "v5.0 — Trust & Security Model"
order: 133
---

### Offers and questions that end a turn follow the pause protocol

- **Status:** planned
- **Spec:** —
- **Summary:** The largest avoidable cost to a human operator is the conversational offer. In one adoption, 929 human turns over 42 active days were labelled by hand: 43% were avoidable, and 180 of them were bare approvals. 312 agent runs ended on an offer or a question; of 146 offers answered directly, 115 (79%) were accepted unchanged, 166 were not answered in the next message, and 118 turn endings restated an unanswered ask. The agent sat idle about 46 hours after questions. The pause protocol classifies pauses as ceremony, judgment, irreversible or gate, but only at marked points inside workflow skills, and only 23 of those 929 turns touched a skill. A standing note saying "decide, don't ask" was loaded and did not hold. Extend the protocol to every turn ending: a short rule set shipped in the generated agent instructions, plus a Stop hook that reads the final message and, when it ends on an offer to do reversible, in-scope work the agent has already recommended, returns the turn with the instruction to do it and record it. Irreversible actions, gates, product and security decisions, and facts only the human has always stop: a third of the recommended defaults on product and security questions in the same record were overridden. Raising autonomy remains the human's alone; in supervised mode the hook reports and does not continue the turn. Done when fixture endings of each class are handled as specified, an offer of an irreversible action always stops, and the hook never returns the same turn twice.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2935
