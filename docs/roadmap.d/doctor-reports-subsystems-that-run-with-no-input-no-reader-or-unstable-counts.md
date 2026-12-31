---
slug: "doctor-reports-subsystems-that-run-with-no-input-no-reader-or-unstable-counts"
milestone: "v5.0 — Telemetry & Effectiveness"
order: 46
---

### Doctor reports subsystems that run with no input, no reader or unstable counts

- **Status:** planned
- **Spec:** —
- **Summary:** Several harness subsystems in one adoption ran for months producing output that meant nothing, and every one of them looked healthy. The pulse report queried zero sources each time. Persona specialization profiles had been empty since the first month. Five stored analyses had null scores. Release readiness applied package-publishing checks to a private application. A knowledge-gap report read 0 of 8,158. The skill advisor wrote 83 recommendation files with 732 recommendations of which none scored 0.7 or above (median 0.48) and one generic skill appeared in 66 of 83; use of the files fell to one directory in a month. Finding counts were not stable either: one maintenance signal read 1, 31,937, 1, 1 and 7,159 on consecutive runs, and a dirty working tree inflated one scanner about 27-fold. Add a `harness doctor` section that, for each subsystem that writes artifacts, reports whether it had any input on its recent runs, whether anything has read its output, and whether its headline number is constant or swings by more than an order of magnitude; mark a subsystem dormant instead of healthy when it has no input. Make scanners count over tracked files only by default and print the file denominator. Make the skill advisor write nothing when no recommendation clears a real threshold, and down-weight a skill it recommends almost everywhere. Make release readiness select its checks from the project type. Done when a fixture project with an unconfigured pulse and an empty profile store reports both as dormant, and a scan of a tree with untracked build output matches a scan of a clean one.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2918
