# Plan: Working rule and can-fire gate

**Date:** 2026-12-31 | **Spec:** `docs/changes/no-circular-deps-can-fire/proposal.md` | **Tasks:** 8 | **Integration Tier:** medium | **Rigor:** standard

> This plan is kept as it was executed. The reviews that followed changed details, such as how long resolutions are kept and how workspace files are read. The spec and the code are current; the code blocks below are not.

## Goal

`@harness-engineering/no-circular-deps` reports real import cycles within and between workspace packages, and the plugin's test suite fails if any rule cannot fire through the real ESLint engine.

## Observable truths

Numbers in brackets are the spec's success criteria.

1. [1] When two workspace packages import each other by name, `ESLint.lintFiles` shall report the cycle in both files. The same test reports nothing on the current rule. (Tasks 1, 4)
2. [2] Cycles through extensionless, `.js`, `.ts` and directory specifiers, re-exports, side-effect imports and `import = require` shall be reported. (Tasks 1, 4)
3. [3] If files at the same path in two packages form no cycle, or a cycle is closed by a type-only import, then the rule shall not report. (Tasks 1, 4)
4. [4] Linting one file of a cycle alone shall give it the same report as linting all files, in either order. (Task 4)
5. [5] When the closing import is removed on disk and the snapshot has expired, a later lint in the same process shall report nothing. (Task 4)
6. [6] When an import exists only in the linted text and closes a cycle, the rule shall report it. (Task 4)
7. [7] If a rule has no fixture, a firing fixture reports nothing, or a silent fixture reports something or was never linted, then the suite shall not pass. (Task 6)
8. [8] Linting this repository with the rule on shall take less than 15% longer than with it off; the cycles found are listed for the pull request. (Task 8)
9. [9] If `typescript` cannot be loaded, then linting a file with a resolvable import shall fail with an error that names `typescript`. (Task 4)
10. [10] `require-boundary-schema` shall report a file matched by `packages/app/src/api/**` and one matched by `src/api/**`. (Tasks 5, 6)

## Uncertainties

- [ASSUMPTION] A snapshot lifetime of 5 seconds meets D4's "a few seconds". It is the constant `SNAPSHOT_TTL_MS`.
- [ASSUMPTION] `resolveWorkspaceImport` remembers each specifier, including one that resolved to nothing, for the life of the process. A package entry file created while an editor is open is therefore not followed until restart. The spec assumes manifests do not change during a process and names this resolver, so the plan keeps it.
- [ASSUMPTION] `harness validate` already exits 1 at the base (497 findings, among them duplicate ADR numbers, roadmap rows and design tokens). Each task's check is "no finding names a file this plan touches", not exit 0.
- [DEFERRABLE] `docs/api/eslint-plugin.md` says the plugin has 12 rules; it has 21. That drift is not part of this change.
- No blocking uncertainty.

## Evidence

- The code blocks below were run in a throwaway copy of the package, outside the worktree: the full suite passed (440 tests), `tsc --noEmit` was clean and the repository's ESLint config reported nothing on `src`.
- Against the current rule (`src/rules/no-circular-deps.ts` at the base), 14 tests of Task 1's file fail, and so does the `no-circular-deps` row of the can-fire gate. Against the current `require-boundary-schema`, the `packages/app/src/api/**` test and its gate row fail.
- Preliminary measurement, three runs per package, medians: 32.7 s with the rule off, 34.7 s with it on, **6.0%** more; 2,545 files, **no cycles**. Task 8 repeats it on the final build.
- macOS only. Windows is covered by construction (`path.join` for disk access, `/` for graph keys and expectations) and by the CI matrix.

## NFR targets

No question was put to a human. Performance comes from success criterion 8 and is Task 8, measured directly because the criterion is a ratio of lint times, not a micro-benchmark. Security, scalability and resilience: defaults, no extra task.

## Tests deleted and replaced

`packages/eslint-plugin/tests/rules/no-circular-deps.test.ts` is **deleted**. It wrote edges into the rule's internal map with `addEdge` and called `detectCycle`, so it passed on a rule that never fires, and its `RuleTester` block had no invalid case. `addEdge` and `detectCycle` are removed; `clearImportGraph` moves to `utils/import-graph.ts`.

| Deleted test                           | Replaced by                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------- |
| `detects direct cycle A→B→A`           | `tests/integration/no-circular-deps.test.ts`: workspace, specifier and statement cases      |
| `detects indirect cycle A→B→C→A`       | same file: `reports the shortest cycle and nothing on an import that leads out of it`       |
| `returns null when no cycle`           | same file: same-path, type-only and `outside` cases                                         |
| `RuleTester` valid: relative, external | same file: `treats a missing target and an external package as no edge`                     |
| (not covered before)                   | `no-circular-deps-graph-state`, `no-circular-deps-without-typescript`, `import-graph` tests |

No other test is removed.

## File map

All paths are under `packages/eslint-plugin/` unless they start with `docs/` or `.changeset/`.

- CREATE `tests/helpers/lint-workspace.ts`
- CREATE `tests/integration/no-circular-deps.test.ts`
- DELETE `tests/rules/no-circular-deps.test.ts`
- MODIFY `src/utils/workspace-packages.ts`
- MODIFY `tests/utils/workspace-packages.test.ts`
- CREATE `src/utils/import-graph.ts`
- CREATE `tests/utils/import-graph.test.ts`
- MODIFY `src/utils/index.ts`
- MODIFY `src/rules/no-circular-deps.ts`
- CREATE `tests/integration/no-circular-deps-graph-state.test.ts`
- CREATE `tests/integration/no-circular-deps-without-typescript.test.ts`
- MODIFY `src/rules/require-boundary-schema.ts`
- CREATE `tests/integration/require-boundary-schema.test.ts`
- CREATE `tests/integration/can-fire.fixtures.ts`
- CREATE `tests/integration/can-fire.test.ts`
- MODIFY `README.md`
- MODIFY `docs/reference/eslint-rules.md`
- MODIFY `docs/api/eslint-plugin.md`
- MODIFY `docs/reference/api/eslint-plugin.md`
- MODIFY `docs/reference/source-map.md`
- CREATE `.changeset/no-circular-deps-can-fire.md`

## Skeleton

1. Engine tests that fail on the current rule (1 task)
2. Workspace root, import graph, rule (3 tasks)
3. Boundary correction and can-fire gate (2 tasks)
4. Documentation, changeset, measurement (2 tasks)

_Skeleton: default taken under the operator's standing instruction. No human reviewed it._

## Conventions for every task

- In every shell, from the worktree root: `export PATH=$HOME/.nvm/versions/node/v22.20.0/bin:/opt/homebrew/bin:$PATH`.
- "Validate" means `node packages/cli/dist/bin/harness.js validate 2>&1 | grep eslint-plugin` prints nothing new compared with the same command before Task 1. Do not use a global `harness`.
- Commits name their files. Do not use `git add -A`, and do not touch `docs/roadmap*`.
- Order is serial except that Task 5 may run beside Tasks 2 to 4.

## Tasks

### Task 1: Engine tests that fail on the current rule

**Depends on:** none | **Files:** `packages/eslint-plugin/tests/helpers/lint-workspace.ts`, `packages/eslint-plugin/tests/integration/no-circular-deps.test.ts`, `packages/eslint-plugin/tests/rules/no-circular-deps.test.ts`

1. Create `packages/eslint-plugin/tests/helpers/lint-workspace.ts`:

```ts
// tests/helpers/lint-workspace.ts
//
// Lint real files in a throwaway workspace with the real ESLint engine and
// parser. RuleTester lints text under an invented file name, so it cannot show
// whether a rule that reads other files works.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as parser from '@typescript-eslint/parser';
import { ESLint, type Linter } from 'eslint';
import plugin from '../../src/index';

/** Workspace-relative path (always with `/`) to file content. */
export type Files = Record<string, string>;

export type Rules = Record<string, unknown>;

export function writeFiles(root: string, files: Files): void {
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, ...name.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
}

export function createWorkspace(files: Files): string {
  // realpath: the macOS temporary directory is a symbolic link.
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'harness-eslint-')));
  writeFiles(root, files);
  return root;
}

export function removeWorkspace(root: string): void {
  fs.rmSync(root, { recursive: true, force: true });
}

/** An engine that runs one rule, or several, over the TypeScript files below `root`. */
export function createEngine(
  root: string,
  ruleConfig: Linter.RulesRecord,
  rules: Rules = plugin.rules as Rules
): ESLint {
  return new ESLint({
    cwd: root,
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ['**/*.{ts,tsx,mts,cts}'],
        languageOptions: { parser: parser as Linter.Parser },
        plugins: { '@harness-engineering': { rules } as unknown as ESLint.Plugin },
        rules: ruleConfig,
      },
    ],
  });
}

/** Messages per workspace-relative path (always with `/`), for every linted file. */
export function messagesByFile(
  root: string,
  results: ESLint.LintResult[]
): Record<string, string[]> {
  return Object.fromEntries(
    results.map((result) => [
      path.relative(root, result.filePath).replaceAll('\\', '/'),
      result.messages.map((message) => message.message),
    ])
  );
}
```

