import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { IvWorkClient } from '../../../src/roadmap/evidence/ivwork/http';
import {
  IvWorkAuth,
  IvWorkAuthError,
  IvWorkCredentialStore,
  resolveIvWorkKey,
} from '../../../src/roadmap/evidence/ivwork/credentials';
import {
  runDeviceLogin,
  loginIvWork,
  logoutIvWork,
} from '../../../src/roadmap/evidence/ivwork/device-login';
import {
  FakeIvWork,
  FAKE_URL,
  TEST_ACCESS,
  TEST_ACCESS_2,
  TEST_REFRESH,
  TEST_REFRESH_2,
  TEST_KEY,
  WHOAMI_PERSON,
  apiError,
} from './ivwork-fake';

let home: string;
let clock: number;
const now = () => clock;

beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'ivwork-cred-'));
  clock = Date.parse('2026-12-24T12:00:00.000Z');
});
afterEach(() => {
  fs.rmSync(home, { recursive: true, force: true });
});

function store(extra: Partial<ConstructorParameters<typeof IvWorkCredentialStore>[0]> = {}) {
  return new IvWorkCredentialStore({ homeDir: home, now, sleep: async () => {}, ...extra });
}

function client(fake: FakeIvWork) {
  return new IvWorkClient({
    url: FAKE_URL,
    fetchFn: fake.fetch,
    sleep: async () => {},
    warn: () => {},
  });
}

function saveLogin(s: IvWorkCredentialStore, accessExpiresAt: number, refreshToken = TEST_REFRESH) {
  s.write({
    url: FAKE_URL,
    workspace: 'acme',
    accessToken: TEST_ACCESS,
    accessExpiresAt,
    refreshToken,
    email: 'dev@example.test',
    savedAt: clock,
  });
}

const tokens2 = {
  access_token: TEST_ACCESS_2,
  refresh_token: TEST_REFRESH_2,
  token_type: 'Bearer',
  expires_in: 3600,
};

describe('resolveIvWorkKey', () => {
  it('takes IVWORK_KEY from the environment first', () => {
    expect(resolveIvWorkKey('/nowhere', { IVWORK_KEY: TEST_KEY }, () => undefined)).toEqual({
      ok: true,
      value: TEST_KEY,
    });
  });

  it("falls back to the project's .env file", () => {
    const file = `# comment\nOTHER=1\nexport IVWORK_KEY="${TEST_KEY}"\n`;
    expect(resolveIvWorkKey('/repo', {}, () => file)).toEqual({ ok: true, value: TEST_KEY });
  });

  it('is null when neither has one', () => {
    expect(resolveIvWorkKey('/repo', {}, () => 'OTHER=1\n')).toEqual({ ok: true, value: null });
  });

  it('refuses a malformed key without echoing it', () => {
    const r = resolveIvWorkKey('/repo', { IVWORK_KEY: 'ivwa_secretlooking' }, () => undefined);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error.message).toMatch(/IVWORK_KEY/);
      expect(r.error.message).not.toContain('secretlooking');
    }
  });
});

