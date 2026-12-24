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
      sseManager: { stop, closeConnections: vi.fn(() => Promise.resolve()) },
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

  // review9 on #2823: nothing required the server to have closed before exit 0.
  it('does not exit 0 while the server is still closing, even with the drain done', async () => {
    let closeCb: (() => void) | undefined;
    const exit = vi.fn();
    const closeConnections = vi.fn(() => Promise.resolve());
    const shutdown = createDashboardShutdown({
      server: { close: (cb) => (closeCb = cb as () => void) },
      sseManager: { stop: () => Promise.resolve(), closeConnections },
      exit,
      log: () => {},
    });
    shutdown();
    await vi.waitFor(() => expect(closeConnections).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 10));
    expect(exit).not.toHaveBeenCalled(); // drain and stream close done; server not closed

    closeCb!();
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
  });

  it('ends the SSE streams only after the drain', async () => {
    const drain = deferred();
    const closeConnections = vi.fn(() => Promise.resolve());
    const shutdown = createDashboardShutdown({
      server: { close: () => undefined },
      sseManager: { stop: () => drain.promise, closeConnections },
      exit: vi.fn(),
      log: () => {},
    });
    shutdown();
    await new Promise((r) => setTimeout(r, 10));
    expect(closeConnections).not.toHaveBeenCalled();
    drain.resolve();
    await vi.waitFor(() => expect(closeConnections).toHaveBeenCalledTimes(1));
  });

  it('forces exit 1 when shutdown outlasts the budget, and ignores a second call', async () => {
    vi.useFakeTimers();
    const exit = vi.fn();
    const stop = vi.fn(() => new Promise<void>(() => {}));
    const shutdown = createDashboardShutdown({
      server: { close: () => undefined },
      sseManager: { stop, closeConnections: vi.fn(() => Promise.resolve()) },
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
