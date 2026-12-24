import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import http from 'node:http';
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

function listen(server: http.Server): Promise<number> {
  return new Promise((resolve) => {
    const done = (): void => resolve((server.address() as { port: number }).port);
    if (server.listening) done();
    else server.once('listening', done);
  });
}

type UpgradeMode = 'accept' | 'hold' | 'refuse';

/**
 * A fake orchestrator. /ws upgrades are accepted, held unanswered, or refused
 * with 403; /api/chat streams forever; /api/chat/dies streams, then the
 * orchestrator drops the connection mid-stream.
 */
function startUpstream(mode: UpgradeMode) {
  const sockets = new Set<Duplex>();
  const upgraded = new Set<Duplex>();
  const server = http.createServer((req, res) => {
    if (req.url === '/api/state') {
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
      return;
    }
    if (req.url === '/api/chat/dies') {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('data: first\n\n');
      setTimeout(() => res.socket?.destroy(), 50);
      return;
    }
    if (req.url?.startsWith('/api/chat')) {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('data: first\n\n'); // and never end
      return;
    }
    res.writeHead(404).end();
  });
  server.on('connection', (s) => {
    sockets.add(s);
    s.on('close', () => sockets.delete(s));
  });
  server.on('upgrade', (_req, socket) => {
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
  });
  server.listen(0, '127.0.0.1');
  return { server, sockets, upgraded };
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
});
