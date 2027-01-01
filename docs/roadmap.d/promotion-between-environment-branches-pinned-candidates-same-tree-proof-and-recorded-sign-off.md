---
slug: "promotion-between-environment-branches-pinned-candidates-same-tree-proof-and-recorded-sign-off"
milestone: "Planning & Process"
order: 142
---

### Promotion between environment branches: pinned candidates, same-tree proof and recorded sign-off

- **Status:** planned
- **Spec:** —
- **Summary:** The toolkit covers publishing a package and checking that a deploy gate exists, but not the common shape of promoting a commit through environment branches. One adoption cut 50 candidates in 16 days and 20 were closed and recut; the stated causes were the head moving minutes after sign-off, the target gaining commits the candidate lacked, a required check red with its fix only on the source branch, and known blockers discovered after testing began. `uat-signoff` could not help because it fixes both its basis (the proposal) and its record (`signoff.md`), so both local sign-off skills replaced them. Provide the reusable shape: a candidate pinned to one commit; a readiness report before a human starts (can it merge, are required checks green judged by job, are known blockers open); a same-tree check that the merge result equals the approved head outside declared bookkeeping paths; stale detection when either branch moves; approval bound to the head by a named list of approvers, with the checker read from the base branch; an automatic back-merge; and a release record whose change list is rebuilt from history. Give `uat-signoff` a configurable basis and record target, and have it confirm the signer is the authenticated account and that the head has not moved. Done when a fixture candidate whose source moves is reported stale, a merge result that differs from the approved tree fails, and a sign-off against a checklist issue is recorded without `signoff.md`.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2946
