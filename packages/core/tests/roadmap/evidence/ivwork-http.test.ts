import { describe, it, expect, vi } from 'vitest';
import { IvWorkClient, IvWorkHttpError } from '../../../src/roadmap/evidence/ivwork/http';
import {
  ivworkFeaturePath,
  ivworkRefOf,
  ivworkLinkInput,
} from '../../../src/roadmap/evidence/ivwork/ref';
import {
  FakeIvWork,
  FAKE_URL,
  TEST_ACCESS,
  TEST_REFRESH,
  TEST_REFRESH_2,
  TEST_ACCESS_2,
  TEST_KEY,
  WHOAMI_KEY,
  FEATURE_12,
  apiError,
} from './ivwork-fake';

const REPORT = {
  source: 'github.com/acme/api',
  snapshot: false,
  observations: [
    {
      feature: 'F-12',
      key: 'a',
      name: 'A',
      status: 'planned' as const,
      observedAt: '2026-12-24T12:00:00.000Z',
    },
  ],
};
const ANSWER = {
  reportId: 'rep_1',
  results: [{ index: 0, result: 'applied' }],
  removedBySnapshot: 0,
};

function client(
  fake: FakeIvWork,
  extra: Partial<ConstructorParameters<typeof IvWorkClient>[0]> = {}
) {
  const sleeps: number[] = [];
  let n = 0;
  const c = new IvWorkClient({
    url: FAKE_URL,
    fetchFn: fake.fetch,
    userAgent: 'harness-engineering/9.9.9',
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    ulid: () => `01JTESTULID000000000000${String(n++).padStart(3, '0')}`,
    warn: vi.fn(),
    ...extra,
  });
  return { c, sleeps };
}

