---
slug: "hotspot-detector-names-hand-maintained-ledgers-and-code-that-never-deploys"
milestone: "v3.0 Graph Intelligence"
order: 6
---

### Hotspot detector names hand-maintained ledgers and code that never deploys

- **Status:** planned
- **Spec:** —
- **Summary:** Two structural wastes show up plainly in commit history and the hotspot detector names neither. Hand-maintained ledgers: the two files with the most fix commits in one adoption were a hand-edited override list and the test that pinned its entries (230 of 285 and 175 of 227 touching commits were fixes); an inventory file had 73, and seven of the top forty were flow documents. Each is a sidecar that must change whenever some source file changes, so every feature PR touches it and every miss is a follow-up fix. Never-deployed code: one service received about 80,000 added lines over eight months and was deleted as never deployed; a 30,000-line migration to another runtime was reversed forty days later; 71 directories and about 167,000 lines were removed in all. Reachability from entry points said this code was live. Add two classes to the hotspot detector and its skill. A mandatory co-change sidecar: a data or test file whose commits are mostly fixes and which changes with a large share of commits to some source set, with a recommendation to generate it from the source or shard it per owner. And deploy reachability: a package or directory with sustained churn that no deploy target, build output or published artifact includes for a configurable number of weeks, reported as unshipped investment with its line count. Done when a fixture history with a pinned ledger file and an undeployed package reports both with the supporting counts.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2916