2. Create `packages/eslint-plugin/tests/integration/no-circular-deps.test.ts`:

```ts
// tests/integration/no-circular-deps.test.ts
//
// The rule against real files, through the real engine. Nothing here touches
// the rule's internal state: a test that seeds the graph passes on a rule that
// cannot build one.
import { afterEach, describe, expect, it } from 'vitest';
import {
  createEngine,
  createWorkspace,
  messagesByFile,
  removeWorkspace,
  type Files,
} from '../helpers/lint-workspace';

const WORKSPACE: Files = {
  'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n",
  'packages/a/package.json': JSON.stringify({ name: '@fixture/a', main: './dist/index.js' }),
  'packages/b/package.json': JSON.stringify({ name: '@fixture/b', main: './dist/index.js' }),
};

let root: string;

async function lint(files: Files): Promise<Record<string, string[]>> {
  root = createWorkspace({ ...WORKSPACE, ...files });
  const engine = createEngine(root, { '@harness-engineering/no-circular-deps': 'error' });
  return messagesByFile(root, await engine.lintFiles(['.']));
}

const cycle = (...files: string[]): string => `Circular dependency detected: ${files.join(' → ')}`;

afterEach(() => {
  removeWorkspace(root);
});

describe('no-circular-deps through the ESLint engine', () => {
  it('reports a cycle between workspace packages in both files', async () => {
    const a = 'packages/a/src/index.ts';
    const b = 'packages/b/src/index.ts';
    const messages = await lint({
      [a]: "import { b } from '@fixture/b';\nexport const a = () => b;\n",
      [b]: "import { a } from '@fixture/a';\nexport const b = () => a;\n",
    });
    expect(messages).toEqual({ [a]: [cycle(a, b, a)], [b]: [cycle(b, a, b)] });
  });

  it.each([
    ['extensionless', './y', './x', 'y.ts'],
    ['.js', './y.js', './x.js', 'y.ts'],
    ['.ts', './y.ts', './x.ts', 'y.ts'],
    ['directory index', './y', '../x', 'y/index.ts'],
    ['trailing slash', './y/', '../x', 'y/index.ts'],
  ])('reports a cycle through %s specifiers', async (_name, toY, toX, yFile) => {
    const x = 'packages/a/src/x.ts';
    const y = `packages/a/src/${yFile}`;
    const messages = await lint({
      [x]: `import { y } from '${toY}';\nexport const x = () => y;\n`,
      [y]: `import { x } from '${toX}';\nexport const y = () => x;\n`,
    });
    expect(messages).toEqual({ [x]: [cycle(x, y, x)], [y]: [cycle(y, x, y)] });
  });

  it.each([
    ['export *', "export * from './y';\n"],
    ['export * as', "export * as y from './y';\n"],
    ['export { }', "export { y } from './y';\n"],
    ['side-effect import', "import './y';\n"],
    ['import = require', "import y = require('./y');\nexport { y };\n"],
    ['a list with one value', "import { type T, y } from './y';\nexport const z: T = y;\n"],
  ])('reports a cycle closed by %s', async (_name, statement) => {
    const x = 'packages/a/src/x.ts';
    const y = 'packages/a/src/y.ts';
    const messages = await lint({
      [x]: statement,
      [y]: "import * as x from './x';\nexport type T = number;\nexport const y = Object.keys(x).length;\n",
    });
    expect(messages).toEqual({ [x]: [cycle(x, y, x)], [y]: [cycle(y, x, y)] });
  });

  it('reports the shortest cycle and nothing on an import that leads out of it', async () => {
    const file = (name: string) => `packages/a/src/${name}.ts`;
    const messages = await lint({
      [file('a')]: "import './b';\nimport './leaf';\n",
      [file('b')]: "import './c';\n",
      [file('c')]: "import './d';\nimport './a';\n",
      [file('d')]: "import './a';\n",
      [file('leaf')]: 'export {};\n',
      [file('outside')]: "import './a';\n",
    });
    expect(messages).toEqual({
      [file('a')]: [cycle(file('a'), file('b'), file('c'), file('a'))],
      [file('b')]: [cycle(file('b'), file('c'), file('a'), file('b'))],
      [file('c')]: [
        cycle(file('c'), file('d'), file('a'), file('b'), file('c')),
        cycle(file('c'), file('a'), file('b'), file('c')),
      ],
      [file('d')]: [cycle(file('d'), file('a'), file('b'), file('c'), file('d'))],
      [file('leaf')]: [],
      [file('outside')]: [],
    });
  });

  it('reports a file that imports itself', async () => {
    const x = 'packages/a/src/x.ts';
    expect(await lint({ [x]: "import './x';\n" })).toEqual({ [x]: [cycle(x, x)] });
  });

  it('keeps files at the same path in two packages apart', async () => {
    const messages = await lint({
      'packages/a/src/index.ts': "import { u } from './util';\nexport const a = u;\n",
      'packages/a/src/util.ts': "export { b as u } from '@fixture/b';\n",
      'packages/b/src/index.ts': "import { u } from './util';\nexport const b = u;\n",
      'packages/b/src/util.ts': 'export const u = 1;\n',
    });
    expect(Object.keys(messages)).toHaveLength(4);
    expect(Object.values(messages).flat()).toEqual([]);
  });

  it.each([
    ['import type', "import type { Y } from './y';\nexport type X = Y;\n"],
    ['a list of type specifiers', "import { type Y } from './y';\nexport type X = Y;\n"],
    ['export type', "export type { Y as X } from './y';\n"],
    ['export type *', "export type * from './y';\nexport type X = 1;\n"],
    ['a re-export list of types', "export { type Y as X } from './y';\n"],
  ])('ignores a cycle that %s closes', async (_name, statement) => {
    const messages = await lint({
      'packages/a/src/x.ts': statement,
      'packages/a/src/y.ts': "import { X } from './x';\nexport type Y = X | 1;\n",
    });
    expect(messages).toEqual({ 'packages/a/src/x.ts': [], 'packages/a/src/y.ts': [] });
  });

  it('treats a missing target and an external package as no edge', async () => {
    const x = 'packages/a/src/x.ts';
    const messages = await lint({
      [x]: "import './missing';\nimport 'node:fs';\nimport 'react';\nimport './data.json';\n",
      'packages/a/src/data.json': '{}',
    });
    expect(messages).toEqual({ [x]: [] });
  });
});
```

3. Delete the old test: `git rm packages/eslint-plugin/tests/rules/no-circular-deps.test.ts`
4. Verify: `pnpm --filter @harness-engineering/eslint-plugin exec vitest run tests/integration/no-circular-deps.test.ts`. Expect **14 failures**, each because a reported cycle is missing (`[]` received), and 7 passes (the no-report cases). Keep the output: it is the proof for criterion 1.
5. Do not commit yet. The tests turn green in Task 4 and are committed there.

### Task 2: Find the workspace root of a file

**Depends on:** none | **Files:** `packages/eslint-plugin/src/utils/workspace-packages.ts`, `packages/eslint-plugin/tests/utils/workspace-packages.test.ts`

1. Add the tests:

```diff
--- a/packages/eslint-plugin/tests/utils/workspace-packages.test.ts
+++ b/packages/eslint-plugin/tests/utils/workspace-packages.test.ts
@@ -5,6 +5,7 @@
 import * as path from 'path';
 import {
   clearWorkspaceCache,
+  findWorkspaceRoot,
   loadWorkspacePackages,
   parsePnpmWorkspacePackages,
   resolveWorkspaceImport,
@@ -196,3 +197,32 @@
     ]);
   });
 });
+
+describe('findWorkspaceRoot', () => {
+  let tmp: string;
+  beforeEach(() => {
+    clearWorkspaceCache();
+    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eslint-ws-root-'));
+    fs.mkdirSync(path.join(tmp, 'packages', 'a', 'src'), { recursive: true });
+    fs.writeFileSync(path.join(tmp, 'packages', 'a', 'package.json'), '{"name":"a"}');
+  });
+  afterEach(() => {
+    fs.rmSync(tmp, { recursive: true, force: true });
+    clearWorkspaceCache();
+  });
+  const file = () => path.join(tmp, 'packages', 'a', 'src', 'index.ts');
+
+  it('finds the nearest ancestor with a pnpm-workspace.yaml', () => {
+    fs.writeFileSync(path.join(tmp, 'pnpm-workspace.yaml'), "packages:\n  - 'packages/*'\n");
+    expect(findWorkspaceRoot(file())).toBe(tmp);
+  });
+
+  it('finds the nearest ancestor whose package.json has workspaces', () => {
+    fs.writeFileSync(path.join(tmp, 'package.json'), '{"workspaces":["packages/*"]}');
+    expect(findWorkspaceRoot(file())).toBe(tmp);
+  });
+
+  it('returns null outside a workspace', () => {
+    expect(findWorkspaceRoot(file())).toBeNull();
+  });
+});
```

