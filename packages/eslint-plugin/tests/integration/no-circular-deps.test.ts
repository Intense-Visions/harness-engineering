// tests/integration/no-circular-deps.test.ts
//
// The rule against real files, through the real engine. Nothing here touches
// the rule's internal state: a test that seeds the graph passes on a rule that
// cannot build one.
import * as fs from 'node:fs';
import * as path from 'node:path';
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
    ['export import = require', "export import y = require('./y');\n"],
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

  it.each([
    [9, 'f0 → f1 → f2 → f3 → f4 → f5 → f6 → f7 → f8 → f0'],
    [12, 'f0 → f1 → f2 → f3 → f4 → … (4 more) … → f9 → f10 → f11 → f0'],
  ])('names at most ten files of a cycle through %i', async (length, names) => {
    const files: Files = {};
    for (let i = 0; i < length; i++) files[`f${i}.ts`] = `import './f${(i + 1) % length}';\n`;
    const messages = await lint(files);
    expect(messages['f0.ts']).toEqual([cycle(names.replaceAll(/f\d+/g, '$&.ts'))]);
  });

  it('keeps a line break in a file name out of the message', async (context) => {
    if (process.platform === 'win32') context.skip(); // no such names there
    const messages = await lint({
      'x.ts': "import './a\\nb/y';\n",
      'a\nb/y.ts': "import '../x';\n",
    });
    expect(messages['x.ts']).toEqual([cycle('x.ts', 'a?b/y.ts', 'x.ts')]);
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
    ['an empty import list', "import {} from './y';\nexport type X = 1;\n"],
    ['an empty re-export list', "export {} from './y';\nexport type X = 1;\n"],
    ['a re-export list of types', "export { type Y as X } from './y';\n"],
  ])('ignores a cycle that %s closes', async (_name, statement) => {
    const messages = await lint({
      'packages/a/src/x.ts': statement,
      'packages/a/src/y.ts': "import { X } from './x';\nexport type Y = X | 1;\n",
    });
    expect(messages).toEqual({ 'packages/a/src/x.ts': [], 'packages/a/src/y.ts': [] });
  });

  it.each([
    ["declare module 'ambient'", "import { b } from '@fixture/b';"],
    ["declare module 'ambient'", "export * from '@fixture/b';"],
    ['declare namespace Ambient', "import b = require('@fixture/b');"],
    ['declare namespace Ambient', "export import b = require('@fixture/b');"],
  ])('ignores an import nested in %s: %s', async (block, statement) => {
    const a = 'packages/a/src/index.ts';
    const b = 'packages/b/src/index.ts';
    const messages = await lint({
      [a]: `${block} {\n  ${statement}\n}\nexport const a = 1;\n`,
      [b]: "export { a as b } from '@fixture/a';\n",
    });
    expect(messages).toEqual({ [a]: [], [b]: [] });
  });

  it.each(['import', 'export'])('counts %s {} from in a JavaScript file', async (keyword) => {
    const x = 'packages/a/src/x.ts';
    const messages = await lint({
      [x]: "import './y';\n",
      'packages/a/src/y.js': `${keyword} {} from './x';\n`,
    });
    expect(messages).toEqual({
      [x]: [cycle(x, 'packages/a/src/y.js', x)],
      'packages/a/src/y.js': [cycle('packages/a/src/y.js', x, 'packages/a/src/y.js')],
    });
  });

  it.each([
    [
      'import type = require',
      'y.ts',
      "import type x = require('./x');\nexport type Y = typeof x;\n",
    ],
    ['import type in a JavaScript file', 'y.js', "import type { X } from './x';\n"],
    ['a declaration file', 'y.d.ts', "import './x';\nexport declare const y: 1;\n"],
  ])('ignores a cycle closed by %s', async (_name, file, code) => {
    const messages = await lint({
      'packages/a/src/x.ts': `import './${file.replace(/\.(js|ts)$/, '')}';\n`,
      [`packages/a/src/${file}`]: code,
    });
    expect(Object.values(messages)).toEqual([[], []]);
  });

  it('reports a cycle through a member that has a workspaces field itself', async () => {
    const a = 'packages/a/src/index.ts';
    const b = 'packages/b/src/index.ts';
    const manifest = { name: '@fixture/a', main: './dist/index.js', workspaces: ['plugins/*'] };
    const messages = await lint({
      'packages/a/package.json': JSON.stringify(manifest),
      [a]: "import '@fixture/b';\n",
      [b]: "import '@fixture/a';\n",
    });
    expect(messages).toEqual({ [a]: [cycle(a, b, a)], [b]: [cycle(b, a, b)] });
  });

  it('does nothing for text linted without a file name', async () => {
    root = createWorkspace({});
    const engine = createEngine(root, { '@harness-engineering/no-circular-deps': 'error' });
    const [result] = await engine.lintText("import './x';\n");
    expect(result?.messages).toEqual([]);
  });

  it.each(['ts', 'js'])(
    'reads a .%s file with a comment the JSDoc scanner hangs on',
    async (ext) => {
      root = createWorkspace({
        'x.ts': "import './y';\n",
        [`y.${ext}`]: "/** @param x-*/\nimport './x';\n/**Section----*/\nexport const y = 1;\n",
      });
      const engine = createEngine(root, { '@harness-engineering/no-circular-deps': 'error' });
      const messages = messagesByFile(root, await engine.lintFiles(['x.ts']));
      expect(messages).toEqual({ 'x.ts': [cycle('x.ts', `y.${ext}`, 'x.ts')] });
    }
  );

  it('leaves the parser usable for the next file after one nested too deeply', async () => {
    let n = 0;
    // The parser remembers each `(` that starts no arrow function, by position.
    const depth = 100_000;
    root = createWorkspace({
      'a.ts': "import './deep';\n",
      'b.ts': 'export const b = (x) => x;\n'.repeat(40).replaceAll(' b ', () => ` b${n++} `),
      'deep.ts': `${'(a);'.repeat(400)}\nexport const deep = ${'['.repeat(depth)}${']'.repeat(depth)};\n`,
    });
    const engine = createEngine(root, { '@harness-engineering/no-circular-deps': 'error' });
    const messages = messagesByFile(root, await engine.lintFiles(['a.ts', 'b.ts']));
    expect(messages).toEqual({ 'a.ts': [], 'b.ts': [] });
  });

  it('follows the name of the workspace root package', async () => {
    const messages = await lint({
      'package.json': JSON.stringify({ name: 'root-package' }),
      'src/index.ts': "import '@fixture/a';\n",
      'packages/a/src/index.ts': "import 'root-package';\n",
    });
    expect(Object.values(messages).flat()).toHaveLength(2);
  });

  it('takes a Node module for itself, not for a workspace package of that name', async () => {
    const messages = await lint({
      'packages/a/package.json': JSON.stringify({ name: 'events' }),
      'packages/a/src/index.ts': "import '@fixture/b';\n",
      'packages/b/src/index.ts': "import 'events';\n",
    });
    expect(Object.values(messages).flat()).toEqual([]);
  });

  it('treats a missing target and an external package as no edge', async () => {
    const x = 'packages/a/src/x.ts';
    const messages = await lint({
      [x]: "import './missing';\nimport 'node:fs';\nimport 'react';\nimport './data.json';\n",
      'packages/a/src/data.json': '{}',
    });
    expect(messages).toEqual({ [x]: [] });
  });

  it.each([
    ['a null byte', './\\0'],
    ['a name too long for the file system', `./${'x'.repeat(5_000)}`],
  ])('treats a specifier with %s as no edge', async (_name, specifier) => {
    const x = 'packages/a/src/x.ts';
    const y = 'packages/a/src/y.ts';
    const messages = await lint({
      [x]: `import '${specifier}';\nimport './y';\n`,
      [y]: `import '${specifier}';\nimport './x';\n`,
    });
    expect(messages).toEqual({ [x]: [cycle(x, y, x)], [y]: [cycle(y, x, y)] });
  });

  it('treats a symbolic link to itself as no edge', async (context) => {
    const x = 'packages/a/src/x.ts';
    root = createWorkspace({ [x]: "import './loop';\n" });
    const loop = path.join(root, 'packages', 'a', 'src', 'loop.ts');
    try {
      fs.symlinkSync(loop, loop);
    } catch {
      context.skip(); // Windows allows links only with a special privilege
    }
    const engine = createEngine(root, { '@harness-engineering/no-circular-deps': 'error' });
    expect(messagesByFile(root, await engine.lintFiles([x]))).toEqual({ [x]: [] });
  });

  it('follows a directory link to the real file, and names that file', async (context) => {
    const x = 'packages/a/src/x.ts';
    const y = 'packages/a/src/y.ts';
    root = createWorkspace({ [x]: "import './up/y';\n", [y]: "import './up/x';\n" });
    try {
      fs.symlinkSync('.', path.join(root, 'packages', 'a', 'src', 'up'), 'dir');
    } catch {
      context.skip(); // Windows allows links only with a special privilege
    }
    const engine = createEngine(root, { '@harness-engineering/no-circular-deps': 'error' });
    const expected = { [x]: [cycle(x, y, x)], [y]: [cycle(y, x, y)] };
    expect(messagesByFile(root, await engine.lintFiles([x, y]))).toEqual(expected);
  });

  it('gives a file nested too deeply for the TypeScript parser no edges', async () => {
    const x = 'packages/a/src/x.ts';
    const depth = 100_000;
    root = createWorkspace({
      [x]: "import './deep';\n",
      'packages/a/src/deep.ts': `import './x';\nexport const deep = ${'['.repeat(depth)}${']'.repeat(depth)};\n`,
    });
    const engine = createEngine(root, { '@harness-engineering/no-circular-deps': 'error' });
    expect(messagesByFile(root, await engine.lintFiles([x]))).toEqual({ [x]: [] });
  });
});
