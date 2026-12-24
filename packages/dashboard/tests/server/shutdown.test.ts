import { describe, it, expect, vi, afterEach } from 'vitest';
import { createDashboardShutdown } from '../../src/server/shutdown';

// Quality round 4 B-S2: the dashboard's shutdown only closed the HTTP server, so
// SSEManager.stop() (and its drain of a poll tick already running) never ran.

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

describe('createDashboardShutdown', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('exits 0 only after the SSE drain and the server close both finish', async () => {
    const drain = deferred();
    let closeCb: (() => void) | undefined;
    const exit = vi.fn();
    const stop = vi.fn(() => drain.promise);
    const shutdown = createDashboardShutdown({
      server: { close: (cb) => (closeCb = cb as () => void) },
      sseManager: { stop },
      exit,
      log: () => {},
      sseDrainMs: 1234,
    });
    shutdown();
    expect(stop).toHaveBeenCalledWith(1234);
    closeCb!();
    await new Promise((r) => setTimeout(r, 10));
    expect(exit).not.toHaveBeenCalled(); // still draining

    drain.resolve();
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
  });

  it('forces exit 1 when shutdown outlasts the budget, and ignores a second call', async () => {
    vi.useFakeTimers();
    const exit = vi.fn();
    const stop = vi.fn(() => new Promise<void>(() => {}));
    const shutdown = createDashboardShutdown({
      server: { close: () => undefined },
      sseManager: { stop },
      exit,
      log: () => {},
      forceExitMs: 500,
    });
    shutdown();
    shutdown();
    expect(stop).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it('keeps the SSE drain inside the force-exit budget by default', async () => {
    const { DASHBOARD_FORCE_EXIT_MS, DASHBOARD_SSE_DRAIN_MS } =
      await import('../../src/server/shutdown');
    expect(DASHBOARD_SSE_DRAIN_MS).toBeLessThan(DASHBOARD_FORCE_EXIT_MS);
  });
});
