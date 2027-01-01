---
slug: "test-fleet-finds-and-proves-gaps-by-mutation-not-only-coverage"
milestone: "Fleet Family — Batch Orchestration"
order: 154
---

### Test fleet finds and proves gaps by mutation, not only coverage

- **Status:** planned
- **Spec:** —
- **Summary:** `test-fleet` ranks under-covered areas and verifies by a coverage increase. One adoption had 95 to 100% coverage in every package, so that queue was empty, yet targeted mutation rounds found 30 surviving mutants, several real defects and three security questions. The same record shows why judgment alone is not enough: of 65 sampled "this test cannot fail" findings, 1 was real and 55 were false. Add a mutation queue: for recently changed, high-risk files, generate a bounded set of mutants, run only the tests that reach them, and rank survivors. The unit of proof becomes "this new test kills the named mutant, and it ran". Use the same mechanism to confirm a `test-craft` finding that a test cannot fail before it is reported with high confidence. Add a rubric for tests that match production source text instead of running it, which were 12 of 186 sampled files and the audit's single real vacuous test. Bound the run by time and mutant count and report how many were not tried. Done when a fixture with full coverage and one assertion-free path yields a survivor, a new test is accepted only if it kills it, and an unconfirmed finding is labelled so.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2954
