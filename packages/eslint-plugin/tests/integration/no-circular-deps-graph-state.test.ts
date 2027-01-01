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
