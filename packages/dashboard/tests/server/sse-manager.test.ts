import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SSEManager } from '../../src/server/sse';
import { gatherRoadmap } from '../../src/server/gather/roadmap';
import type { ServerContext } from '../../src/server/context';
import { DataCache } from '../../src/server/cache';
import { GatherCache } from '../../src/server/gather-cache';

// Hoist vi.mock calls to top level (Vitest requirement)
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

// Minimal fake SSEStreamingApi
function makeStream() {
  return {
    aborted: false,
    closed: false,
    _abortListeners: [] as (() => void)[],
    onAbort(fn: () => void) {
      this._abortListeners.push(fn);
    },
    writeSSE: vi.fn().mockResolvedValue(undefined),
    simulateAbort() {
      this.aborted = true;
      for (const fn of this._abortListeners) fn();
    },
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

describe('SSEManager', () => {
  let manager: SSEManager;

  beforeEach(() => {
    vi.useFakeTimers();
    manager = new SSEManager();
  });

  afterEach(() => {
    manager.stop();
    vi.useRealTimers();
  });

  it('starts with zero connections', () => {
    expect(manager.connectionCount).toBe(0);
  });

  it('adds a connection and increments count', () => {
    const stream = makeStream() as never;
    const ctx = makeContext();
    manager.addConnection(stream, ctx);
    expect(manager.connectionCount).toBe(1);
  });

  it('removes a connection when stream aborts', () => {
    const stream = makeStream();
    const ctx = makeContext();
    manager.addConnection(stream as never, ctx);
    stream.simulateAbort();
    expect(manager.connectionCount).toBe(0);
  });

  it('stops the polling loop when all clients disconnect', () => {
    const stream = makeStream();
    const ctx = makeContext();
    manager.addConnection(stream as never, ctx);
    expect(manager.isRunning).toBe(true);
    stream.simulateAbort();
    expect(manager.isRunning).toBe(false);
  });

  it('broadcasts to all connected streams on tick', async () => {
    const stream1 = makeStream();
    const stream2 = makeStream();
    const ctx = makeContext();

    manager.addConnection(stream1 as never, ctx);
    manager.addConnection(stream2 as never, ctx);

    // Advance past one poll interval (100ms) to trigger one tick
    await vi.advanceTimersByTimeAsync(150);

    expect(stream1.writeSSE).toHaveBeenCalled();
    expect(stream2.writeSSE).toHaveBeenCalled();
  });

  // stop() cleared the timer and returned while a tick was still gathering and
  // broadcasting. It now waits for that tick (bounded).
  it('stop() resolves only after a tick already running settles', async () => {
    let release!: (v: unknown) => void;
    vi.mocked(gatherRoadmap).mockImplementationOnce(
      () => new Promise((r) => (release = r)) as never
    );
    const stream = makeStream();
    const ctx = makeContext();
    manager.addConnection(stream as never, ctx);
    const ticking = manager.tick(ctx);
    await vi.waitFor(() => expect(release).toBeDefined());

    let stopped = false;
    const stopping = manager.stop().then(() => (stopped = true));
    await vi.advanceTimersByTimeAsync(100);
    expect(stopped).toBe(false);
    expect(manager.isRunning).toBe(false);

    release({ error: 'skipped' });
    await stopping;
    await ticking;
    expect(stream.writeSSE).toHaveBeenCalled(); // the drained tick finished its broadcast
  });

  it('stop() gives up on a stuck tick after the bound and still resolves', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(gatherRoadmap).mockImplementationOnce(() => new Promise(() => {}) as never);
    const ctx = makeContext();
    manager.addConnection(makeStream() as never, ctx);
    void manager.tick(ctx);

    let stopped = false;
    const stopping = manager.stop(500).then(() => (stopped = true));
    await vi.advanceTimersByTimeAsync(499);
    expect(stopped).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await stopping;
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('did not settle within 500ms'));
    warn.mockRestore();
  });

  // review9 on #2827: closeConnections() must both close each stream (ending
  // its response) and abort it (releasing the route handler waiting on
  // onAbort); dropping the abort survived.
  it('closeConnections closes and aborts every stream and forgets them', async () => {
    const a = Object.assign(makeStream(), {
      close: vi.fn().mockResolvedValue(undefined),
      abort: vi.fn(),
    });
    const b = Object.assign(makeStream(), {
      close: vi.fn().mockResolvedValue(undefined),
      abort: vi.fn(),
    });
    manager.addConnection(a as never, makeContext());
    manager.addConnection(b as never, makeContext());

    await manager.closeConnections();

    for (const s of [a, b]) {
      expect(s.close).toHaveBeenCalledTimes(1);
      expect(s.abort).toHaveBeenCalledTimes(1);
    }
    expect(manager.connectionCount).toBe(0);
    expect(manager.isRunning).toBe(false);
  });
});
