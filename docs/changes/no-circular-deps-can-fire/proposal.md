---
feature: no-circular-deps-can-fire
status: planned
tier: medium
keywords: eslint-plugin, no-circular-deps, import-graph, can-fire, workspace-packages, strongly-connected-components
---

# `no-circular-deps` detects cycles, and every rule has a can-fire fixture

**Keywords:** eslint-plugin, no-circular-deps, import-graph, can-fire, workspace-packages, strongly-connected-components

## Overview and goals

`@harness-engineering/no-circular-deps` is an `error` in both shipped presets and cannot report a cycle in an ordinary TypeScript project. An adopter counts it as coverage and gets none.

**Confirmed with the real ESLint engine.** A two-package pnpm workspace on disk, linted through `ESLint.lintFiles` with the built plugin, holds three cycles: one between the packages through their workspace names, one between two files with extensionless imports, one between two files with `.js` specifiers. The shipped rule reports nothing on any of the six files. The existing unit tests pass because they write edges straight into the rule's internal map.

Causes, all in `packages/eslint-plugin/src/rules/no-circular-deps.ts`:

1. The linted file's key has an extension (`src/x.ts`) and the import target's key has none (`src/y`), so the two never meet.
2. Keys start at `/src/`, so the same path in two packages is one node.
3. An edge exists only once its file has been linted in this process, so the result depends on visit order, and a single-file run (editor, lint-staged, a worker) sees one file.
4. Bare specifiers are skipped, so a cycle between packages is invisible.

Goals:

- **G1** The rule reports real import cycles, within and between workspace packages.
- **G2** The result for a file depends only on the files on disk and the text being linted, not on lint order, worker split or which files are linted.
- **G3** No rule can ship that cannot fire: the plugin's test suite fails if any rule lacks a fixture that fires through the real ESLint engine.
- **G4** The rule stays affordable on a large repository.

## Non-goals

- A planted-case check inside `harness validate`. The issue mentions it; it is not in "Done when", and the plugin's own suite already stops a rule that cannot fire from shipping.
- Workspace resolution for `no-layer-violation` and `no-forbidden-imports`. It is a separate item. The shared cause is that each rule follows relative specifiers only; the workspace-root lookup added here is exported from `utils/workspace-packages.ts` so that item can use it.
- `tsconfig` `paths` aliases, `package.json` `imports` (`#name`), dynamic `import()` and `require()` calls.
- Changing `harness check-deps`.

## Assumptions

