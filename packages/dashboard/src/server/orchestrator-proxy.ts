/**
 * Reverse proxy for orchestrator API routes and WebSocket connections.
 *
 * In dev mode, Vite's built-in proxy handles forwarding. In production the
 * Hono server has no proxy — this module fills that gap so `harness dashboard run`
 * can relay traffic to a running orchestrator.
 *
 * Activated when ORCHESTRATOR_URL or ORCHESTRATOR_PORT is set.
 */
import http from 'node:http';
import type { Context, Next } from 'hono';
import { isBadPort } from '@harness-engineering/core';
import { ORCHESTRATOR_PORT } from '../shared/constants';

/**
 * AUTHORIZATION SEAM (not yet implemented).
 *
 * The dashboard exposes a presentation-only `role` preference (`dev` | `pm-ba`
 * | `client`) that selects which navigation lane the client renders. It is NOT
 * a security boundary: a viewer in a restricted lane can still hand-type any
 * `/s/:page` route or call any API prefix below directly.
 *
 * Real per-role enforcement — rejecting requests to surfaces a role is not
 * permitted to reach — belongs here, at the proxy, keyed off an authenticated
 * session rather than a client-supplied preference. That work depends on
 * multi-user hosting and server-side sessions and is intentionally deferred;
 * this comment marks where the check would attach once those land.
 */

/**
 * Route prefixes that belong to the orchestrator.
 * Order matches vite.config.ts — more-specific prefixes first.
 */
const ORCHESTRATOR_PREFIXES = [
  '/ws',
  '/api/v1',
  '/api/state',
  '/api/interactions',
  '/api/chat',
  '/api/plans',
  '/api/analyze',
  '/api/roadmap',
  '/api/dispatch',
  '/api/sessions',
  '/api/streams',
  '/api/analyses',
  '/api/maintenance',
];

/** Resolve the orchestrator base URL from environment, or null if unconfigured. */
export function getOrchestratorTarget(): URL | null {
  const target = resolveOrchestratorUrl();
  if (target) warnIfBadProxyPort(target);
  return target;
}

function resolveOrchestratorUrl(): URL | null {
  const explicit = process.env['ORCHESTRATOR_URL'];
  if (explicit) {
    try {
      return new URL(explicit);
    } catch {
      console.error(`Invalid ORCHESTRATOR_URL: ${explicit}`);
      return null;
    }
  }
  const port = process.env['ORCHESTRATOR_PORT'];
  if (port) return new URL(`http://127.0.0.1:${port}`);
  return null;
}

let warnedBadProxyPort = false;
function warnIfBadProxyPort(target: URL): void {
  if (warnedBadProxyPort) return;
  const port = Number(target.port) || ORCHESTRATOR_PORT;
  if (isBadPort(port)) {
    warnedBadProxyPort = true;
    console.error(
      `Orchestrator target ${target.origin} uses port ${port}, which is on the ` +
        `WHATWG fetch bad-ports list. Every proxy request will fail with 502 ` +
        `'fetch failed (cause: bad port)'. Restart the orchestrator on a different ` +
        `port. See https://fetch.spec.whatwg.org/#port-blocking.`
    );
  }
}

/**
 * Everything the proxy holds open on a client's behalf: an upgraded `/ws`
 * socket pair, or a proxied HTTP request (until its response has gone out).
 * Each entry is a function that winds that connection down. `server.close()`
 * waits for every one of them, and a `/ws` pipe or a streaming response
 * (`/api/chat`, `/api/analyze`, `/api/v1/events`) never ends on its own, so
 * shutdown winds them down through {@link closeProxyConnections}.
 */
const openConnections = new Set<() => void>();

function trackConnection(close: () => void): () => void {
  openConnections.add(close);
  return () => {
    openConnections.delete(close);
  };
}

/** How many proxied connections are open. Exported for tests. */
export function openProxyConnectionCount(): number {
  return openConnections.size;
}

