---
slug: "orchestrator-checks-for-shipped-work-before-dispatch-and-expires-needs-human-items"
milestone: "Parallel Execution & State"
order: 24
---

### Orchestrator checks for shipped work before dispatch and expires needs-human items

- **Status:** planned
- **Spec:** —
- **Summary:** The orchestrator repeatedly dispatched work that was already done or could not be done by an agent. In one adoption about 39 operator notes existed only to record that a re-dispatch was a no-op; one human-gated item was dispatched as a fresh first attempt at least six times in ten days; 45 of 49 needs-human interactions were still pending months later, 29 of them reading "exceeded max retries while waiting for slots"; the orchestrator and an interactive session built the same feature on two branches; parallel agents each took the same next ADR number; and the headless process chose claims from the local roadmap in a stale checkout and rewrote tracked files in the operator's working tree. Before dispatch, fetch the default branch and check whether the item's linked issue is closed or its acceptance evidence already exists there; add terminal outcomes `already-shipped` and `blocked-external` that stop re-dispatch until the item changes; give needs-human interactions an expiry and a digest instead of an unbounded queue; make claims visible to interactive sessions so a second builder is refused or warned; allocate sequence numbers such as ADR ids through one lock; and have the headless orchestrator work only in its own worktrees, never the operator's checkout. Done when a shipped item is recorded as `already-shipped` once and not dispatched again, and pending interactions older than the expiry are summarised and closed.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2889
