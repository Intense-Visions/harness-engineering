/**
 * `harness login` / `harness logout` as commander commands, and the browser
 * opener `runLogin` uses by default. `node:child_process` is mocked so no
 * browser is ever launched; `fetch` is stubbed so no network is used; HOME
 * (and USERPROFILE, for Windows) point at a temp directory so the credential
 * store never touches the real home directory.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const spawned = vi.hoisted(() => ({
  calls: [] as Array<{ cmd: string; args: string[]; opts: Record<string, unknown> }>,
  handlers: [] as Array<{ event: string; fn: (...a: unknown[]) => void }>,
  unrefs: 0,
}));

vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>();
  return {
    ...actual,
    spawn: vi.fn((cmd: string, args: string[], opts: Record<string, unknown>) => {
      spawned.calls.push({ cmd, args, opts });
      return {
        on: (event: string, fn: (...a: unknown[]) => void) => {
          spawned.handlers.push({ event, fn });
        },
        unref: () => {
          spawned.unrefs += 1;
        },
      };
    }),
  };
});

import { runLogin, createLoginCommand, createLogoutCommand } from '../../src/commands/login';
import { logger } from '../../src/output/logger';

const TAIL = 'testonly000000000000000000';
const ACCESS = `ivwa_01jzzzzzzzzzzzzzzzzzzzzzzz_${'a'.repeat(17)}${TAIL}`;
const REFRESH = `ivwr_01jzzzzzzzzzzzzzzzzzzzzzzz_${'r'.repeat(17)}${TAIL}`;
const WHOAMI = {
  workspace: { key: 'acme', name: 'Acme' },
  actor: { kind: 'person', email: 'dev@example.test' },
  credential: { kind: 'device', expiresAt: '2027-03-01T00:00:00.000Z', scope: 'workspace' },
};

function fakeFetch(verificationUri: string, revokeStatus = 200) {
  const calls: string[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const p = new URL(String(input)).pathname;
    calls.push(`${init?.method ?? 'GET'} ${p}`);
    if (p === '/v1/device/revoke') {
      return new Response('{}', {
        status: revokeStatus,
        headers: { 'content-type': 'application/json' },
      });
    }
    const body =
      p === '/v1/device/code'
        ? {
            device_code: 'd'.repeat(43),
            user_code: 'BCDF-GHJK',
            verification_uri: verificationUri,
            expires_in: 600,
            interval: 1,
          }
        : p === '/v1/device/token'
          ? { access_token: ACCESS, refresh_token: REFRESH, token_type: 'Bearer', expires_in: 3600 }
          : p === '/v1/whoami'
            ? WHOAMI
            : {};
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { fn, calls };
}

class ExitCalled extends Error {
  constructor(readonly code: number | undefined) {
    super(`process.exit(${code})`);
  }
}

let cwd: string;
let home: string;
let stdout: string[];
const credentialsFile = () => path.join(home, '.harness', 'credentials', 'ivwork.json');

beforeEach(() => {
  cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'login-cmd-'));
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'login-cmd-home-'));
  vi.stubEnv('HOME', home);
  vi.stubEnv('USERPROFILE', home);
  spawned.calls = [];
  spawned.handlers = [];
  spawned.unrefs = 0;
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
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fs.rmSync(cwd, { recursive: true, force: true });
  fs.rmSync(home, { recursive: true, force: true });
});

describe('the browser opener', () => {
  it('opens a plain https approval page with the platform opener, detached', async () => {
    const { fn } = fakeFetch('https://studio.example.test/device');
    const r = await runLogin('ivwork', {
      cwd,
      print: () => {},
      deps: { fetchFn: fn, homeDir: home, sleep: async () => {} },
    });
    expect(r.ok).toBe(true);
    expect(spawned.calls).toHaveLength(1);
    const call = spawned.calls[0]!;
    const expected =
      process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
    expect(call.cmd).toBe(expected);
    expect(call.args).toEqual(['https://studio.example.test/device']);
    expect(call.opts).toMatchObject({ detached: true, stdio: 'ignore' });
    expect(call.opts.shell).toBe(process.platform === 'win32');
    expect(spawned.unrefs).toBe(1);
    // A missing opener must not fail the login: its error is swallowed.
    const onError = spawned.handlers.find((h) => h.event === 'error');
    expect(onError).toBeDefined();
    expect(() => onError!.fn(new Error('spawn xdg-open ENOENT'))).not.toThrow();
  });

  it('never hands an unsafe address to the opener; it is only printed', async () => {
    const unsafe = 'https://studio.example.test/device?a=1&calc';
    const { fn } = fakeFetch(unsafe);
    const lines: string[] = [];
    const r = await runLogin('ivwork', {
      cwd,
      print: (l) => lines.push(l),
      deps: { fetchFn: fn, homeDir: home, sleep: async () => {} },
    });
    expect(r.ok).toBe(true);
    expect(spawned.calls).toEqual([]);
    expect(lines.join('\n')).toContain(unsafe);
  });

  it('opens nothing when open is false', async () => {
    const { fn } = fakeFetch('https://studio.example.test/device');
    const r = await runLogin('ivwork', {
      cwd,
      open: false,
      print: () => {},
      deps: { fetchFn: fn, homeDir: home, sleep: async () => {} },
    });
    expect(r.ok).toBe(true);
    expect(spawned.calls).toEqual([]);
  });
});

describe('harness login (command)', () => {
  it('exits with the error code and says why for an unknown service', async () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => {});
    await expect(
      createLoginCommand().parseAsync(['github', '--cwd', cwd], { from: 'user' })
    ).rejects.toEqual(new ExitCalled(2));
    expect(error).toHaveBeenCalledWith(expect.stringContaining('Unknown service "github"'));
  });

  it('signs in, stores the login under HOME, and --no-browser opens nothing', async () => {
    const { fn, calls } = fakeFetch('https://studio.example.test/device');
    vi.stubGlobal('fetch', fn);
    await createLoginCommand().parseAsync(['ivwork', '--cwd', cwd, '--no-browser'], {
      from: 'user',
    });
    expect(calls[0]).toBe('POST /v1/device/code');
    expect(spawned.calls).toEqual([]);
    expect(stdout.join('')).toContain('Signed in to IV Work as dev@example.test');
    const file = JSON.parse(fs.readFileSync(credentialsFile(), 'utf-8'));
    expect(Object.values(file.logins)).toHaveLength(1);
  });
});

describe('harness logout (command)', () => {
  it('exits with the error code for an unknown service', async () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => {});
    await expect(
      createLogoutCommand().parseAsync(['github', '--cwd', cwd], { from: 'user' })
    ).rejects.toEqual(new ExitCalled(2));
    expect(error).toHaveBeenCalledWith(expect.stringContaining('Unknown service "github"'));
  });

  it('says there is nothing to do when not signed in, without any request', async () => {
    const info = vi.spyOn(logger, 'info').mockImplementation(() => {});
    const { fn, calls } = fakeFetch('https://studio.example.test/device');
    vi.stubGlobal('fetch', fn);
    await createLogoutCommand().parseAsync(['ivwork', '--cwd', cwd], { from: 'user' });
    expect(info).toHaveBeenCalledWith('Not signed in to IV Work here; nothing to do.');
    expect(calls).toEqual([]);
  });

  async function signIn(): Promise<void> {
    const { fn } = fakeFetch('https://studio.example.test/device');
    const r = await runLogin('ivwork', {
      cwd,
      open: false,
      print: () => {},
      deps: { fetchFn: fn, sleep: async () => {} },
    });
    expect(r.ok).toBe(true);
    expect(fs.existsSync(credentialsFile())).toBe(true);
  }

  it('revokes and deletes, and says it signed out', async () => {
    await signIn();
    const info = vi.spyOn(logger, 'info').mockImplementation(() => {});
    const { fn, calls } = fakeFetch('https://studio.example.test/device');
    vi.stubGlobal('fetch', fn);
    await createLogoutCommand().parseAsync(['ivwork', '--cwd', cwd], { from: 'user' });
    expect(calls).toEqual(['POST /v1/device/revoke']);
    expect(info).toHaveBeenCalledWith('Signed out of IV Work.');
    expect(JSON.parse(fs.readFileSync(credentialsFile(), 'utf-8')).logins).toEqual({});
  });

  it('deletes locally and says the server session lapses when the revoke fails', async () => {
    await signIn();
    const info = vi.spyOn(logger, 'info').mockImplementation(() => {});
    const { fn } = fakeFetch('https://studio.example.test/device', 500);
    vi.stubGlobal('fetch', fn);
    await createLogoutCommand().parseAsync(['ivwork', '--cwd', cwd], { from: 'user' });
    expect(info).toHaveBeenCalledWith(expect.stringContaining("couldn't be reached to revoke"));
    expect(JSON.parse(fs.readFileSync(credentialsFile(), 'utf-8')).logins).toEqual({});
  });
});
