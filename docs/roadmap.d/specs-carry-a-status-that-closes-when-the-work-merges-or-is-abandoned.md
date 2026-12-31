---
slug: "specs-carry-a-status-that-closes-when-the-work-merges-or-is-abandoned"
milestone: "Planning & Process"
order: 20
---

### Specs carry a status that closes when the work merges or is abandoned

- **Status:** planned
- **Spec:** —
- **Summary:** Nothing closes a spec. Of 470 change directories in one adoption, 290 had a proposal, 90 had a proposal and no plan, 77 had plans and no proposal, only 25 had a verification or review artifact and 2 an outcome; 127 proposals had no status header and 87 still said draft or proposed months after the work shipped, so "specified but never built" could not be counted and agents re-read superseded proposals as current. Roadmap rows auto-close on merge; the specs they point at do not. Give proposals a required, validated status (`draft`, `approved`, `in-progress`, `shipped`, `superseded`, `withdrawn`) with a `superseded-by` link, flip it from the same merge-triggered path that marks the roadmap row done, have `harness validate` warn on a spec with no status, a shipped row whose spec is still draft, and a plan with no proposal, and add a report of specs by status and age. Done when merging a PR that closes a roadmap-linked issue marks its spec shipped, and validate lists specs whose status contradicts their row.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2888