/**
 * Wind down every connection the proxy holds open: destroy both sockets of each
 * upgraded `/ws` pipe (and an upgrade still in its handshake); abort each
 * proxied response already streaming; and let a proxied request still waiting
 * for its response headers finish, marking its response to close its socket
 * once sent (the orchestrator may already have acted on it, so it is never
 * reported as failed). Safe to call when the
 * orchestrator has already gone or a connection has already closed: each close
 * is attempted on its own and a throw is ignored. Returns how many it wound down.
 */
export function closeProxyConnections(): number {
  const closers = [...openConnections];
  openConnections.clear();
  for (const close of closers) {
    try {
      close();
    } catch {
      // already closed, or the upstream is gone: nothing left to end
    }
  }
  return closers.length;
}

function isOrchestratorRoute(pathname: string): boolean {
  return ORCHESTRATOR_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
  );
}

/**
 * Extract the most informative message from a thrown error, including
 * `cause.message` / `cause.code` when present.
 *
 * Node's undici-based `fetch()` wraps the real failure in
 * `TypeError: fetch failed` and stashes the actionable reason on `err.cause`
 * (`'bad port'`, `ECONNREFUSED`, `ENOTFOUND`, ...). The default `err.message`
 * is uniformly `'fetch failed'`, which makes proxy 502s opaque. Surfacing the
 * cause turns multi-hour goose chases (see #287) into one-line diagnoses.
 *
 * Exported for testing.
 */
export function formatProxyErrorMessage(err: unknown): string {
  const baseMsg = err instanceof Error ? err.message : String(err);
  const cause = err instanceof Error ? (err as { cause?: unknown }).cause : undefined;
  if (!cause) return baseMsg;

  const causeMsg = cause instanceof Error ? cause.message : undefined;
  const causeCode =
    typeof cause === 'object' && cause !== null && 'code' in cause
      ? String((cause as { code: unknown }).code)
      : undefined;
  const detail = causeMsg ?? causeCode;
  return detail ? `${baseMsg} (cause: ${detail})` : baseMsg;
}

/**
 * Hono middleware that proxies orchestrator-bound HTTP requests.
 * Falls through to the next handler when:
 *   - no orchestrator target is configured, or
 *   - the request path is not an orchestrator route.
 */
export function orchestratorProxyMiddleware() {
  return async (c: Context, next: Next) => {
    const target = getOrchestratorTarget();
    if (!target) return next();

    const reqUrl = new URL(c.req.url);
    if (!isOrchestratorRoute(reqUrl.pathname)) return next();

    const proxyUrl = new URL(reqUrl.pathname + reqUrl.search, target);

    const headers = new Headers(c.req.raw.headers);
    // Rewrite Host to match the orchestrator
    headers.set('host', `${target.hostname}:${target.port}`);

    const outgoing = (c.env as { outgoing?: http.ServerResponse } | undefined)?.outgoing;
    const tracked = trackProxiedRequest(outgoing);
    try {
      const resp = await fetch(proxyUrl.toString(), {
        method: c.req.method,
        headers,
        body: ['GET', 'HEAD'].includes(c.req.method) ? undefined : c.req.raw.body,
        signal: tracked.signal,
        // @ts-expect-error — Node fetch supports duplex
        duplex: 'half',
      });
      tracked.headersArrived(isEventStream(resp.headers));
      // Forward the response, minus the upstream's hop-by-hop headers
      // (RFC 9110 7.6.1): this server decides its own connection handling.
      return new Response(endCleanlyOnAbort(resp.body, tracked.signal), {
        status: resp.status,
        statusText: resp.statusText,
        headers: withoutHopByHop(resp.headers),
      });
    } catch (err) {
      tracked.done();
      return c.json({ error: `Orchestrator proxy error: ${formatProxyErrorMessage(err)}` }, 502);
    }
  };
}

/**
 * The orchestrator's open-ended responses (chat, analysis, the v1 event bus) are
 * all `text/event-stream`; every other response it sends ends on its own. This
 * is the one kind shutdown must cut short.
 */
