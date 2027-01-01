---
slug: "trend-snapshots-are-written-only-when-a-value-changes"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 42
---

### Trend snapshots are written only when a value changes

- **Status:** planned
- **Spec:** —
- **Summary:** Timeline capture that appends on every run turns measurement into commit noise. In one adoption the architecture and security timelines produced about 900 snapshot commits; of 640 stored snapshots only 29 held distinct values, and the headline stability score was the same number in every one. The headless orchestrator also rewrote the security timeline unformatted in the shared checkout, which failed format checks on unrelated branches. Security timeline capture is already opt-in behind `--record`; apply one rule to every timeline writer: append a snapshot only when a tracked value differs from the last one stored (or a maximum interval has passed), write the file in the project's formatter-stable form, and never write it from a read-only or report-mode command. Report a score that has not moved across a set number of snapshots as possibly insensitive, since a metric that cannot change is not measuring anything. Done when repeated runs on an unchanged tree add no snapshot and no diff, and a constant score is flagged.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2880
