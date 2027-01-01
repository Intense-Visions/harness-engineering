---
slug: "agents-file-and-close-issues-against-the-repository-s-own-forms-and-evidence"
milestone: "Planning & Process"
order: 24
---

### Agents file and close issues against the repository's own forms and evidence

- **Status:** planned
- **Spec:** —
- **Summary:** Agents file issues faster than they are closed and in a shape that makes them hard to close. In one adopter's 2,373 issues: 1,513 had no acceptance criteria, done-when or checklist text (70 to 88% a month until the adopter built its own filing skill and hook, then 7%); only 66 of 569 used the repository's issue forms before that; issues without criteria were reopened six times as often (3.6% against 0.6%); the open count grew by about 155 a month at peak; 18 exact-title groups and 35 near-identical pairs were filed, one pair by a double-fired tool call. Closing has its own faults: autopilot's PR step mandates a closing keyword unconditionally, and nine reopen events were partial fixes that closed the whole issue; 12 of 43 reopens after a non-PR close name an automated sweep or sync as the closer; 14 closed issues were later reported as still broken. No harness skill reads the repository's issue templates. Add a shared filing step used by the fleets, adjacent-finding filing and the roadmap tool: render against the repository's issue forms, require the form's required fields and at least one checkable acceptance criterion, search open issues for a duplicate before creating, and make creation idempotent on a content key. For closing: use a non-closing reference when any acceptance criterion of the issue remains unmet and say which; require an evidence comment on every automated close; and report issues reopened or contradicted after an agent closed them. Done when a filing against a fixture form with a missing required field is refused, a second identical filing creates nothing, and a partial fix does not close its issue.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2910
