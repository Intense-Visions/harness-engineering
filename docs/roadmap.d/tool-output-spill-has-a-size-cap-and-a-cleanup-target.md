---
slug: "tool-output-spill-has-a-size-cap-and-a-cleanup-target"
milestone: "Maintenance: Lint & Deps"
order: 12
---

### Tool output spill has a size cap and a cleanup target

- **Status:** planned
- **Spec:** —
- **Summary:** Large MCP tool results are spilled to disk with a locator, but nothing bounds or removes them. In one adoption `.harness/spill/` held 434 MB in 48 files, one performance-check result alone was 408 MB and one entropy result 28 MB, and none was removed over three months. `harness cleanup-sessions` has registered targets for sessions, cache, maintenance output and others, but none for spill. This repository shows the same shape from the other side: a single roadmap `add` returns about 400,000 characters because it echoes the whole roadmap. Add a `spill` cleanup target with a short default lifetime, a per-result size cap above which a tool returns a summary plus counts instead of writing everything, a total-size budget for the directory, and compact result envelopes for write actions that today echo whole documents. Done when spill older than its lifetime is removed by `cleanup-sessions --all`, an oversized result is summarised with its true counts, and a roadmap write returns only what changed. Existing projects do not get ignore entries added after they were initialised, and one committed three spill files that way. `harness validate` should warn when the state directory's ignore file lacks a current runtime entry and offer to add it.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2887
