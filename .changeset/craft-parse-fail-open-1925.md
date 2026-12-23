---
'@harness-engineering/cli': patch
---

security-craft no longer fails open on a file it cannot look at (#1925). A candidate that cannot be read, or that is too malformed for the TypeScript parser to build a tree, is reported in `summary.unanalyzable` and `summary.counts.filesUnanalyzable` instead of being counted as "no security signal", and a run where every candidate is unanalyzable abstains with reason `no-analyzable-files`. The code-craft, copy-craft, naming-craft and test-craft extractors had the same swallowing parse `catch`; they now raise `CraftSourceParseError` instead of returning an empty extraction.
