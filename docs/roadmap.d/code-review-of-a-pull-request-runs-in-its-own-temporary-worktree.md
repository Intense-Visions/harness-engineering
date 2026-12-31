---
slug: "code-review-of-a-pull-request-runs-in-its-own-temporary-worktree"
milestone: "Fleet Family — Batch Orchestration"
order: 153
---

### Code review of a pull request runs in its own temporary worktree

- **Status:** planned
- **Spec:** —
- **Summary:** Standalone review assumes the working tree is the change under review. Reviewing someone else's pull request from a shared clone therefore skips the mechanical phase or reviews the wrong tree: ten reviews in one adoption said the phases were performed by hand, giving reasons such as needing a checkout or stale build output. Accept a pull-request number: fetch its head into a temporary worktree, run the readiness probe, execute the mechanical phase and the review there against the pull request's own base, write the receipt where the gate expects it, and remove the worktree afterwards whether or not the review succeeded. Never run a fork's install scripts or hooks without an explicit opt-in. Done when a fixture pull request is reviewed without changing the caller's branch or files, the receipt passes its gate, and an interrupted run leaves a worktree the next run cleans up.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2944