2. Run `pnpm --filter @harness-engineering/eslint-plugin exec vitest run tests/utils/workspace-packages.test.ts`. Expect the three new tests to fail: `findWorkspaceRoot` does not exist.
3. Implement:

```diff
--- a/packages/eslint-plugin/src/utils/workspace-packages.ts
+++ b/packages/eslint-plugin/src/utils/workspace-packages.ts
@@ -59,9 +59,13 @@
  */
 const workspaceCache = new Map<string, WorkspaceCacheEntry>();

+/** Directory to the workspace root above it, cached for the same lifetime. */
+const workspaceRootCache = new Map<string, string | null>();
+
 /** Clear the workspace cache (for testing / long-lived processes). */
 export function clearWorkspaceCache(): void {
   workspaceCache.clear();
+  workspaceRootCache.clear();
 }

 function readJson(file: string): PackageManifest | null {
@@ -137,6 +141,38 @@
   if (Array.isArray(ws)) return stringArray(ws);
   if (ws && typeof ws === 'object') return stringArray((ws as { packages?: unknown }).packages);
   return [];
+}
+
+function isWorkspaceRoot(dir: string): boolean {
+  if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) return true;
+  return readJson(path.join(dir, 'package.json'))?.workspaces !== undefined;
+}
+
+/**
+ * The workspace a file belongs to: its nearest ancestor directory with a
+ * `pnpm-workspace.yaml`, or a `package.json` with a `workspaces` field.
+ */
+export function findWorkspaceRoot(filePath: string): string | null {
+  const visited: string[] = [];
+  let root: string | null = null;
+  let dir = path.dirname(path.resolve(filePath));
+  for (;;) {
+    const cached = workspaceRootCache.get(dir);
+    if (cached !== undefined) {
+      root = cached;
+      break;
+    }
+    visited.push(dir);
+    if (isWorkspaceRoot(dir)) {
+      root = dir;
+      break;
+    }
+    const parent = path.dirname(dir);
+    if (parent === dir) break;
+    dir = parent;
+  }
+  for (const seen of visited) workspaceRootCache.set(seen, root);
+  return root;
 }

 function listDirs(dir: string): string[] {
```

4. Verify: run step 2 again and expect all tests to pass. Validate.
5. Commit these two files: `feat(eslint-plugin): find the workspace root of a file`

### Task 3: Read the import graph from disk

**Depends on:** Task 1, Task 2 | **Files:** `packages/eslint-plugin/src/utils/import-graph.ts`, `packages/eslint-plugin/src/utils/index.ts`, `packages/eslint-plugin/tests/utils/import-graph.test.ts`

1. Create `packages/eslint-plugin/tests/utils/import-graph.test.ts`:

```ts
// tests/utils/import-graph.test.ts
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearImportGraph,
  findImportCycle,
  resolveImport,
  toPosix,
} from '../../src/utils/import-graph';
import { createWorkspace, removeWorkspace, type Files } from '../helpers/lint-workspace';

let root: string;

/** Absolute graph key of a workspace-relative path. */
const key = (file: string): string => toPosix(path.join(root, ...file.split('/')));

beforeEach(() => {
  clearImportGraph();
});

afterEach(() => {
  removeWorkspace(root);
});

describe('resolveImport', () => {
  const files: Files = {
    'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n",
    'packages/b/package.json': JSON.stringify({ name: '@fixture/b', main: './dist/index.js' }),
    'packages/b/src/index.ts': '',
    'src/index.ts': '',
    'src/from.ts': '',
    'src/both.js': '',
    'src/both.ts': '',
    'src/only.js': '',
    'src/view.tsx': '',
    'src/esm.mts': '',
    'src/common.cts': '',
    'src/user.service.ts': '',
    'src/dir.ts': '',
    'src/dir/index.ts': '',
    'src/dir/inner.ts': '',
    'src/data.json': '{}',
  };

  it.each([
    ['./both.js', 'src/both.ts'],
    ['./only.js', 'src/only.js'],
    ['./view.js', 'src/view.tsx'],
    ['./view.jsx', 'src/view.tsx'],
    ['./esm.mjs', 'src/esm.mts'],
    ['./common.cjs', 'src/common.cts'],
    ['./user.service', 'src/user.service.ts'],
    ['./dir', 'src/dir.ts'],
    ['./dir/', 'src/dir/index.ts'],
    ['.', 'src/index.ts'],
    ['@fixture/b', 'packages/b/src/index.ts'],
  ])('resolves %s to %s', (specifier, expected) => {
    root = createWorkspace(files);
    expect(resolveImport(specifier, key('src/from.ts'))).toBe(key(expected));
  });

  it('resolves .. to the index file of the parent directory', () => {
    root = createWorkspace({ ...files, 'src.ts': '' });
    expect(resolveImport('..', key('src/dir/inner.ts'))).toBe(key('src/index.ts'));
  });

  it.each(['./missing', './data.json', 'react', 'node:fs'])('resolves %s to nothing', (name) => {
    root = createWorkspace(files);
    expect(resolveImport(name, key('src/from.ts'))).toBeNull();
  });
});

describe('findImportCycle', () => {
  it('follows an import chain too long for the call stack', () => {
    const length = 3_000;
    const files: Files = {};
    for (let i = 0; i < length; i++) files[`f${i}.ts`] = `import './f${(i + 1) % length}';\n`;
    root = createWorkspace(files);
    expect(findImportCycle(key('f0.ts'), key('f1.ts'))).toHaveLength(length + 1);
  });

  it('uses the imports the parser recovers from a file with a syntax error', () => {
    root = createWorkspace({ 'a.ts': "import './b';\n", 'b.ts': "import './a';\nconst = ;\n" });
    expect(findImportCycle(key('a.ts'), key('b.ts'))).toEqual(['a.ts', 'b.ts', 'a.ts'].map(key));
  });

  it('gives a file that is not on disk no edges', () => {
    root = createWorkspace({ 'a.ts': "import './b';\n" });
    expect(findImportCycle(key('a.ts'), key('b.ts'))).toBeNull();
  });
});
```

2. Run `pnpm --filter @harness-engineering/eslint-plugin exec vitest run tests/utils/import-graph.test.ts`. Expect a failure: the module does not exist.
3. Create `packages/eslint-plugin/src/utils/import-graph.ts`:

