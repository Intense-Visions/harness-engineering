---
slug: "small-adopter-reported-defects-in-arch-metrics-ratchets-generated-commands-and-three-checks"
milestone: "Maintenance: Lint & Deps"
order: 13
---

### Small adopter-reported defects in arch metrics, ratchets, generated commands and three checks

- **Status:** planned
- **Spec:** —
- **Summary:** Seven small defects reported by an adopter and still present, grouped because each is a contained fix. (1) Architecture volume metrics (module size, file count, complexity totals) compare a branch against a snapshot of the default branch, so every branch that adds code fails and the baseline goes stale within minutes of a merge; offer a per-PR delta budget instead, and compare against the merge base. (2) Ratchets compare a branch to a recorded floor but never the default branch to the floor, so a merge that lowers the real number goes unnoticed until someone else's PR fails; check the default branch on push. (3) `harness generate-slash-commands` has no `--check` mode, and its output differs between CLI versions, so a local upgrade made every branch's pre-push fail on a generated-file diff; add `--check` and stamp the generating version. (4) `harness check-docs` coverage counts only literal links, so documents reached through an index or generated navigation read as uncovered. (5) The session-retrospect hook picks the session by modification time and shares one `unknown` id across sessions that lack one, so parallel sessions overwrite each other's record. (6) The responsive probe checks horizontal overflow only and misses content clipped vertically. (7) An update banner is appended inside MCP tool results, where it is parsed as tool output. Done when each has a fixture that fails before the fix and passes after.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2924
