---
slug: "fix-and-standalone-reviews-carry-a-provenance-stamp-and-stamp-coverage-is-reported"
milestone: "v5.0 — Enforcement Hardening"
order: 226
---

### Fix and standalone reviews carry a provenance stamp, and stamp coverage is reported

- **Status:** planned
- **Spec:** —
- **Summary:** The review provenance stamp renders only from an autopilot session, so any change made another way cannot carry one. In the toolkit's own repository, none of the 46 human pull requests merged in the ten days after the stamp shipped had one, 472 of 1,167 human pull requests are fixes that never pass through autopilot, and 6% have any platform review. The mechanism built to show that a review ran is absent from the changes most likely to need it. Let `harness review-provenance render` accept a standalone review directory and produce the same block with one `standalone` row, gated and parsed by the same code, stating plainly that it covers one review and no phases. Have `harness-code-review` and the fix-oriented skills place it in the pull-request body. Add `harness review-provenance coverage`, which reports the share of merged pull requests carrying a readable stamp over a period, by kind of change, with its denominator and with unreadable stamps counted separately. Done when a standalone receipt renders and parses back, a failed gate shows on it, and the coverage report on a fixture set counts stamped, unstamped and unreadable correctly.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2943
