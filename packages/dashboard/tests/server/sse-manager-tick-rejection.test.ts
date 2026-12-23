import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SSEManager } from '../../src/server/sse';
import type { ServerContext } from '../../src/server/context';
import { DataCache } from '../../src/server/cache';
import { GatherCache } from '../../src/server/gather-cache';

// Issue #1868 sweep: the shared SSE poll loop fired `void this.tick(ctx)` from
// a setInterval. A gatherer that rejects escaped as a process-level unhandled
// rejection on every interval, owned by nothing. It must be logged instead.
vi.mock('../../src/server/gather/roadmap', () => ({
  gatherRoadmap: vi.fn().mockRejectedValue(new Error('roadmap gather exploded')),
}));
vi.mock('../../src/server/gather/health', () => ({
  gatherHealth: vi.fn().mockResolvedValue({ error: 'skipped' }),
}));
vi.mock('../../src/server/gather/graph', () => ({
  gatherGraph: vi.fn().mockResolvedValue({ available: false, reason: 'skipped' }),
}));

function makeStream() {
  return {
    aborted: false,
    closed: false,
    onAbort: vi.fn(),
    writeSSE: vi.fn().mockResolvedValue(undefined),
  };
}

function makeContext(): ServerContext {
  return {
    projectPath: '/fake',
    roadmapPath: '/fake/docs/roadmap.md',
    chartsPath: '/fake/docs/roadmap-charts.md',
    cache: new DataCache(60_000),
    pollIntervalMs: 100,
    sseManager: undefined!,
    gatherCache: new GatherCache(),
  };
}

describe('SSEManager poll loop — a rejecting tick (#1868)', () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  let manager: SSEManager;

  beforeEach(() => {
    unhandled.length = 0;
    process.on('unhandledRejection', onUnhandled);
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    manager = new SSEManager();
  });

  afterEach(() => {
    manager.stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
    process.removeListener('unhandledRejection', onUnhandled);
  });

  it('logs the failure instead of leaking an unhandled rejection', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    manager.addConnection(makeStream() as never, makeContext());

    await vi.advanceTimersByTimeAsync(150);
    // Let the rejection reach the process hook if nothing observed it.
    await new Promise<void>((resolve) => setImmediate(() => setImmediate(resolve)));

    expect(errorSpy).toHaveBeenCalledWith(
      '[dashboard] SSE poll tick failed:',
      expect.objectContaining({ message: 'roadmap gather exploded' })
    );
    expect(unhandled).toEqual([]);
  });
});
