---
slug: "default-deny-inventory-where-every-route-declares-its-access-gate"
milestone: "v5.0 — Trust & Security Model"
order: 17
---

### Default-deny inventory where every route declares its access gate

- **Status:** planned
- **Spec:** —
- **Summary:** Missing authorisation is an absence, and diff review is poor at seeing absences. In one adoption authorisation, tenancy and caller-gate gaps were the largest named bug class (112 of 900 bug reports); 45 of them were found by dedicated security sweeps or a penetration test and very few by PR review, and the same class had already produced about 167 fix commits over the project. A new route or handler that simply omits its check looks complete in a diff. Make the omission mechanical: a generated lint rule or check that enumerates every externally reachable entry (HTTP routes, server actions, webhook and job handlers, using the same framework presets as entry-point detection) and requires each to declare its gate (public, authenticated, role, tenant-scoped, signed caller) in a form the check can read, failing on any entry with no declaration and reporting the inventory with counts. Feed the inventory to the security reviewer so exploit-style review starts from the list of public and newly added entries. Done when a fixture route added without a declaration fails the check, the report prints entries by gate type, and the count of undeclared entries is a ratcheted baseline for existing projects.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2892
