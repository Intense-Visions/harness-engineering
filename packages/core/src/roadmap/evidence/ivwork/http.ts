/**
 * The `ivwork` sink's HTTP client: the public IV Work evidence API (v1), and
 * nothing else. It holds no credential: each call takes the bearer token it
 * should send, so credentials stay in one place (credentials.ts).
 *
 * Hard rules: a token never appears in an error message or a log line; every
 * server sentence printed is stripped of control characters; a report's
 * `Idempotency-Key` is minted once and reused only for that report's retries.
 */
import { createUlidFactory } from '../../../waypoint/ulid';
import {
  IVWORK_ACCESS_TOKEN_RE,
  IVWORK_API_ERROR_CODES,
  IVWORK_DEVICE_GRANT_TYPE,
  IVWORK_KEY_EXPIRES_HEADER,
  IVWORK_OAUTH_ERROR_CODES,
  IVWORK_REFRESH_GRANT_TYPE,
  IVWORK_REFRESH_TOKEN_RE,
  OBSERVATION_RESULTS,
} from '../types';
import type {
  EvidenceAnswer,
  EvidenceReport,
  IvWorkApiErrorCode,
  IvWorkDeviceCode,
  IvWorkFeatureRef,
  IvWorkOAuthErrorCode,
  IvWorkTokens,
  IvWorkWhoami,
} from '../types';
import { ivworkFeaturePath } from './ref';

/** One failed call: the API's code, its sentence, and the server's error ref. */
export class IvWorkHttpError extends Error {
  readonly status: number | null;
  readonly code: IvWorkApiErrorCode;
  readonly ref: string | undefined;
  readonly retryAfterSeconds: number | undefined;
  constructor(
    message: string,
    init: {
      status: number | null;
      code: IvWorkApiErrorCode;
      ref?: string | undefined;
      retryAfterSeconds?: number | undefined;
    }
  ) {
    super(message);
    this.name = 'IvWorkHttpError';
    this.status = init.status;
    this.code = init.code;
    this.ref = init.ref;
    this.retryAfterSeconds = init.retryAfterSeconds;
  }
}

/** The token route's answer: tokens, or an RFC 8628 / 6749 error code. */
export type TokenOutcome =
  | { ok: true; tokens: IvWorkTokens }
  | { ok: false; error: IvWorkOAuthErrorCode };

export interface IvWorkClientOptions {
  /** API base, no trailing slash. */
  url: string;
  fetchFn?: typeof fetch;
  /** `harness-engineering/<version>`; also sent as the device login's client name. */
  userAgent?: string;
  /** Waits between 429 retries; given the report's signal, it should end early on abort. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  ulid?: () => string;
  /** Where a once-only notice goes (the expiring-key warning). */
  warn?: (message: string) => void;
}

const RETRY_LIMIT = 2;
const RETRY_BUDGET_MS = 60_000;
const CREDENTIAL_IN_TEXT = /iv(?:wa|wr|wk)_[0-9A-Za-z_-]+/g;

/** A server sentence made safe to print: no control characters, no credential, bounded. */
export function safeText(s: string): string {
  return (
    s
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(CREDENTIAL_IN_TEXT, '[credential]')
      .trim()
      .slice(0, 300)
  );
}