```ts
// src/utils/import-graph.ts
//
// The runtime import graph behind `no-circular-deps`, read from disk on demand.
//
// The graph is a function of the files on disk only: linted files never write
// into it, so a result does not depend on lint order, on worker split or on
// which files are linted. An import is on a cycle exactly when its target can
// reach the importing file, so strongly connected components (computed once per
// snapshot) answer the question without one search per import.
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import type * as ts from 'typescript';
import { findWorkspaceRoot, resolveWorkspaceImport } from './workspace-packages';

/** How long a snapshot of the disk is trusted. An editor keeps one process for hours. */
export const SNAPSHOT_TTL_MS = 5_000;

const SOURCE_EXTS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'];

/** The TypeScript sources a JavaScript extension in a specifier can stand for. */
const TS_TWINS: Record<string, string[]> = {
  '.js': ['.ts', '.tsx'],
  '.jsx': ['.tsx'],
  '.mjs': ['.mts'],
  '.cjs': ['.cts'],
};

/** A specifier that names a directory: `.`, `..`, `./x/`, `../..`. */
const DIRECTORY_SPECIFIER = /(?:^|\/)\.{0,2}$/;

interface ParsedFile {
  mtimeMs: number;
  size: number;
  specifiers: string[];
}

interface Snapshot {
  createdAt: number;
  edges: Map<string, string[]>;
  /** File to the id of its strongly connected component, set once that component is final. */
  components: Map<string, number>;
}

const parseCache = new Map<string, ParsedFile>();
let snapshot: Snapshot | null = null;
let typescript: typeof ts | null = null;

/** Forget everything read so far (for testing). */
export function clearImportGraph(): void {
  parseCache.clear();
  snapshot = null;
}

/** Use `/` separators, the form every graph key has. */
export function toPosix(filePath: string): string {
  return filePath.replaceAll('\\', '/');
}

function loadTypeScript(): typeof ts {
  if (typescript) return typescript;
  try {
    typescript = createRequire(import.meta.url)('typescript') as typeof ts;
  } catch (cause) {
    throw new Error(
      '@harness-engineering/no-circular-deps reads imports with the "typescript" package, ' +
        'which could not be loaded. Install typescript next to @harness-engineering/eslint-plugin.',
      { cause }
    );
  }
  return typescript;
}

function isFile(filePath: string): boolean {
  return fs.statSync(filePath, { throwIfNoEntry: false })?.isFile() ?? false;
}

function relativeCandidates(specifier: string, fromFile: string): string[] {
  const base = path.resolve(path.dirname(fromFile), specifier);
  const indexFiles = SOURCE_EXTS.map((ext) => path.join(base, `index${ext}`));
  if (DIRECTORY_SPECIFIER.test(specifier)) return indexFiles;

  const ext = path.extname(base);
  const stem = base.slice(0, base.length - ext.length);
  return [
    ...(TS_TWINS[ext] ?? []).map((twin) => stem + twin),
    ...(SOURCE_EXTS.includes(ext) ? [base] : []),
    ...SOURCE_EXTS.map((sourceExt) => base + sourceExt),
    ...indexFiles,
  ];
}

/**
 * Resolve an import to an absolute, forward-slash source path, or `null` when it
 * names no TypeScript or JavaScript file of this project.
 */
export function resolveImport(specifier: string, fromFile: string): string | null {
  if (specifier.startsWith('.')) {
    const found = relativeCandidates(specifier, fromFile).find(isFile);
    return found ? toPosix(found) : null;
  }
  const root = findWorkspaceRoot(fromFile);
  return root ? resolveWorkspaceImport(specifier, root) : null;
}

function hasRuntimeImport(clause: ts.ImportClause | undefined): boolean {
  if (!clause) return true; // import './x'
  if (clause.isTypeOnly) return false;
  const bindings = clause.namedBindings;
  if (clause.name || !bindings || !('elements' in bindings)) return true;
  return bindings.elements.length === 0 || bindings.elements.some((e) => !e.isTypeOnly);
}

function hasRuntimeExport(node: ts.ExportDeclaration): boolean {
  if (node.isTypeOnly) return false;
  const clause = node.exportClause;
  if (!clause || !('elements' in clause)) return true; // export * / export * as ns
  return clause.elements.length === 0 || clause.elements.some((e) => !e.isTypeOnly);
}

/** The module a statement loads at run time, or `null` (type-only forms are erased). */
function runtimeSpecifier(tsc: typeof ts, node: ts.Statement): string | null {
  let source: ts.Expression | undefined;
  if (tsc.isImportDeclaration(node)) {
    if (hasRuntimeImport(node.importClause)) source = node.moduleSpecifier;
  } else if (tsc.isExportDeclaration(node)) {
    if (hasRuntimeExport(node)) source = node.moduleSpecifier;
  } else if (tsc.isImportEqualsDeclaration(node) && !node.isTypeOnly) {
    const reference = node.moduleReference;
    if (tsc.isExternalModuleReference(reference)) source = reference.expression;
  }
  return source && tsc.isStringLiteral(source) ? source.text : null;
}

function parseSpecifiers(filePath: string, text: string): string[] {
  const tsc = loadTypeScript();
  const sourceFile = tsc.createSourceFile(filePath, text, tsc.ScriptTarget.Latest);
  const specifiers = new Set<string>();
  for (const statement of sourceFile.statements) {
    const specifier = runtimeSpecifier(tsc, statement);
    if (specifier !== null) specifiers.add(specifier);
  }
  return [...specifiers];
}

function readText(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf-8');
  } catch {
    return null;
  }
}

/** Runtime specifiers of a file on disk; none when it cannot be read. */
function readSpecifiers(filePath: string): string[] {
  const stat = fs.statSync(filePath, { throwIfNoEntry: false });
  if (!stat?.isFile()) return [];
  const cached = parseCache.get(filePath);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.specifiers;
  }
  const text = readText(filePath);
  if (text === null) return [];
  const specifiers = parseSpecifiers(filePath, text);
  parseCache.set(filePath, { mtimeMs: stat.mtimeMs, size: stat.size, specifiers });
  return specifiers;
}

function currentSnapshot(): Snapshot {
  const now = Date.now();
  if (!snapshot || now - snapshot.createdAt >= SNAPSHOT_TTL_MS) {
    snapshot = { createdAt: now, edges: new Map(), components: new Map() };
  }
  return snapshot;
}

function edgesOf(graph: Snapshot, filePath: string): string[] {
  const known = graph.edges.get(filePath);
  if (known) return known;
  const targets = new Set<string>();
  for (const specifier of readSpecifiers(filePath)) {
    const target = resolveImport(specifier, filePath);
    if (target) targets.add(target);
  }
  const edges = [...targets];
  graph.edges.set(filePath, edges);
  return edges;
}

interface Frame {
  file: string;
  index: number;
  low: number;
  next: number;
}

/**
 * Tarjan's algorithm from `start`, with an explicit stack so a long import chain
 * cannot overflow the call stack. A component is closed only after everything it
 * reaches has been read, so its id is final and later calls reuse it.
 */
function closeComponents(graph: Snapshot, start: string): void {
  if (graph.components.has(start)) return;
  const indexes = new Map<string, number>();
  const open: string[] = [];
  const frames: Frame[] = [];

  const enter = (file: string): void => {
    const index = indexes.size;
    indexes.set(file, index);
    open.push(file);
    frames.push({ file, index, low: index, next: 0 });
  };

  enter(start);
  while (frames.length > 0) {
    const frame = frames[frames.length - 1]!;
    const target = edgesOf(graph, frame.file)[frame.next++];
    if (target !== undefined) {
      if (graph.components.has(target)) continue; // closed: cannot reach back here
      const seen = indexes.get(target);
      if (seen === undefined) enter(target);
      else frame.low = Math.min(frame.low, seen);
      continue;
    }
    frames.pop();
    const parent = frames[frames.length - 1];
    if (parent) parent.low = Math.min(parent.low, frame.low);
    if (frame.low === frame.index) {
      const id = graph.components.size;
      for (const member of open.splice(open.lastIndexOf(frame.file)))
        graph.components.set(member, id);
    }
  }
}

/** Shortest import path `[from, …, to]` by breadth-first search, or `null`. */
function shortestPath(graph: Snapshot, from: string, to: string): string[] | null {
  const cameFrom = new Map<string, string | null>([[from, null]]);
  for (const file of cameFrom.keys()) {
    if (file === to) {
      const steps: string[] = [];
      for (let step: string | null = to; step !== null; step = cameFrom.get(step) ?? null) {
        steps.unshift(step);
      }
      return steps;
    }
    for (const target of edgesOf(graph, file)) {
      if (!cameFrom.has(target)) cameFrom.set(target, file);
    }
  }
  return null;
}

/**
 * The cycle an import `fromFile -> toFile` closes, as `[from, to, …, from]`, or
 * `null`. Both paths are absolute with forward slashes. `fromFile` may import
 * `toFile` only in an unsaved buffer; everything else is read from disk.
 */
export function findImportCycle(fromFile: string, toFile: string): string[] | null {
  if (fromFile === toFile) return [fromFile, fromFile];
  const graph = currentSnapshot();
  closeComponents(graph, fromFile);
  const sameComponent = graph.components.get(fromFile) === graph.components.get(toFile);
  // An import that is on disk but leaves the component cannot lead back.
  if (!sameComponent && edgesOf(graph, fromFile).includes(toFile)) return null;
  const back = shortestPath(graph, toFile, fromFile);
  return back ? [fromFile, ...back] : null;
}
```

4. Export it from the utilities barrel:

```diff
--- a/packages/eslint-plugin/src/utils/index.ts
+++ b/packages/eslint-plugin/src/utils/index.ts
@@ -4,3 +4,4 @@
 export * from './path-utils';
 export * from './ast-helpers';
 export * from './workspace-packages';
+export * from './import-graph';
```

5. Verify: run step 2 again and expect all tests to pass; then `pnpm --filter @harness-engineering/eslint-plugin run typecheck`. Validate.
6. Commit the three files and `tests/helpers/lint-workspace.ts`: `feat(eslint-plugin): read the import graph from disk`

### Task 4: Rewrite the rule on the graph

