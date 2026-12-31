---
slug: "repository-wide-flake-ledger-and-an-ageing-report-for-decisions-waiting-on-a-human"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 47
---

### Repository-wide flake ledger and an ageing report for decisions waiting on a human

- **Status:** planned
- **Spec:** —
- **Summary:** Two queues that only a person can drain have no report. Flakes: in one adopter's CI history 639 runs were re-run and 495 of those ended green with no new commit; in a sample of 140, the first attempt failed in a live-integration job 36 times, the unit test job 17 times and the harness check job 15 times; re-runs rose from 43 to 290 in a month. `harness ci attribute-failure` explains one PR's failure and `cicd-fleet` works a backlog, but nothing keeps a ranked, repository-wide record of which jobs and tests pass on re-run. Decisions: of that adopter's issues, 70% of those labelled as questions and 76% of those needing a design decision were still open, with a median time to close of 45 to 49 days against 2 to 4 days for CI, docs and testing work, and a third to a half of them were eventually closed as not planned; 449 open issues were unassigned and 94 had never been touched after creation. `adr-fleet` drafts pending decisions but nothing shows how long they have waited. Add a flake ledger built from re-run data (job, step, test where available, pass-on-rerun count, first and last seen), ranked and fed to `cicd-fleet` as its queue, with a per-PR note when a failure matches a known flake. And add an ageing report for decision-shaped items (issues by label, pending decisions in state, needs-human interactions, Proposed decision records): count, median and oldest age, and what each blocks, surfaced in the session status view and the pulse report. Done when a fixture run history yields a ranked flake list, and the ageing report lists the oldest pending decision with what it blocks. Decisions deserve a record, not only an age: 64 of 900 bugs in one adoption needed a product or human decision, and those stayed open a median of 94 days against 33 for the rest. Mark such an item with its options, a recommended default, the deciding role and a date, and surface them in the fleet confirmation round. For a reversible decision with a named decider, allow the default to stand after a stated period following a direct request, recorded and notified; never for security, compliance or irreversible actions.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2923
