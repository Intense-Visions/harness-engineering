---
'@harness-engineering/cli': patch
'@harness-engineering/core': patch
'@harness-engineering/dashboard': patch
'@harness-engineering/eslint-plugin': patch
'@harness-engineering/graph': patch
'@harness-engineering/linter-gen': patch
'@harness-engineering/orchestrator': patch
---

Raise dependency floors past 15 active advisories (#2203): `minimatch` ^11.0.8, `glob` ^14.0.6, `react-router` ^7.18.5, `ws` ^8.23.0, plus a root `cross-spawn@7` override (>=7.1.1). Installs of these packages no longer resolve a vulnerable range. No API change.
