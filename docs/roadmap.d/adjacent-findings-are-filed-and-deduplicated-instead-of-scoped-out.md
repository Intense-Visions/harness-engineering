---
slug: "adjacent-findings-are-filed-and-deduplicated-instead-of-scoped-out"
milestone: "Planning & Process"
order: 21
---

### Adjacent findings are filed and deduplicated instead of scoped out

- **Status:** planned
- **Spec:** —
- **Summary:** Reviews and build work surface real defects outside the change in front of them, and those defects are then dropped. In one adoption 127 of 900 bug reports (14%) were filed from the review of a different PR and 80 more (9%) while building something else, and those are only the ones a person remembered to file; at least one follow-up promised in a review was never created. The review pipeline has no output for a finding that is real but out of scope, so reviewers either block the PR on it or mention it in prose. Add a typed `adjacent` finding to the findings schema (location, evidence, why it is out of scope), exclude it from the blocking count, and at the end of a review, autopilot phase or fleet lane offer to file each one to the tracker, deduplicated against open issues by location and fingerprint. Record in the receipt how many adjacent findings were filed, matched to an existing issue or declined, and add a check that a follow-up promised in a PR description or review resolves to an open issue. Done when a review that finds a pre-existing defect emits an adjacent finding, filing it twice produces one issue, and the receipt carries the three counts.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2893
