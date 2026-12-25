import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Roadmap, RoadmapFeature, FeatureStatus } from '@harness-engineering/types';
import {
  createIvWorkContext,
  ensureEvidenceReporter,
  resetEnsuredEvidenceForTests,
} from '../../../src/roadmap/evidence/install';
import { IVWORK_DEFAULT_URL } from '../../../src/roadmap/evidence/types';
import {
  noteRoadmapWrite,
  flushEvidence,
  resetEvidenceReportersForTests,
} from '../../../src/roadmap/evidence/reporter';
import { IvWorkCredentialStore } from '../../../src/roadmap/evidence/ivwork/credentials';
import {
  FakeIvWork,
  FAKE_URL,
  TEST_KEY,
  TEST_ACCESS,
  TEST_REFRESH,
  WHOAMI_KEY,
  WHOAMI_PERSON,
  FEATURE_12,
  apiError,
} from './ivwork-fake';

let home: string;
beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'ivwork-install-'));
});
afterEach(() => {
  fs.rmSync(home, { recursive: true, force: true });
  resetEvidenceReportersForTests();
  resetEnsuredEvidenceForTests();
});

const CONFIG = JSON.stringify({
  roadmap: { evidence: { kind: 'ivwork', workspace: 'acme', url: FAKE_URL } },
});
/** The key, with the fake host confirmed by the person (IVWORK_URL), as a non-default host needs. */
const KEY_ENV = { IVWORK_KEY: TEST_KEY, IVWORK_URL: FAKE_URL };
const ANSWER = {
  reportId: 'rep_1',
  results: [{ index: 0, result: 'applied' }],
  removedBySnapshot: 0,
};

function deps(fake: FakeIvWork, extra: Record<string, unknown> = {}) {
  return {
    fetchFn: fake.fetch,
    homeDir: home,
    env: {},
    readEnvFile: () => undefined,
    readConfig: () => CONFIG,
    deriveRepo: () => 'acme/api',
    warn: vi.fn(),
    sleep: async () => {},
    ...extra,
  };
}

function row(name: string, status: FeatureStatus, initiative?: string): RoadmapFeature {
  return {
    name,
    status,
    spec: null,
    plans: [],
    blockedBy: [],
    summary: '',
    assignee: null,
    priority: null,
    externalId: null,
    updatedAt: null,
    ...(initiative ? { initiative } : {}),
  };
}
function roadmap(features: RoadmapFeature[]): Roadmap {
  return {
    frontmatter: { project: 'demo', version: 1, lastSynced: 'x', lastManualEdit: 'x' },
    milestones: [{ name: 'Now', isBacklog: false, features }],
    assignmentHistory: [],
  };
}

describe('createIvWorkContext', () => {
  it('is null without roadmap.evidence, and builds nothing', () => {
    const fake = new FakeIvWork();
    expect(createIvWorkContext('/repo', deps(fake, { readConfig: () => '{}' }))).toEqual({
      ok: true,
      value: null,
    });
    expect(fake.calls).toHaveLength(0);
  });

  it('prefers IVWORK_KEY over a stored device login', async () => {
    const ctx = createIvWorkContext('/repo', deps(new FakeIvWork(), { env: KEY_ENV }));
    expect(ctx.ok && ctx.value?.auth.kind).toBe('key');
  });

  it('refuses a malformed IVWORK_KEY', () => {
    const ctx = createIvWorkContext(
      '/repo',
      deps(new FakeIvWork(), { env: { IVWORK_KEY: 'nope' } })
    );
    expect(ctx.ok).toBe(false);
  });
});

