---
slug: "suppression-census-tracks-everything-switched-off-and-when-its-blocker-closed"
milestone: "v5.0 — Enforcement Hardening"
order: 59
---

### Suppression census tracks everything switched off and when its blocker closed

- **Status:** planned
- **Spec:** —
- **Summary:** Gates get turned off and rarely come back, and most of it is never recorded anywhere a ledger could read. Over eight months in one adoption `continue-on-error: true` grew from 2 occurrences to 72 across 69 workflows, inline lint suppressions from 403 to 916, and skipped or fixme-marked tests from 11 to 105; no commit subject in 8,014 contains "re-enable". Of the gate-disables traced by hand, three were undone and five were still off at the end, two of them citing upstream defects that had since been fixed. An audit of skipped tests found 41 switched off through six different mechanisms, and about 21 of 37 parked tests cited a blocker that had already merged. The exceptions ledger covers recorded exceptions with a date; this is the census of unrecorded ones and the second expiry condition. Add a signal that counts, per run and over time: soft-gated workflow steps, `--skip` flags and disabled dimensions in CI commands, inline lint and type suppressions, skipped, todo and quarantined tests by mechanism, and lint rules set to off. Report the trend and the net change per PR in the pre-merge brief. For every suppression that cites an issue or PR, check whether that reference has closed and list it as ready to remove. Done when a fixture PR adding a suppression shows a positive net change, and a skip whose cited issue is closed is listed.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2912
