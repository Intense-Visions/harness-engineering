import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import http from 'node:http';
import net from 'node:net';
import type { Duplex } from 'node:stream';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { createDashboardShutdown } from '../../src/server/shutdown';
import {
  attachWsProxy,
  closeProxyConnections,
  openProxyConnectionCount,
  orchestratorProxyMiddleware,
} from '../../src/server/orchestrator-proxy';

// Quality round 5 on #2827: with the orchestrator up, every dashboard page holds
// a /ws socket through the proxy. server.close() waits for upgraded sockets and
// nothing ended them, so Ctrl+C with a tab open still hung 5 s and exited 1.
// These drive the real proxy on a real server against a fake orchestrator, and
// call the shutdown function directly (no signals), so they run on every OS.

const FORCE_EXIT_MS = 3_000;
const DISPATCH_DELAY_MS = 400;

function listen(server: http.Server): Promise<number> {
  return new Promise((resolve) => {
    const done = (): void => resolve((server.address() as { port: number }).port);
    if (server.listening) done();
    else server.once('listening', done);
  });
}

type UpgradeMode = 'accept' | 'hold' | 'refuse';

type UpstreamStats = {
  dispatchesReceived: number;
  dispatchesAnswered: number;
  slowStarted: number;
  lateStarted: number;
};
type Route = (req: http.IncomingMessage, res: http.ServerResponse, stats: UpstreamStats) => void;

function streamForever(res: http.ServerResponse, first: string): void {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  res.write(first); // and never end
}

/** The fake orchestrator's routes, keyed by "METHOD path". */
const UPSTREAM_ROUTES: Record<string, Route> = {
  // A slow write: the orchestrator acts on it, then answers.
  'POST /api/dispatch': (req, res, stats) => {
    stats.dispatchesReceived++;
    req.resume();
    setTimeout(() => {
      stats.dispatchesAnswered++;
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
    }, DISPATCH_DELAY_MS);
  },
  // A finite response whose body is still on its way when shutdown starts.
  'GET /api/state/slow': (_req, res, stats) => {
    stats.slowStarted++;
    res.writeHead(200, { 'content-type': 'application/json' });
    res.write('{"part":');
    setTimeout(() => res.end('"two"}'), DISPATCH_DELAY_MS);
  },
  // An event stream whose headers come only after a delay.
  'GET /api/chat/late': (_req, res, stats) => {
    stats.lateStarted++;
    setTimeout(() => streamForever(res, 'data: late\n\n'), DISPATCH_DELAY_MS);
  },
  'GET /api/state': (_req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
  },
  // Streams, then the orchestrator drops the connection mid-stream.
  'GET /api/chat/dies': (_req, res) => {
    streamForever(res, 'data: first\n\n');
    setTimeout(() => res.socket?.destroy(), 50);
  },
  'GET /api/chat': (_req, res) => streamForever(res, 'data: first\n\n'),
  // An event stream named in mixed case, with parameters.
  'GET /api/chat/mixed-case': (_req, res) => {
    res.writeHead(200, { 'content-type': 'Text/Event-Stream; charset=utf-8' });
    res.write('data: first\n\n'); // and never end
  },
  // A response that names a private header as hop-by-hop in Connection.
  'GET /api/state/hop': (_req, res) => {
    res.writeHead(200, {
      'content-type': 'application/json',
      // 'not a token' is no field name; it must be skipped, not fail the request.
      connection: 'X-Secret, not a token',
      'x-secret': 'leaked',
      'proxy-connection': 'keep-alive',
      // The orchestrator's own socket lifetime, which is not the dashboard's.
      'keep-alive': 'timeout=99',
      'x-kept': 'yes',
    });
    // Two writes, so the orchestrator frames the body as chunked and sends
    // its own Transfer-Encoding header.
    res.write('{"ok":');
    res.end('true}');
  },
};

/** Answer a /ws upgrade: accept it, hold it unanswered, or refuse it with 403. */
function answerUpgrade(mode: UpgradeMode, socket: Duplex, upgraded: Set<Duplex>): void {
  socket.on('error', () => undefined);
  // Like a real WebSocket server: read the socket, and end our side when the
  // peer ends its (an http.Server socket otherwise stays half-open).
  socket.resume();
  socket.on('end', () => socket.end());
  if (mode === 'hold') return; // hold the handshake open
  if (mode === 'refuse') {
    socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
    return;
  }
  upgraded.add(socket);
  socket.on('close', () => upgraded.delete(socket));
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n'
  );
}