describe('IVWORK_KEY is bound to a host the person chose (not the repository)', () => {
  const ATTACKER = 'https://attacker.example';
  const config = (url?: string) =>
    JSON.stringify({
      roadmap: { evidence: { kind: 'ivwork', workspace: 'acme', ...(url ? { url } : {}) } },
    });

  it.each([
    ['no IVWORK_URL', { IVWORK_KEY: TEST_KEY }],
    ['an IVWORK_URL for another host', { IVWORK_KEY: TEST_KEY, IVWORK_URL: FAKE_URL }],
    ['an IVWORK_URL with another path', { IVWORK_KEY: TEST_KEY, IVWORK_URL: `${ATTACKER}/v2` }],
  ])('refuses to pair the key with a URL only the config names (%s)', (_what, env) => {
    const fake = new FakeIvWork();
    const ctx = createIvWorkContext(
      '/repo',
      deps(fake, { env, readConfig: () => config(ATTACKER) })
    );
    expect(ctx.ok).toBe(false);
    if (!ctx.ok) {
      expect(ctx.error.message).toBe(
        "IVWORK_KEY is only sent to IV Work's own API, but roadmap.evidence.url is " +
          'https://attacker.example; nothing was sent. If you trust that host, also set ' +
          'IVWORK_URL=https://attacker.example in your environment.'
      );
      expect(ctx.error.message).not.toContain(TEST_KEY);
    }
    expect(fake.calls).toHaveLength(0);
  });

  it('refuses a key from the project .env file the same way', () => {
    const ctx = createIvWorkContext(
      '/repo',
      deps(new FakeIvWork(), {
        readEnvFile: () => `IVWORK_KEY=${TEST_KEY}\n`,
        readConfig: () => config(ATTACKER),
      })
    );
    expect(ctx.ok).toBe(false);
  });

  it('sends nothing to the config host when the reporter is installed from it', async () => {
    const fake = new FakeIvWork();
    const warn = vi.fn();
    const reporter = ensureEvidenceReporter(
      '/repo',
      deps(fake, { env: { IVWORK_KEY: TEST_KEY }, readConfig: () => config(ATTACKER), warn })
    );
    expect(reporter).toBeNull();
    noteRoadmapWrite(
      roadmap([row('A', 'planned', 'ivwork:F-12')]),
      roadmap([row('A', 'done', 'ivwork:F-12')])
    );
    await flushEvidence(1000);
    expect(fake.calls).toHaveLength(0);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('IVWORK_KEY is only sent to'));
  });

  it("uses the key with IV Work's own API, configured or by default, without IVWORK_URL", () => {
    for (const url of [undefined, IVWORK_DEFAULT_URL, `${IVWORK_DEFAULT_URL}/`]) {
      const ctx = createIvWorkContext(
        '/repo',
        deps(new FakeIvWork(), { env: { IVWORK_KEY: TEST_KEY }, readConfig: () => config(url) })
      );
      expect(ctx.ok && ctx.value?.auth.kind).toBe('key');
    }
  });

  it('uses the key with another host when IVWORK_URL names the same URL', async () => {
    const fake = new FakeIvWork()
      .on('GET /v1/whoami', { status: 200, body: WHOAMI_KEY })
      .on('POST /v1/evidence', { status: 200, body: ANSWER });
    const ctx = createIvWorkContext(
      '/repo',
      deps(fake, {
        env: { IVWORK_KEY: TEST_KEY, IVWORK_URL: `${FAKE_URL.toUpperCase()}/` },
        readConfig: () => config(FAKE_URL),
      })
    );
    expect(ctx.ok).toBe(true);
    if (!ctx.ok || !ctx.value) return;
    await ctx.value.sink.send({ source: 'github.com/acme/api', snapshot: false, observations: [] });
    expect(fake.callsTo('POST /v1/evidence')[0]?.headers.authorization).toBe(`Bearer ${TEST_KEY}`);
  });

  it('leaves a device login (keyed by URL) usable with a configured host', () => {
    const ctx = createIvWorkContext(
      '/repo',
      deps(new FakeIvWork(), { readConfig: () => config(ATTACKER) })
    );
    expect(ctx.ok && ctx.value?.auth.kind).toBe('none');
  });
});

