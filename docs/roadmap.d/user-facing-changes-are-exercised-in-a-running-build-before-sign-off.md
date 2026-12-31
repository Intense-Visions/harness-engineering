---
slug: "user-facing-changes-are-exercised-in-a-running-build-before-sign-off"
milestone: "Full-lifecycle reach"
order: 11
---

### User-facing changes are exercised in a running build before sign-off

- **Status:** planned
- **Spec:** —
- **Summary:** Source-only review cannot see what only appears when the product runs. In one adoption human QA and sign-off found 73 bugs that no earlier stage had caught (wrong or unwired content, differences between platforms, stale screens after a change, layout and copy, a live backend refusing a request, acceptance criteria never implemented); 20 of 50 release candidates were closed and cut again; one area had seven rounds of design critique on source before a first browser render found five crashing routes; and the usage record shows the sign-off, acceptance and outcome evaluation skills were never run. The pieces exist but nothing puts them in the path. For a change that touches a user-facing surface, make the review and autopilot flow require run evidence: the build started, each changed route or screen rendered at the declared widths and text scale without a crash, and each acceptance criterion in the spec walked against the running build and marked passed, failed or not run, with "not run" blocking rather than noted. Run the same walk per environment before a promotion, and have `harness doctor` or the adoption report name lifecycle skills that have never run in a project that is shipping. Done when a fixture change that renders a crashing route fails the run step, and an unwalked acceptance criterion blocks sign-off.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2895
