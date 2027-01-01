// tests/utils/import-graph.test.ts
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearImportGraph, findImportCycle, resolveImport } from '../../src/utils/import-graph';
import { realPath } from '../../src/utils/source-files';
import {
  createWorkspace,
  removeWorkspace,
  writeFiles,
  type Files,
} from '../helpers/lint-workspace';

let root: string;

/** Absolute graph key of a workspace-relative path. */
const key = (file: string): string => realPath(path.join(root, ...file.split('/')));

beforeEach(() => {
  clearImportGraph();
});

afterEach(() => {
  vi.restoreAllMocks();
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
    'src/old.jsx': '',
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
    ['./old.js', 'src/old.jsx'],
    ['./view.jsx', 'src/view.tsx'],
    ['./both.jsx', 'src/both.ts'],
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

  it('gives one file one path, however many links lead to it', (context) => {
    root = createWorkspace({ 'src/x.ts': '' });
    try {
      fs.symlinkSync('.', path.join(root, 'src', 'up'), 'dir');
    } catch {
      context.skip(); // Windows allows links only with a special privilege
    }
    expect(resolveImport('./up/up/x', key('src/x.ts'))).toBe(key('src/x.ts'));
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

  it('gives a file over 10 MB no edges', () => {
    root = createWorkspace({ 'x.ts': "import './big';\n", 'big.ts': "import './x';\n" });
    expect(findImportCycle(key('x.ts'), key('big.ts'))).not.toBeNull();
    clearImportGraph();
    fs.appendFileSync(path.join(root, 'big.ts'), ' '.repeat(10 * 1024 * 1024));
    expect(findImportCycle(key('x.ts'), key('big.ts'))).toBeNull();
  });

  it('gives a file that is not on disk no edges', () => {
    root = createWorkspace({ 'a.ts': "import './b';\n" });
    expect(findImportCycle(key('a.ts'), key('b.ts'))).toBeNull();
  });

  it('reuses a graph that was slow to build, and discards it much later', () => {
    root = createWorkspace({ 'a.ts': "import './b';\n", 'b.ts': "import './a';\n" });
    let now = Date.now();
    // Every reading of the clock is ten seconds after the one before it.
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 10_000));
    const lookUp = () => findImportCycle(key('a.ts'), key('b.ts'));

    expect(lookUp()).not.toBeNull();
    writeFiles(root, { 'b.ts': 'export const fixed = true;\n' });
    expect(lookUp()).not.toBeNull(); // still the first graph
    now += 60 * 60_000;
    expect(lookUp()).toBeNull();
  });
});