- Node.js 22 or later, synchronous file access, UTF-8 sources.
- `typescript` resolves from the plugin: it is a required peer dependency.
- Paths may use `\` on Windows; graph keys use `/` throughout. Import specifiers match the case of the file name, as TypeScript enforces by default.
- Files may change during one lint process (an editor). Workspace membership, package manifests and resolved package files are read again with each new graph snapshot (D4), not within one.

## Decisions made

Every decision below is a default taken under the operator's standing instruction.

### D1. Fix the rule with a graph read from disk on demand

|                         | A) Graph from disk, on demand               | B) Delegate to core's checker                                                                                 | C) Retire the rule                        |
| ----------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| **How**                 | The rule reads what the linted file reaches | The rule calls `detectCircularDepsInFiles`                                                                    | Remove it, point at `check-deps`          |
| **Editor, lint-staged** | Works, sees the whole cycle                 | Needs the whole file list for one file                                                                        | No feedback                               |
| **Fit**                 | Synchronous, as ESLint needs                | The checker is async; ESLint rules are sync. Adds a dependency on core                                        | Breaking: adopters' configs name the rule |
| **Accuracy**            | Resolves extensions and index files         | An extensionless import of a directory resolves to `dir.ts`, a file that does not exist, so that edge is lost | Same gap as B                             |
| **Cost**                | One parse per reachable file per process    | The same parse, plus a file-list walk                                                                         | None                                      |

**A.** B cannot be called from a synchronous rule, and both B and C trade one blind spot for another. Constraints that fire while the agent edits are this project's strategy; `check-deps` runs later.

### D2. The graph is a function of the disk only

Linted files do not write into the graph. The file being linted supplies its own edges from its AST; everything it reaches is read from disk. That is what makes the result independent of order and workers (G2). The price is parsing linted files a second time, once per process.

Files are known by their real path. Through a symbolic link to a parent directory one file has endless other paths, and a graph keyed by them would never be complete.

### D3. Strongly connected components, computed once per snapshot

An import is on a cycle exactly when its target can reach the importing file. Components are computed incrementally: a component is only closed once everything it reaches has been read, so it is final, and a lint of N files costs one pass over the graph instead of N searches. A shortest-path search runs only to word a report, or when the linted text holds an import the disk does not (an unsaved buffer).

### D4. The snapshot expires

An editor keeps one process for hours. The graph is discarded after five seconds, or after ten times the time spent reading and searching it if that is longer, and rebuilt on next use; a file whose size and modification time are unchanged is not parsed again. Without an expiry an editor would go on reporting a cycle already fixed in another file. With a fixed one, a graph that takes longer than that to read would be rebuilt for every import; scaled, rebuilding takes at most about a tenth of a lint.

The workspace package map and every package resolution, misses included, are discarded with the graph, so a package source file created later is followed. Expiry is checked when the rule asks a question, never while a graph is being built.

### D5. Type-only imports are not edges

`import type` and `export type … from` are always erased by the compiler and cannot cause an initialisation-order fault. Imports nested in `declare module` or a namespace are erased too, so only top-level statements are checked. Lists that are empty or where every specifier is marked `type` are treated the same way, which is right unless `verbatimModuleSyntax` is on: then TypeScript keeps `import { type A } from './x'` as `import {} from './x'`, the cycle is real, and the rule does not report it. The rule does not read `tsconfig`, and reporting the form would be false for every project without the option, so this is a documented limit: with that option on, write `import type` instead. Nothing in a `.d.ts` file is an edge. A value import used only as a type is an edge: the rule has no type information. `harness check-deps` does count type-only imports, so it can report a cycle this rule does not.

### D6. Workspace packages are followed, always

`@scope/pkg` resolves to the package's source through the resolver `no-layer-violation` already uses. No option: a cycle between packages is the case in "Done when", and an opt-in would leave the presets blind to it.

### D7. No silent limit

There is no cap on the number of files read and no swallowed failure of the TypeScript import. If `typescript` cannot be loaded the rule throws an error that says so. A rule that quietly stops looking is the defect being fixed. One file over 10 MB counts as having no imports, because parsing it can exhaust the memory of the lint; the reference lists this with the other cases the rule does not follow.

### D8. Presets keep `error`

Both presets already set `error`, and adopters already believe the check is on. Lowering it would change the contract to hide the fix. The release is `minor`, and the changeset says that lint can newly fail and how to lower the severity.

### D9. The report names the cycle with paths relative to the working directory

Base names read `index.ts → index.ts` for a cycle between two packages. A cycle can hold thousands of files, so one with more than ten names shows the first five, the number left out, and the last four; it still ends at the importing file.

### D10. The can-fire gate runs every rule through the ESLint engine in one two-package workspace

A table maps each rule to a firing and a silent source file. The test writes them into a temporary workspace (not committed files: a committed cycle, focused test and shell command would be reported by this repository's own scanners) and lints them with the `ESLint` class and the real parser. The table's keys must equal the plugin's rule names in both directions, so a new rule without a fixture fails.

### D11. `require-boundary-schema` accepts project-relative patterns

Writing that fixture shows a second rule that cannot fire in a workspace: it matches paths from `/src/` onward only, so a pattern such as `packages/app/src/api/**` never matches. It now matches the path relative to `harness.config.json`, as the other configured rules do, and still accepts the old form. A pattern matches through either form; a negated pattern must hold for both, or it would report the files it excludes. Patterns in a list stay alternatives, as before: a negated one does not take files away from the others, and the reference says so. Leaving it would mean writing a fixture that hides the fault.

## Technical design

### `src/utils/import-graph.ts` (new)

- `resolveImport(specifier, fromFile): string | null` returns an absolute, forward-slash path. Relative specifiers try, in order: the TypeScript source for a JavaScript extension (`.js` to `.ts`/`.tsx`, and to `.jsx` after the exact path, `.jsx` to `.tsx`/`.ts`, `.mjs` to `.mts`, `.cjs` to `.cts`), the exact path, appended extensions, `index` files. Bare specifiers go to `resolveWorkspaceImport`, except names of Node modules. Only files with a TypeScript or JavaScript extension count. Anything else is `null`.
- `findImportCycle(fromFile, toFile): string[] | null` returns `[from, to, …, from]`, or `null`.
- `clearImportGraph()` for tests.
- Internals: a parse cache (path to modification time, size and runtime specifiers), a snapshot (edges and component ids, with a creation time and the time spent on it), and an iterative Tarjan that reads a file's edges when it first visits it.

Failure behaviour: a file that is only reached through imports never aborts the lint. A path that cannot be examined (no permission, a link to itself, a name that is too long or holds a null byte) is not a file. An unreadable file has no edges, and neither has one over 10 MB or one nested so deeply that the TypeScript parser overflows the call stack. A file with syntax errors yields the imports the parser recovered; ESLint reports the syntax error itself. A specifier that resolves to nothing is no edge. Failing to load `typescript` still fails the lint (D7).

### `src/utils/workspace-packages.ts`

`findWorkspaceRoots(filePath)`: every ancestor with a `pnpm-workspace.yaml`, or a `package.json` with a `workspaces` field, nearest first. A specifier is looked up in each until one knows it, because a member can carry a `workspaces` field of its own. Cached with the existing workspace cache.

`pnpm-workspace.yaml` is read with the `yaml` package, which the other packages here already use. The hand-written reader it replaces missed valid layouts without a word, and every member it drops hides the cycles through it (D7). As in pnpm, `**` stays out of dot directories and the root package is a member. `no-layer-violation` shares the resolver, so it finds these packages too.

### `src/utils/source-files.ts` (new)

File helpers that both modules above use: source extensions, file checks, reading, and the real path.

### `src/rules/no-circular-deps.ts`

Visits `ImportDeclaration`, `ExportNamedDeclaration` and `ExportAllDeclaration` with a source, and `TSImportEqualsDeclaration`. Skips type-only forms (D5), resolves, and reports the statement when `findImportCycle` returns a path. A file importing itself is a cycle. The internal-map exports (`addEdge`, `detectCycle`) go away; the package never exported them.

### Limits to document

ESLint's `--cache` stores results per file, so a cached file keeps its old result when the other half of a cycle changes. The edited file is always linted again and every file on a cycle reports its own edge, so a new cycle is still reported. This holds for every rule that reads other files.

## Integration points

### Entry points

The existing rule. No new command, tool or option.

### Registrations required

None. The rules barrel is generated and its rule list does not change.

### Documentation updates

`docs/reference/eslint-rules.md` (rule section, adding-a-rule note, `require-boundary-schema`), `docs/api/eslint-plugin.md`, `packages/eslint-plugin/README.md`, a changeset, and the generated API index for the new file.

### Architectural decisions

None warrant a standalone ADR: the choices are local to one package and recorded above.

### Knowledge impact

None beyond the rule reference.

## Success criteria

1. **(G1)** In a two-package workspace on disk, linted through `ESLint.lintFiles`, a cycle between the packages through their workspace names is reported in both files. The test fails on the current rule.
2. **(G1)** Cycles through extensionless, `.js`, and directory-index specifiers, and through re-exports, are reported.
3. **(G1)** Two packages with files at the same path and no cycle produce no report. Type-only cycles produce no report.
4. **(G2)** Linting one file of a cycle alone gives that file the same report as linting all files, in either order.
5. **(G2)** When the import that closes a cycle is removed from the other file on disk, a later lint in the same process stops reporting once the snapshot has expired.
6. **(G2)** An import present only in the linted text, not on disk, is reported when it closes a cycle.
7. **(G3)** The plugin's suite fails when any rule in `plugin.rules` has no fixture, when a firing fixture reports nothing, and when a silent fixture reports something.
8. **(G4)** Linting this repository with the rule adds less than 15% to total lint time, and the cycles it finds here are listed in the pull request.
9. **(G3)** When `typescript` cannot be loaded, linting a file with a resolvable import fails with an error naming `typescript`.
10. **(G3)** `require-boundary-schema` reports a file matched by a pattern that starts at the project root (`packages/app/src/api/**`), and still reports one matched by `src/api/**`.

## Implementation order

### Phase 1: Working rule and can-fire gate

<!-- complexity: medium -->

Engine tests first (failing), then the graph, the rule, the gate with the `require-boundary-schema` correction, documentation and the changeset.
