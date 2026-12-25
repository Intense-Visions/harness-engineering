// The bins must snapshot the launch environment BEFORE `./load-project-env`
// loads a repository's `.env` into `process.env` (IV Work host confirmation,
// #2841), and must load it only through that module, which never takes a
// code-loading variable (NODE_OPTIONS, ...) from it.
// The bundle happens to evaluate core before dotenv today, so the spawned e2e
// (tests/integration/ivwork-dotenv-host.e2e.test.ts) cannot tell whether the
// bins' own snapshot is there; this pins the order the guarantee rests on.
import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

const SRC = path.join(__dirname, '../../src/bin');

describe('bins snapshot the launch environment before loading .env', () => {
  it.each(['harness.ts', 'harness-mcp.ts'])('%s imports ./launch-env first', (file) => {
    const imports = fs
      .readFileSync(path.join(SRC, file), 'utf-8')
      .split('\n')
      .filter((l) => /^import\b/.test(l));
    expect(imports[0]).toBe("import './launch-env';");
    expect(imports[1]).toBe("import './load-project-env';");
  });

  it('launch-env.ts imports nothing, so nothing can run before it', () => {
    const text = fs.readFileSync(path.join(SRC, 'launch-env.ts'), 'utf-8');
    expect(text).not.toMatch(/^import\b/m);
    expect(text).toContain("Symbol.for('harness-engineering.launch-env')");
  });
});
