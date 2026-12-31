---
slug: "review-flags-fixtures-written-alongside-the-code-they-test"
milestone: "v5.0 — Enforcement Hardening"
order: 49
---

### Review flags fixtures written alongside the code they test

- **Status:** planned
- **Spec:** —
- **Summary:** A test double that the author of the change also wrote proves only that the code agrees with its author. Across 212 bug reports in one adoption that stated why the defect went unnoticed, the most common reason (about 46, 22%) was that tests passed against a fixture, mock or local runner that differed from the live system: a payload shape guessed instead of recorded, a mock that accepted what the real service refuses, a path never run end to end before being called done. Green CI did not help: of 45 PRs later named as introducing a bug, 30 had a green head commit and 26 were approved. Neither the review nor the TDD skill asks where a fixture came from. Add fixture provenance as a first-class review item: a fixture or mock for an external contract records its source (recorded from a live response on a date, generated from a schema, or hand-written); the review pipeline flags any external-contract fixture created or reshaped in the same change as the code that consumes it and hand-written; `harness-tdd` and `test-craft` prefer recorded or schema-derived doubles; and outcome evaluation requires evidence of one run against the real dependency for a path that crosses one. Done when a change adding both a client and its hand-written response fixture draws a finding, and a recorded fixture with provenance does not.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2890
