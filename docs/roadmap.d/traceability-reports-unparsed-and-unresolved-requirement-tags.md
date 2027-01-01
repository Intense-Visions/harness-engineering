---
slug: "traceability-reports-unparsed-and-unresolved-requirement-tags"
milestone: "v5.0 — Enforcement Hardening"
order: 58
---

### Traceability reports unparsed and unresolved requirement tags

- **Status:** planned
- **Spec:** —
- **Summary:** Bug. Requirement annotations fail silently in two ways. A malformed `@req` tag does not match the ingest pattern in `packages/graph/src/ingest/CodeIngestor.ts` and is skipped with no report, and an unresolved one is only a console warning; one adopter found 70 malformed tags that had been counted as nothing. And because traceability shares `analysis.exclude` with the other scanners, a project that excludes test files from analysis also removes them from tag scanning, so annotations on tests never link and coverage reads lower than it is. The adopter wrote its own annotation checker. Have `harness traceability` and the `check_traceability` tool report, with counts: tags found, tags parsed, tags that look like a requirement tag but did not parse (with file and line), tags that parsed but resolve to no requirement, and requirements with no tag. Give traceability its own include scope that covers test files regardless of the analysis exclude. Exit with the abstain code when zero tags were examined. Done when a fixture with one malformed and one unresolved tag reports both with locations, and a tag in an excluded test file links.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2908
