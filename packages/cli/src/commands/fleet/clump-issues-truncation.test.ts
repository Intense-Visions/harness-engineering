import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const execFileSync = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:child_process')>()),
  // spawn-bound: forwards to the vi.fn above; no process is spawned.
  execFileSync,
}));

import { runClumpIssues, type ClumpIssuesOptions } from './clump-issues';

const issues = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ number: i + 1, title: 't', body: '', labels: [] }));

let dir: string;
let config: string;
beforeEach(() => {
  // A config of its own: without one the command walks up from the cwd to this repository's.
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clump-trunc-'));
  config = path.join(dir, 'harness.config.json');
  fs.writeFileSync(config, JSON.stringify({ version: 1, name: 'fixture' }));
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

function run(options: ClumpIssuesOptions) {
  const out = vi.spyOn(console, 'log').mockImplementation(() => {});
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const code = runClumpIssues({ json: true, config, ...options });
  return {
    code,
    payload: JSON.parse(String(out.mock.calls[0]![0])) as Record<string, unknown>,
    stderr: err.mock.calls.map((c) => String(c[0])).join('\n'),
  };
}

describe('clump-issues when the backlog fills --limit', () => {
  it.each([
    ['the default limit', {}, 1000],
    ['a limit of its own', { limit: 5 }, 5],
  ])('%s: warns on stderr and marks the JSON', (_label, options, limit) => {
    execFileSync.mockReturnValue(JSON.stringify(issues(limit)));
    const r = run(options);
    expect(r.code).toBe(0);
    expect(r.payload.truncated).toBe(true);
    expect(r.stderr).toContain(`--limit ${limit}`);
  });

  it('says nothing one issue short of the limit', () => {
    execFileSync.mockReturnValue(JSON.stringify(issues(4)));
    const r = run({ limit: 5 });
    expect(r.payload).not.toHaveProperty('truncated');
    expect(r.stderr).toBe('');
  });

  it('makes no claim about an --input dump', () => {
    const input = path.join(dir, 'backlog.json');
    fs.writeFileSync(input, JSON.stringify(issues(5)));
    const r = run({ input, limit: 5 });
    expect(r.payload).not.toHaveProperty('truncated');
    expect(r.stderr).toBe('');
  });
});
