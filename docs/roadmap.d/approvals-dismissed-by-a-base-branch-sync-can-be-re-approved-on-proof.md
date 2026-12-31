---
slug: "approvals-dismissed-by-a-base-branch-sync-can-be-re-approved-on-proof"
milestone: "Fleet Family — Batch Orchestration"
order: 152
---

### Approvals dismissed by a base-branch sync can be re-approved on proof

- **Status:** planned
- **Spec:** —
- **Summary:** Branch protection that dismisses stale approvals also dismisses them when the only new commits are merges of the base branch. In one adoption this caused 279 dismissals, rising from 39 pull requests in one month to 125 three months later; 216 were re-approved after a median of 1.3 hours and 63 never were, for about 2,861 pull-request hours of waiting, and every pull request with four or more review rounds had at least one. Reviewers wrote the proof by hand. Review attribution already recognises clean base merges. Expose it: `harness review-delta --pr <n>` compares the approved commit with the current head and reports either that every commit since is a clean merge of the base with the change itself identical (same patch identity), or exactly which files and hunks differ. `pr-fleet` posts that statement when it asks for a re-approval and prefers sync methods that do not dismiss one. It never approves on anyone's behalf. Done when a fixture branch with only clean base merges is reported as unchanged, one with a conflict resolution lists the resolved hunks, and an approved commit missing from history is reported as unprovable.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2941
