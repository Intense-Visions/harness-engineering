import type { SSEStreamingApi } from 'hono/streaming';
import { gatherRoadmap } from './gather/roadmap';
import { gatherHealth } from './gather/health';
import { gatherGraph } from './gather/graph';
import { gatherSecurity } from './gather/security';
import { gatherPerf } from './gather/perf';
import { gatherArch } from './gather/arch';
import { gatherAnomalies } from './gather/anomalies';
import type { OverviewData, ChecksData, SSEEvent } from '../shared/types';
import type { GatherCache } from './gather-cache';
import { FailureStreak } from './failure-streak';

/** Minimal context interface used by SSEManager — avoids circular import with context.ts. */
export interface SSEContext {
  /**
   * C7 (display-only): the aggregate path, used ONLY as a file-watch target,
   * serialization lock key, and display/link path. It MUST NOT be used to READ
   * roadmap content — content is read and written through `resolveRoadmapStore`
   * (sharded mode reads the shards, not this aggregate; read-source invariant R,
   * ADR 0050). Retained rather than dropped because the dashboard still needs to
   * name an aggregate path for watch/links.
   */
  roadmapPath: string;
  projectPath: string;
  pollIntervalMs: number;
  gatherCache: GatherCache;
}

/**
 * Manages all active SSE connections and runs a single shared polling loop.
 * When the first client connects the loop starts; when the last disconnects it stops.
 */
/**
 * Upper bound on how long {@link SSEManager.stop} waits for a tick already
 * running (its gatherers shell out and read the graph, so a tick can be slow).
 */
export const SSE_STOP_DRAIN_MS = 10_000;

export class SSEManager {
  private connections = new Map<SSEStreamingApi, SSEContext>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private ticking = false;
  /** The tick currently running, so stop() can wait for it to settle. */
  private inFlightTick: Promise<void> | null = null;
  private readonly tickFailures = new FailureStreak();

  /** Consecutive failed timer-fired poll ticks; 0 when healthy (a health signal,
   *  reported by /api/health-check). */
  get consecutiveTickFailures(): number {
    return this.tickFailures.consecutiveFailures;
  }

  get connectionCount(): number {
    return this.connections.size;
  }

  get isRunning(): boolean {
    return this.timer !== null;
  }

  /**
   * Register a new SSE stream. Starts the polling loop if this is the first connection.
   * Automatically removes the stream when it aborts (client disconnects).
   */
  addConnection(stream: SSEStreamingApi, ctx: SSEContext): void {
    this.connections.set(stream, ctx);

    stream.onAbort(() => {
      this.connections.delete(stream);
      if (this.connections.size === 0) {
        this.stopLoop();
      }
    });

    if (!this.isRunning) {
      // The first connection's ctx.pollIntervalMs governs the shared loop.
      // Subsequent connections inherit this interval even if their ctx differs.
      this.start(ctx);
    }
  }

