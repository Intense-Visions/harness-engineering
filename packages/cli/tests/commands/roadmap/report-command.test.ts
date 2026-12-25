/**
 * `harness roadmap report` as a commander command, and the 60 s limit on the
 * evidence POST. fetch is stubbed (no network); HOME/USERPROFILE and the
 * IV Work environment are stubbed so the real home directory and any real key
 * are never read.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { runRoadmapReport, createRoadmapReportCommand } from '../../../src/commands/roadmap/report';
import { logger } from '../../../src/output/logger';
import { launchWithIvWorkUrl } from '../../helpers/launch-env';

let restoreLaunchEnv: () => void = () => {};

/**
 * Yield macrotasks until `ready()` holds, bounded by real time (Date is not
 * faked; only setTimeout/clearTimeout are), so the real I/O before the request
 * gets as long as a loaded CI runner needs.
 */
async function untilReal(ready: () => boolean, ms = 20_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!ready() && Date.now() < deadline) await new Promise((r) => setImmediate(r));
}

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
- **Summary:** —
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
`;

class ExitCalled extends Error {
  constructor(readonly code: number | undefined) {
    super(`process.exit(${code})`);
  }
}

function respond(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

let cwd: string;
let home: string;
let stdout: string[];

beforeEach(() => {
  cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'report-cmd-'));
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'report-cmd-home-'));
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
  vi.stubEnv('HOME', home);
  vi.stubEnv('USERPROFILE', home);
  vi.stubEnv('IVWORK_KEY', '');
  // The fake host is a non-default URL: the person confirms it, as they must.
  restoreLaunchEnv = launchWithIvWorkUrl(URL_);
  stdout = [];
  vi.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => {
    stdout.push(String(chunk));
    return true;
  });
  vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
    throw new ExitCalled(code);
  }) as typeof process.exit);
});

afterEach(() => {
  restoreLaunchEnv();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fs.rmSync(cwd, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
});

describe('harness roadmap report (command)', () => {
  it('--dry-run --json prints the snapshot as JSON and exits 0', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await createRoadmapReportCommand().parseAsync(['--cwd', cwd, '--dry-run', '--json'], {
      from: 'user',
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(process.exit).not.toHaveBeenCalled();
    const out = JSON.parse(stdout.join(''));
    expect(out.dryRun).toBe(true);
    expect(out.answer).toBeNull();
    expect(out.report.observations.map((o: { feature: string }) => o.feature)).toEqual([
      'F-1',
      'F-2',
    ]);
  });

  it('--dry-run prints the table', async () => {
    vi.stubGlobal('fetch', vi.fn());
    await createRoadmapReportCommand().parseAsync(['--cwd', cwd, '--dry-run'], { from: 'user' });
    expect(stdout.join('')).toContain('Dry run: would send a snapshot of 2 linked row(s)');
  });

  it('exits with the error code and says why when roadmap.evidence is not configured', async () => {
    fs.writeFileSync(path.join(cwd, 'harness.config.json'), JSON.stringify({ version: 1 }));
    const error = vi.spyOn(logger, 'error').mockImplementation(() => {});
    await expect(
      createRoadmapReportCommand().parseAsync(['--cwd', cwd], { from: 'user' })
    ).rejects.toEqual(new ExitCalled(2));
    expect(error).toHaveBeenCalledWith(expect.stringContaining('roadmap.evidence'));
  });

  it('prints the per-row table and exits 1 when a row did not land', async () => {
    vi.stubEnv('IVWORK_KEY', KEY);
    vi.stubGlobal('fetch', async (input: string | URL | Request) => {
      const p = new URL(String(input)).pathname;
      if (p === '/v1/whoami') return respond(200, WHOAMI);
      return respond(200, {
        reportId: 'r',
        results: [
          { index: 0, result: 'applied' },
          { index: 1, result: 'invalid', message: 'Bad status.' },
        ],
        removedBySnapshot: 0,
      });
    });
    await expect(
      createRoadmapReportCommand().parseAsync(['--cwd', cwd], { from: 'user' })
    ).rejects.toEqual(new ExitCalled(1));
    const out = stdout.join('');
    expect(out).toContain('Reported 2 linked row(s) for github.com/acme/api');
    expect(out).toMatch(/F-2.*invalid.*Bad status/);
  });
});

describe('the evidence POST time limit', () => {
  it('aborts a report with no answer after 60 s and says so', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let posted = false;
    const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
      const p = new URL(String(input)).pathname;
      if (p === '/v1/whoami') return respond(200, WHOAMI);
      // The evidence POST never answers; only the abort signal ends it.
      posted = true;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    }) as typeof fetch;
    const pending = runRoadmapReport({
      cwd,
      deps: {
        fetchFn,
        homeDir: home,
        env: { IVWORK_KEY: KEY, IVWORK_URL: URL_ },
        readEnvFile: () => undefined,
        sleep: async () => {},
        warn: () => {},
      },
    });
    // The roadmap is read with real I/O first; the 60 s timer starts with the POST.
    await untilReal(() => posted);
    expect(posted).toBe(true);
    await vi.advanceTimersByTimeAsync(59_999);
    let settled = false;
    void pending.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const r = await pending;
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.error.message).toBe('IV Work evidence report failed: no answer within 60 s');
  });

  it('aborts a stalled whoami at the same 60 s limit, leaving no request open', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let asked = false;
    let aborted = false;
    const fetchFn = (async (_input: string | URL | Request, init?: RequestInit) => {
      // whoami, the first call, never answers; only the abort signal ends it.
      asked = true;
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          aborted = true;
          reject(new Error('aborted'));
        });
      });
    }) as typeof fetch;
    const pending = runRoadmapReport({
      cwd,
      deps: {
        fetchFn,
        homeDir: home,
        env: { IVWORK_KEY: KEY, IVWORK_URL: URL_ },
        readEnvFile: () => undefined,
        sleep: async () => {},
        warn: () => {},
      },
    });
    await untilReal(() => asked);
    expect(asked).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    const r = await pending;
    expect(aborted).toBe(true);
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.error.message).toBe('IV Work evidence report failed: no answer within 60 s');
  });
});
