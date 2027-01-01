---
slug: "every-review-finding-ends-with-a-recorded-disposition-and-reviewer-coverage-is-counted"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 158
---

### Every review finding ends with a recorded disposition, and reviewer coverage is counted

- **Status:** planned
- **Spec:** —
- **Summary:** Two facts about review are invisible. First, what happened to a finding. Of 916 threads from an automated reviewer in one adoption, authors pushed back on 335 and the reviewer conceded 231, conceding most on the class that mattered most (authorisation, 44%); 25 dismissed threads reappeared as later bugs naming the same file, and 57 of 152 deferred findings cited no issue. Second, whether a reviewer ran at all: the third-party reviewer posted a rate-limit, skipped or draft notice instead of a review on 55% of pull requests, and nobody counted it. Record a disposition for each posted finding (fixed with the commit, refuted with evidence, deferred with an issue, conceded without evidence) from review threads and receipts, and refuse deferral without an issue. Treat a concession without evidence as open when the finding is about access control, tenancy or data exposure. Add a coverage line to the pre-merge brief listing each configured reviewer as reviewed at this head, abstained, rate-limited or absent. On a further review round, walk the previous round's findings one by one before looking for new ones, since an earlier finding not fully fixed was the commonest reason for a fourth round. Feeds the per-rule precision ledger. Done when fixture threads of each kind get the right disposition, a deferral without an issue is reported, and a rate-limited reviewer is never shown as a review.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2942
