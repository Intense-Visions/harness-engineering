---
slug: "pre-merge-brief-and-automation-comments-stay-silent-when-they-have-nothing-to-say"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 159
---

### Pre-merge brief and automation comments stay silent when they have nothing to say

- **Status:** planned
- **Spec:** —
- **Summary:** Automation wrote about 15,000 of 17,237 pull-request comments in one adoption, and most carried no information: of 3,283 comments from a coverage bot, 286 were actionable. The toolkit's pre-merge brief was posted on three pull requests, each time with every section reading "unavailable / not configured", and was never used again. Omit a section whose input is not configured, collapse the omitted ones into one line naming what to configure, and post nothing when no section has content. Edit one comment in place. Add a comment census to the workflow audit: comments per pull request by author, the share that differ from the previous one, and the share that got a reply or a change. Done when a brief with one configured section shows that section and one line for the rest, a brief with none posts nothing and exits saying so, and the census ranks fixture commenters by noise.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2945
