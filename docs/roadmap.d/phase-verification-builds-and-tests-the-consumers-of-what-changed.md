---
slug: "phase-verification-builds-and-tests-the-consumers-of-what-changed"
milestone: "v5.0 — Enforcement Hardening"
order: 43
---

### Phase verification builds and tests the consumers of what changed

- **Status:** planned
- **Spec:** —
- **Summary:** Across 48 recorded autopilot sessions in one adoption, phase verification never failed (95 of 95 passed), integration never failed (69 of 69) and `check-phase-gate` passed 64 of 64 at a median of one millisecond, while a real application build at final review caught a package-boundary break that five phase gates had passed. A gate that has never produced a negative is not evidence. Make the phase-level verify step run the build, typecheck and tests of every package that depends on a changed package (not only the changed one), make `check-phase-gate` report what it examined and abstain when that is nothing, and record per session how often each gate has failed so a gate that never fails is surfaced. Done when a seeded break in a dependent package fails phase verification, the phase gate prints its denominator, and a session report shows pass and fail counts per gate.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2870
