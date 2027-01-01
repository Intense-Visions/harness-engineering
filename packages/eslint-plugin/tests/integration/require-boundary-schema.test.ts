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

it.each(['!packages/app/src/internal/**', '!src/internal/**'])(
  'require-boundary-schema leaves out the files %s excludes',
  async (pattern) => {
    const code = 'export function create(input: unknown) {\n  return input;\n}\n';
    root = createWorkspace({
      'harness.config.json': JSON.stringify({
        version: 1,
        boundaries: { requireSchema: [pattern] },
      }),
      'packages/app/src/internal/users.ts': code,
      'packages/app/src/other.ts': code,
    });
    const engine = createEngine(root, { '@harness-engineering/require-boundary-schema': 'error' });
    expect(messagesByFile(root, await engine.lintFiles(['.']))).toEqual({
      'packages/app/src/internal/users.ts': [],
      'packages/app/src/other.ts': [expect.stringContaining('"create"')],
    });
  }
);

it.each([
  ['a project below another src/', 'src/project/', 'packages/app/src/api/users.ts'],
  ['a project whose config file is in src/', 'src/', 'api/users.ts'],
])('require-boundary-schema matches src/ patterns in %s', async (_name, project, file) => {
  root = createWorkspace({
    [`${project}harness.config.json`]: JSON.stringify({
      version: 1,
      boundaries: { requireSchema: ['src/api/**'] },
    }),
    [project + file]: 'export function create(input: unknown) {\n  return input;\n}\n',
  });
  const engine = createEngine(root, { '@harness-engineering/require-boundary-schema': 'error' });
  const messages = messagesByFile(root, await engine.lintFiles(['.']));
  expect(Object.values(messages).flat()).toHaveLength(1);
});
