---
slug: "roadmap-reconcile-survives-a-slug-collision-and-accepts-the-standard-token-variables"
milestone: "Planning & Process"
order: 23
---

### Roadmap reconcile survives a slug collision and accepts the standard token variables

- **Status:** planned
- **Spec:** —
- **Summary:** Bug. Two faults kept an adopter's nightly roadmap job red for five months (145 failures in 145 runs). `packages/core/src/roadmap/store/apply-diff.ts` throws on a duplicate slug, so one colliding row (usually a copy added to the Intake lane by an inbound sync) aborts the entire reconcile and no other row is updated. And `roadmap reconcile` reads only `GITHUB_TOKEN`, so a job that provides the token under the other common variable name fails before doing anything; the job was added and never succeeded once. The adopter wrote a slug-collision check, a 780-line drift report and four tracker-label scripts around this. Skip a colliding row, report it with both sources and continue; add a `harness validate` rule that fails on duplicate slugs and on two rows carrying one external id so the collision is caught at commit time; accept both token variable names in every roadmap command and say which one was used; and make reconcile's exit distinguish "converged", "converged with skipped rows" and "could not run". Done when a fixture roadmap with one duplicate slug reconciles every other row and names the duplicate, and reconcile runs with either token variable.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2909
