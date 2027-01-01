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
