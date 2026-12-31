---
slug: "ship-this-repository-s-own-ci-workflows-as-a-catalogue-adopters-can-install"
milestone: "v1.0 Distribution"
order: 1
---

### Ship this repository's own CI workflows as a catalogue adopters can install

- **Status:** planned
- **Spec:** —
- **Summary:** The templates ship two CI workflows. This repository runs many more for itself, and an adopter copied seven of them by hand, each with a header saying it adopts the upstream pattern: security and architecture snapshots, baseline refresh after merge (546 lines in the copy), `ci check`, required review, roadmap auto-done on merge, nightly roadmap sync (440 lines), generated-file drift, and the coverage ratchet script. Hand copies drift from the source, miss later fixes (two of the copies still carried workarounds for defects fixed upstream) and each pins the CLI separately. Add a catalogue behind `harness ci init`: a list of named workflows with a one-line purpose, the permissions and secrets each needs, and whether it writes to the repository; `harness ci init --add <name>` renders one from the same source this repository uses, with the CLI version stamped once in a shared manifest; `harness ci init --check` reports installed workflows that differ from the current template. Include the coverage ratchet and a helper for adopter-written check scripts that provides the denominator report, the abstain exit code and a planted-failure self-test, since 197 of that adopter's fix commits were about counts and denominators in its own checks. Done when each catalogue workflow renders and passes the workflow check on a fixture repository, and a drifted copy is reported.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2907
