---
slug: "no-circular-deps-detects-cycles-and-every-shipped-lint-rule-has-a-can-fire-fixture"
milestone: "v5.0 — Enforcement Hardening"
order: 53
---

### no-circular-deps detects cycles, and every shipped lint rule has a can-fire fixture

- **Status:** planned
- **Spec:** —
- **Summary:** Bug. `@harness-engineering/no-circular-deps` (`packages/eslint-plugin/src/rules/no-circular-deps.ts`) cannot report a cycle in an ordinary TypeScript workspace: it keys files from `/src/` onward so files in different packages collide, it does not resolve extensionless imports, and its result depends on the order ESLint visits files with no state carried across runs. An adopter turned the rule off, recorded the exemption as "while it cannot detect cycles" and wrote its own import-cycle script; a fix proposed upstream was closed without merging. A rule that is enabled and never fires is worse than no rule, because it is counted as coverage. Fix the rule (resolve extensions and index files, key by package-qualified path) or retire it in favour of a graph-based cycle check in `harness check-deps`, which already has the import graph. Then add a release gate for the plugin: every shipped rule has a fixture that must produce at least one report and one that must produce none, run against a multi-package workspace layout, and `harness validate` warns on an enabled rule that has produced zero reports and fails its planted case. Done when a two-package fixture with a cycle is reported, and the plugin's test suite fails if any rule lacks a firing fixture.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2899