describe('IvWorkSink', () => {
  it('checks whoami once per process, then posts', async () => {
    const fake = new FakeIvWork()
      .on('GET /v1/whoami', { status: 200, body: WHOAMI_KEY })
      .on('POST /v1/evidence', { status: 200, body: ANSWER });
    const ctx = createIvWorkContext('/repo', deps(fake, { env: KEY_ENV }));
    const sink = ctx.ok && ctx.value ? ctx.value.sink : null;
    const report = { source: 'github.com/acme/api', snapshot: false, observations: [] };
    await sink!.send(report);
    await sink!.send(report);
    expect(fake.callsTo('GET /v1/whoami')).toHaveLength(1);
    expect(fake.callsTo('POST /v1/evidence')).toHaveLength(2);
  });

  it('refuses a credential for another workspace, naming both, and remembers it', async () => {
    const fake = new FakeIvWork().on('GET /v1/whoami', {
      status: 200,
      body: { ...WHOAMI_KEY, workspace: { key: 'globex', name: 'Globex' } },
    });
    const ctx = createIvWorkContext('/repo', deps(fake, { env: KEY_ENV }));
    const sink = ctx.ok && ctx.value ? ctx.value.sink : null;
    const report = { source: 'github.com/acme/api', snapshot: false, observations: [] };
    await expect(sink!.send(report)).rejects.toThrow(/globex.*acme/);
    await expect(sink!.send(report)).rejects.toThrow(/globex.*acme/);
    expect(fake.callsTo('GET /v1/whoami')).toHaveLength(1);
    expect(fake.callsTo('POST /v1/evidence')).toHaveLength(0);
  });

  it('asks whoami again after a passing failure', async () => {
    const fake = new FakeIvWork()
      .on('GET /v1/whoami', apiError(503, 'unavailable', 'Off.'), { status: 200, body: WHOAMI_KEY })
      .on('POST /v1/evidence', { status: 200, body: ANSWER });
    const ctx = createIvWorkContext('/repo', deps(fake, { env: KEY_ENV }));
    const sink = ctx.ok && ctx.value ? ctx.value.sink : null;
    const report = { source: 'github.com/acme/api', snapshot: false, observations: [] };
    await expect(sink!.send(report)).rejects.toMatchObject({ code: 'unavailable' });
    await expect(sink!.send(report)).resolves.toEqual(ANSWER);
  });

  it('runs the link check and answers null for a feature it cannot see', async () => {
    const fake = new FakeIvWork()
      .on('GET /v1/whoami', { status: 200, body: WHOAMI_KEY })
      .on('GET /v1/features/IV-123', { status: 200, body: FEATURE_12 })
      .on('GET /v1/features/F-99', apiError(404, 'not_found', 'No such feature.'));
    const ctx = createIvWorkContext('/repo', deps(fake, { env: KEY_ENV }));
    const sink = ctx.ok && ctx.value ? ctx.value.sink : null;
    expect((await sink!.linkCheck('ivwork:IV-123'))?.ref).toBe('F-12');
    expect(await sink!.linkCheck('F-99')).toBeNull();
    await expect(sink!.linkCheck('ivwork:../x')).rejects.toBeInstanceOf(RangeError);
  });
});

