---
slug: "iteration-time-is-measured-and-the-default-verify-path-runs-only-what-the-change-can-affect"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 55
---

### Iteration time is measured and the default verify path runs only what the change can affect

- **Status:** planned
- **Spec:** —
- **Summary:** Iterations per hour is the rate every other improvement multiplies, and nothing reports it. In one adoption, pull-request checks took a median of 20 minutes and 78 at the 90th percentile, runs per pull-request commit rose from 3.1 to 9.9, and agents spent about a third of their command time waiting on remote results. In the toolkit's own sessions, 17 of 25 push attempts failed the local gate and 15 of those failures were not caused by the change (test timeouts under load that pass alone); one gate run took 24 minutes, a 12-line fix took 57 minutes and was never pushed, and stale generated pages surfaced one push at a time. The roadmap row for a deterministic pre-push gate is marked done and should be reopened on this evidence. Three changes. First, report the loop: time from edit to verdict for the local gate and for CI, at median and 90th percentile, with the share of failures not caused by the change. Second, make affected-only selection the default in the verify and pre-push paths (the test advisor already computes it), with the full run kept for the merge and with the output stating how many tests ran against how many were replayed from cache, since a cached or affected-scoped run that leaves a failing test unexecuted was a recorded cause of defects reaching the default branch. Third, make a failed gate cheap to retry: rerun a failed test alone before failing and label it a load flake, report every failing stage in one pass, and record a passed gate against the tree so a retry after a transport failure does not rerun it. `verification-by-construction` covers reducing what must be run at all, and `content-addressed-gate-memoization` covers reuse across runs. Done when the loop report exists with its denominators, a fixture change runs only its affected tests by default and says so, and a gate that passed on a tree is not rerun for the same tree.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2934