describe('IvWorkCredentialStore', () => {
  it('writes ~/.harness/credentials/ivwork.json with mode 0600 in a 0700 directory, keyed by URL and workspace', () => {
    const s = store();
    saveLogin(s, clock + 3_600_000);
    const file = path.join(home, '.harness', 'credentials', 'ivwork.json');
    expect(s.path).toBe(file);
    if (process.platform !== 'win32') {
      expect(fs.statSync(file).mode & 0o777).toBe(0o600);
      expect(fs.statSync(path.dirname(file)).mode & 0o777).toBe(0o700);
    }
    expect(s.read(FAKE_URL, 'acme')?.refreshToken).toBe(TEST_REFRESH);
    expect(s.read(FAKE_URL, 'other')).toBeNull();
    expect(s.read('https://elsewhere.example.test', 'acme')).toBeNull();
    s.remove(FAKE_URL, 'acme');
    expect(s.read(FAKE_URL, 'acme')).toBeNull();
  });

  it('treats an unreadable file as no login', () => {
    const s = store();
    fs.mkdirSync(path.dirname(s.path), { recursive: true });
    fs.writeFileSync(s.path, '{not json');
    expect(s.read(FAKE_URL, 'acme')).toBeNull();
  });

  it('takes a lock, waits for a held one, and breaks a stale one', async () => {
    const s = store({ lockWaitMs: 50, staleLockMs: 30_000 });
    fs.mkdirSync(path.dirname(s.path), { recursive: true });
    fs.writeFileSync(`${s.path}.lock`, 'held');
    fs.utimesSync(`${s.path}.lock`, new Date(clock), new Date(clock));
    await expect(s.withLock(async () => 'x')).rejects.toBeInstanceOf(IvWorkAuthError);
    const old = new Date(clock - 60_000);
    fs.utimesSync(`${s.path}.lock`, old, old);
    await expect(s.withLock(async () => 'got it')).resolves.toBe('got it');
    expect(fs.existsSync(`${s.path}.lock`)).toBe(false);
  });
});

