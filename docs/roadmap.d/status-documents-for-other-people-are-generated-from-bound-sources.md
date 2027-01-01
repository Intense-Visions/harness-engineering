---
slug: "status-documents-for-other-people-are-generated-from-bound-sources"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 157
---

### Status documents for other people are generated from bound sources

- **Status:** planned
- **Spec:** —
- **Summary:** Reports written for stakeholders go stale the day they are written and are refreshed by hand. In one adoption 34 human turns asked for an artifact for someone else, 17 of them to refresh one, 8 to mark items done by hand, and one asked for a report that already existed. The pulse report and pre-merge brief serve the team, not outside readers. Add a report manifest: each section or row names its source (a tracker query, a check result, a file, a release record), its owner and its audience, and `harness report render` rebuilds the document from the sources with an as-of time. Rows without a source are allowed but flagged as hand-maintained with their age. A schedule can re-render; publishing outside the repository stays a human action. Never include a source whose audience is narrower than the document's. Done when a fixture report re-renders with a changed tracker item reflected, an unsourced row past its age is flagged, and a source marked internal is refused in an external report.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2940