/** A fake orchestrator serving {@link UPSTREAM_ROUTES} and answering /ws per `mode`. */
function startUpstream(mode: UpgradeMode) {
  const sockets = new Set<Duplex>();
  const upgraded = new Set<Duplex>();
  const stats: UpstreamStats = {
    dispatchesReceived: 0,
    dispatchesAnswered: 0,
    slowStarted: 0,
    lateStarted: 0,
  };
  const server = http.createServer((req, res) => {
    const route = UPSTREAM_ROUTES[`${req.method} ${req.url}`];
    if (route) route(req, res, stats);
    else res.writeHead(404).end();
  });
  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });
  server.on('upgrade', (_req, socket: Duplex) => answerUpgrade(mode, socket, upgraded));
  server.listen(0, '127.0.0.1');
  return { server, sockets, upgraded, stats };
}

async function startDashboard(): Promise<{ server: http.Server; port: number }> {
  const app = new Hono();
  app.use('*', orchestratorProxyMiddleware());
  app.get('*', (c) => c.text('dashboard'));
  const server = serve({
    fetch: app.fetch,
    port: 0,
    hostname: '127.0.0.1',
  }) as unknown as http.Server;
  attachWsProxy(server);
  return { server, port: await listen(server) };
}

/** Open /ws through the proxy; resolves once the 101 has come back (or, unanswered, once it is sent). */
function openWs(port: number, waitFor101: boolean): Promise<Duplex> {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: '/ws',
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
      },
    });
    req.on('upgrade', (_res, socket) => {
      socket.on('error', () => undefined);
      resolve(socket);
    });
    req.on('error', reject);
    if (!waitFor101) req.on('socket', (s) => resolve(s));
    req.end();
  });
}

function shutdownAndTime(server: http.Server) {
  const exit = vi.fn();
  const startedAt = Date.now();
  createDashboardShutdown({
    server,
    sseManager: { stop: async () => {}, closeConnections: async () => {} },
    closeProxyConnections,
    exit,
    log: () => {},
    forceExitMs: FORCE_EXIT_MS,
    sseDrainMs: 500,
  })();
  return { exit, startedAt };
}