describe('IvWorkAuth', () => {
  it('uses an integration key as is', async () => {
    const auth = new IvWorkAuth({
      client: client(new FakeIvWork()),
      store: store(),
      url: FAKE_URL,
      workspace: 'acme',
      key: TEST_KEY,
      now,
    });
    expect(auth.kind).toBe('key');
    expect(await auth.accessToken()).toBe(TEST_KEY);
  });

  it('says how to sign in when there is no credential', async () => {
    const auth = new IvWorkAuth({
      client: client(new FakeIvWork()),
      store: store(),
      url: FAKE_URL,
      workspace: 'acme',
      key: null,
      now,
    });
    expect(auth.kind).toBe('none');
    await expect(auth.accessToken()).rejects.toThrow(
      "IV Work evidence isn't signed in: run `harness login ivwork` or set `IVWORK_KEY`"
    );
  });

  it('returns a live access token without a call', async () => {
    const s = store();
    saveLogin(s, clock + 3_600_000);
    const fake = new FakeIvWork();
    const auth = new IvWorkAuth({
      client: client(fake),
      store: s,
      url: FAKE_URL,
      workspace: 'acme',
      key: null,
      now,
    });
    expect(await auth.accessToken()).toBe(TEST_ACCESS);
    expect(fake.calls).toHaveLength(0);
  });

  it('refreshes an expired access token under the lock and stores the rotated refresh token', async () => {
    const s = store();
    saveLogin(s, clock - 1);
    const fake = new FakeIvWork().on('POST /v1/device/token', { status: 200, body: tokens2 });
    const auth = new IvWorkAuth({
      client: client(fake),
      store: s,
      url: FAKE_URL,
      workspace: 'acme',
      key: null,
      now,
    });
    expect(await auth.accessToken()).toBe(TEST_ACCESS_2);
    const saved = s.read(FAKE_URL, 'acme');
    expect(saved?.refreshToken).toBe(TEST_REFRESH_2);
    expect(saved?.accessExpiresAt).toBe(clock + 3_600_000);
    expect(fs.existsSync(`${s.path}.lock`)).toBe(false);
  });

  it('rereads after the lock instead of spending a refresh token another process already rotated', async () => {
    const s = store();
    saveLogin(s, clock - 1);
    const fake = new FakeIvWork().on('POST /v1/device/token', { status: 200, body: tokens2 });
    const auth = new IvWorkAuth({
      client: client(fake),
      store: s,
      url: FAKE_URL,
      workspace: 'acme',
      key: null,
      now,
    });
    // Another process refreshes while this one waits for the lock.
    const original = s.withLock.bind(s);
    vi.spyOn(s, 'withLock').mockImplementation(async (fn) => {
      s.write({
        ...s.read(FAKE_URL, 'acme')!,
        accessToken: TEST_ACCESS_2,
        accessExpiresAt: clock + 3_600_000,
        refreshToken: TEST_REFRESH_2,
      });
      return original(fn);
    });
    expect(await auth.accessToken()).toBe(TEST_ACCESS_2);
    expect(fake.calls).toHaveLength(0);
  });

  it('treats invalid_grant (revoked, expired or a reused refresh token) as signed out: clears the entry and says to log in', async () => {
    const s = store();
    saveLogin(s, clock - 1);
    const fake = new FakeIvWork().on('POST /v1/device/token', {
      status: 400,
      body: { error: 'invalid_grant' },
    });
    const auth = new IvWorkAuth({
      client: client(fake),
      store: s,
      url: FAKE_URL,
      workspace: 'acme',
      key: null,
      now,
    });
    const err = (await auth.accessToken().catch((e: unknown) => e)) as IvWorkAuthError;
    expect(err).toBeInstanceOf(IvWorkAuthError);
    expect(err.code).toBe('signed_out');
    expect(err.message).toMatch(/harness login ivwork/);
    expect(s.read(FAKE_URL, 'acme')).toBeNull();
  });

  it('keeps the entry when the refresh fails for a passing reason', async () => {
    const s = store();
    saveLogin(s, clock - 1);
    const fake = new FakeIvWork().on(
      'POST /v1/device/token',
      apiError(503, 'unavailable', 'Try later.')
    );
    const auth = new IvWorkAuth({
      client: client(fake),
      store: s,
      url: FAKE_URL,
      workspace: 'acme',
      key: null,
      now,
    });
    await expect(auth.accessToken()).rejects.toMatchObject({ code: 'unavailable' });
    expect(s.read(FAKE_URL, 'acme')?.refreshToken).toBe(TEST_REFRESH);
  });

  // IV Work revokes the whole grant when any refresh token is presented more
  // than 60 s after it was rotated, so a refresh failure must never fall back to
  // a copy of the token that IV Work may already have rotated.
  describe('never re-presents a spent refresh token', () => {
    function refreshBodies(fake: FakeIvWork): (string | null)[] {
      return fake
        .callsTo('POST /v1/device/token')
        .map((c) => new URLSearchParams(c.body ?? '').get('refresh_token'));
    }

    it('ends the sign-in when the rotated token cannot be saved, instead of keeping the old one', async () => {
      const s = store();
      saveLogin(s, clock - 1);
      const fake = new FakeIvWork().on('POST /v1/device/token', { status: 200, body: tokens2 });
      const auth = new IvWorkAuth({
        client: client(fake),
        store: s,
        url: FAKE_URL,
        workspace: 'acme',
        key: null,
        now,
      });
      const write = vi.spyOn(s, 'write').mockImplementationOnce(() => {
        throw new Error('ENOSPC: no space left on device');
      });
      const err = (await auth.accessToken().catch((e: unknown) => e)) as IvWorkAuthError;
      expect(err).toBeInstanceOf(IvWorkAuthError);
      expect(err.code).toBe('signed_out');
      expect(err.message).toMatch(/harness login ivwork/);
      expect(err.message).not.toContain(TEST_REFRESH);
      expect(err.message).not.toContain(TEST_REFRESH_2);
      write.mockRestore();
      expect(s.read(FAKE_URL, 'acme')).toBeNull();
      await expect(auth.accessToken()).rejects.toMatchObject({ code: 'not_signed_in' });
      expect(refreshBodies(fake)).toEqual([TEST_REFRESH]);
    });

    it('ends the sign-in when IV Work accepted the refresh but its answer is unusable', async () => {
      const s = store();
      saveLogin(s, clock - 1);
      const fake = new FakeIvWork().on('POST /v1/device/token', {
        status: 200,
        body: { access_token: 'nope' },
      });
      const auth = new IvWorkAuth({
        client: client(fake),
        store: s,
        url: FAKE_URL,
        workspace: 'acme',
        key: null,
        now,
      });
      await expect(auth.accessToken()).rejects.toMatchObject({ code: 'signed_out' });
      expect(s.read(FAKE_URL, 'acme')).toBeNull();
      await expect(auth.accessToken()).rejects.toMatchObject({ code: 'not_signed_in' });
      expect(refreshBodies(fake)).toEqual([TEST_REFRESH]);
    });

    it('after a rotation, failed refreshes only ever present the newest token', async () => {
      const s = store();
      saveLogin(s, clock - 1);
      const fake = new FakeIvWork().on(
        'POST /v1/device/token',
        { status: 200, body: tokens2 },
        apiError(503, 'unavailable', 'Try later.'),
        apiError(503, 'unavailable', 'Try later.')
      );
      const c = client(fake);
      const auth = new IvWorkAuth({
        client: c,
        store: s,
        url: FAKE_URL,
        workspace: 'acme',
        key: null,
        now,
      });
      expect(await auth.accessToken()).toBe(TEST_ACCESS_2);
      clock += 2 * 3_600_000;
      await expect(auth.accessToken()).rejects.toMatchObject({ code: 'unavailable' });
      const { IvWorkHttpError } = await import('../../../src/roadmap/evidence/ivwork/http');
      await expect(
        auth.withToken(async () => {
          throw new IvWorkHttpError('No.', { status: 401, code: 'unauthenticated' });
        })
      ).rejects.toMatchObject({ code: 'unavailable' });
      expect(refreshBodies(fake)).toEqual([TEST_REFRESH, TEST_REFRESH_2, TEST_REFRESH_2]);
      expect(s.read(FAKE_URL, 'acme')?.refreshToken).toBe(TEST_REFRESH_2);
    });

    it('a second process holding an older copy uses the stored rotation and sends nothing', async () => {
      const s = store();
      saveLogin(s, clock - 1);
      const fake = new FakeIvWork().on('POST /v1/device/token', { status: 200, body: tokens2 });
      const first = new IvWorkAuth({
        client: client(fake),
        store: s,
        url: FAKE_URL,
        workspace: 'acme',
        key: null,
        now,
      });
      // The second process read the file (TEST_REFRESH) before the first rotated it.
      const secondStore = store();
      const stale = s.read(FAKE_URL, 'acme')!;
      const original = secondStore.read.bind(secondStore);
      vi.spyOn(secondStore, 'read')
        .mockImplementationOnce(() => stale)
        .mockImplementation(original);
      const second = new IvWorkAuth({
        client: client(fake),
        store: secondStore,
        url: FAKE_URL,
        workspace: 'acme',
        key: null,
        now,
      });
      expect(await first.accessToken()).toBe(TEST_ACCESS_2);
      expect(await second.accessToken()).toBe(TEST_ACCESS_2);
      expect(refreshBodies(fake)).toEqual([TEST_REFRESH]);
    });
  });

  it('refreshes once and retries when a live-looking access token is refused (401)', async () => {
    const s = store();
    saveLogin(s, clock + 3_600_000);
    const fake = new FakeIvWork().on('POST /v1/device/token', { status: 200, body: tokens2 });
    const c = client(fake);
    const auth = new IvWorkAuth({
      client: c,
      store: s,
      url: FAKE_URL,
      workspace: 'acme',
      key: null,
      now,
    });
    const seen: string[] = [];
    const out = await auth.withToken(async (token) => {
      seen.push(token);
      if (token === TEST_ACCESS) {
        const { IvWorkHttpError } = await import('../../../src/roadmap/evidence/ivwork/http');
        throw new IvWorkHttpError('No.', { status: 401, code: 'unauthenticated' });
      }
      return 'ok';
    });
    expect(out).toBe('ok');
    expect(seen).toEqual([TEST_ACCESS, TEST_ACCESS_2]);
  });

  it('on a refused (401) token, takes the login another process rotated meanwhile instead of refreshing again', async () => {
    const s = store();
    saveLogin(s, clock + 3_600_000);
    const fake = new FakeIvWork().on('POST /v1/device/token', { status: 200, body: tokens2 });
    const auth = new IvWorkAuth({
      client: client(fake),
      store: s,
      url: FAKE_URL,
      workspace: 'acme',
      key: null,
      now,
    });
    // Another process rotates the login while this one waits for the lock.
    const original = s.withLock.bind(s);
    vi.spyOn(s, 'withLock').mockImplementation(async (fn, signal) => {
      s.write({
        ...s.read(FAKE_URL, 'acme')!,
        accessToken: TEST_ACCESS_2,
        accessExpiresAt: clock + 3_600_000,
        refreshToken: TEST_REFRESH_2,
      });
      return original(fn, signal);
    });
    const seen: string[] = [];
    const out = await auth.withToken(async (token) => {
      seen.push(token);
      if (token === TEST_ACCESS) {
        const { IvWorkHttpError } = await import('../../../src/roadmap/evidence/ivwork/http');
        throw new IvWorkHttpError('No.', { status: 401, code: 'unauthenticated' });
      }
      return 'ok';
    });
    expect(out).toBe('ok');
    expect(seen).toEqual([TEST_ACCESS, TEST_ACCESS_2]);
    // The forced refresh would otherwise spend the rotated refresh token.
    expect(fake.callsTo('POST /v1/device/token')).toHaveLength(0);
  });

  it('does not retry a key that is refused', async () => {
    const auth = new IvWorkAuth({
      client: client(new FakeIvWork()),
      store: store(),
      url: FAKE_URL,
      workspace: 'acme',
      key: TEST_KEY,
      now,
    });
    const { IvWorkHttpError } = await import('../../../src/roadmap/evidence/ivwork/http');
    const fn = vi.fn(async () => {
      throw new IvWorkHttpError('No.', { status: 401, code: 'unauthenticated' });
    });
    await expect(auth.withToken(fn)).rejects.toMatchObject({ code: 'unauthenticated' });
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('device login', () => {
  const CODE = {
    device_code: 'd'.repeat(43),
    user_code: 'BCDF-GHJK',
    verification_uri: 'https://example.test/device',
    expires_in: 600,
    interval: 5,
  };

  function flow(...answers: object[]) {
    const fake = new FakeIvWork()
      .on('POST /v1/device/code', { status: 200, body: CODE })
      .on(
        'POST /v1/device/token',
        ...answers.map((b) =>
          'access_token' in b ? { status: 200, body: b } : { status: 400, body: b }
        )
      );
    const sleeps: number[] = [];
    const lines: string[] = [];
    const opened: string[] = [];
    const run = () =>
      runDeviceLogin({
        client: client(fake),
        print: (l) => lines.push(l),
        open: (u) => {
          opened.push(u);
        },
        sleep: async (ms) => {
          sleeps.push(ms);
          clock += ms;
        },
        now,
      });
    return { fake, sleeps, lines, opened, run };
  }

  it('prints the code, opens the page, waits while pending and grows the interval on slow_down', async () => {
    const f = flow(
      { error: 'authorization_pending' },
      { error: 'slow_down' },
      { error: 'authorization_pending' },
      tokens2
    );
    const t = await f.run();
    expect(t.access_token).toBe(TEST_ACCESS_2);
    expect(f.sleeps).toEqual([5000, 5000, 10000, 10000]);
    expect(f.lines.join('\n')).toContain('BCDF-GHJK');
    expect(f.lines.join('\n')).toContain('https://example.test/device');
    // The page doesn't fill the code in, so the person is told to type it there.
    expect(f.lines.join('\n')).toMatch(/type the code BCDF-GHJK/);
    expect(f.opened).toEqual(['https://example.test/device']);
  });

  it('stops on access_denied and expired_token with a sentence each', async () => {
    await expect(flow({ error: 'access_denied' }).run()).rejects.toThrow(/denied/);
    await expect(flow({ error: 'expired_token' }).run()).rejects.toThrow(/expired/);
  });

  it('gives up when the code runs out locally', async () => {
    const f = flow({ error: 'authorization_pending' });
    await expect(f.run()).rejects.toThrow(/expired/);
    expect(f.fake.callsTo('POST /v1/device/token').length).toBeLessThanOrEqual(120);
  });

  it('loginIvWork stores the tokens under the workspace whoami names', async () => {
    const fake = new FakeIvWork()
      .on('POST /v1/device/code', { status: 200, body: CODE })
      .on('POST /v1/device/token', { status: 200, body: tokens2 })
      .on('GET /v1/whoami', { status: 200, body: WHOAMI_PERSON });
    const s = store();
    const who = await loginIvWork({
      client: client(fake),
      store: s,
      print: () => {},
      sleep: async () => {},
      now,
    });
    expect(who.workspace.key).toBe('acme');
    expect(s.read(FAKE_URL, 'acme')).toMatchObject({
      accessToken: TEST_ACCESS_2,
      refreshToken: TEST_REFRESH_2,
      email: 'dev@example.test',
    });
  });

  it.each(['../../x', 'ACME CORP', ''])(
    'loginIvWork refuses (and revokes) a whoami workspace key %j that is not well formed',
    async (key) => {
      const fake = new FakeIvWork()
        .on('POST /v1/device/code', { status: 200, body: CODE })
        .on('POST /v1/device/token', { status: 200, body: tokens2 })
        .on('GET /v1/whoami', {
          status: 200,
          body: { ...WHOAMI_PERSON, workspace: { ...WHOAMI_PERSON.workspace, key } },
        })
        .on('POST /v1/device/revoke', { status: 200, body: {} });
      const s = store();
      await expect(
        loginIvWork({ client: client(fake), store: s, print: () => {}, sleep: async () => {}, now })
      ).rejects.toThrow(/workspace key that is not well formed/);
      expect(fake.callsTo('POST /v1/device/revoke')).toHaveLength(1);
      expect(fs.existsSync(s.path)).toBe(false);
    }
  );

  it('loginIvWork refuses (and revokes) a login for another workspace than the config names', async () => {
    const fake = new FakeIvWork()
      .on('POST /v1/device/code', { status: 200, body: CODE })
      .on('POST /v1/device/token', { status: 200, body: tokens2 })
      .on('GET /v1/whoami', { status: 200, body: WHOAMI_PERSON })
      .on('POST /v1/device/revoke', { status: 200, body: {} });
    const s = store();
    await expect(
      loginIvWork({
        client: client(fake),
        store: s,
        workspace: 'globex',
        print: () => {},
        sleep: async () => {},
        now,
      })
    ).rejects.toThrow(/acme.*globex|globex.*acme/);
    expect(fake.callsTo('POST /v1/device/revoke')).toHaveLength(1);
    expect(s.read(FAKE_URL, 'acme')).toBeNull();
  });

  it('logoutIvWork revokes on the server, then deletes the entry', async () => {
    const s = store();
    saveLogin(s, clock + 1000);
    const fake = new FakeIvWork().on('POST /v1/device/revoke', { status: 200, body: {} });
    const out = await logoutIvWork({ client: client(fake), store: s, workspace: 'acme' });
    expect(out).toEqual({ removed: 1, revoked: 1 });
    expect(new URLSearchParams(fake.calls[0]?.body ?? '').get('token')).toBe(TEST_REFRESH);
    expect(s.read(FAKE_URL, 'acme')).toBeNull();
  });

  it('logoutIvWork still deletes locally when IV Work cannot be reached, and says so', async () => {
    const s = store();
    saveLogin(s, clock + 1000);
    const fake = new FakeIvWork();
    fake.down = true;
    expect(await logoutIvWork({ client: client(fake), store: s })).toEqual({
      removed: 1,
      revoked: 0,
    });
    expect(s.read(FAKE_URL, 'acme')).toBeNull();
  });
});
