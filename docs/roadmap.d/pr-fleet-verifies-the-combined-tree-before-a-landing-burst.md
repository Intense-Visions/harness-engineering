---
slug: "pr-fleet-verifies-the-combined-tree-before-a-landing-burst"
milestone: "Fleet Family — Batch Orchestration"
order: 42
---

### pr-fleet verifies the combined tree before a landing burst

- **Status:** planned
- **Spec:** —
- **Summary:** Each PR being green against its own base says nothing about the set landed together. In one adoption a PR that was green on every check against an old base merged 90 minutes later and broke the default branch; a burst of merges cancelled 9 of 10 default-branch CI runs, so nothing verified the result; and where 13 heads were merged into one throwaway tree and verified before landing, the check took about ten minutes and caught the collisions. `pr-fleet` enforces base freshness and a SHA-pinned merge per PR but has no check of the land set as a whole, and the planned speculative merge queue depends on several other rows. Add the cheap version now: before landing more than one PR, merge the authorised set into a scratch tree at the current base, run the project's verify there, drop and report any PR whose removal makes it green, and after the burst confirm one completed default-branch run on the final commit. Also re-read mergeability after each land instead of trusting a value read before the previous merge. Done when a two-PR fixture that is green apart and red together is caught before either lands, and the report names the final verified commit.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2879
