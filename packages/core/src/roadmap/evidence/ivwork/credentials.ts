/**
 * `ivwork` credentials, in order (proposal § Credentials):
 *
 * 1. `IVWORK_KEY` from the environment or the project's `.env` file: a named,
 *    scoped, expiring integration key, for CI.
 * 2. The device-login tokens `harness login ivwork` stored in
 *    `~/.harness/credentials/ivwork.json` (mode 0600 in a 0700 directory, keyed
 *    by API URL and workspace): a 1-hour access token and a refresh token that
 *    IV Work rotates on every use.
 *
 * A refresh runs under a lock file beside the credential file, and rereads the
 * file once it holds the lock, so two processes never spend the same refresh
 * token. IV Work answers `invalid_grant` for a revoked or expired grant and for
 * a reused refresh token (it revokes the whole grant then); every one of those
 * ends the sign-in here: the entry is deleted and the person is told to log in
 * again. A refresh that IV Work accepted but whose new token can't be saved or
 * read also ends it: the stored token is spent, and IV Work revokes the grant
 * when an old refresh token comes back more than 60 s after rotation, so it is
 * never kept as a fallback. No token is ever logged or put in an error message.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { randomBytes } from 'node:crypto';
import type { Result } from '@harness-engineering/types';
import { Ok, Err } from '@harness-engineering/types';
import { IVWORK_KEY_RE } from '../types';
import type { IvWorkTokens } from '../types';
import { IvWorkHttpError, type IvWorkClient } from './http';

export type IvWorkAuthErrorCode =
  | 'not_signed_in'
  | 'signed_out'
  | 'invalid_key'
  | 'workspace_mismatch'
  | 'locked'
  | 'unavailable';

export class IvWorkAuthError extends Error {
  readonly code: IvWorkAuthErrorCode;
  constructor(code: IvWorkAuthErrorCode, message: string) {
    super(message);
    this.name = 'IvWorkAuthError';
    this.code = code;
  }
}

export const IVWORK_NOT_SIGNED_IN =
  "IV Work evidence isn't signed in: run `harness login ivwork` or set `IVWORK_KEY`";

const SIGNED_OUT =
  'Your IV Work sign-in has ended (it was revoked, it expired, or its refresh token was ' +
  'used twice). Run `harness login ivwork` again.';

/** Refresh an access token this long before it runs out. */
const EXPIRY_SKEW_MS = 60_000;

// ---- IVWORK_KEY ----

