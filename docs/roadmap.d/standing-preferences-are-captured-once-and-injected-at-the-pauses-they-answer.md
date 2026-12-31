---
slug: "standing-preferences-are-captured-once-and-injected-at-the-pauses-they-answer"
milestone: "v5.0 — Trust & Security Model"
order: 135
---

### Standing preferences are captured once and injected at the pauses they answer

- **Status:** planned
- **Spec:** —
- **Summary:** Operators restate the same preference across sessions because nothing holds it where it is used. In one adoption: ask one decision at a time was restated 7 times, clean up worktrees 8, report usage burn 7, sync with the base branch first 4, and a message format 4 times including once after a note about it was written. 21 of 96 formal questions (22%) were the same policy questions asked again across seven runs of one fleet (landing scope, how to meet a required approval, concurrency, pushing to others' branches), and a long landing policy was pasted twice. Free-text memory did not fix it. Add a typed preference ledger at user and project level: each entry has a key, a value, the pauses or question kinds it answers, who set it and when, and an optional expiry. Pauses and fleet CONFIRM steps look up matching entries before asking and say which one they used. Count restatements; after the second, offer to record the preference. An entry can narrow what an agent does without asking but can never authorise an irreversible action by itself. Done when a fixture fleet run with recorded answers asks none of the recorded questions and cites each entry used, an expired entry is asked again, and an entry that would authorise an irreversible action is refused.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2937