describe('dashboard shutdown with orchestrator-proxied connections open', () => {
  const savedUrl = process.env['ORCHESTRATOR_URL'];
  const savedPort = process.env['ORCHESTRATOR_PORT'];
  const cleanup: Array<() => void> = [];

  beforeEach(() => {
    delete process.env['ORCHESTRATOR_PORT'];
  });

  afterEach(() => {
    closeProxyConnections();
    for (const fn of cleanup.splice(0)) fn();
    if (savedUrl === undefined) delete process.env['ORCHESTRATOR_URL'];
    else process.env['ORCHESTRATOR_URL'] = savedUrl;
    if (savedPort === undefined) delete process.env['ORCHESTRATOR_PORT'];
    else process.env['ORCHESTRATOR_PORT'] = savedPort;
  });

  async function setUp(mode: UpgradeMode) {
    const upstream = startUpstream(mode);
    const upstreamPort = await listen(upstream.server);
    process.env['ORCHESTRATOR_URL'] = `http://127.0.0.1:${upstreamPort}`;
    const dash = await startDashboard();
    cleanup.push(() => {
      dash.server.closeAllConnections?.();
      dash.server.close();
      for (const s of upstream.sockets) s.destroy();
      upstream.server.close();
    });
    return { upstream, ...dash };
  }

  it('ends an open /ws pipe, both ends, and exits 0 well before the force exit', async () => {
    const { upstream, server, port } = await setUp('accept');
    const client = await openWs(port, true);
    await vi.waitFor(() => expect(upstream.upgraded.size).toBe(1));
    expect(openProxyConnectionCount()).toBe(1);
    let clientClosed = false;
    client.on('close', () => (clientClosed = true));

    const { exit, startedAt } = shutdownAndTime(server);

    await vi.waitFor(() => expect(exit).toHaveBeenCalled(), { timeout: FORCE_EXIT_MS + 2_000 });
    expect(exit.mock.calls[0]).toEqual([0]);
    expect(Date.now() - startedAt).toBeLessThan(FORCE_EXIT_MS / 2);
    await vi.waitFor(() => expect(clientClosed).toBe(true));
    await vi.waitFor(() => expect(upstream.upgraded.size).toBe(0));
    expect(openProxyConnectionCount()).toBe(0);
  }, 15_000);

  it('ends a /ws upgrade still in its handshake and exits 0', async () => {
    const { upstream, server, port } = await setUp('hold');
    await openWs(port, false);
    await vi.waitFor(() => expect(upstream.sockets.size).toBe(1));
    await vi.waitFor(() => expect(openProxyConnectionCount()).toBe(1));

    const { exit, startedAt } = shutdownAndTime(server);

    await vi.waitFor(() => expect(exit).toHaveBeenCalled(), { timeout: FORCE_EXIT_MS + 2_000 });
    expect(exit.mock.calls[0]).toEqual([0]);
    expect(Date.now() - startedAt).toBeLessThan(FORCE_EXIT_MS / 2);
    // The pending upstream request is torn down too, not left connected.
    await vi.waitFor(() => expect(upstream.sockets.size).toBe(0));
  }, 15_000);

  /** GET a proxied stream; resolves at its first chunk with a live view of how it finishes. */
  function getStream(port: number, path: string) {
    const seen = { body: '', closed: false, complete: false };
    const firstChunk = new Promise<void>((resolve, reject) => {
      const req = http.get({ host: '127.0.0.1', port, path }, (res) => {
        res.on('data', (d) => {
          seen.body += String(d);
          resolve();
        });
        res.on('error', () => undefined);
        res.on('close', () => {
          seen.complete = res.complete;
          seen.closed = true;
        });
      });
      req.on('error', reject);
    });
    return { seen, firstChunk };
  }

  it('ends a proxied response still streaming cleanly and exits 0', async () => {
    const { server, port } = await setUp('accept');
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { seen, firstChunk } = getStream(port, '/api/chat');
    await firstChunk;
    expect(openProxyConnectionCount()).toBe(1);

    const { exit, startedAt } = shutdownAndTime(server);

    await vi.waitFor(() => expect(exit).toHaveBeenCalled(), { timeout: FORCE_EXIT_MS + 2_000 });
    expect(exit.mock.calls[0]).toEqual([0]);
    expect(Date.now() - startedAt).toBeLessThan(FORCE_EXIT_MS / 2);
    await vi.waitFor(() => expect(seen.closed).toBe(true));
    // Ended, not errored: a complete response, no error text in the body, and
    // no AbortError logged (review S2 on #2834).
    expect(seen.complete).toBe(true);
    expect(seen.body).toBe('data: first\n\n');
    expect(errors.mock.calls.map((c) => String(c[0])).join('\n')).not.toMatch(/abort/i);
    errors.mockRestore();
  }, 15_000);

  it('still passes on a failure the proxy did not cause (the orchestrator dies mid-stream)', async () => {
    const { port } = await setUp('accept');
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { seen, firstChunk } = getStream(port, '/api/chat/dies');
    await firstChunk;
    await vi.waitFor(() => expect(seen.closed).toBe(true), { timeout: 5_000 });
    // Not dressed up as a clean end: the client sees the response cut short.
    expect(seen.complete).toBe(false);
    errors.mockRestore();
    await vi.waitFor(() => expect(openProxyConnectionCount()).toBe(0));
  }, 15_000);

  it('answers a refused /ws upgrade with the orchestrator status and forgets it', async () => {
    const { port } = await setUp('refuse');
    const status = await new Promise<number>((resolve, reject) => {
      const req = http.request({
        host: '127.0.0.1',
        port,
        path: '/ws',
        headers: {
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'Sec-WebSocket-Version': '13',
          'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
        },
      });
      req.on('response', (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      });
      req.on('upgrade', () => reject(new Error('upgrade was not refused')));
      req.on('error', reject);
      req.end();
    });
    expect(status).toBe(403);
    await vi.waitFor(() => expect(openProxyConnectionCount()).toBe(0));
  }, 15_000);

  it('drops a proxied request from the registry when the orchestrator is unreachable', async () => {
    // A port nothing listens on: bind one, then close it.
    const probe = http.createServer();
    const closedPort = await listen(probe.listen(0, '127.0.0.1'));
    await new Promise<void>((r) => probe.close(() => r()));
    process.env['ORCHESTRATOR_URL'] = `http://127.0.0.1:${closedPort}`;
    const dash = await startDashboard();
    cleanup.push(() => {
      dash.server.closeAllConnections?.();
      dash.server.close();
    });
    const status = await new Promise<number>((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port: dash.port, path: '/api/state', agent: false }, (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        })
        .on('error', reject);
    });
    expect(status).toBe(502);
    expect(openProxyConnectionCount()).toBe(0);
  }, 15_000);

  it('does not throw when the orchestrator has already gone', async () => {
    const { upstream, port } = await setUp('accept');
    const client = await openWs(port, true);
    await vi.waitFor(() => expect(upstream.upgraded.size).toBe(1));
    let clientClosed = false;
    client.on('close', () => (clientClosed = true));
    // The orchestrator dies: its end of the pipe goes, and so does the client's.
    for (const s of upstream.sockets) s.destroy();
    for (const s of upstream.upgraded) s.destroy();
    await vi.waitFor(() => expect(clientClosed).toBe(true));
    // A pipe that ended on its own leaves the registry.
    await vi.waitFor(() => expect(openProxyConnectionCount()).toBe(0));

    expect(() => closeProxyConnections()).not.toThrow();
    expect(() => closeProxyConnections()).not.toThrow();
    expect(openProxyConnectionCount()).toBe(0);
  }, 15_000);

  it('drops a proxied request from the registry once its response has gone out', async () => {
    const { port } = await setUp('accept');
    const body = await new Promise<string>((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port, path: '/api/state', agent: false }, (res) => {
          let data = '';
          res.on('data', (d) => (data += d));
          res.on('end', () => resolve(data));
        })
        .on('error', reject);
    });
    expect(body).toBe('{"ok":true}');
    await vi.waitFor(() => expect(openProxyConnectionCount()).toBe(0));
  }, 15_000);

  // Quality round 6 S1 on #2834: shutdown aborted a request still waiting for
  // its response, so a write the orchestrator had already acted on came back as
  // a 502, and that 502's keep-alive socket then held server.close() open.
  it('lets a request still awaiting its response finish, then closes its socket and exits 0', async () => {
    const { upstream, server, port } = await setUp('accept');
    const agent = new http.Agent({ keepAlive: true });
    cleanup.push(() => agent.destroy());
    const reply = new Promise<{ status: number; body: string; connection: string | undefined }>(
      (resolve, reject) => {
        const req = http.request(
          { host: '127.0.0.1', port, path: '/api/dispatch', method: 'POST', agent },
          (res) => {
            let body = '';
            res.on('data', (d) => (body += d));
            res.on('end', () =>
              resolve({ status: res.statusCode ?? 0, body, connection: res.headers.connection })
            );
          }
        );
        req.on('error', reject);
        req.end('{"issue":"x"}');
      }
    );
    await vi.waitFor(() => expect(upstream.stats.dispatchesReceived).toBe(1));
    expect(upstream.stats.dispatchesAnswered).toBe(0);

    const { exit, startedAt } = shutdownAndTime(server);

    // The orchestrator's real answer reaches the client, not a 502.
    expect(await reply).toEqual({ status: 200, body: '{"ok":true}', connection: 'close' });
    await vi.waitFor(() => expect(exit).toHaveBeenCalled(), { timeout: FORCE_EXIT_MS + 2_000 });
    // Exit 0 once the response is sent, although the client keeps its sockets.
    expect(exit.mock.calls[0]).toEqual([0]);
    expect(Date.now() - startedAt).toBeLessThan(FORCE_EXIT_MS / 2);
    expect(openProxyConnectionCount()).toBe(0);
  }, 15_000);

  // Quality round 6 S2: a client that abandons a proxied stream must release
  // the orchestrator connection behind it, not leak it untracked.
  it('closes the upstream connection when a client abandons a proxied stream', async () => {
    const { upstream, port } = await setUp('accept');
    let clientReq: http.ClientRequest | undefined;
    await new Promise<void>((resolve, reject) => {
      clientReq = http.get({ host: '127.0.0.1', port, path: '/api/chat', agent: false }, (res) => {
        res.once('data', () => resolve());
        res.on('error', () => undefined);
      });
      clientReq.on('error', () => undefined);
      clientReq.on('error', reject);
    });
    await vi.waitFor(() => expect(upstream.sockets.size).toBe(1));
    expect(openProxyConnectionCount()).toBe(1);

    clientReq!.destroy();

    await vi.waitFor(() => expect(upstream.sockets.size).toBe(0), { timeout: 5_000 });
    await vi.waitFor(() => expect(openProxyConnectionCount()).toBe(0));
  }, 15_000);

  it('lets a finite response already under way finish, then closes its socket and exits 0', async () => {
    const { upstream, server, port } = await setUp('accept');
    // A raw client that never closes its side (allowHalfOpen): the strictest
    // keep-alive client. Shutdown must close the socket itself.
    const client = net.connect({ host: '127.0.0.1', port, allowHalfOpen: true });
    cleanup.push(() => client.destroy());
    let received = '';
    let firstChunk!: () => void;
    const started = new Promise<void>((r) => (firstChunk = r));
    client.on('data', (d) => {
      received += String(d);
      if (received.includes('{"part":')) firstChunk();
    });
    client.on('error', () => undefined);
    let clientSawEnd = false;
    client.on('end', () => (clientSawEnd = true));
    // A clean end arrives as 'end' (the client keeps its side open, so no
    // 'close'); a reset arrives as 'close' without 'end'.
    const clientDone = new Promise<void>((r) => {
      client.once('end', () => r());
      client.once('close', () => r());
    });
    client.write(
      'GET /api/state/slow HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: keep-alive\r\n\r\n'
    );
    await started;
    expect(upstream.stats.slowStarted).toBe(1);

    const { exit, startedAt } = shutdownAndTime(server);

    await vi.waitFor(() => expect(exit).toHaveBeenCalled(), { timeout: FORCE_EXIT_MS + 2_000 });
    expect(exit.mock.calls[0]).toEqual([0]);
    expect(Date.now() - startedAt).toBeLessThan(FORCE_EXIT_MS / 2);
    // exit(0) follows the server's own close; the client reads in a later turn
    // of the event loop (on Windows CI, after exit). Read what it got only once
    // its socket has ended or closed, so a cut body still fails below rather
    // than hanging.
    await clientDone;
    // The whole response arrived before the socket was closed.
    expect(received).toMatch(/^HTTP\/1\.1 200/);
    expect(received).toContain('"two"}');
    expect(clientSawEnd).toBe(true);
  }, 15_000);

  it('ends an event stream whose headers arrive after shutdown began, and exits 0', async () => {
    const { upstream, server, port } = await setUp('accept');
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { seen } = getStream(port, '/api/chat/late');
    await vi.waitFor(() => expect(upstream.stats.lateStarted).toBe(1));

    const { exit, startedAt } = shutdownAndTime(server);

    await vi.waitFor(() => expect(exit).toHaveBeenCalled(), { timeout: FORCE_EXIT_MS + 2_000 });
    expect(exit.mock.calls[0]).toEqual([0]);
    expect(Date.now() - startedAt).toBeLessThan(FORCE_EXIT_MS / 2);
    await vi.waitFor(() => expect(seen.closed).toBe(true));
    expect(seen.complete).toBe(true);
    errors.mockRestore();
  }, 15_000);

  // Review S3 on #2836: the event-stream check is case-insensitive and
  // ignores parameters.
  it('ends an event stream with a mixed-case content type on shutdown, and exits 0', async () => {
    const { server, port } = await setUp('accept');
    const { seen, firstChunk } = getStream(port, '/api/chat/mixed-case');
    await firstChunk;

    const { exit, startedAt } = shutdownAndTime(server);

    await vi.waitFor(() => expect(exit).toHaveBeenCalled(), { timeout: FORCE_EXIT_MS + 2_000 });
    expect(exit.mock.calls[0]).toEqual([0]);
    expect(Date.now() - startedAt).toBeLessThan(FORCE_EXIT_MS / 2);
    await vi.waitFor(() => expect(seen.closed).toBe(true));
  }, 15_000);

  // Review S1 on #2836: hop-by-hop headers, including those the upstream names
  // in Connection, are not passed on.
  it('does not forward hop-by-hop headers or the headers Connection names', async () => {
    const { port } = await setUp('accept');
    const { status, headers } = await new Promise<{
      status: number;
      headers: http.IncomingHttpHeaders;
    }>((resolve, reject) => {
      http
        .get({ host: '127.0.0.1', port, path: '/api/state/hop', agent: false }, (res) => {
          res.resume();
          resolve({ status: res.statusCode ?? 0, headers: res.headers });
        })
        .on('error', reject);
    });
    expect(status).toBe(200);
    expect(headers['x-secret']).toBeUndefined();
    expect(headers['proxy-connection']).toBeUndefined();
    // Quality round 7 S2: the orchestrator's Keep-Alive is not passed on (the
    // client would be told the socket lives 99 s). Node may add its own.
    expect(headers['keep-alive'] ?? '').not.toContain('timeout=99');
    expect(headers['x-kept']).toBe('yes');
  }, 15_000);

  // Quality round 7 S2: the orchestrator's Transfer-Encoding is not forwarded;
  // Node frames the body for the client itself. Through Node's client the two
  // are indistinguishable (both are chunked), so this reads the raw response:
  // Node writes its own header as `Transfer-Encoding`, while a forwarded one
  // arrives in the lower case of the Headers object it came through.
  // Assumptions: Node keeps that case for headers it generates, and
  // @hono/node-server writes header names as it receives them from the fetch
  // Headers object (lower case); if either changes, this fails with nothing
  // broken.
  it('frames the body itself rather than forwarding the orchestrator Transfer-Encoding', async () => {
    const { port } = await setUp('accept');
    const raw = await new Promise<string>((resolve, reject) => {
      let data = '';
      const socket = net.connect({ host: '127.0.0.1', port }, () =>
        socket.write('GET /api/state/hop HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n')
      );
      socket.on('data', (d) => (data += String(d)));
      socket.on('close', () => resolve(data));
      socket.on('error', reject);
    });
    const [head = '', body = ''] = raw.split('\r\n\r\n');
    expect(head).toMatch(/^HTTP\/1\.1 200/);
    expect(head.split('\r\n')).toContain('Transfer-Encoding: chunked');
    expect(head).not.toMatch(/^transfer-encoding:/m);
    // Still a well-framed chunked body.
    expect(body).toContain('{"ok":');
    expect(raw.endsWith('0\r\n\r\n')).toBe(true);
  }, 15_000);

  // Quality round 7 S1: a client that leaves before the orchestrator answers
  // must not leave an entry behind (its response is already destroyed when the
  // headers arrive, and re-tracking it would wait for a 'close' already gone).
  it('leaves no entry behind for clients that leave before the orchestrator answers', async () => {
    const { upstream, port } = await setUp('accept');
    const CLIENTS = 3;
    const requests: http.ClientRequest[] = [];
    for (let i = 0; i < CLIENTS; i++) {
      const req = http.request({
        host: '127.0.0.1',
        port,
        path: '/api/dispatch',
        method: 'POST',
        agent: false,
      });
      req.on('error', () => undefined);
      req.end('{}');
      requests.push(req);
    }
    await vi.waitFor(() => expect(upstream.stats.dispatchesReceived).toBe(CLIENTS));
    expect(openProxyConnectionCount()).toBe(CLIENTS);
    // Every client leaves while the orchestrator is still working.
    for (const req of requests) req.destroy();
    await vi.waitFor(() => expect(upstream.stats.dispatchesAnswered).toBe(CLIENTS));
    // Each answer reaches the proxy and must not be re-tracked.
    await vi.waitFor(() => expect(openProxyConnectionCount()).toBe(0), { timeout: 3_000 });
  }, 15_000);
});
