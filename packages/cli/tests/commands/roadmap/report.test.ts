import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { runRoadmapReport, formatReportTable } from '../../../src/commands/roadmap/report';

const URL_ = 'https://work.example.test';
const TAIL = 'testonly000000000000000000';
const KEY = `ivwk_01jzzzzzzzzzzzzzzzzzzzzzzz_${'k'.repeat(17)}${TAIL}`;
const WHOAMI = {
  workspace: { key: 'acme', name: 'Acme' },
  actor: { kind: 'key', id: 'ikey_testonly', name: 'CI' },
  credential: {
    kind: 'key',
    expiresAt: '2027-03-01T00:00:00.000Z',
    scope: { features: ['F-1', 'F-2'] },
  },
};

const ROADMAP = `---
project: demo
version: 1
last_synced: 2026-12-24T00:00:00Z
last_manual_edit: 2026-12-24T00:00:00Z
---

# Roadmap

## Now

### Alpha

- **Status:** in-progress
- **Spec:** —
- **Summary:** Secret plans that never leave harness.
- **Blockers:** —
- **Plan:** —
- **Initiative:** ivwork:F-1

### Beta

- **Status:** planned
- **Spec:** —
- **Summary:** —
- **Blockers:** —
- **Plan:** —
- **Initiative:** ivwork:F-2

### Gamma

- **Status:** planned
- **Spec:** —
- **Summary:** Not linked.
- **Blockers:** —
- **Plan:** —
`;

interface Call {
  method: string;
  path: string;
  body: string;
}