function isEventStream(headers: Headers): boolean {
  return (headers.get('content-type') ?? '').toLowerCase().startsWith('text/event-stream');
}

/** Upstream headers that describe the orchestrator's connection, not the client's. */
const HOP_BY_HOP_RESPONSE_HEADERS = [
  'connection',
  'keep-alive',
  'proxy-connection',
  'te',
  'trailer',
  'upgrade',
  // The body is re-framed for the client (Node chunks a response of unknown
  // length itself), so the upstream's framing does not apply to it.
  'transfer-encoding',
];

/** An HTTP field-name token (RFC 9110 5.1); Headers.delete throws on anything else. */
const FIELD_NAME = /^[!#$%&'*+\-.^_`|~0-9a-z]+$/;

/**
 * Copy the upstream's headers without its hop-by-hop ones (RFC 9110 7.6.1):
 * the fixed set, plus every header the upstream names in its `Connection`
 * value, which a proxy must not pass on either.
 */
function withoutHopByHop(upstream: Headers): Headers {
  const headers = new Headers(upstream);
  const named = (upstream.get('connection') ?? '')
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter((token) => FIELD_NAME.test(token));
  for (const name of [...HOP_BY_HOP_RESPONSE_HEADERS, ...named]) headers.delete(name);
  return headers;
}

/**
 * Register a proxied request with the shutdown registry. How shutdown winds it
 * down depends on what it is waiting for:
 * - Until its response headers arrive, the request may already have reached
 *   the orchestrator, which may have acted on it (a POST that dispatches work).
 *   Aborting it would report a failure that may be a success, so it is left to
 *   finish and its socket is closed once the response has gone out, so that it
 *   cannot hold server.close() open. The same holds for any response that is
 *   not an event stream: it ends on its own.
 *   Limit: this waits for the orchestrator, bounded only by shutdown's 5 s force
 *   exit (DASHBOARD_FORCE_EXIT_MS). An answer slower than that, or an open-ended
 *   response that is not `text/event-stream`, ends in the force exit: exit 1,
 *   and the client sees its connection reset. Before, shutdown aborted such a
 *   request at once and answered 502, which may have misreported a committed
 *   write.
 * - An event stream (/api/chat, /api/analyze, /api/v1/events) may stream
 *   indefinitely, so it is aborted and ends cleanly (endCleanlyOnAbort). One
 *   whose headers arrive after shutdown began is aborted at once.
 * `outgoing` is the Node response (@hono/node-server's c.env.outgoing); without
 * it (app.request() in tests) nothing streams to a socket, so nothing is
 * tracked past the headers.
 */
function trackProxiedRequest(outgoing: http.ServerResponse | undefined): {
  signal: AbortSignal;
  headersArrived(eventStream: boolean): void;
  done(): void;
} {
  const controller = new AbortController();
  const abort = (): void => controller.abort();
  let shuttingDown = false;
  const finishThenClose = (): void => {
    shuttingDown = true;
    if (outgoing) closeSocketOnceSent(outgoing);
  };
  let untrack = trackConnection(finishThenClose);
  const stillSending = (res: http.ServerResponse | undefined): res is http.ServerResponse =>
    !!res && !res.writableFinished && !res.destroyed;
  return {
    signal: controller.signal,
    headersArrived(eventStream) {
      untrack();
      if (eventStream && shuttingDown) {
        abort();
      } else if (stillSending(outgoing)) {
        untrack = trackConnection(eventStream ? abort : finishThenClose);
        outgoing.once('close', untrack);
      }
    },
    done: () => untrack(),
  };
}

/**
 * Close a response's socket once the response has gone out. Before its headers
 * are sent this is `Connection: close`, which Node honours itself; after, the
 * socket is closed once the response has finished.
 */
function closeSocketOnceSent(outgoing: http.ServerResponse): void {
  if (!outgoing.headersSent) {
    outgoing.shouldKeepAlive = false;
    return;
  }
  // Capture the socket now: Node detaches it from the response on 'finish'.
  // Then end our side and destroy it once that has flushed: a keep-alive client
  // may never close its side, and a half-open socket still holds server.close()
  // open.
  const socket = outgoing.socket;
  if (!socket) return;
  const end = (): void => {
    socket.once('finish', () => socket.destroy());
    socket.end();
  };
  if (outgoing.writableFinished) end();
  else outgoing.once('finish', end);
}

/**
 * Pass an upstream body through, but when the proxy itself aborted the request
 * (shutdown, through {@link closeProxyConnections}) end the stream cleanly
 * instead of erroring it. Erroring it made @hono/node-server log an AbortError
 * stack and write "Error: This operation was aborted" into the client's body.
 * A failure the proxy did not cause (the orchestrator dies mid-stream) is still
 * passed on as an error.
 */
function endCleanlyOnAbort(
  body: ReadableStream<Uint8Array> | null,
  signal: AbortSignal
): ReadableStream<Uint8Array> | null {
  if (!body) return body;
  const reader = body.getReader();
  return new ReadableStream<Uint8Array>({
    async pull(stream) {
      try {
        const { done, value } = await reader.read();
        if (done) stream.close();
        else stream.enqueue(value);
      } catch (err) {
        if (signal.aborted) stream.close();
        else stream.error(err);
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
}

function handleWsUpgrade(
  target: URL,
  req: http.IncomingMessage,
  socket: import('node:stream').Duplex
): void {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  if (url.pathname !== '/ws') {
    // Not our route — let it fall through (Hono doesn't use upgrades, so just destroy)
    socket.destroy();
    return;
  }

  // Track the client socket from the start, so an upgrade still in its
  // handshake is ended too; the upstream socket joins once it exists.
  let proxySocket: import('node:stream').Duplex | undefined;
  const untrack = trackConnection(() => {
    socket.destroy();
    proxyReq.destroy();
    proxySocket?.destroy();
  });
  socket.once('close', untrack);

  const proxyReq = http.request({
    hostname: target.hostname,
    port: Number(target.port) || ORCHESTRATOR_PORT,
    path: '/ws',
    method: 'GET',
    headers: {
      ...req.headers,
      host: `${target.hostname}:${target.port}`,
    },
  });

  proxyReq.on('upgrade', (_proxyRes, upstream, proxyHead) => {
    proxySocket = upstream;
    // Forward the 101 response headers back to the client
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        Object.entries(_proxyRes.headers)
          .filter(([, v]) => v != null)
          .map(([k, v]) => `${k}: ${String(v)}`)
          .join('\r\n') +
        '\r\n\r\n'
    );
    if (proxyHead.length) socket.write(proxyHead);

    // Bidirectional pipe
    upstream.pipe(socket);
    socket.pipe(upstream);

    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });

  // The orchestrator refused the upgrade (any reply but 101, e.g. 403): pass
  // its status line on and end the client socket, rather than leave the client
  // waiting on a socket that never answers. The entry leaves the registry when
  // that socket closes, like any other; until then shutdown can still end it.
  proxyReq.on('response', (res) => {
    res.resume();
    const status = `${res.statusCode ?? 502} ${res.statusMessage ?? ''}`.trimEnd();
    socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  });

  proxyReq.on('error', (err) => {
    console.error(`WebSocket proxy error: ${err.message}`);
    socket.destroy();
  });

  proxyReq.end();
}

/**
 * Attach a WebSocket upgrade handler to the given HTTP server.
 * Proxies `/ws` connections to the orchestrator using raw TCP piping.
 */
export function attachWsProxy(server: http.Server): void {
  const target = getOrchestratorTarget();
  if (!target) return;

  server.on('upgrade', (req, socket, _head) => {
    handleWsUpgrade(target, req, socket);
  });

  console.log(`WebSocket proxy enabled → ${target.origin}/ws`);
}