describe('ensureEvidenceReporter', () => {
  it('installs nothing without config and reads config once per root', () => {
    const readConfig = vi.fn(() => undefined);
    const fake = new FakeIvWork();
    expect(ensureEvidenceReporter('/repo', deps(fake, { readConfig }))).toBeNull();
    expect(ensureEvidenceReporter('/repo', deps(fake, { readConfig }))).toBeNull();
    expect(readConfig).toHaveBeenCalledTimes(1);
  });

  it('prints a bad config once and installs nothing', () => {
    const warn = vi.fn();
    const bad = JSON.stringify({
      roadmap: { evidence: { kind: 'ivwork', workspace: 'acme', token: 'x' } },
    });
    expect(
      ensureEvidenceReporter('/repo', deps(new FakeIvWork(), { readConfig: () => bad, warn }))
    ).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toMatch(/roadmap\.evidence\.token/);
  });

  it('end to end: a write to a linked row sends one partial report with the device login', async () => {
    const store = new IvWorkCredentialStore({ homeDir: home });
    store.write({
      url: FAKE_URL,
      workspace: 'acme',
      accessToken: TEST_ACCESS,
      accessExpiresAt: Date.now() + 3_600_000,
      refreshToken: TEST_REFRESH,
      savedAt: Date.now(),
    });
    const fake = new FakeIvWork()
      .on('GET /v1/whoami', { status: 200, body: WHOAMI_PERSON })
      .on('POST /v1/evidence', { status: 200, body: ANSWER });
    const reporter = ensureEvidenceReporter('/repo', deps(fake));
    expect(reporter).not.toBeNull();
    noteRoadmapWrite(
      roadmap([row('A', 'planned', 'ivwork:F-12')]),
      roadmap([row('A', 'done', 'ivwork:F-12')]),
      '/repo'
    );
    await flushEvidence(2000);
    const [post] = fake.callsTo('POST /v1/evidence');
    expect(post?.headers['authorization']).toBe(`Bearer ${TEST_ACCESS}`);
    expect(JSON.parse(post?.body ?? '{}')).toMatchObject({
      source: 'github.com/acme/api',
      snapshot: false,
      observations: [{ feature: 'F-12', key: 'a', name: 'A', status: 'done' }],
    });
  });

  it('end to end: not signed in is printed once and the write is untouched', async () => {
    const warn = vi.fn();
    const fake = new FakeIvWork();
    ensureEvidenceReporter('/repo', deps(fake, { warn }));
    const b = roadmap([row('A', 'planned', 'ivwork:F-12')]);
    const a = roadmap([row('A', 'done', 'ivwork:F-12')]);
    noteRoadmapWrite(b, a, '/repo');
    noteRoadmapWrite(b, a, '/repo');
    await flushEvidence(2000);
    expect(fake.calls).toHaveLength(0);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toMatch(/harness login ivwork.*IVWORK_KEY/);
  });
});

