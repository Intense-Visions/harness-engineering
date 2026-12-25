/**
 * An in-memory stand-in for the IV Work evidence API, for tests only. Every
 * call is recorded; answers are scripted per route. No network.
 */

export const FAKE_URL = 'https://work.example.test';
const TAIL = 'testonly000000000000000000'; // 26 characters, obviously not a real id
export const TEST_ACCESS = `ivwa_${TAIL}_${'A'.repeat(43)}`;
export const TEST_ACCESS_2 = `ivwa_${TAIL}_${'B'.repeat(43)}`;
export const TEST_REFRESH = `ivwr_${TAIL}_${'C'.repeat(43)}`;
export const TEST_REFRESH_2 = `ivwr_${TAIL}_${'D'.repeat(43)}`;
export const TEST_KEY = `ivwk_${TAIL}_${'E'.repeat(43)}`;

export interface RecordedCall {
  method: string;
  path: string;
  headers: Record<string, string>;
  body: string | null;
  /** The fetch `redirect` mode the client asked for. */
  redirect: RequestRedirect | undefined;
}

export interface FakeAnswer {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

type Handler = (call: RecordedCall) => FakeAnswer | Promise<FakeAnswer>;

export class FakeIvWork {
  readonly calls: RecordedCall[] = [];
  private readonly handlers = new Map<string, Handler[]>();
  /** When set, every call fails at the network level. */
  down = false;

  /** Queue answers for `METHOD /path`; the last one repeats. */
  on(route: string, ...handlers: (Handler | FakeAnswer)[]): this {
    const list = handlers.map((h) => (typeof h === 'function' ? h : () => h));
    this.handlers.set(route, list);
    return this;
  }

  callsTo(route: string): RecordedCall[] {
    return this.calls.filter((c) => `${c.method} ${c.path}` === route);
  }

  readonly fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    );
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });
    const call: RecordedCall = {
      method: init?.method ?? 'GET',
      path: url.pathname + url.search,
      headers,
      body: typeof init?.body === 'string' ? init.body : init?.body ? String(init.body) : null,
      redirect: init?.redirect,
    };
    this.calls.push(call);
    if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    if (this.down) throw new TypeError('fetch failed');
    const route = `${call.method} ${url.pathname}`;
    const list = this.handlers.get(route);
    if (!list || list.length === 0) return new Response('{}', { status: 599 });
    const handler = list.length > 1 ? list.shift()! : list[0]!;
    const answer = await handler(call);
    const body =
      answer.body === undefined
        ? null
        : typeof answer.body === 'string'
          ? answer.body
          : JSON.stringify(answer.body);
    return new Response(answer.status === 304 ? null : body, {
      status: answer.status,
      headers: { 'content-type': 'application/json', ...(answer.headers ?? {}) },
    });
  };
}

export const WHOAMI_KEY = {
  workspace: { key: 'acme', name: 'Acme' },
  actor: { kind: 'key', id: 'ikey_testonly', name: 'CI' },
  credential: { kind: 'key', expiresAt: '2027-03-01T00:00:00.000Z', scope: { features: ['F-12'] } },
};

export const WHOAMI_PERSON = {
  workspace: { key: 'acme', name: 'Acme' },
  actor: { kind: 'person', email: 'dev@example.test' },
  credential: { kind: 'device', expiresAt: '2027-03-01T00:00:00.000Z', scope: 'workspace' },
};

export const FEATURE_12 = {
  ref: 'F-12',
  key: 'IV-123',
  title: 'Shared billing export',
  team: 'IV',
  state: { name: 'In Progress', category: 'started' },
  url: 'https://example.test/f/12',
  canReport: true,
  version: 3,
};

export function apiError(
  status: number,
  code: string,
  message: string,
  extra: Record<string, unknown> = {}
): FakeAnswer {
  return { status, body: { error: { code, message, ...extra } } };
}