  /**
   * Stop the polling loop, then wait for a tick already running to settle,
   * bounded by `drainTimeoutMs`, so no gather or broadcast is still running after
   * stop() resolved. A tick that outlives the bound is reported and left to
   * finish on its own; stop() never throws.
   */
  async stop(drainTimeoutMs: number = SSE_STOP_DRAIN_MS): Promise<void> {
    this.stopLoop();
    const run = this.inFlightTick;
    if (!run) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settled = await Promise.race([
      run.then(
        () => true,
        () => true
      ),
      new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), drainTimeoutMs);
        timer.unref?.();
      }),
    ]);
    if (timer) clearTimeout(timer);
    if (!settled) {
      console.warn(
        `[dashboard] SSE stop: in-flight tick did not settle within ${drainTimeoutMs}ms; continuing`
      );
    }
  }

  /**
   * End every open SSE stream (shutdown). An SSE response never ends on its own,
   * so without this `server.close()` waits for the clients forever. Each stream
   * is closed (ending its response after anything already written) and then
   * aborted, which releases the route handler waiting on `onAbort`. Never throws.
   */
  async closeConnections(): Promise<void> {
    const streams = [...this.connections.keys()];
    this.connections.clear();
    this.stopLoop();
    await Promise.all(
      streams.map(async (stream) => {
        try {
          await stream.close();
        } catch {
          // already gone
        }
        try {
          stream.abort();
        } catch {
          // already gone
        }
      })
    );
  }

  /** Clear the polling timer without waiting. Used from inside a tick (the last
   *  stream went away mid-broadcast), where waiting for the tick would wait for
   *  itself. */
  private stopLoop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private start(ctx: SSEContext): void {
    // A timer-fired tick must never reject unobserved (#1868): a gatherer or
    // broadcast failure would otherwise surface as a process-level unhandled
    // rejection with no owner. Log it; the next interval retries.
    this.timer = setInterval(() => {
      this.tick(ctx).then(
        () => {
          const ended = this.tickFailures.succeed();
          if (ended > 0) {
            console.warn(
              `[dashboard] SSE poll tick recovered after ${ended} consecutive failure(s)`
            );
          }
        },
        (err: unknown) => {
          // Rate-limited: the 1st, 2nd, 4th, 8th, ... failure of a streak.
          if (this.tickFailures.fail()) {
            console.error(
              `[dashboard] SSE poll tick failed (${this.tickFailures.consecutiveFailures} in a row):`,
              err
            );
          }
        }
      );
    }, ctx.pollIntervalMs);
  }

  /** Gather all data and broadcast an overview event to all connected streams. */
  async tick(ctx: SSEContext): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    const run = this._tick(ctx);
    this.inFlightTick = run;
    try {
      await run;
    } finally {
      this.ticking = false;
      if (this.inFlightTick === run) this.inFlightTick = null;
    }
  }

  /** Safely check stream.closed, treating missing property as alive (relies on onAbort). */
  private isStreamClosed(stream: SSEStreamingApi): boolean {
    try {
      return !!(stream as unknown as { closed?: boolean }).closed;
    } catch {
      return false;
    }
  }

  /** Broadcast an SSE event to all connected streams, pruning dead connections. */
  async broadcast(event: SSEEvent): Promise<void> {
    const dead: SSEStreamingApi[] = [];

    for (const [stream] of this.connections) {
      if (stream.aborted || this.isStreamClosed(stream)) {
        dead.push(stream);
        continue;
      }
      try {
        await stream.writeSSE({
          event: event.type,
          data: JSON.stringify(event),
        });
      } catch {
        dead.push(stream);
      }
    }

    for (const stream of dead) {
      this.connections.delete(stream);
    }
    if (this.connections.size === 0) {
      this.stopLoop();
    }
  }

  private async _tick(ctx: SSEContext): Promise<void> {
    const [roadmap, health, graph] = await Promise.all([
      gatherRoadmap(ctx.projectPath),
      gatherHealth(ctx.projectPath),
      gatherGraph(ctx.projectPath),
    ]);

    const overview: OverviewData = { roadmap, health, graph };
    const overviewEvent: SSEEvent = {
      type: 'overview',
      data: overview,
      timestamp: new Date().toISOString(),
    };

    // Run expensive gatherers only on first tick (via GatherCache.run),
    // but always broadcast cached results so late-connecting clients receive them.
    const isFirstRun = !ctx.gatherCache.hasRun('security');

    if (isFirstRun) {
      const [security, perf, arch, anomalies] = await Promise.all([
        ctx.gatherCache.run('security', () => gatherSecurity(ctx.projectPath)),
        ctx.gatherCache.run('perf', () => gatherPerf(ctx.projectPath)),
        ctx.gatherCache.run('arch', () => gatherArch(ctx.projectPath)),
        ctx.gatherCache.run('anomalies', () => gatherAnomalies(ctx.projectPath)),
      ]);

      const checksData: ChecksData = {
        security,
        perf,
        arch,
        anomalies,
        lastRun: new Date().toISOString(),
      };

      const checksEvent: SSEEvent = {
        type: 'checks',
        data: checksData,
        timestamp: new Date().toISOString(),
      };

      await this.broadcast(overviewEvent);
      await this.broadcast(checksEvent);
    } else {
      await this.broadcast(overviewEvent);

      // Replay cached checks so clients that connected after the first tick still see them.
      // Safe to assert non-null: we're in the else-branch of hasRun('security').
      const checksData: ChecksData = {
        security: ctx.gatherCache.get('security')!,
        perf: ctx.gatherCache.get('perf')!,
        arch: ctx.gatherCache.get('arch')!,
        anomalies: ctx.gatherCache.get('anomalies')!,
        lastRun: new Date().toISOString(),
      };
      await this.broadcast({
        type: 'checks',
        data: checksData,
        timestamp: new Date().toISOString(),
      });
    }
  }
}
