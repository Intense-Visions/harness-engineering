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