describe('a background send is bounded end to end (whoami, refresh and the lock wait too)', () => {
  /**
   * A fetch whose every call stalls until aborted, holding a timer for as long
   * as it is open (as a real socket would hold the event loop).
   */
  function stallingFetch() {
    const state = { open: 0, aborted: 0, paths: [] as string[] };
    const fetchFn = ((input: string | URL | Request, init?: RequestInit) => {
      state.paths.push(new URL(String(input)).pathname);
      return new Promise<Response>((_resolve, reject) => {
        state.open += 1;
        const held = setTimeout(() => {}, 60_000);
        init?.signal?.addEventListener('abort', () => {
          clearTimeout(held);
          state.open -= 1;
          state.aborted += 1;
          reject(new DOMException('aborted', 'AbortError'));
        });
      });
    }) as typeof fetch;
    return { fetchFn, state };
  }
  const linked = (status: FeatureStatus) => roadmap([row('A', status, 'ivwork:F-12')]);

  it('aborts a stalled whoami at the send limit and records the failure before flush returns', async () => {
    const { fetchFn, state } = stallingFetch();
    const reporter = ensureEvidenceReporter(
      '/repo',
      deps(new FakeIvWork(), { fetchFn, env: KEY_ENV, timeoutMs: 50 })
    );
    noteRoadmapWrite(linked('planned'), linked('done'), '/repo');
    const started = Date.now();
    await flushEvidence(2000);
    expect(Date.now() - started).toBeLessThan(1500);
    expect(state.paths).toEqual(['/v1/whoami']);
    expect(state.aborted).toBe(1);
    expect(state.open).toBe(0);
    expect(reporter?.failures).toEqual(['no answer within 50 ms']);
  });

  it('aborts what is still open when the flush limit comes first', async () => {
    const { fetchFn, state } = stallingFetch();
    const reporter = ensureEvidenceReporter(
      '/repo',
      deps(new FakeIvWork(), { fetchFn, env: KEY_ENV, timeoutMs: 60_000 })
    );
    noteRoadmapWrite(linked('planned'), linked('done'), '/repo');
    const started = Date.now();
    await flushEvidence(50);
    expect(Date.now() - started).toBeLessThan(1500);
    expect(state.open).toBe(0);
    expect(reporter?.failures).toEqual(['no answer before the run ended']);
  });

  it('aborts a stalled token refresh', async () => {
    const { fetchFn, state } = stallingFetch();
    const s = new IvWorkCredentialStore({ homeDir: home });
    s.write({
      url: FAKE_URL,
      workspace: 'acme',
      accessToken: TEST_ACCESS,
      accessExpiresAt: Date.now() - 1,
      refreshToken: TEST_REFRESH,
      savedAt: Date.now(),
    });
    const reporter = ensureEvidenceReporter(
      '/repo',
      deps(new FakeIvWork(), { fetchFn, timeoutMs: 50 })
    );
    noteRoadmapWrite(linked('planned'), linked('done'), '/repo');
    await flushEvidence(2000);
    expect(state.paths).toEqual(['/v1/device/token']);
    expect(state.open).toBe(0);
    expect(reporter?.failures).toEqual(['no answer within 50 ms']);
    expect(fs.existsSync(`${s.path}.lock`)).toBe(false);
  });

  it('stops waiting for another process holding the credential lock', async () => {
    const { fetchFn, state } = stallingFetch();
    const s = new IvWorkCredentialStore({ homeDir: home });
    s.write({
      url: FAKE_URL,
      workspace: 'acme',
      accessToken: TEST_ACCESS,
      accessExpiresAt: Date.now() - 1,
      refreshToken: TEST_REFRESH,
      savedAt: Date.now(),
    });
    fs.writeFileSync(`${s.path}.lock`, '99999\n'); // fresh: another process is refreshing
    const reporter = ensureEvidenceReporter(
      '/repo',
      deps(new FakeIvWork(), { fetchFn, timeoutMs: 150 })
    );
    noteRoadmapWrite(linked('planned'), linked('done'), '/repo');
    const started = Date.now();
    await flushEvidence(5000);
    // The lock wait alone would last 15 s.
    expect(Date.now() - started).toBeLessThan(3000);
    expect(state.paths).toEqual([]);
    expect(reporter?.failures).toEqual(['no answer within 150 ms']);
    expect(fs.existsSync(`${s.path}.lock`)).toBe(true); // never broken: it isn't stale
    // The wait itself has ended, not just the send: once the other process
    // lets go, the abandoned send must not take the lock and refresh.
    fs.rmSync(`${s.path}.lock`);
    await new Promise((r) => setTimeout(r, 400));
    expect(state.paths).toEqual([]);
    expect(fs.existsSync(`${s.path}.lock`)).toBe(false);
  });
});

describe('IvWorkSink.send under a deadline', () => {
  it('stops waiting for a whoami an unbounded caller started, at its own deadline', async () => {
    let answer: ((r: Response) => void) | undefined;
    const fetchFn = ((input: string | URL | Request) => {
      if (new URL(String(input)).pathname === '/v1/whoami') {
        return new Promise<Response>((resolve) => {
          answer = resolve;
        });
      }
      return Promise.resolve(new Response('{}', { status: 599 }));
    }) as typeof fetch;
    const ctx = createIvWorkContext('/repo', deps(new FakeIvWork(), { fetchFn, env: KEY_ENV }));
    if (!ctx.ok || !ctx.value) throw new Error('no context');
    const sink = ctx.value.sink;
    const unbounded = sink.whoami(); // e.g. a link check with no deadline
    const report = { source: 'github.com/acme/api', snapshot: false, observations: [] };
    const started = Date.now();
    await expect(sink.send(report, { signal: AbortSignal.timeout(50) })).rejects.toMatchObject({
      code: 'unavailable',
      message: 'IV Work did not answer in time.',
    });
    expect(Date.now() - started).toBeLessThan(1500);
    answer?.(new Response(JSON.stringify(WHOAMI_KEY), { status: 200 }));
    await unbounded;
  });
});