**Depends on:** Task 1, Task 3 | **Files:** `packages/eslint-plugin/src/rules/no-circular-deps.ts`, `packages/eslint-plugin/tests/integration/no-circular-deps-graph-state.test.ts`, `packages/eslint-plugin/tests/integration/no-circular-deps-without-typescript.test.ts`

1. Create `packages/eslint-plugin/tests/integration/no-circular-deps-graph-state.test.ts`:

```ts
// tests/integration/no-circular-deps-graph-state.test.ts
//
// A report depends on the files on disk and the linted text only: not on lint
// order, on which files are linted, or on what the process read earlier.
import * as path from 'node:path';
import type { ESLint } from 'eslint';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearImportGraph, SNAPSHOT_TTL_MS } from '../../src/utils/import-graph';
import {
  createEngine,
  createWorkspace,
  messagesByFile,
  removeWorkspace,
  writeFiles,
  type Files,
} from '../helpers/lint-workspace';

let root: string;

function setup(files: Files): ESLint {
  root = createWorkspace(files);
  return createEngine(root, { '@harness-engineering/no-circular-deps': 'error' });
}

const cycle = (...files: string[]): string => `Circular dependency detected: ${files.join(' → ')}`;

beforeEach(() => {
  clearImportGraph();
});

afterEach(() => {
  vi.restoreAllMocks();
  removeWorkspace(root);
});

describe('no-circular-deps graph state', () => {
  it('gives a file the same report alone, with the others, and in either order', async () => {
    const x = 'src/x.ts';
    const y = 'src/y.ts';
    const engine = setup({ [x]: "import './y';\n", [y]: "import './x';\n" });
    const expected = { [x]: [cycle(x, y, x)], [y]: [cycle(y, x, y)] };
    const run = async (...files: string[]) => {
      clearImportGraph();
      const messages: Record<string, string[]> = {};
      for (const file of files) {
        Object.assign(messages, messagesByFile(root, await engine.lintFiles([file])));
      }
      return messages;
    };
    expect(await run(x)).toEqual({ [x]: expected[x] });
    expect(await run(y)).toEqual({ [y]: expected[y] });
    expect(await run(x, y)).toEqual(expected);
    expect(await run(y, x)).toEqual(expected);
  });

  it('stops reporting a cycle fixed in another file once the snapshot has expired', async () => {
    const x = 'src/x.ts';
    const engine = setup({ [x]: "import './y';\n", 'src/y.ts': "import './x';\n" });
    const start = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(start);
    const lintX = async () => messagesByFile(root, await engine.lintFiles([x]))[x];

    expect(await lintX()).toHaveLength(1);
    writeFiles(root, { 'src/y.ts': 'export const fixed = true;\n' });
    clock.mockReturnValue(start + SNAPSHOT_TTL_MS);
    expect(await lintX()).toEqual([]);
  });

  it('reports an import that exists only in the linted text', async () => {
    const x = 'src/x.ts';
    const y = 'src/y.ts';
    const engine = setup({ [x]: 'export {};\n', [y]: "import './x';\n" });
    const results = await engine.lintText("import './y';\n", {
      filePath: path.join(root, 'src', 'x.ts'),
    });
    expect(messagesByFile(root, results)).toEqual({ [x]: [cycle(x, y, x)] });
  });
});
```

2. Create `packages/eslint-plugin/tests/integration/no-circular-deps-without-typescript.test.ts`:

```ts
// tests/integration/no-circular-deps-without-typescript.test.ts
//
// A rule that cannot read imports must fail loudly, not report a clean file.
import { afterEach, expect, it, vi } from 'vitest';
import { createEngine, createWorkspace, removeWorkspace } from '../helpers/lint-workspace';

vi.mock('node:module', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:module')>()),
  createRequire: () => (id: string) => {
    throw new Error(`Cannot find module '${id}'`);
  },
}));

let root: string;

afterEach(() => {
  removeWorkspace(root);
});

it('fails the lint with an error that names typescript', async () => {
  root = createWorkspace({ 'src/x.ts': "import './y';\n", 'src/y.ts': 'export {};\n' });
  const engine = createEngine(root, { '@harness-engineering/no-circular-deps': 'error' });
  await expect(engine.lintFiles(['src/x.ts'])).rejects.toThrow(
    /"typescript" package, which could not be loaded/
  );
});
```

3. Run `pnpm --filter @harness-engineering/eslint-plugin exec vitest run tests/integration/no-circular-deps`. Expect failures in all three files.
4. Replace the whole of `packages/eslint-plugin/src/rules/no-circular-deps.ts`:

```ts
// src/rules/no-circular-deps.ts
import { ESLintUtils, type TSESTree } from '@typescript-eslint/utils';
import * as path from 'path';
import { findImportCycle, resolveImport, toPosix } from '../utils/import-graph';

const createRule = ESLintUtils.RuleCreator(
  (name) => `https://github.com/harness-engineering/eslint-plugin/blob/main/docs/rules/${name}.md`
);

type MessageIds = 'circularDep';

/** `import { type A, type B } from './x'` is erased, like `import type`. */
function isErasedImport(node: TSESTree.ImportDeclaration): boolean {
  if (node.importKind === 'type') return true;
  return (
    node.specifiers.length > 0 &&
    node.specifiers.every((s) => s.type === 'ImportSpecifier' && s.importKind === 'type')
  );
}

function isErasedExport(node: TSESTree.ExportNamedDeclaration): boolean {
  if (node.exportKind === 'type') return true;
  return node.specifiers.length > 0 && node.specifiers.every((s) => s.exportKind === 'type');
}

