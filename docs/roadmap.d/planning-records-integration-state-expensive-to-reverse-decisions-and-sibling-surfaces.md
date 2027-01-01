---
slug: "planning-records-integration-state-expensive-to-reverse-decisions-and-sibling-surfaces"
milestone: "Planning & Process"
order: 19
---

### Planning records integration state, expensive-to-reverse decisions and sibling surfaces

- **Status:** planned
- **Spec:** —
- **Summary:** Four planning omissions cost one eight-month project more time than any missing gate. First, features were built against mocked backends and called done; when the mocks were removed four months in, the fix-to-feature commit ratio went from under 1 to above 4 and stayed there, and "tests passed against a fixture that differs from the live system" was the most common stated reason a bug escaped (about 46 of 212). Second, decisions that are cheap on day one and expensive later (identity and tenancy model, time and day-boundary handling, money and idempotency, the authorisation default, the branching and environment model, a threat model) were settled late, and each became a recurring bug class. Third, work was planned for one surface while a sibling (another platform, a copied module) was left to drift. Fourth, work was built that nothing consumed: about 167,000 lines were written and later deleted, 80,000 of them in a service that never deployed, and 20 of 50 release candidates were cut and then recut. No planning step asked what would use the work or when it would ship. Add four things to brainstorming and planning: an integration-state field per spec and task (`mocked`, `recorded`, `live`), where `mocked` carries an expiry and blocks a done status past it; a short expensive-to-reverse checklist the spec must answer or explicitly defer with an owner; a declared sibling-surface list that every later plan and review reads; and a consumer field per spec naming what calls or deploys the work and the release it ships in, with unconsumed work past a stated age reported alongside the never-deployed code the hotspot ledger row finds. Done when a spec cannot reach approved with an unanswered checklist item or an empty consumer field, a mocked integration past expiry fails the phase gate, and plans list the sibling surfaces they touch or skip. Indicative evidence from the same project: integration was the last phase in 12 of 16 plans read and five of those reworked earlier phases, and every one of six fix chains traced to the spec was a runtime condition no criterion exercised (a cold CI runner, a real device, a second account). Order the first phase to prove the riskiest integration end to end, and require one success criterion that names the consumer and one that names the real runtime it was observed in.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2884
