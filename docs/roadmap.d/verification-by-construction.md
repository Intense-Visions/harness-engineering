---
slug: "verification-by-construction"
milestone: "v5.0 — Enforcement Hardening"
order: 103
---

### Verification whose cost does not scale with change rate

- **Status:** planned
- **Spec:** —
- **Summary:** Measured on a dogfood consumer, the merge gate runs a median of **21.4 minutes**. At an operator's current rate that is tolerable; at double it, the same gate implies well over a dozen gate-hours of compute per person per day. Parallelism hides the latency but not the cost, and the cost is paid per change — so test-suite execution as the primary correctness mechanism becomes the binding constraint on throughput long before authoring does. Build the complement: correctness established by construction rather than by running everything. Stronger types and exhaustiveness at boundaries, contracts and invariants on the paths that matter, property-based and specification-derived tests replacing hand-enumerated cases, and a tiered gate where the cheap conformance layer runs on every change and full execution runs once per merge train. The goal is a verification cost curve that flattens as change volume rises, instead of tracking it linearly. Adopter evidence for the by-construction half: in one eight-month adoption, single defect classes were fixed site by site for months because nothing made the wrong form unwritable. Missing tenant scoping drew about 167 fix commits, day-boundary handling 49, and a failed read shown as empty 24; authorisation and tenancy gaps were the largest named bug class (112 of 900 reports) and most were found by late security sweeps. Each was a call an author could simply omit. Extend this row with generated constructs: from the same configuration that today generates lint rules, generate the small typed primitives that remove a class (a data-access helper that does not compile without a tenant argument, a route or handler wrapper that requires a declared access gate, a clock and day-boundary type that replaces raw dates, a result type that distinguishes empty from failed), plus the lint rule that forbids the raw form outside the primitive. Detection after the fact (the route access inventory row) becomes the fallback for code that predates the primitive. Done, for this half, when a fixture project adopting a generated primitive cannot compile the omitted-argument form and the raw form is reported by lint.
- **Blockers:** Pairs with `policy-level-human-control` — the policy surface is what the conformance layer checks against
- **Plan:** —
- **Assignee:** —
- **Priority:** P2
- **External-ID:** github:Intense-Visions/harness-engineering#1535
