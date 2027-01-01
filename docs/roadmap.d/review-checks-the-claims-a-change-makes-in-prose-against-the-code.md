---
slug: "review-checks-the-claims-a-change-makes-in-prose-against-the-code"
milestone: "v5.0 — Enforcement Hardening"
order: 50
---

### Review checks the claims a change makes in prose against the code

- **Status:** planned
- **Spec:** —
- **Summary:** The largest named class of finding in a 316-PR review sample was prose that asserts something the code does not do: a comment citing a test that does not exist, an ADR describing a guard that is not there, a PR description claiming coverage the diff lacks. It accounted for 42 of 473 blocking review items and the largest share of three independent reviewers' threads, and it is the class an agent author produces most readily, because the prose and the code are written by the same pass. These claims are mostly checkable without judgment. Add a claim-verification step to the review pipeline's mechanical phase: extract checkable claims from changed comments, docs, ADRs and the PR description ("test X covers this", "guarded at file:line", "validated by function Y", "no callers remain", "flag defaults to off"), resolve each against the tree at the reviewed head, and report each as verified, false or unresolvable, with false claims blocking. Feed the unresolvable ones to the reviewers as questions. Done when a fixture change whose comment cites a non-existent test and whose description claims a guard at a line that has none yields two false-claim findings, and true claims yield none.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2891
