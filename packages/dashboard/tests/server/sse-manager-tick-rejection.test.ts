import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SSEManager } from '../../src/server/sse';
import type { ServerContext } from '../../src/server/context';
import { DataCache } from '../../src/server/cache';
import { GatherCache } from '../../src/server/gather-cache';
import { gatherRoadmap } from '../../src/server/gather/roadmap';
import { buildHealthCheckRouter } from '../../src/server/routes/health-check';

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
      '[dashboard] SSE poll tick failed (1 in a row):',
      expect.objectContaining({ message: 'roadmap gather exploded' })
    );
    expect(unhandled).toEqual([]);
  });

  // A failing poll tick logged on every interval, forever. The log is now
  // rate-limited (1st, 2nd, 4th, 8th, ... of a streak), the streak is reported
  // by /api/health-check, and the recovery is logged once.
  it('rate-limits a failing tick, reports the streak in health-check, logs the recovery', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    manager.addConnection(makeStream() as never, makeContext());

    await vi.advanceTimersByTimeAsync(1_050); // 10 intervals, 10 failures
    expect(manager.consecutiveTickFailures).toBe(10);
    const failureLogs = errorSpy.mock.calls.filter((c) =>
      String(c[0]).startsWith('[dashboard] SSE poll tick failed')
    );
    expect(failureLogs.map((c) => c[0])).toEqual([
      '[dashboard] SSE poll tick failed (1 in a row):',
      '[dashboard] SSE poll tick failed (2 in a row):',
      '[dashboard] SSE poll tick failed (4 in a row):',
      '[dashboard] SSE poll tick failed (8 in a row):',
    ]);
    const res = await buildHealthCheckRouter(manager).request('/health-check');
    expect(await res.json()).toEqual({ status: 'ok', sseTickFailures: 10 });

    vi.mocked(gatherRoadmap).mockResolvedValue({ error: 'skipped' } as never);
    await vi.advanceTimersByTimeAsync(100);
    expect(manager.consecutiveTickFailures).toBe(0);
    expect(warnSpy).toHaveBeenCalledWith(
      '[dashboard] SSE poll tick recovered after 10 consecutive failure(s)'
    );
  });
});
