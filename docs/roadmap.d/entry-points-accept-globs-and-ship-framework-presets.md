---
slug: "entry-points-accept-globs-and-ship-framework-presets"
milestone: "v5.0 — Enforcement Hardening"
order: 45
---

### Entry points accept globs and ship framework presets

- **Status:** planned
- **Spec:** —
- **Summary:** Entry points in `harness.config.json` are literal paths and are never globbed, so a framework that routes by file convention has to list every route by hand. One adoption hand-listed about 230 route files and kept adding more; each route that was missed made everything reachable only from it look dead, and correcting the list took the dead-code count from 3,171 to 902. A detector that is wrong that often stops being read. Let entry points be glob patterns, and ship presets for the common file-routed frameworks (route, page, layout and handler files; test and story files; config files loaded by name) that `harness init` selects from the detected stack. Report how many files each pattern matched, and warn on a pattern that matches none. Done when a file-routed fixture project reports no route file as dead with a preset and no hand-listed paths, and the entry-point resolution prints its match counts.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2878
