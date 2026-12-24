import { describe, it, expect, vi } from 'vitest';
import http from 'node:http';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { SSEManager } from '../../src/server/sse';
import { buildSseRouter } from '../../src/server/routes/sse';
import { createDashboardShutdown } from '../../src/server/shutdown';
import { DataCache } from '../../src/server/cache';
import { GatherCache } from '../../src/server/gather-cache';
import type { ServerContext } from '../../src/server/context';

// review9 on #2823: with a browser tab open (an SSE stream), server.close()
// never completed, so every dashboard shutdown hit the 5 s force exit and exited
// 1. This drives the real SSE route on a real server with a client connected.

vi.mock('../../src/server/gather/roadmap', () => ({
  gatherRoadmap: vi.fn().mockResolvedValue({ error: 'skipped' }),
}));
vi.mock('../../src/server/gather/health', () => ({
  gatherHealth: vi.fn().mockResolvedValue({ error: 'skipped' }),
}));
vi.mock('../../src/server/gather/graph', () => ({
  gatherGraph: vi.fn().mockResolvedValue({ available: false, reason: 'skipped' }),
}));
vi.mock('../../src/server/gather/security', () => ({
  gatherSecurity: vi.fn().mockResolvedValue({
    valid: true,
    findings: [],
    stats: { filesScanned: 0, errorCount: 0, warningCount: 0, infoCount: 0 },
  }),
}));
vi.mock('../../src/server/gather/perf', () => ({
  gatherPerf: vi.fn().mockResolvedValue({
    valid: true,
    violations: [],
    stats: { filesAnalyzed: 0, violationCount: 0 },
  }),
}));
vi.mock('../../src/server/gather/arch', () => ({
  gatherArch: vi
    .fn()
    .mockResolvedValue({ passed: true, totalViolations: 0, regressions: [], newViolations: [] }),
}));
vi.mock('../../src/server/gather/anomalies', () => ({
  gatherAnomalies: vi
    .fn()
    .mockResolvedValue({ outliers: [], articulationPoints: [], overlapCount: 0 }),
}));

describe('dashboard shutdown with an SSE client connected', () => {
  it('ends the stream, closes the server and exits 0 before the force exit', async () => {
    const sseManager = new SSEManager();
    const ctx: ServerContext = {
      projectPath: '/fake',
      roadmapPath: '/fake/docs/roadmap.md',
      chartsPath: '/fake/docs/roadmap-charts.md',
      cache: new DataCache(60_000),
      pollIntervalMs: 60_000,
      sseManager,
      gatherCache: new GatherCache(),
    };
    const app = new Hono();
    app.route('/api', buildSseRouter(ctx));
    const server = serve({
      fetch: app.fetch,
      port: 0,
      hostname: '127.0.0.1',
    }) as unknown as http.Server;
    await new Promise<void>((r) => (server.listening ? r() : server.once('listening', () => r())));
    const { port } = server.address() as { port: number };

    // Connect a client and wait for the first event (the route's initial tick).
    let ended = false;
    const firstEvent = new Promise<void>((resolve, reject) => {
      const req = http.get({ host: '127.0.0.1', port, path: '/api/sse' }, (res) => {
        res.once('data', () => resolve());
        res.on('end', () => (ended = true));
        res.on('error', () => (ended = true));
      });
      req.on('error', reject);
    });
    await firstEvent;
    expect(sseManager.connectionCount).toBe(1);

    const exit = vi.fn();
    const shutdown = createDashboardShutdown({
      server,
      sseManager,
      exit,
      log: () => {},
      forceExitMs: 3_000,
      sseDrainMs: 500,
    });
    shutdown();

    await vi.waitFor(() => expect(exit).toHaveBeenCalled(), { timeout: 5_000 });
    expect(exit.mock.calls[0]).toEqual([0]);
    // exit(0) follows the server's own close; the client sees its end in a
    // later turn of the event loop, which can come after exit (Windows CI).
    await vi.waitFor(() => expect(ended).toBe(true));
    expect(sseManager.connectionCount).toBe(0);
    server.closeAllConnections?.();
  }, 15_000);
});
