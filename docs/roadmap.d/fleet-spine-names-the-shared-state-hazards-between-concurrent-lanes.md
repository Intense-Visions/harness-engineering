---
slug: "fleet-spine-names-the-shared-state-hazards-between-concurrent-lanes"
milestone: "Fleet Family — Batch Orchestration"
order: 40
---

### Fleet spine names the shared-state hazards between concurrent lanes

- **Status:** planned
- **Spec:** —
- **Summary:** Concurrent fleet lanes share more mutable state than the worktree isolation suggests, and each collision is silent. Observed in real runs: `FETCH_HEAD` is one file per repository, so a concurrent lane's fetch made a 25-file PR diff read as empty, which looks identical to "already merged"; lanes share one scratch directory, so a generic temp filename let one lane's PR body overwrite another's and the PR nearly shipped describing unrelated work; a worktree sweep that removes "clean and fully pushed" trees deleted a just-created lane's tree and a running combined check; a host-managed worktree left unchanged is reclaimed and the resumed lane then runs git in the operator's own checkout; and long runs reached 74 worktrees and 153 GB. `docs/reference/fleet-family.md` does not mention fetch refs, scratch filenames or disk. State these in the spine as rules every member inherits: fetch into a lane-private ref or read diffs through the host API, never `FETCH_HEAD`; lane-unique temp filenames; sweeps run only between rounds and exclude live and resumable lanes by explicit id; a lane whose worktree disappears stops and reports; and a teardown step that reports disk reclaimed. Add a verification step that a PR body matches its own item. Done when the spine and each member state the rules and a two-lane fixture test proves the private-ref and temp-name rules hold.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2875
