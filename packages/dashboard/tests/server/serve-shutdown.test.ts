import { describe, it, expect, vi, afterEach } from 'vitest';

// Quality round 4 B-S2: pin that the real entry point (serve.ts) wires the SSE
// manager into its SIGINT/SIGTERM shutdown. Before, it only closed the server.
// Quality round 5: it also wires the orchestrator proxy's open connections.

const { mockStop, mockClose, mockCloseConnections, mockCloseProxy } = vi.hoisted(() => ({
  mockCloseProxy: vi.fn(() => 0),
  mockStop: vi.fn(() => Promise.resolve()),
  mockCloseConnections: vi.fn(() => Promise.resolve()),
  mockClose: vi.fn((cb?: () => void) => cb?.()),
}));

vi.mock('@hono/node-server', () => ({
  serve: () => ({ close: mockClose }),
}));
vi.mock('@harness-engineering/core', () => ({ assertPortUsable: () => undefined }));
vi.mock('../../src/server/orchestrator-proxy', () => ({
  attachWsProxy: () => undefined,
  closeProxyConnections: mockCloseProxy,
  getOrchestratorTarget: () => null,
}));
vi.mock('../../src/server/index', () => ({
  app: { fetch: () => new Response('ok') },
  sseManager: { stop: mockStop, closeConnections: mockCloseConnections },
}));

describe('serve.ts shutdown wiring', () => {
  const before = {
    SIGINT: process.listenerCount('SIGINT'),
    SIGTERM: process.listenerCount('SIGTERM'),
  };

  afterEach(() => {
    for (const sig of ['SIGINT', 'SIGTERM'] as const) {
      for (const l of process.listeners(sig).slice(before[sig])) process.removeListener(sig, l);
    }
    vi.restoreAllMocks();
  });

  it('SIGTERM stops the SSE manager and closes the server before exiting 0', async () => {
    const exits: number[] = [];
    vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      exits.push(code ?? 0);
      return undefined as never;
    }) as never);
    vi.spyOn(console, 'log').mockImplementation(() => {});

    await import('../../src/server/serve');
    const added = process.listeners('SIGTERM').slice(before.SIGTERM);
    expect(added).toHaveLength(1);
    (added[0] as () => void)();

    await vi.waitFor(() => expect(exits).toEqual([0]));
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockCloseConnections).toHaveBeenCalledTimes(1);
    // QR5: and the connections the orchestrator proxy holds open (/ws).
    expect(mockCloseProxy).toHaveBeenCalledTimes(1);
    expect(mockClose).toHaveBeenCalledTimes(1);
  });
});