function statusCode(status: number): IvWorkApiErrorCode {
  switch (status) {
    case 400:
      return 'invalid';
    case 401:
      return 'unauthenticated';
    case 403:
      return 'forbidden';
    case 404:
      return 'not_found';
    case 409:
      return 'idempotency_mismatch';
    case 413:
      return 'too_large';
    case 415:
      return 'unsupported_media_type';
    case 428:
      return 'precondition_required';
    case 429:
      return 'rate_limited';
    default:
      return 'unavailable';
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isApiErrorCode(v: unknown): v is IvWorkApiErrorCode {
  return typeof v === 'string' && (IVWORK_API_ERROR_CODES as readonly string[]).includes(v);
}

/**
 * The evidence answer is untrusted JSON: every field a caller reads (the
 * report id, each row's index, result and message, the removed count) is
 * checked here, so a malformed row is reported as an unexpected answer instead
 * of failing later as a TypeError in whoever reads it.
 */
function isEvidenceAnswer(v: unknown): v is EvidenceAnswer {
  return (
    isRecord(v) &&
    typeof v.reportId === 'string' &&
    typeof v.removedBySnapshot === 'number' &&
    Array.isArray(v.results) &&
    v.results.every(
      (r: unknown) =>
        isRecord(r) &&
        typeof r.index === 'number' &&
        (OBSERVATION_RESULTS as readonly unknown[]).includes(r.result) &&
        (r.message === undefined || typeof r.message === 'string')
    )
  );
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function retryAfterOf(res: Response, body: unknown): number | undefined {
  const header = res.headers.get('retry-after');
  if (header !== null && /^\d{1,6}$/.test(header.trim())) return Number(header.trim());
  const inner = isRecord(body) && isRecord(body.error) ? body.error.retryAfterSeconds : undefined;
  return typeof inner === 'number' && Number.isFinite(inner) && inner >= 0 ? inner : undefined;
}

/** A wait that ends early, and holds no timer, once `signal` aborts. */
function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const done = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}

function defaultWarn(message: string): void {
  process.stderr.write(`${message}\n`);
}

type ResolvedClientOptions = Required<IvWorkClientOptions>;

function resolveClientOptions(options: IvWorkClientOptions): ResolvedClientOptions {
  const given = Object.fromEntries(
    Object.entries(options).filter(([, value]) => value !== undefined)
  ) as Partial<IvWorkClientOptions>;
  return {
    fetchFn: globalThis.fetch,
    userAgent: 'harness-engineering',
    sleep: defaultSleep,
    ulid: createUlidFactory(),
    warn: defaultWarn,
    ...given,
    url: options.url.replace(/\/+$/, ''),
  };
}

export class IvWorkClient {
  private readonly base: string;
  private readonly fetchFn: typeof fetch;
  private readonly userAgent: string;
  private readonly sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
  private readonly ulid: () => string;
  private readonly warn: (message: string) => void;
  private warnedExpiry = false;
  private readonly etags = new Map<string, { etag: string; value: unknown }>();

  constructor(options: IvWorkClientOptions) {
    const o = resolveClientOptions(options);
    this.base = o.url;
    this.fetchFn = o.fetchFn;
    this.userAgent = o.userAgent;
    this.sleep = o.sleep;
    this.ulid = o.ulid;
    this.warn = o.warn;
  }

  /** The API base this client talks to. */
  get url(): string {
    return this.base;
  }

  private async call(
    method: 'GET' | 'POST',
    path: string,
    init: { headers?: Record<string, string>; body?: string; signal?: AbortSignal | undefined } = {}
  ): Promise<{ res: Response; body: unknown }> {
    let res: Response;
    try {
      res = await this.fetchFn(`${this.base}${path}`, {
        method,
        headers: { Accept: 'application/json', 'User-Agent': this.userAgent, ...init.headers },
        ...(init.body !== undefined ? { body: init.body } : {}),
        ...(init.signal !== undefined ? { signal: init.signal } : {}),
        redirect: 'error',
      });
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      throw new IvWorkHttpError(`IV Work couldn't be reached (${safeText(why)}).`, {
        status: null,
        code: 'unavailable',
      });
    }
    this.noteExpiry(res);
    const text = res.status === 304 ? '' : await res.text().catch(() => '');
    return { res, body: text === '' ? undefined : parseJson(text) };
  }

  private noteExpiry(res: Response): void {
    const raw = res.headers.get(IVWORK_KEY_EXPIRES_HEADER);
    if (raw === null || this.warnedExpiry) return;
    this.warnedExpiry = true;
    const day = /^\d{4}-\d{2}-\d{2}/.exec(raw.trim())?.[0];
    this.warn(
      `IV Work: the integration key in IVWORK_KEY expires ${day ? `on ${day}` : 'soon'}. ` +
        'Make a new key in IV Work and update IVWORK_KEY before then.'
    );
  }

  private fail(res: Response, body: unknown): never {
    const err = isRecord(body) && isRecord(body.error) ? body.error : undefined;
    const code = isApiErrorCode(err?.code) ? err.code : statusCode(res.status);
    const sentence =
      typeof err?.message === 'string' && err.message.trim() !== ''
        ? safeText(err.message)
        : `IV Work answered HTTP ${res.status}.`;
    const ref = typeof err?.ref === 'string' ? safeText(err.ref).slice(0, 64) : undefined;
    throw new IvWorkHttpError(`${sentence}${ref ? ` (ref ${ref})` : ''}`, {
      status: res.status,
      code,
      ref,
      retryAfterSeconds: retryAfterOf(res, body),
    });
  }

  private form(fields: Record<string, string>): {
    headers: Record<string, string>;
    body: string;
  } {
    return {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields).toString(),
    };
  }

  /** `POST /v1/device/code`: start a device login. */
  async deviceCode(): Promise<IvWorkDeviceCode> {
    const { res, body } = await this.call(
      'POST',
      '/v1/device/code',
      this.form({ client_name: this.userAgent })
    );
    if (res.status !== 200) this.fail(res, body);
    const b = isRecord(body) ? body : {};
    if (
      typeof b.device_code !== 'string' ||
      typeof b.user_code !== 'string' ||
      typeof b.verification_uri !== 'string' ||
      typeof b.expires_in !== 'number' ||
      typeof b.interval !== 'number'
    ) {
      throw new IvWorkHttpError('IV Work answered a device login in an unexpected shape.', {
        status: res.status,
        code: 'unavailable',
      });
    }
    return {
      device_code: b.device_code,
      user_code: safeText(b.user_code),
      verification_uri: safeText(b.verification_uri),
      expires_in: b.expires_in,
      interval: b.interval,
    };
  }

  private async token(fields: Record<string, string>, signal?: AbortSignal): Promise<TokenOutcome> {
    const { res, body } = await this.call('POST', '/v1/device/token', {
      ...this.form(fields),
      signal,
    });
    if (res.status === 400 && isRecord(body) && typeof body.error === 'string') {
      const code = body.error;
      if ((IVWORK_OAUTH_ERROR_CODES as readonly string[]).includes(code)) {
        return { ok: false, error: code as IvWorkOAuthErrorCode };
      }
    }
    if (res.status !== 200) this.fail(res, body);
    const b = isRecord(body) ? body : {};
    if (
      typeof b.access_token !== 'string' ||
      !IVWORK_ACCESS_TOKEN_RE.test(b.access_token) ||
      typeof b.refresh_token !== 'string' ||
      !IVWORK_REFRESH_TOKEN_RE.test(b.refresh_token) ||
      typeof b.expires_in !== 'number'
    ) {
      throw new IvWorkHttpError('IV Work answered tokens in an unexpected shape.', {
        status: res.status,
        code: 'unavailable',
      });
    }
    return {
      ok: true,
      tokens: {
        access_token: b.access_token,
        refresh_token: b.refresh_token,
        token_type: 'Bearer',
        expires_in: b.expires_in,
      },
    };
  }

  /** `POST /v1/device/token`: exchange an approved device code. */
  exchangeDeviceCode(deviceCode: string): Promise<TokenOutcome> {
    return this.token({ grant_type: IVWORK_DEVICE_GRANT_TYPE, device_code: deviceCode });
  }

  /** `POST /v1/device/token`: refresh, rotating the refresh token. */
  refresh(refreshToken: string, options: { signal?: AbortSignal } = {}): Promise<TokenOutcome> {
    return this.token(
      { grant_type: IVWORK_REFRESH_GRANT_TYPE, refresh_token: refreshToken },
      options.signal
    );
  }

  /** `POST /v1/device/revoke`: log out (also fine for a token IV Work no longer knows). */
  async revoke(refreshToken: string): Promise<void> {
    const { res, body } = await this.call(
      'POST',
      '/v1/device/revoke',
      this.form({ token: refreshToken, token_type_hint: 'refresh_token' })
    );
    if (res.status !== 200) this.fail(res, body);
  }

  private async conditionalGet<T>(token: string, path: string, signal?: AbortSignal): Promise<T> {
    const cacheKey = `${token.slice(0, 31)}\u0000${path}`;
    const cached = this.etags.get(cacheKey);
    const { res, body } = await this.call('GET', path, {
      signal,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(cached ? { 'If-None-Match': cached.etag } : {}),
      },
    });
    if (res.status === 304 && cached) return cached.value as T;
    if (res.status !== 200) this.fail(res, body);
    const etag = res.headers.get('etag');
    if (etag !== null) this.etags.set(cacheKey, { etag, value: body });
    return body as T;
  }

  /** `GET /v1/whoami`: which workspace and credential this token is. */
  whoami(token: string, options: { signal?: AbortSignal } = {}): Promise<IvWorkWhoami> {
    return this.conditionalGet<IvWorkWhoami>(token, '/v1/whoami', options.signal);
  }

  /** `GET /v1/features/{ref}`: the link check (`F-12` or an issue key). */
  async feature(
    token: string,
    ref: string,
    options: { signal?: AbortSignal } = {}
  ): Promise<IvWorkFeatureRef> {
    const path = ivworkFeaturePath(ref);
    return this.conditionalGet<IvWorkFeatureRef>(token, path, options.signal);
  }

  /**
   * `POST /v1/evidence`. One `Idempotency-Key` per report, reused only for its
   * own retries; a 429 is retried at most twice, honouring `Retry-After`, within
   * 60 seconds in all.
   */
  async postEvidence(
    token: string,
    report: EvidenceReport,
    options: { signal?: AbortSignal } = {}
  ): Promise<EvidenceAnswer> {
    const idempotencyKey = this.ulid();
    const body = JSON.stringify(report);
    let waited = 0;
    for (let attempt = 0; ; attempt++) {
      const { res, body: answer } = await this.call('POST', '/v1/evidence', {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body,
        signal: options.signal,
      });
      if (res.status === 200 && isEvidenceAnswer(answer)) return answer;
      if (res.status === 429 && attempt < RETRY_LIMIT) {
        const waitMs = (retryAfterOf(res, answer) ?? 1) * 1000;
        if (waited + waitMs <= RETRY_BUDGET_MS) {
          waited += waitMs;
          await this.sleep(waitMs, options.signal);
          continue;
        }
      }
      if (res.status === 200) {
        throw new IvWorkHttpError('IV Work answered a report in an unexpected shape.', {
          status: 200,
          code: 'unavailable',
        });
      }
      this.fail(res, answer);
    }
  }
}