/** `IVWORK_KEY=…` from a `.env` file's text (optional `export`, optional quotes). */
function keyFromEnvFile(text: string): string | undefined {
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?IVWORK_KEY\s*=\s*(.*?)\s*$/.exec(line);
    if (!m) continue;
    const raw = m[1] ?? '';
    const quoted = /^(['"])(.*)\1$/.exec(raw);
    return quoted ? quoted[2] : raw.replace(/\s+#.*$/, '');
  }
  return undefined;
}

function defaultReadEnvFile(projectRoot: string): string | undefined {
  try {
    return fs.readFileSync(path.join(projectRoot, '.env'), 'utf-8');
  } catch {
    return undefined;
  }
}

/**
 * The integration key: `IVWORK_KEY` from the environment, else from the
 * project's `.env` file; null when neither has one. A value that isn't a key is
 * refused without being echoed.
 */
export function resolveIvWorkKey(
  projectRoot: string,
  env: Record<string, string | undefined> = process.env,
  readEnvFile: (projectRoot: string) => string | undefined = defaultReadEnvFile
): Result<string | null, IvWorkAuthError> {
  const fromEnv = env.IVWORK_KEY;
  const value =
    fromEnv !== undefined && fromEnv.trim() !== ''
      ? fromEnv.trim()
      : keyFromEnvFile(readEnvFile(projectRoot) ?? '')?.trim();
  if (value === undefined || value === '') return Ok(null);
  if (!IVWORK_KEY_RE.test(value)) {
    return Err(
      new IvWorkAuthError(
        'invalid_key',
        "IVWORK_KEY isn't an IV Work integration key (it starts with ivwk_); check the value you set"
      )
    );
  }
  return Ok(value);
}

// ---- The credential file ----

/** One device login as stored. */
export interface StoredDeviceLogin {
  url: string;
  workspace: string;
  accessToken: string;
  /** Epoch ms. */
  accessExpiresAt: number;
  refreshToken: string;
  /** Who approved it, for `harness login ivwork`'s answer. */
  email?: string;
  /** Epoch ms. */
  savedAt: number;
}

interface CredentialFile {
  version: 1;
  logins: Record<string, StoredDeviceLogin>;
}

export interface CredentialStoreOptions {
  /** The home directory (default `os.homedir()`). */
  homeDir?: string;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** How long to wait for another process's lock (default 15 s). */
  lockWaitMs?: number;
  /** A lock older than this is a crashed process's and is broken (default 30 s). */
  staleLockMs?: number;
}

function entryKey(url: string, workspace: string): string {
  return `${url} ${workspace}`;
}

function isLogin(v: unknown): v is StoredDeviceLogin {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.url === 'string' &&
    typeof o.workspace === 'string' &&
    typeof o.accessToken === 'string' &&
    typeof o.accessExpiresAt === 'number' &&
    typeof o.refreshToken === 'string'
  );
}

export class IvWorkCredentialStore {
  readonly path: string;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly lockWaitMs: number;
  private readonly staleLockMs: number;

  constructor(options: CredentialStoreOptions = {}) {
    this.path = path.join(
      options.homeDir ?? os.homedir(),
      '.harness',
      'credentials',
      'ivwork.json'
    );
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.lockWaitMs = options.lockWaitMs ?? 15_000;
    this.staleLockMs = options.staleLockMs ?? 30_000;
  }

  private load(): CredentialFile {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(this.path, 'utf-8'));
      const logins =
        typeof parsed === 'object' && parsed !== null
          ? (parsed as { logins?: unknown }).logins
          : undefined;
      const out: CredentialFile = { version: 1, logins: {} };
      if (typeof logins === 'object' && logins !== null) {
        for (const [k, v] of Object.entries(logins)) if (isLogin(v)) out.logins[k] = v;
      }
      return out;
    } catch {
      return { version: 1, logins: {} };
    }
  }

  private save(file: CredentialFile): void {
    const dir = path.dirname(this.path);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    if (process.platform !== 'win32') fs.chmodSync(dir, 0o700);
    const tmp = `${this.path}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(file, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
    try {
      fs.renameSync(tmp, this.path);
    } catch (err) {
      fs.rmSync(tmp, { force: true });
      throw err;
    }
    if (process.platform !== 'win32') fs.chmodSync(this.path, 0o600);
  }

  /** The stored login for this API and workspace, or null. */
  read(url: string, workspace: string): StoredDeviceLogin | null {
    return this.load().logins[entryKey(url, workspace)] ?? null;
  }

  /** Every stored login for this API (logout without a configured workspace). */
  readAll(url: string): StoredDeviceLogin[] {
    return Object.values(this.load().logins).filter((l) => l.url === url);
  }

  write(login: StoredDeviceLogin): void {
    const file = this.load();
    file.logins[entryKey(login.url, login.workspace)] = login;
    this.save(file);
  }

  remove(url: string, workspace: string): void {
    const file = this.load();
    if (!(entryKey(url, workspace) in file.logins)) return;
    delete file.logins[entryKey(url, workspace)];
    this.save(file);
  }

  /**
   * Run `fn` holding the lock file beside the credential file. The wait for
   * another process's lock ends early when `signal` aborts (a bounded send).
   */
  async withLock<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    const lock = `${this.path}.lock`;
    fs.mkdirSync(path.dirname(this.path), { recursive: true, mode: 0o700 });
    const started = this.now();
    // Counted as well as clocked, so a clock that doesn't move still gives up.
    let waited = 0;
    for (;;) {
      // Checked before every attempt, so a send that ran out of time never
      // takes the lock (and refreshes) after it was given up on.
      if (signal?.aborted) {
        throw new IvWorkAuthError(
          'unavailable',
          'Stopped waiting for another process refreshing the IV Work sign-in'
        );
      }
      try {
        const fd = fs.openSync(lock, 'wx', 0o600);
        fs.writeSync(fd, `${process.pid}\n`);
        fs.closeSync(fd);
        break;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
        let mtime: number;
        try {
          mtime = fs.statSync(lock).mtimeMs;
        } catch {
          continue; // released between the open and the stat
        }
        if (this.now() - mtime > this.staleLockMs) {
          fs.rmSync(lock, { force: true });
          continue;
        }
        if (Math.max(this.now() - started, waited) >= this.lockWaitMs) {
          throw new IvWorkAuthError(
            'locked',
            `Another harness process is refreshing the IV Work sign-in (${lock}); try again`
          );
        }
        await this.sleep(100);
        waited += 100;
      }
    }
    try {
      return await fn();
    } finally {
      fs.rmSync(lock, { force: true });
    }
  }
}

// ---- The credential a sink uses ----

export interface IvWorkAuthOptions {
  client: IvWorkClient;
  store: IvWorkCredentialStore;
  url: string;
  workspace: string;
  /** The integration key, when one is set (it wins over a device login). */
  key: string | null;
  now?: () => number;
}

/** Tokens from the token route, as stored. */
export function storedFromTokens(
  url: string,
  workspace: string,
  tokens: IvWorkTokens,
  now: number,
  email?: string
): StoredDeviceLogin {
  return {
    url,
    workspace,
    accessToken: tokens.access_token,
    accessExpiresAt: now + tokens.expires_in * 1000,
    refreshToken: tokens.refresh_token,
    ...(email !== undefined ? { email } : {}),
    savedAt: now,
  };
}

export class IvWorkAuth {
  private readonly client: IvWorkClient;
  private readonly store: IvWorkCredentialStore;
  private readonly url: string;
  private readonly workspace: string;
  private readonly key: string | null;
  private readonly now: () => number;

  constructor(options: IvWorkAuthOptions) {
    this.client = options.client;
    this.store = options.store;
    this.url = options.url;
    this.workspace = options.workspace;
    this.key = options.key;
    this.now = options.now ?? Date.now;
  }

  /** Which credential this is: an integration key, a device login, or none yet. */
  get kind(): 'key' | 'device' | 'none' {
    if (this.key) return 'key';
    return this.store.read(this.url, this.workspace) ? 'device' : 'none';
  }

  /** A bearer token to send now, refreshing a device login when it is (nearly) out. */
  async accessToken(options: { signal?: AbortSignal } = {}): Promise<string> {
    if (this.key) return this.key;
    const login = this.store.read(this.url, this.workspace);
    if (!login) throw new IvWorkAuthError('not_signed_in', IVWORK_NOT_SIGNED_IN);
    if (login.accessExpiresAt - this.now() > EXPIRY_SKEW_MS) return login.accessToken;
    return (await this.refresh(login.refreshToken, false, options.signal)).accessToken;
  }

  /**
   * Refresh under the lock. `presented` is the refresh token this process last
   * saw: once holding the lock, a different stored token means another process
   * already rotated it, so that one is used instead of spending a stale token.
   */
  private refresh(
    presented: string,
    force: boolean,
    signal?: AbortSignal
  ): Promise<StoredDeviceLogin> {
    return this.store.withLock(async () => {
      const login = this.store.read(this.url, this.workspace);
      if (!login) throw new IvWorkAuthError('not_signed_in', IVWORK_NOT_SIGNED_IN);
      if (login.refreshToken !== presented) return login;
      if (!force && login.accessExpiresAt - this.now() > EXPIRY_SKEW_MS) return login;
      let outcome;
      try {
        outcome = await this.client.refresh(login.refreshToken, signal ? { signal } : {});
      } catch (err) {
        // IV Work accepted the refresh (200) but its answer can't be used: the
        // stored token is spent, and presenting it again would end the grant.
        if (err instanceof IvWorkHttpError && err.status === 200) this.endSpentLogin();
        const why = err instanceof Error ? err.message : String(err);
        throw new IvWorkAuthError('unavailable', `Couldn't refresh the IV Work sign-in: ${why}`);
      }
      if (outcome.ok) {
        const next = storedFromTokens(
          this.url,
          this.workspace,
          outcome.tokens,
          this.now(),
          login.email
        );
        try {
          this.store.write(next);
        } catch {
          // The rotated token couldn't be saved. The stored one is spent, so it
          // must not be left for a later run to present.
          this.endSpentLogin();
        }
        return next;
      }
      if (outcome.error === 'invalid_grant') {
        this.store.remove(this.url, this.workspace);
        throw new IvWorkAuthError('signed_out', SIGNED_OUT);
      }
      throw new IvWorkAuthError(
        'unavailable',
        `IV Work refused to refresh the sign-in (${outcome.error}); try again, or run \`harness login ivwork\``
      );
    }, signal);
  }

  /**
   * The stored refresh token was spent (IV Work rotated it) but the new one
   * isn't on disk. IV Work revokes the whole grant when an old refresh token is
   * presented more than 60 s after rotation, so the entry is deleted rather than
   * kept as a fallback, and the person is told to sign in again.
   */
  private endSpentLogin(): never {
    let removed = true;
    try {
      this.store.remove(this.url, this.workspace);
    } catch {
      removed = false;
    }
    const next = removed
      ? 'Run `harness login ivwork` again.'
      : `Delete ${this.store.path}, then run \`harness login ivwork\` again.`;
    throw new IvWorkAuthError(
      'signed_out',
      `Your IV Work sign-in couldn't be saved after a refresh, so it has ended. ${next}`
    );
  }

  /**
   * Run `fn` with a token. A device login refused as unauthenticated (revoked
   * server-side while the access token still looked live) is refreshed once and
   * `fn` retried; a refused integration key is not retried.
   */
  async withToken<T>(
    fn: (token: string) => Promise<T>,
    options: { signal?: AbortSignal } = {}
  ): Promise<T> {
    const token = await this.accessToken(options);
    try {
      return await fn(token);
    } catch (err) {
      if (this.key || !(err instanceof IvWorkHttpError) || err.code !== 'unauthenticated') {
        throw err;
      }
      const login = this.store.read(this.url, this.workspace);
      if (!login) throw new IvWorkAuthError('not_signed_in', IVWORK_NOT_SIGNED_IN);
      const next = await this.refresh(login.refreshToken, true, options.signal);
      return fn(next.accessToken);
    }
  }
}
