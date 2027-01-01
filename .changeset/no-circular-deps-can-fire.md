---
'@harness-engineering/eslint-plugin': minor
---

`no-circular-deps` now detects import cycles. Before, it could not report one in an ordinary TypeScript project. It follows relative imports, re-exports and workspace package names, reads the import graph from disk, and ignores type-only imports. Both presets already set it to `error`, so **lint can newly fail** on a project that has cycles. To fix them gradually, lower the severity: `'@harness-engineering/no-circular-deps': 'warn'`.

`require-boundary-schema` now also matches patterns that start at the project root, such as `packages/app/src/api/**`. Such a pattern never matched before, so it can newly report too; so can a pattern such as `**/api/**` that now also matches the part of the path before `src/`.

`no-layer-violation` with `resolveWorkspacePackages` on finds more workspace packages, so it can newly report as well: the root package, and members that some layouts of `pnpm-workspace.yaml` hid before (a comment at the start of a line, a list over several lines, braces). Copies of packages in dot directories are no longer taken for members. The plugin now depends on `yaml` to read that file.