describe('IvWorkClient routes', () => {
  it('never follows a redirect, on any call (a bearer must not reach another host)', async () => {
    const fake = new FakeIvWork()
      .on('GET /v1/whoami', { status: 200, body: WHOAMI_KEY })
      .on('POST /v1/evidence', {
        status: 200,
        body: { reportId: 'r', results: [], removedBySnapshot: 0 },
      })
      .on('POST /v1/device/token', { status: 400, body: { error: 'invalid_grant' } });
    const c = new IvWorkClient({ url: FAKE_URL, fetchFn: fake.fetch, warn: vi.fn() });
    await c.whoami(TEST_KEY);
    await c.postEvidence(TEST_KEY, REPORT);
    await c.refresh('r'.repeat(43));
    expect(fake.calls).toHaveLength(3);
    for (const call of fake.calls) expect(call.redirect).toBe('error');
  });

  it('starts a device login with a form body naming the client', async () => {
    const fake = new FakeIvWork().on('POST /v1/device/code', {
      status: 200,
      body: {
        device_code: 'x'.repeat(43),
        user_code: 'BCDF-GHJK',
        verification_uri: 'https://example.test/device',
        expires_in: 600,
        interval: 5,
      },
    });
    const { c } = client(fake);
    const code = await c.deviceCode();
    expect(code).toEqual({
      device_code: 'x'.repeat(43),
      user_code: 'BCDF-GHJK',
      verification_uri: 'https://example.test/device',
      expires_in: 600,
      interval: 5,
    });
    const [call] = fake.calls;
    expect(call?.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(call?.headers['accept']).toBe('application/json');
    expect(call?.headers['user-agent']).toBe('harness-engineering/9.9.9');
    expect(new URLSearchParams(call?.body ?? '').get('client_name')).toBe(
      'harness-engineering/9.9.9'
    );
    expect(call?.headers['authorization']).toBeUndefined();
  });

  it('exchanges a device code and surfaces RFC 8628 errors as values', async () => {
    const fake = new FakeIvWork().on(
      'POST /v1/device/token',
      { status: 400, body: { error: 'authorization_pending' } },
      {
        status: 200,
        body: {
          access_token: TEST_ACCESS,
          refresh_token: TEST_REFRESH,
          token_type: 'Bearer',
          expires_in: 3600,
        },
      }
    );
    const { c } = client(fake);
    expect(await c.exchangeDeviceCode('d'.repeat(43))).toEqual({
      ok: false,
      error: 'authorization_pending',
    });
    expect(await c.exchangeDeviceCode('d'.repeat(43))).toEqual({
      ok: true,
      tokens: {
        access_token: TEST_ACCESS,
        refresh_token: TEST_REFRESH,
        token_type: 'Bearer',
        expires_in: 3600,
      },
    });
    const body = new URLSearchParams(fake.calls[0]?.body ?? '');
    expect(body.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:device_code');
    expect(body.get('device_code')).toBe('d'.repeat(43));
  });

  it('refreshes with the refresh grant', async () => {
    const fake = new FakeIvWork().on('POST /v1/device/token', {
      status: 200,
      body: {
        access_token: TEST_ACCESS_2,
        refresh_token: TEST_REFRESH_2,
        token_type: 'Bearer',
        expires_in: 3600,
      },
    });
    const { c } = client(fake);
    const r = await c.refresh(TEST_REFRESH);
    expect(r.ok && r.tokens.refresh_token).toBe(TEST_REFRESH_2);
    const body = new URLSearchParams(fake.calls[0]?.body ?? '');
    expect(body.get('grant_type')).toBe('refresh_token');
    expect(body.get('refresh_token')).toBe(TEST_REFRESH);
  });

  it('refuses a token answer whose tokens are not the published formats', async () => {
    const fake = new FakeIvWork().on('POST /v1/device/token', {
      status: 200,
      body: {
        access_token: 'nope',
        refresh_token: TEST_REFRESH,
        token_type: 'Bearer',
        expires_in: 3600,
      },
    });
    await expect(client(fake).c.refresh(TEST_REFRESH)).rejects.toBeInstanceOf(IvWorkHttpError);
  });

  it('revokes with the refresh token in the body', async () => {
    const fake = new FakeIvWork().on('POST /v1/device/revoke', { status: 200, body: {} });
    await client(fake).c.revoke(TEST_REFRESH);
    const body = new URLSearchParams(fake.calls[0]?.body ?? '');
    expect(body.get('token')).toBe(TEST_REFRESH);
    expect(body.get('token_type_hint')).toBe('refresh_token');
  });

  it('reads whoami with a bearer token and answers a 304 from its cache', async () => {
    const fake = new FakeIvWork().on(
      'GET /v1/whoami',
      { status: 200, body: WHOAMI_KEY, headers: { etag: '"w1"' } },
      (call) => (call.headers['if-none-match'] === '"w1"' ? { status: 304 } : { status: 500 })
    );
    const { c } = client(fake);
    expect(await c.whoami(TEST_KEY)).toEqual(WHOAMI_KEY);
    expect(await c.whoami(TEST_KEY)).toEqual(WHOAMI_KEY);
    expect(fake.calls[0]?.headers['authorization']).toBe(`Bearer ${TEST_KEY}`);
    expect(fake.calls[1]?.headers['if-none-match']).toBe('"w1"');
  });

  it('runs the link check by ref or issue key, conditional on its ETag', async () => {
    const fake = new FakeIvWork().on(
      'GET /v1/features/IV-123',
      { status: 200, body: FEATURE_12, headers: { etag: '"3"' } },
      { status: 304 }
    );
    const { c } = client(fake);
    expect(await c.feature(TEST_KEY, 'IV-123')).toEqual(FEATURE_12);
    expect(await c.feature(TEST_KEY, 'IV-123')).toEqual(FEATURE_12);
    expect(fake.calls[1]?.headers['if-none-match']).toBe('"3"');
  });

  it('posts evidence as JSON with one Idempotency-Key and surfaces per-row results', async () => {
    const fake = new FakeIvWork().on('POST /v1/evidence', { status: 200, body: ANSWER });
    const { c } = client(fake);
    expect(await c.postEvidence(TEST_KEY, REPORT)).toEqual(ANSWER);
    const [call] = fake.calls;
    expect(call?.headers['content-type']).toBe('application/json');
    expect(call?.headers['idempotency-key']).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(JSON.parse(call?.body ?? '')).toEqual(REPORT);
  });

  it('retries a 429 at most twice with the same key, honouring Retry-After', async () => {
    const fake = new FakeIvWork().on(
      'POST /v1/evidence',
      {
        ...apiError(429, 'rate_limited', 'Slow down.', { retryAfterSeconds: 3 }),
        headers: { 'retry-after': '3' },
      },
      { ...apiError(429, 'rate_limited', 'Slow down.'), headers: { 'retry-after': '7' } },
      { status: 200, body: ANSWER }
    );
    const { c, sleeps } = client(fake);
    expect(await c.postEvidence(TEST_KEY, REPORT)).toEqual(ANSWER);
    expect(sleeps).toEqual([3000, 7000]);
    const keys = new Set(fake.calls.map((x) => x.headers['idempotency-key']));
    expect(keys.size).toBe(1);
  });

  it('gives up after two retries, and when Retry-After would pass 60 seconds in all', async () => {
    const limited = {
      ...apiError(429, 'rate_limited', 'Slow down.'),
      headers: { 'retry-after': '1' },
    };
    const fake = new FakeIvWork().on('POST /v1/evidence', limited);
    await expect(client(fake).c.postEvidence(TEST_KEY, REPORT)).rejects.toMatchObject({
      code: 'rate_limited',
    });
    expect(fake.calls).toHaveLength(3);

    const slow = new FakeIvWork().on('POST /v1/evidence', {
      ...apiError(429, 'rate_limited', 'Later.'),
      headers: { 'retry-after': '61' },
    });
    const s = client(slow);
    await expect(s.c.postEvidence(TEST_KEY, REPORT)).rejects.toMatchObject({
      code: 'rate_limited',
    });
    expect(s.sleeps).toEqual([]);
  });

  it.each([
    ['a row that is not an object', { ...ANSWER, results: [null] }],
    ['a row with an unknown result', { ...ANSWER, results: [{ index: 0, result: 'teleported' }] }],
    [
      'a row whose index is not a number',
      { ...ANSWER, results: [{ index: '0', result: 'applied' }] },
    ],
    [
      'a row whose message is not text',
      { ...ANSWER, results: [{ index: 0, result: 'invalid', message: 7 }] },
    ],
    ['no removed count', { reportId: 'rep_1', results: [] }],
    ['no report id', { results: [], removedBySnapshot: 0 }],
  ])('refuses a 200 answer with %s as an unexpected shape', async (_what, body) => {
    const fake = new FakeIvWork().on('POST /v1/evidence', { status: 200, body });
    const err = await client(fake)
      .c.postEvidence(TEST_KEY, REPORT)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(IvWorkHttpError);
    expect(err).toMatchObject({ status: 200, code: 'unavailable' });
    expect((err as Error).message).toBe('IV Work answered a report in an unexpected shape.');
  });

  it('stops a Retry-After wait when the report is aborted (the default wait holds no timer)', async () => {
    const fake = new FakeIvWork().on('POST /v1/evidence', {
      ...apiError(429, 'rate_limited', 'Slow down.'),
      headers: { 'retry-after': '30' },
    });
    const c = new IvWorkClient({ url: FAKE_URL, fetchFn: fake.fetch, warn: vi.fn() });
    const started = Date.now();
    const err = await c
      .postEvidence(TEST_KEY, REPORT, { signal: AbortSignal.timeout(50) })
      .catch((e: unknown) => e);
    expect(Date.now() - started).toBeLessThan(2000);
    expect(err).toMatchObject({ code: 'unavailable' });
  });

  it('uses a fresh Idempotency-Key for each report', async () => {
    const fake = new FakeIvWork().on('POST /v1/evidence', { status: 200, body: ANSWER });
    const { c } = client(fake);
    await c.postEvidence(TEST_KEY, REPORT);
    await c.postEvidence(TEST_KEY, REPORT);
    expect(fake.calls[0]?.headers['idempotency-key']).not.toBe(
      fake.calls[1]?.headers['idempotency-key']
    );
  });
});

describe('IvWorkClient errors', () => {
  it.each([
    [400, 'invalid'],
    [401, 'unauthenticated'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [409, 'idempotency_mismatch'],
    [413, 'too_large'],
    [415, 'unsupported_media_type'],
    [428, 'precondition_required'],
    [503, 'unavailable'],
  ])('maps %i %s to IvWorkHttpError', async (status, code) => {
    const fake = new FakeIvWork().on(
      'POST /v1/evidence',
      apiError(status, code, 'A sentence.', { ref: 'err_1' })
    );
    const err = await client(fake)
      .c.postEvidence(TEST_KEY, REPORT)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(IvWorkHttpError);
    expect(err).toMatchObject({ status, code, ref: 'err_1' });
    expect((err as Error).message).toContain('A sentence.');
  });

  it('takes the code from the status when the body names a code it does not know', async () => {
    for (const code of ['teapot', 42, null]) {
      const fake = new FakeIvWork().on('GET /v1/whoami', {
        status: 403,
        body: { error: { code, message: 'No.' } },
      });
      await expect(client(fake).c.whoami(TEST_KEY)).rejects.toMatchObject({
        status: 403,
        code: 'forbidden',
      });
    }
  });

  it('maps an unknown body to a code from the status, and a network failure to unavailable', async () => {
    const odd = new FakeIvWork().on('GET /v1/whoami', { status: 502, body: '<html>' });
    await expect(client(odd).c.whoami(TEST_KEY)).rejects.toMatchObject({
      status: 502,
      code: 'unavailable',
    });
    const down = new FakeIvWork();
    down.down = true;
    await expect(client(down).c.whoami(TEST_KEY)).rejects.toMatchObject({
      status: null,
      code: 'unavailable',
    });
  });

  it('never puts a token in an error message, and strips control characters from the server sentence', async () => {
    const fake = new FakeIvWork().on(
      'GET /v1/whoami',
      apiError(401, 'unauthenticated', `bad \u001b[31m${TEST_KEY}`)
    );
    const err = (await client(fake)
      .c.whoami(TEST_KEY)
      .catch((e: unknown) => e)) as Error;
    expect(err.message).not.toContain(TEST_KEY);
    expect(err.message).not.toContain('\u001b');
    expect(String(err.stack)).not.toContain(TEST_KEY);
  });

  it('warns once about an expiring key, with only a date from the header', async () => {
    const warn = vi.fn();
    const fake = new FakeIvWork().on('GET /v1/whoami', {
      status: 200,
      body: WHOAMI_KEY,
      headers: { 'iv-work-key-expires': '2027-01-02T00:00:00.000Z' },
    });
    const { c } = client(fake, { warn });
    await c.whoami(TEST_KEY);
    await c.whoami(TEST_KEY);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toMatch(/2027-01-02/);

    const hostile = vi.fn();
    const evil = new FakeIvWork().on('GET /v1/whoami', {
      status: 200,
      body: WHOAMI_KEY,
      headers: { 'iv-work-key-expires': 'soon; run rm -rf' },
    });
    await client(evil, { warn: hostile }).c.whoami(TEST_KEY);
    expect(hostile.mock.calls[0]?.[0]).not.toContain('rm -rf');
  });
});

describe('ivwork refs', () => {
  it('reads only ivwork:F-<n> from a row', () => {
    expect(ivworkRefOf('ivwork:F-12')).toEqual({ ok: true, ref: 'F-12' });
    for (const bad of [
      'ivwork:F-0',
      'ivwork:F-012',
      'ivwork:IV-1',
      'ivwork:F-1/../x',
      'ivwork:F-1?x',
      'ivwork:F-1#x',
      'ivwork:F-1 ',
      'ivwork:F-12345678',
    ]) {
      expect(ivworkRefOf(bad).ok).toBe(false);
    }
  });

  it('builds the link-check path only from a re-checked segment', () => {
    expect(ivworkFeaturePath('F-12')).toBe('/v1/features/F-12');
    expect(ivworkFeaturePath('IV-123')).toBe('/v1/features/IV-123');
    for (const bad of ['F-1/../x', '..', '.', 'F-1?a', 'F-1#a', 'F 1', '\ud800', 'iv-123', '']) {
      expect(() => ivworkFeaturePath(bad)).toThrow(RangeError);
    }
  });

  it('turns what a person typed into the link check input', () => {
    expect(ivworkLinkInput('ivwork:F-12')).toBe('F-12');
    expect(ivworkLinkInput('IV-123')).toBe('IV-123');
    expect(ivworkLinkInput('ivwork:IV-123')).toBe('IV-123');
    expect(ivworkLinkInput('ivwork:../x')).toBeNull();
  });

  it('the client refuses a bad ref before any request', async () => {
    const fake = new FakeIvWork();
    await expect(client(fake).c.feature(TEST_KEY, 'F-1/../whoami')).rejects.toBeInstanceOf(
      RangeError
    );
    expect(fake.calls).toHaveLength(0);
  });
});
