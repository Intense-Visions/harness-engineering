---
slug: "fix-step-sweeps-every-instance-and-sibling-of-a-defect-class"
milestone: "Planning & Process"
order: 18
---

### Fix step sweeps every instance and sibling of a defect class

- **Status:** planned
- **Spec:** —
- **Summary:** Fixes land at the cited site and miss its twins. In one adoption six consecutive review rounds each found one more site of the same bug in one module, until a close-out audited all 94 call sites at once; "fixed on one surface but not its sibling" (the other platform, a copied file, readers versus writers) was the stated reason about 28 of 212 bugs went unnoticed and accounted for 60 of 900 bug issues; and bug classes recurred for months (tenant scoping about 167 fixes, day-boundary handling 49, a failed read shown as empty 24). `harness-code-review` and `harness-debugging` have no step that enumerates other instances. Add a sweep to the fix step of debugging, code-review remediation and `bug-fleet`: before a finding is closed, search for the same expression, pattern or contract elsewhere (including declared sibling surfaces), then fix or file each one and list them in the result. When a review round finds another instance of a class already fixed in the session, the next action is a full enumeration, not another single fix. Done when a fix result carries an "other instances" list with a disposition for each, and a fixture with three copies of a defect is fully found from one cited site.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2877
