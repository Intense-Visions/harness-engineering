---
'@harness-engineering/core': minor
'@harness-engineering/cli': minor
'@harness-engineering/orchestrator': patch
'@harness-engineering/signals': patch
---

Remote lists that fill their limit are no longer read as complete. `harness rollback` finds every later merge and every changed file (among up to 2,000 merged pull requests updated since the target merged), and refuses with the reason when it could not read them all; a failed lookup for an open revert pull request now fails the evaluation instead of reading as none; `harness rollback sweep` says when its lookup failed or hit its cap, and why a pull request was not proposed. Roadmap sync resolves milestones past the first 100. Tracker search, Linear reads, the OSV malware check, `harness ci attribute-failure`, `harness holiday-confidence`, `harness fleet clump-issues` and the orchestrator's open-PR check read further, fail, or say that the list was cut off. In `@harness-engineering/core`, `ResolvedTarget.changedFiles`, `ClassifyInput.changedFiles`, `ClassifyInput.laterMerges` and `RollbackIO.listLaterMerges` now use the new `BoundedList` type.