export default createRule<[], MessageIds>({
  name: 'no-circular-deps',
  meta: {
    type: 'problem',
    docs: {
      description: 'Detect circular import dependencies',
    },
    messages: {
      circularDep: 'Circular dependency detected: {{cycle}}',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    if (!path.isAbsolute(context.filename)) return {}; // text linted without a file name
    const currentFile = toPosix(context.filename);

    function check(node: TSESTree.Node, source: TSESTree.Node | null): void {
      if (source?.type !== 'Literal' || typeof source.value !== 'string') return;
      const target = resolveImport(source.value, context.filename);
      const cycle = target && findImportCycle(currentFile, target);
      if (!cycle) return;
      const names = cycle.map((file) => path.relative(context.cwd, file).replaceAll('\\', '/'));
      context.report({ node, messageId: 'circularDep', data: { cycle: names.join(' → ') } });
    }

    return {
      ImportDeclaration(node) {
        if (!isErasedImport(node)) check(node, node.source);
      },
      ExportNamedDeclaration(node) {
        if (!isErasedExport(node)) check(node, node.source);
      },
      ExportAllDeclaration(node) {
        if (node.exportKind !== 'type') check(node, node.source);
      },
      TSImportEqualsDeclaration(node) {
        const reference = node.moduleReference;
        if (node.importKind === 'type' || reference.type !== 'TSExternalModuleReference') return;
        check(node, reference.expression);
      },
    };
  },
});
```

5. Verify: run step 3 again and expect all tests to pass; then `pnpm --filter @harness-engineering/eslint-plugin run typecheck`. Validate.
6. Commit the rule, its three integration tests and the deletion from Task 1: `fix(eslint-plugin): make no-circular-deps detect cycles`

### Task 5: Match project-relative patterns in `require-boundary-schema`

**Depends on:** Task 1 | **Files:** `packages/eslint-plugin/src/rules/require-boundary-schema.ts`, `packages/eslint-plugin/tests/integration/require-boundary-schema.test.ts`

1. Create `packages/eslint-plugin/tests/integration/require-boundary-schema.test.ts`:

```ts
// tests/integration/require-boundary-schema.test.ts
import { afterEach, expect, it } from 'vitest';
import {
  createEngine,
  createWorkspace,
  messagesByFile,
  removeWorkspace,
} from '../helpers/lint-workspace';

let root: string;

afterEach(() => {
  removeWorkspace(root);
});

it.each(['packages/app/src/api/**', 'src/api/**'])(
  'require-boundary-schema reports a file matched by %s',
  async (pattern) => {
    const code = 'export function create(input: unknown) {\n  return input;\n}\n';
    root = createWorkspace({
      'harness.config.json': JSON.stringify({
        version: 1,
        boundaries: { requireSchema: [pattern] },
      }),
      'packages/app/src/api/users.ts': code,
      'packages/app/src/other.ts': code,
    });
    const engine = createEngine(root, { '@harness-engineering/require-boundary-schema': 'error' });
    expect(messagesByFile(root, await engine.lintFiles(['.']))).toEqual({
      'packages/app/src/api/users.ts': [expect.stringContaining('"create"')],
      'packages/app/src/other.ts': [],
    });
  }
);
```

2. Run `pnpm --filter @harness-engineering/eslint-plugin exec vitest run require-boundary-schema`. Expect one failure, the `packages/app/src/api/**` case.
3. Implement:

```diff
--- a/packages/eslint-plugin/src/rules/require-boundary-schema.ts
+++ b/packages/eslint-plugin/src/rules/require-boundary-schema.ts
@@ -1,6 +1,6 @@
 // src/rules/require-boundary-schema.ts
 import { ESLintUtils, AST_NODE_TYPES, type TSESTree } from '@typescript-eslint/utils';
-import { getConfig } from '../utils/config-loader';
+import { getConfig, getConfigRoot } from '../utils/config-loader';
 import { matchesPattern, normalizePath } from '../utils/path-utils';
 import { hasZodValidation } from '../utils/ast-helpers';

@@ -22,8 +22,13 @@
   return fn;
 }

-function isFileInBoundary(filePath: string, patterns: string[]): boolean {
-  return patterns.some((pattern) => matchesPattern(filePath, pattern));
+/** Patterns may start at the project root (`packages/app/src/api/**`) or at `src/`. */
+function isFileInBoundary(filename: string, patterns: string[]): boolean {
+  const candidates = [
+    normalizePath(filename, getConfigRoot(filename) ?? undefined),
+    normalizePath(filename),
+  ];
+  return patterns.some((pattern) => candidates.some((file) => matchesPattern(file, pattern)));
 }

 function checkBoundaryExport(
@@ -61,9 +66,7 @@
       return {}; // No-op if no boundaries configured
     }

-    const filePath = normalizePath(context.filename);
-
-    if (!isFileInBoundary(filePath, config.boundaries.requireSchema)) {
+    if (!isFileInBoundary(context.filename, config.boundaries.requireSchema)) {
       return {}; // Not a boundary file
     }
```

4. Verify: run step 2 again and expect all tests to pass, the existing `tests/rules/require-boundary-schema.test.ts` included. Validate.
5. Commit both files: `fix(eslint-plugin): match project-relative boundary patterns`

### Task 6: The can-fire gate

**Depends on:** Task 4, Task 5 | **Files:** `packages/eslint-plugin/tests/integration/can-fire.fixtures.ts`, `packages/eslint-plugin/tests/integration/can-fire.test.ts`

1. Create `packages/eslint-plugin/tests/integration/can-fire.fixtures.ts`:

```ts
// tests/integration/can-fire.fixtures.ts
//
// One firing and one silent source per rule. can-fire.test.ts lints both with
// the real engine, so a rule that cannot report anything cannot ship.
//
// The sources are strings written to a temporary workspace, not committed files:
// a committed cycle, focused test or shell command would be reported by this
// repository's own scanners.
import type { Files } from '../helpers/lint-workspace';

/** One linted source, and the other files it needs on disk. */
export interface FixtureCase {
  /** Workspace-relative path of the linted file. Default: {@link DEFAULT_FILE}. */
  file?: string;
  code: string;
  extraFiles?: Files;
}

export interface CanFireFixture {
  fires: FixtureCase;
  silent: FixtureCase;
  /** Rule options, for both cases. */
  options?: unknown[];
}

export const DEFAULT_FILE = 'packages/app/src/index.ts';

/** The two-package workspace every case is linted in. */
export const BASE_WORKSPACE: Files = {
  'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n",
  'packages/app/package.json': JSON.stringify({ name: '@can-fire/app', main: './dist/index.js' }),
  'packages/lib/package.json': JSON.stringify({ name: '@can-fire/lib', main: './dist/index.js' }),
  'packages/app/src/index.ts': 'export const app = 1;\n',
  'packages/lib/src/index.ts': 'export const lib = 1;\n',
  'harness.config.json': JSON.stringify({
    version: 1,
    layers: [
      { name: 'lib', pattern: 'packages/lib/src/**', allowedDependencies: [] },
      { name: 'app', pattern: 'packages/app/src/**', allowedDependencies: ['lib'] },
    ],
    forbiddenImports: [{ from: 'packages/lib/src/**', disallow: ['react'] }],
    boundaries: { requireSchema: ['packages/app/src/api/**'] },
  }),
};

export const canFireFixtures: Record<string, CanFireFixture> = {
  'enforce-doc-exports': {
    fires: { code: 'export function load(): void {}\n' },
    silent: { code: '/** Loads it. */\nexport function load(): void {}\n' },
  },
  'no-circular-deps': {
    fires: {
      code: "import { lib } from '@can-fire/lib';\nexport const app = () => lib;\n",
      extraFiles: {
        'packages/lib/src/index.ts':
          "import { app } from '@can-fire/app';\nexport const lib = () => app;\n",
      },
    },
    silent: { code: "import { lib } from '@can-fire/lib';\nexport const app = () => lib;\n" },
  },
  'no-disabled-tests': {
    fires: { code: "xit('adds', () => {});\n" },
    silent: { code: "it('adds', () => {});\n" },
  },
  'no-empty-describe': {
    fires: { code: "describe('sum', () => {});\n" },
    silent: { code: "describe('sum', () => {\n  it('adds', () => {});\n});\n" },
  },
  'no-focused-tests': {
    fires: { code: "it.only('adds', () => {});\n" },
    silent: { code: "it('adds', () => {});\n" },
  },
  'no-forbidden-imports': {
    fires: { file: 'packages/lib/src/index.ts', code: "import 'react';\n" },
    silent: { file: 'packages/lib/src/index.ts', code: "import 'zod';\n" },
  },
  'no-hardcoded-path-separator': {
    fires: { code: "export const inSrc = (file: string) => file.includes('/src/');\n" },
    silent: { code: "export const inSrc = (file: string) => file.includes('src');\n" },
  },
  'no-hardcoded-test-count': {
    fires: { code: 'expect(items).toHaveLength(21);\n' },
    silent: { code: 'expect(items).toHaveLength(names.length);\n' },
  },
  'no-layer-violation': {
    options: [{ resolveWorkspacePackages: true }],
    fires: { file: 'packages/lib/src/index.ts', code: "import '@can-fire/app';\n" },
    silent: { file: 'packages/app/src/index.ts', code: "import '@can-fire/lib';\n" },
  },
  'no-nested-loops-in-critical': {
    fires: {
      code: '// @perf-critical\nfunction scan(rows: number[][]) {\n  for (const row of rows) for (const cell of row) use(cell);\n}\n',
    },
    silent: {
      code: '// @perf-critical\nfunction scan(row: number[]) {\n  for (const cell of row) use(cell);\n}\n',
    },
  },
  'no-process-env-in-spawn': {
    fires: { code: "spawn('node', [], { env: process.env });\n" },
    silent: { code: "spawn('node', [], { env: { PATH: process.env.PATH } });\n" },
  },
  'no-process-exit': {
    fires: { code: 'process.exit(1);\n' },
    silent: { code: 'process.exitCode = 1;\n' },
  },
  'no-skipped-tests': {
    fires: { code: "it.skip('adds', () => {});\n" },
    silent: { code: "it('adds', () => {});\n" },
  },
  'no-spread-in-variadic': {
    fires: { code: 'export const top = (values: number[]) => Math.max(...values);\n' },
    silent: { code: 'export const top = (a: number, b: number) => Math.max(a, b);\n' },
  },
  'no-sync-io-in-async': {
    fires: { code: "export async function read() {\n  return fs.readFileSync('a.txt');\n}\n" },
    silent: { code: "export function read() {\n  return fs.readFileSync('a.txt');\n}\n" },
  },
  'no-unbounded-array-chains': {
    fires: { code: 'export const out = rows.filter(a).map(b).sort(c);\n' },
    silent: { code: 'export const out = rows.filter(a).map(b);\n' },
  },
  'no-undefined-optional-assignment': {
    fires: { code: 'export const wrap = (v: string | undefined) => ({ field: v });\n' },
    silent: { code: 'export const wrap = (v: string) => ({ field: v });\n' },
  },
  'no-unix-shell-command': {
    fires: { code: "execSync('rm -rf out');\n" },
    silent: { code: "execSync('node build.js');\n" },
  },
  'prefer-execfile-over-exec': {
    fires: { code: "execSync('node build.js');\n" },
    silent: { code: "execFileSync('node', ['build.js']);\n" },
  },
  'require-boundary-schema': {
    fires: {
      file: 'packages/app/src/api/users.ts',
      code: 'export function create(input: unknown) {\n  return input;\n}\n',
    },
    silent: {
      file: 'packages/app/src/api/users.ts',
      code: 'export function create(input: unknown) {\n  return UserSchema.parse(input);\n}\n',
    },
  },
  'require-path-normalization': {
    fires: { code: 'export const rel = path.relative(from, to);\n' },
    silent: { code: "export const rel = path.relative(from, to).replaceAll('\\\\', '/');\n" },
  },
};
```

2. Create `packages/eslint-plugin/tests/integration/can-fire.test.ts`. A second rule, `linted`, reports on every parsed file, so a silent result counts only when the file reached the rules:

```ts
// tests/integration/can-fire.test.ts
//
// The can-fire gate: every rule in the plugin must report its firing fixture and
// stay quiet on its silent one, through the real ESLint engine on real files.
// A new rule needs an entry in can-fire.fixtures.ts.
import type { Rule } from 'eslint';
import { describe, expect, it } from 'vitest';
import plugin from '../../src/index';
import {
  createEngine,
  createWorkspace,
  removeWorkspace,
  type Rules,
} from '../helpers/lint-workspace';
import {
  BASE_WORKSPACE,
  canFireFixtures,
  DEFAULT_FILE,
  type CanFireFixture,
  type FixtureCase,
} from './can-fire.fixtures';

/** Reports every file whose syntax tree reached the rules. */
const linted: Rule.RuleModule = {
  create: (context) => ({
    Program(node) {
      context.report({ node, message: 'linted' });
    },
  }),
};

interface CaseResult {
  /** Reports of the rule under test. */
  reports: string[];
  /** Why the result proves nothing: the file was ignored or did not parse. */
  invalid: string[];
}

async function runCase(
  rules: Rules,
  name: string,
  options: unknown[],
  fixture: FixtureCase
): Promise<CaseResult> {
  const file = fixture.file ?? DEFAULT_FILE;
  const root = createWorkspace({ ...BASE_WORKSPACE, ...fixture.extraFiles, [file]: fixture.code });
  try {
    const ruleId = `@harness-engineering/${name}`;
    const engine = createEngine(
      root,
      { [ruleId]: ['error', ...options], '@harness-engineering/linted': 'error' },
      { ...rules, linted }
    );
    const messages = (await engine.lintFiles([file])).flatMap((result) => result.messages);
    const reports = messages.filter((m) => m.ruleId === ruleId).map((m) => m.message);
    const reached = messages.some((m) => m.ruleId === '@harness-engineering/linted');
    // ESLint's own messages (file ignored, parse error) carry no rule id.
    const invalid = messages.filter((m) => m.ruleId === null).map((m) => m.message);
    if (!reached && invalid.length === 0) invalid.push('the file was not linted');
    return { reports, invalid };
  } finally {
    removeWorkspace(root);
  }
}

/** Everything wrong with one rule's fixture; empty when the rule can fire and can stay quiet. */
async function fixtureProblems(
  rules: Rules,
  name: string,
  fixture: CanFireFixture | undefined
): Promise<string[]> {
  if (!fixture) return [`${name}: no fixture in can-fire.fixtures.ts`];
  const options = fixture.options ?? [];
  const fires = await runCase(rules, name, options, fixture.fires);
  const silent = await runCase(rules, name, options, fixture.silent);
  return [
    ...fires.invalid.map((m) => `${name}: firing fixture is invalid: ${m}`),
    ...silent.invalid.map((m) => `${name}: silent fixture is invalid: ${m}`),
    ...(fires.reports.length === 0 ? [`${name}: firing fixture reports nothing`] : []),
    ...silent.reports.map((m) => `${name}: silent fixture reports: ${m}`),
  ];
}

describe('every rule can fire', () => {
  const rules = plugin.rules as Rules;

  it('has a fixture for every rule and no fixture for a rule that is gone', () => {
    expect(Object.keys(canFireFixtures).sort()).toEqual(Object.keys(rules).sort());
  });

  it.each(Object.keys(rules))('%s', async (name) => {
    expect(await fixtureProblems(rules, name, canFireFixtures[name])).toEqual([]);
  });
});

describe('the gate itself can fire', () => {
  const inert: Rule.RuleModule = { create: () => ({}) };
  const code = 'export const x = 1;\n';
  const pair: CanFireFixture = { fires: { code }, silent: { code } };

  it('rejects a rule without a fixture', async () => {
    expect(await fixtureProblems({ inert }, 'inert', undefined)).toEqual([
      'inert: no fixture in can-fire.fixtures.ts',
    ]);
  });

  it('rejects a rule that reports nothing', async () => {
    expect(await fixtureProblems({ inert }, 'inert', pair)).toEqual([
      'inert: firing fixture reports nothing',
    ]);
  });

  it('rejects a silent fixture that reports something', async () => {
    expect(await fixtureProblems({ noisy: linted }, 'noisy', pair)).toEqual([
      'noisy: silent fixture reports: linted',
    ]);
  });

  it('rejects a silent fixture that was ignored or does not parse', async () => {
    const ignored = { file: 'packages/app/src/notes.txt', code };
    const broken = { code: 'export const = ;\n' };
    for (const silent of [ignored, broken]) {
      const problems = await fixtureProblems({ noisy: linted }, 'noisy', { ...pair, silent });
      expect(problems).toEqual([expect.stringContaining('noisy: silent fixture is invalid: ')]);
    }
  });
});
```

3. Prove the gate catches the original defect: `git show 582f9e661:packages/eslint-plugin/src/rules/no-circular-deps.ts > packages/eslint-plugin/src/rules/no-circular-deps.ts`, run `pnpm --filter @harness-engineering/eslint-plugin exec vitest run tests/integration/can-fire.test.ts`, and expect exactly one failure, `no-circular-deps: firing fixture reports nothing`. Restore it with `git checkout -- packages/eslint-plugin/src/rules/no-circular-deps.ts` (Task 4 is committed).
4. Verify: `pnpm --filter @harness-engineering/eslint-plugin run test` passes in full. Validate.
5. Commit both files: `test(eslint-plugin): require every rule to fire through the engine`

### Task 7: Documentation and changeset

**Depends on:** Task 6 | **Files:** `docs/reference/eslint-rules.md`, `docs/api/eslint-plugin.md`, `docs/reference/api/eslint-plugin.md`, `docs/reference/source-map.md`, `packages/eslint-plugin/README.md`, `.changeset/no-circular-deps-can-fire.md` | **Category:** integration

More than three files, because every edit is fixed text with no decision left. There is no code, so no test step.

1. `docs/reference/eslint-rules.md`, section `no-circular-deps`. Replace the sentence under the heading with:

```markdown
Reports an import that is part of a cycle, within a package or between workspace packages. The import graph is read from disk on demand, so the result does not depend on lint order or on which files are linted.
```

Replace the "What it detects" paragraph with:

```markdown
**What it detects:** An `import`, `export … from` or `import x = require()` whose target leads back to the importing file. Relative specifiers are followed with or without an extension, through `.js` specifiers that stand for TypeScript files, and to `index` files. A specifier that names a workspace package (`@scope/pkg`) is followed to that package's source. The message names the whole cycle, relative to the working directory.
```

In the violation example, replace the `ERROR` comment text with `Circular dependency detected: src/b.ts → src/a.ts → src/b.ts`, and add `// ERROR: Circular dependency detected: src/a.ts → src/b.ts → src/a.ts` to the import in `src/a.ts`. After the "Correct" example, add:

```markdown
**Not reported:**

- Type-only imports and exports (`import type`, `export type`, or a list where every name is marked `type`): the compiler erases them. `harness check-deps` does count them, so it can report a cycle this rule does not.
- `tsconfig` `paths` aliases, dynamic `import()` and `require()` calls: they are not followed.

**Notes:**

- The rule needs the `typescript` peer dependency. If it cannot be loaded, the lint fails with an error that says so.
- In an editor, a cycle fixed in another file can still be reported for up to five seconds.
- ESLint's `--cache` keeps a file's old result when only the other half of a cycle changes. The edited file is always linted again, so a new cycle is still reported.
```

2. Same file, section `require-boundary-schema`. After the "What it detects" paragraph, add:

```markdown
Patterns are matched against the path relative to `harness.config.json` (`packages/app/src/api/**`) and against the path from `src/` onward (`src/api/**`, which matches in every package).
```

3. Same file, "Maintaining This List". Replace its last sentence and the "Last Updated" line:

```markdown
When you add a rule, add a firing and a silent source to [`can-fire.fixtures.ts`](../../packages/eslint-plugin/tests/integration/can-fire.fixtures.ts) (the test suite fails without them), a section here and a row to the summary table above.
```

```markdown
_Last Updated: 2026-12-31_
```

4. `docs/api/eslint-plugin.md`. Replace the `no-circular-deps` body and append to the `require-boundary-schema` body, in that order:

```markdown
Reports imports that are part of a cycle, within a package or between workspace packages. Type-only imports are ignored. See the [rule reference](../reference/eslint-rules.md#no-circular-deps).
```

```markdown
Patterns in `boundaries.requireSchema` may start at the project root or at `src/`.
```

5. `packages/eslint-plugin/README.md`. Change the `no-circular-deps` description from `Detect circular dependencies` to `Detect import cycles within and between workspace packages`. After the Boundary Rules table, add:

```markdown
Patterns in `boundaries.requireSchema` may start at the project root (`packages/app/src/api/**`) or at `src/` (`src/api/**`).
```

6. `docs/reference/api/eslint-plugin.md` has no generator in the repository and lists 19 of 30 modules. Rebuild the list from the files:

```bash
node --input-type=module -e '
import fs from "node:fs";
const page = "docs/reference/api/eslint-plugin.md";
const src = "packages/eslint-plugin/src";
const files = fs.readdirSync(src, { recursive: true }).map((f) => f.replaceAll("\\", "/")).filter((f) => f.endsWith(".ts")).sort();
const head = fs.readFileSync(page, "utf-8").split("## Modules")[0].replace(/\d+ source modules/, files.length + " source modules");
fs.writeFileSync(page, head + "## Modules\n\n" + files.map((f) => "- [`" + f + "`](../../../" + src + "/" + f + ")").join("\n") + "\n");
'
```

Expect "30 source modules" and an entry for `utils/import-graph.ts`.

7. `docs/reference/source-map.md`. The deleted test is linked there. Replace that line with:

```markdown
- [packages/eslint-plugin/tests/integration/no-circular-deps.test.ts](../../packages/eslint-plugin/tests/integration/no-circular-deps.test.ts)
```

8. Create `.changeset/no-circular-deps-can-fire.md`:

```markdown
---
'@harness-engineering/eslint-plugin': minor
---

`no-circular-deps` now detects import cycles. Before, it could not report one in an ordinary TypeScript project. It follows relative imports, re-exports and workspace package names, reads the import graph from disk, and ignores type-only imports. Both presets already set it to `error`, so **lint can newly fail** on a project that has cycles. To fix them gradually, lower the severity: `'@harness-engineering/no-circular-deps': 'warn'`.

`require-boundary-schema` now also matches patterns that start at the project root, such as `packages/app/src/api/**`. Such a pattern never matched before, so it can newly report too.
```

9. Verify: `npx prettier --check docs/reference/eslint-rules.md docs/api/eslint-plugin.md docs/reference/api/eslint-plugin.md docs/reference/source-map.md packages/eslint-plugin/README.md .changeset/no-circular-deps-can-fire.md`, then `git grep -n "rules/no-circular-deps.test.ts" -- docs/reference` prints nothing. Validate.
10. Commit the six files: `docs(eslint-plugin): describe cycle detection and the can-fire gate`

### Task 8: Measure lint time and list this repository's cycles

[checkpoint:decision] only if the overhead is 15% or more, or a cycle is found.

**Depends on:** Task 7 | **Files:** none in the repository | **Category:** nfr

1. Build: `pnpm --filter @harness-engineering/eslint-plugin run build`
2. Create `measure.mjs` in the session scratchpad, not in the repository. It lints one package as its own `lint` script does, with this repository's config and only the severity of `no-circular-deps` changed:

```js
// Usage: node measure.mjs <repo> <plugin dist/index.js> <package> <off|on|probe>
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, pluginPath, pkg, mode] = process.argv.slice(2);
const load = async (file) => import(pathToFileURL(file).href);
const eslintModule = await load(createRequire(path.join(repo, 'package.json')).resolve('eslint'));
const { ESLint } = eslintModule.default ?? eslintModule;
const base = (await load(path.join(repo, 'eslint.config.js'))).default;
const plugin = (await load(pluginPath)).default;

const ruleId = '@harness-engineering/no-circular-deps';
// The repository config, with its globs made relative to the package (each package lints itself).
const config = base.map(({ files, ...block }) => ({
  ...block,
  ...(files && { files: files.map((glob) => glob.replace(/^packages\/\*\//, '')) }),
  ...(block.plugins?.['@harness-engineering'] && {
    plugins: { '@harness-engineering': plugin },
    rules: { ...block.rules, [ruleId]: mode === 'off' ? 'off' : 'warn' },
  }),
}));

const cwd = path.join(repo, 'packages', pkg);
process.chdir(cwd);
const eslint = new ESLint({ cwd, overrideConfigFile: true, overrideConfig: config });
const start = performance.now();
let results;
if (mode === 'probe') {
  // types is below core, so this unsaved import closes a real cross-package cycle.
  const filePath = path.join(cwd, 'src', 'index.ts');
  const text = `import '@harness-engineering/core';\n${fs.readFileSync(filePath, 'utf-8')}`;
  results = await eslint.lintText(text, { filePath });
} else {
  results = await eslint.lintFiles(['src']);
}
const ms = Math.round(performance.now() - start);
const messages = results.flatMap((r) => r.messages.map((m) => ({ ...m, file: r.filePath })));
const cycles = messages
  .filter((m) => m.ruleId === ruleId)
  .map((m) => `${path.relative(repo, m.file).replaceAll('\\', '/')}:${m.line} ${m.message}`);
const fatal = messages.filter((m) => m.ruleId === null).length;
console.log(JSON.stringify({ pkg, mode, ms, files: results.length, fatal, cycles }));
```

3. Prove the measured rule is live: `node <scratchpad>/measure.mjs "$PWD" "$PWD/packages/eslint-plugin/dist/index.js" types probe`. Expect one cycle, `src/index.ts → ../core/src/index.ts → src/index.ts`. Without it, an empty cycle list means nothing.
4. Measure, in the background if the shell has a two-minute limit (the three rounds took just over two minutes in the trial):

```bash
for round in 1 2 3; do
  for pkg in burn cli core dashboard eslint-plugin graph intelligence linter-gen local-models orchestrator signals stats types; do
    for mode in off on; do
      node <scratchpad>/measure.mjs "$PWD" "$PWD/packages/eslint-plugin/dist/index.js" $pkg $mode >> <scratchpad>/runs.jsonl
    done
  done
done
```

5. Summarise:

```bash
node -e '
const runs = require("fs").readFileSync(process.argv[1], "utf8").trim().split("\n").map(JSON.parse);
const median = (pkg, mode) => runs.filter((r) => r.pkg === pkg && r.mode === mode).map((r) => r.ms).sort((a, b) => a - b)[1];
const sum = (mode) => [...new Set(runs.map((r) => r.pkg))].reduce((total, pkg) => total + median(pkg, mode), 0);
const off = sum("off"), on = sum("on");
console.log({ off, on, overhead: ((on / off - 1) * 100).toFixed(1) + "%", fatal: runs.reduce((n, r) => n + r.fatal, 0) });
console.log([...new Set(runs.flatMap((r) => r.cycles))]);
' <scratchpad>/runs.jsonl
```

6. Verify: overhead is below 15% and `fatal` is 0. Record both totals, the percentage and the cycle list in the session handoff for the pull request text.
7. If cycles are listed, report them as concerns; do not refactor them here. If overhead is 15% or more, stop and report the per-package medians.
8. Final checks: `pnpm --filter @harness-engineering/eslint-plugin run test`, `pnpm --filter @harness-engineering/eslint-plugin run lint`, `pnpm --filter @harness-engineering/eslint-plugin run typecheck`, `node packages/cli/dist/bin/harness.js check-deps`, and `node packages/cli/dist/bin/harness.js check-arch 2>&1 | grep eslint-plugin` shows nothing new. Nothing to commit.

## Checkpoints

One, conditional: Task 8, decision, when overhead is 15% or more or a cycle is found.

## Concerns

- The rule reports no cycles in this repository today. `lint-staged` runs ESLint with `--max-warnings 0`, so a cycle added later blocks the commit here even though the severity is `warn`.
- Adopters can see new lint errors after a minor release (spec D8). The changeset says so and gives the way to lower the severity.
- The plan keeps the spec's snapshot with a fixed age, so a long lint rebuilds the graph every five seconds. The measured 6.0% includes those rebuilds.

## Decisions

- Skeleton, plan sign-off and NFR defaults: default taken under the operator's standing instruction. No human reviewed this plan.
- `no-layer-violation` uses its `resolveWorkspacePackages` option in the gate, because following package names is off by default and changing that is a spec non-goal. Existing unit tests cover its relative imports.
- The plan is not committed at planning time, by instruction.
