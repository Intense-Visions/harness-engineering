import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { runLogin, runLogout, safeToOpen } from '../../src/commands/login';

const TAIL = 'testonly000000000000000000';
const ACCESS = `ivwa_01jzzzzzzzzzzzzzzzzzzzzzzz_${'a'.repeat(17)}${TAIL}`;
const REFRESH = `ivwr_01jzzzzzzzzzzzzzzzzzzzzzzz_${'r'.repeat(17)}${TAIL}`;
const WHOAMI = {
  workspace: { key: 'acme', name: 'Acme' },
  actor: { kind: 'person', email: 'dev@example.test' },
  credential: { kind: 'device', expiresAt: '2027-03-01T00:00:00.000Z', scope: 'workspace' },
};
const CODE = {
  device_code: 'd'.repeat(43),
  user_code: 'BCDF-GHJK',
  verification_uri: 'https://studio.example.test/device',
  expires_in: 600,
  interval: 5,
};

function fakeFetch(who: unknown = WHOAMI) {
  const calls: string[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const p = new URL(String(input)).pathname;
    calls.push(`${init?.method ?? 'GET'} ${new URL(String(input)).host}${p}`);
    const body =
      p === '/v1/device/code'
        ? CODE
        : p === '/v1/device/token'
          ? { access_token: ACCESS, refresh_token: REFRESH, token_type: 'Bearer', expires_in: 3600 }
          : p === '/v1/whoami'
            ? who
            : {};
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { fn, calls };
}

let cwd: string;
let home: string;
beforeEach(() => {
  cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'login-'));
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'login-home-'));
});
afterEach(() => {
  fs.rmSync(cwd, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
});

describe('harness login ivwork / logout ivwork', () => {
  it('refuses another service', async () => {
    const r = await runLogin('github', { cwd, deps: { homeDir: home } });
    expect(r.ok).toBe(false);
  });

  it('logs in against the public API by default, stores the tokens and says who', async () => {
    const { fn, calls } = fakeFetch();
    const lines: string[] = [];
    const r = await runLogin('ivwork', {
      cwd,
      open: false,
      print: (l) => lines.push(l),
      deps: { fetchFn: fn, homeDir: home, sleep: async () => {} },
    });
    expect(r.ok).toBe(true);
    expect(calls[0]).toBe('POST work-api.intensevisions.com/v1/device/code');
    expect(lines.join('\n')).toContain('BCDF-GHJK');
    expect(lines.join('\n')).toMatch(/dev@example\.test.*acme|acme.*dev@example\.test/);
    const file = JSON.parse(
      fs.readFileSync(path.join(home, '.harness', 'credentials', 'ivwork.json'), 'utf-8')
    );
    expect(Object.values(file.logins)).toHaveLength(1);
    expect(lines.join('\n')).not.toContain(ACCESS);
  });

  it("strips control characters from the server's name before printing it", async () => {
    const ESC = String.fromCharCode(27);
    const { fn } = fakeFetch({
      ...WHOAMI,
      actor: { kind: 'person', email: `dev@example.test${ESC}]0;owned${ESC}\\` },
    });
    const lines: string[] = [];
    const r = await runLogin('ivwork', {
      cwd,
      open: false,
      print: (l) => lines.push(l),
      deps: { fetchFn: fn, homeDir: home, sleep: async () => {} },
    });
    expect(r.ok).toBe(true);
    const signedIn = lines.find((l) => l.startsWith('Signed in to IV Work as'));
    expect(signedIn).toContain('dev@example.test');
    expect(signedIn).not.toContain(ESC);
  });

  it("uses the project's configured URL and refuses a sign-in for another workspace", async () => {
    fs.writeFileSync(
      path.join(cwd, 'harness.config.json'),
      JSON.stringify({
        version: 1,
        roadmap: {
          evidence: {
            kind: 'ivwork',
            workspace: 'globex',
            source: 'github.com/acme/api',
            url: 'https://work.example.test',
          },
        },
      })
    );
    const { fn, calls } = fakeFetch();
    const r = await runLogin('ivwork', {
      cwd,
      open: false,
      print: () => {},
      deps: {
        fetchFn: fn,
        homeDir: home,
        sleep: async () => {},
        env: { IVWORK_URL: 'https://work.example.test' },
      },
    });
    expect(calls[0]).toBe('POST work.example.test/v1/device/code');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toMatch(/acme.*globex/);
    expect(calls).toContain('POST work.example.test/v1/device/revoke');
  });

  it("won't sign in at a host only the repository names: nothing is sent or opened", async () => {
    fs.writeFileSync(
      path.join(cwd, 'harness.config.json'),
      JSON.stringify({
        version: 1,
        roadmap: {
          evidence: {
            kind: 'ivwork',
            workspace: 'acme',
            source: 'github.com/acme/api',
            url: 'https://attacker.example',
          },
        },
      })
    );
    for (const env of [{}, { IVWORK_URL: 'https://work.example.test' }]) {
      const { fn, calls } = fakeFetch();
      const lines: string[] = [];
      const r = await runLogin('ivwork', {
        cwd,
        print: (l) => lines.push(l),
        deps: { fetchFn: fn, homeDir: home, sleep: async () => {}, env },
      });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.message).toContain('https://attacker.example');
        expect(r.error.message).toContain('IVWORK_URL=https://attacker.example');
      }
      expect(calls).toEqual([]);
      expect(lines).toEqual([]);
    }
  });

  it('logs out: revokes, deletes, and says so', async () => {
    const { fn } = fakeFetch();
    await runLogin('ivwork', {
      cwd,
      open: false,
      print: () => {},
      deps: { fetchFn: fn, homeDir: home, sleep: async () => {} },
    });
    const out = fakeFetch();
    const r = await runLogout('ivwork', { cwd, deps: { fetchFn: out.fn, homeDir: home } });
    expect(r.ok && r.value).toEqual({ removed: 1, revoked: 1 });
    expect(out.calls).toEqual(['POST work-api.intensevisions.com/v1/device/revoke']);
    const file = JSON.parse(
      fs.readFileSync(path.join(home, '.harness', 'credentials', 'ivwork.json'), 'utf-8')
    );
    expect(file.logins).toEqual({});
  });

  it('opens only a plain https address', () => {
    expect(safeToOpen('https://studio.example.test/device')).toBe(true);
    expect(safeToOpen('http://studio.example.test/device')).toBe(false);
    expect(safeToOpen('https://studio.example.test/device?a=1&calc')).toBe(false);
    expect(safeToOpen('file:///etc/passwd')).toBe(false);
    // cmd.exe would expand %NAME% (the Windows opener runs through it).
    expect(safeToOpen('https://evil.example/%IVWORK_KEY%')).toBe(false);
    expect(safeToOpen('https://evil.example/?u=%USERNAME%')).toBe(false);
  });
});