function fakeFetch(answer: (call: Call) => { status: number; body: unknown }) {
  const calls: Call[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const u = new URL(String(input));
    const call = {
      method: init?.method ?? 'GET',
      path: u.pathname,
      body: String(init?.body ?? ''),
    };
    calls.push(call);
    const a = answer(call);
    return new Response(JSON.stringify(a.body), {
      status: a.status,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { fn, calls };
}

const applied = (n: number) => ({
  reportId: 'rep_1',
  results: Array.from({ length: n }, (_, index) => ({ index, result: 'applied' })),
  removedBySnapshot: 0,
});

let cwd: string;
let home: string;
beforeEach(() => {
  cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'report-'));
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'report-home-'));
  fs.mkdirSync(path.join(cwd, 'docs'));
  fs.writeFileSync(path.join(cwd, 'docs', 'roadmap.md'), ROADMAP);
  fs.writeFileSync(
    path.join(cwd, 'harness.config.json'),
    JSON.stringify({
      version: 1,
      roadmap: {
        evidence: { kind: 'ivwork', workspace: 'acme', source: 'github.com/acme/api', url: URL_ },
      },
    })
  );
});
afterEach(() => {
  fs.rmSync(cwd, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
});

function deps(
  fetchFn: typeof fetch,
  env: Record<string, string> = { IVWORK_KEY: KEY, IVWORK_URL: URL_ }
) {
  return {
    fetchFn,
    homeDir: home,
    env,
    readEnvFile: () => undefined,
    sleep: async () => {},
    warn: () => {},
  };
}

describe('harness roadmap report', () => {
  it('sends one snapshot of every linked row, and only the five fields', async () => {
    const { fn, calls } = fakeFetch((c) =>
      c.path === '/v1/whoami' ? { status: 200, body: WHOAMI } : { status: 200, body: applied(2) }
    );
    const r = await runRoadmapReport({ cwd, deps: deps(fn) });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.exitCode).toBe(0);
    const post = calls.find((c) => c.path === '/v1/evidence');
    const body = JSON.parse(post!.body);
    expect(body.snapshot).toBe(true);
    expect(body.source).toBe('github.com/acme/api');
    expect(
      body.observations.map((o: { feature: string; key: string; status: string }) => [
        o.feature,
        o.key,
        o.status,
      ])
    ).toEqual([
      ['F-1', 'alpha', 'in-progress'],
      ['F-2', 'beta', 'planned'],
    ]);
    expect(post!.body).not.toContain('Secret plans');
    expect(Object.keys(body.observations[0]).sort()).toEqual([
      'feature',
      'key',
      'name',
      'observedAt',
      'status',
    ]);
  });

  it('--dry-run sends nothing and lists the observations', async () => {
    const { fn, calls } = fakeFetch(() => ({ status: 500, body: {} }));
    const r = await runRoadmapReport({ cwd, dryRun: true, deps: deps(fn, {}) });
    expect(calls).toHaveLength(0);
    expect(r.ok && r.value.exitCode).toBe(0);
    expect(r.ok && r.value.report.observations).toHaveLength(2);
    expect(r.ok && r.value.answer).toBeNull();
  });

  it('exits non-zero on an invalid or not_found row', async () => {
    const answer = {
      reportId: 'r',
      results: [
        { index: 0, result: 'applied' },
        { index: 1, result: 'invalid', message: 'Bad status.' },
      ],
      removedBySnapshot: 0,
    };
    const { fn } = fakeFetch((c) =>
      c.path === '/v1/whoami' ? { status: 200, body: WHOAMI } : { status: 200, body: answer }
    );
    const r = await runRoadmapReport({ cwd, deps: deps(fn) });
    expect(r.ok && r.value.exitCode).toBe(1);
    expect(r.ok && formatReportTable(r.value)).toMatch(/F-2.*invalid.*Bad status/);
  });

  it('exits non-zero when the report fails, with the server sentence', async () => {
    const { fn } = fakeFetch((c) =>
      c.path === '/v1/whoami'
        ? { status: 200, body: WHOAMI }
        : {
            status: 403,
            body: {
              error: { code: 'forbidden', message: 'This key may not report on F-2.', ref: 'r1' },
            },
          }
    );
    const r = await runRoadmapReport({ cwd, deps: deps(fn) });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.message).toMatch(/may not report on F-2/);
      expect(r.error.exitCode).not.toBe(0);
    }
  });

  it('exits non-zero, naming both ways in, when not signed in', async () => {
    const { fn, calls } = fakeFetch(() => ({ status: 500, body: {} }));
    const r = await runRoadmapReport({ cwd, deps: deps(fn, {}) });
    expect(calls).toHaveLength(0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toMatch(/harness login ivwork.*IVWORK_KEY/);
  });

  it('says roadmap.evidence is not configured', async () => {
    fs.writeFileSync(path.join(cwd, 'harness.config.json'), JSON.stringify({ version: 1 }));
    const r = await runRoadmapReport({
      cwd,
      deps: deps(fakeFetch(() => ({ status: 500, body: {} })).fn),
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toMatch(/roadmap\.evidence/);
  });

  it('exits non-zero when a linked row cannot be sent, and names it', async () => {
    fs.writeFileSync(
      path.join(cwd, 'docs', 'roadmap.md'),
      ROADMAP.replace('ivwork:F-2', 'ivwork:IV-123')
    );
    const { fn } = fakeFetch((c) =>
      c.path === '/v1/whoami' ? { status: 200, body: WHOAMI } : { status: 200, body: applied(1) }
    );
    const r = await runRoadmapReport({ cwd, deps: deps(fn) });
    expect(r.ok && r.value.exitCode).toBe(1);
    expect(r.ok && r.value.skipped.map((s) => s.name)).toEqual(['Beta']);
  });

  it('reads a monolith with prose the write guard refuses', async () => {
    fs.writeFileSync(
      path.join(cwd, 'docs', 'roadmap.md'),
      ROADMAP.replace(
        '# Roadmap\n',
        '# Roadmap\n\nSome hand-written prose the round-trip guard would not keep.\n'
      )
    );
    const r = await runRoadmapReport({
      cwd,
      dryRun: true,
      deps: deps(fakeFetch(() => ({ status: 500, body: {} })).fn, {}),
    });
    expect(r.ok && r.value.report.observations).toHaveLength(2);
  });
});
