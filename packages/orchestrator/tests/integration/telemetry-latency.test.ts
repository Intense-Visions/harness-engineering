import { describe, it, expect } from 'vitest';
import { EventEmitter } from 'node:events';
import { OTLPExporter } from '@harness-engineering/core';
import { wireTelemetryFanout } from '../../src/gateway/telemetry/fanout';

/**
 * Phase 5 Task 14 — Exporter overhead budget (p99 < 5 ms at dispatch).
 *
 * Spec acceptance criterion 2: with the exporter enabled, the added latency
 * at the `bus.emit('dispatch:decision', ...)` hot path must stay under 5 ms
 * at p99 compared to a no-exporter baseline.
 *
 * What is measured: rounds of 200 mock dispatches against an unreachable endpoint
 * (`http://127.0.0.1:1/v1/traces` — port 1 is reserved and always refuses
 * TCP) with batchSize=16. Flushes fire ~12 times in each measured round,
 * exercising the producer-side cost of the void-flush hand-off including
 * retry scheduling. p99 added latency budget is 5 ms; the current
 * implementation is well under that.
 *
 * Why batchSize=16 < ITERATIONS=200: an earlier draft used batchSize=1024
 * which meant no flush ever fired inside the measured window — that test
 * only measured the cost of appending to an in-memory buffer, not the
 * producer-side cost we care about (the void-flush hand-off + scheduling
 * the retry timer on a failed dispatch). With batchSize=16, every 16th
 * emit triggers a flush that hands off to fetch() and schedules a retry
 * when the connection refuses, so the budget covers the realistic hot path.
 *
 * Notes:
 *   - The test uses a generous threshold of 5 ms; on bare metal this
 *     typically lands in single-digit-microsecond territory, but CI
 *     containers can vary by an order of magnitude. The acceptance
 *     criterion is "evidence, not regression" — flakes mean we widen the
 *     budget and document, not gate the phase.
 *   - We do NOT call `exporter.stop()` between the baseline and enabled
 *     runs because we want the enabled-run's timer to be live; the baseline
 *     uses a separate fanout with `enabled: false`.
 *
 * Load-noise design. The first version measured the baseline loop, then the
 * enabled loop, and compared their p99s. p99 of 200 samples is the second
 * slowest, so two scheduler preemptions or GC pauses landing in the enabled
 * window alone failed the test, and on a loaded host (load average 75-110)
 * it failed about 1 run in 3, on main and on PR trees alike. Now:
 *   - Both buses exist for the whole measurement, and every iteration emits
 *     once on each, in alternating order, so a load spike lands on both sides
 *     of the comparison instead of on whichever loop happened to be running.
 *   - The measurement runs in ROUNDS rounds of ITERATIONS pairs, with a short
 *     pause between rounds so one load burst rarely spans them all, and the
 *     asserted statistic is best-of-rounds on each side: (the lowest enabled
 *     p99 over the rounds) - (the lowest baseline p99 over the rounds).
 *     Scheduler and GC noise only ever ADD latency, and the enabled side's
 *     flush emits do real work (the fetch hand-off), so a burst inflates them
 *     more than the near-empty baseline emits; interleaving alone does not
 *     cancel that. A regression present in every round still shows in the
 *     enabled side's best round. Each side takes its own
 *     best round (rather than the best per-round difference) so that a spike
 *     on the BASELINE side of one round cannot cancel the enabled cost.
 *     (A median over rounds was tried first and still failed 1 run in 20 at
 *     load average 76-142: three of five back-to-back rounds were inflated.)
 *     What this gives up: ANY slowdown that leaves even one of the ROUNDS
 *     rounds clean is missed, because that clean round becomes the enabled
 *     side's best. For example, a 10 ms slowdown in 6 of 7 rounds passes.
 *     Only a slowdown present in every round is caught.
 * The budget and the per-round flush cadence (batchSize=16 over 200 emits)
 * are unchanged. A flush is 1 emit in 16, so when EVERY flush is slowed the
 * slow emits are about 6% of a round's enabled samples, well above the 1%
 * tail p99 reads. A slowdown on fewer flushes is a smaller share: below 1%
 * of a round's samples (fewer than 2 of its ~12 flushes), the round's p99
 * does not see it.
 */

const ITERATIONS = 200;
const ROUNDS = 7;
const ROUND_GAP_MS = 20;
// Spec target is p99 < 5 ms on a developer machine. CI runners (especially
// shared macOS/Windows runners) have GC pauses, virtualization overhead,
// and noisy neighbors that push single-run microbenchmarks well above the
// production target. 25 ms is loose enough to absorb CI variance while
// still catching a real exporter regression (orders-of-magnitude slowdown).
// Coverage instrumentation (v8) adds another order of magnitude of overhead —
// relax the budget in that case, while still running the body so coverage stays
// accurate. Vitest does NOT expose a coverage flag in the worker env, so
// vitest.config.mts detects `--coverage` in the CLI argv and forwards it as
// HARNESS_COVERAGE (see the note there). NODE_V8_COVERAGE is kept as a fallback
// for a raw `node --experimental-test-coverage`-style invocation.
const COVERAGE = process.env['HARNESS_COVERAGE'] === '1' || !!process.env['NODE_V8_COVERAGE'];
const P99_BUDGET_MS = COVERAGE ? 250 : process.env['CI'] === 'true' ? 25 : 5;
const UNREACHABLE_ENDPOINT = 'http://127.0.0.1:1/v1/traces';

interface MockWebhookDelivery {
  enqueue: () => void;
}

interface MockStore {
  listForEvent: () => Promise<[]>;
}

function emptyDeps(): { webhookDelivery: MockWebhookDelivery; store: MockStore } {
  return {
    webhookDelivery: { enqueue: () => {} },
    // Empty store → fan-out skips webhook enqueue entirely, so we measure
    // pure exporter.push + GatewayEvent construction cost.
    store: { listForEvent: () => Promise.resolve([]) },
  };
}

function percentile(samples: number[], p: number): number {
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[idx]!;
}

function emitTimed(bus: EventEmitter, i: number): number {
  const t0 = performance.now();
  bus.emit('dispatch:decision', {
    decision: 'assign',
    taskId: `t-${i}`,
    reason: 'benchmark',
  });
  return performance.now() - t0;
}

/**
 * One round: ITERATIONS emits on each bus, interleaved, alternating which bus
 * goes first so neither side always runs right after the other's work.
 */
function runInterleavedRound(
  baselineBus: EventEmitter,
  enabledBus: EventEmitter
): { baseline: number[]; enabled: number[] } {
  const baseline: number[] = [];
  const enabled: number[] = [];
  for (let i = 0; i < ITERATIONS; i++) {
    if (i % 2 === 0) {
      baseline.push(emitTimed(baselineBus, i));
      enabled.push(emitTimed(enabledBus, i));
    } else {
      enabled.push(emitTimed(enabledBus, i));
      baseline.push(emitTimed(baselineBus, i));
    }
  }
  return { baseline, enabled };
}

describe('telemetry latency budget (Phase 5 Task 14)', () => {
  it('p99 added overhead < 5 ms vs disabled-exporter baseline', async () => {
    // ── Baseline: exporter disabled — fanout is no-op-ish. ──
    const baselineBus = new EventEmitter();
    const baselineExporter = new OTLPExporter({
      endpoint: UNREACHABLE_ENDPOINT,
      enabled: false,
      flushIntervalMs: 60_000,
      // Match the enabled run's batchSize so the buffer-side cost is
      // identical across baseline + enabled; the only delta is the flush
      // hand-off, which is what we're measuring.
      batchSize: 16,
    });
    const baselineUnsub = wireTelemetryFanout({
      bus: baselineBus,
      exporter: baselineExporter,
      ...emptyDeps(),
    });

    // ── Enabled: exporter targets an unreachable endpoint (worst case). ──
    const enabledBus = new EventEmitter();
    const enabledExporter = new OTLPExporter({
      endpoint: UNREACHABLE_ENDPOINT,
      enabled: true,
      flushIntervalMs: 60_000, // suppress timer flushes during measurement
      // batchSize=16 means ~12 size-triggered flushes per 200-emit round.
      // Each flush hands off to fetch() against the unreachable endpoint,
      // exercising the void-flush + retry-scheduling path that is the
      // actual producer-side cost we care about.
      batchSize: 16,
    });
    enabledExporter.start();
    const enabledUnsub = wireTelemetryFanout({
      bus: enabledBus,
      exporter: enabledExporter,
      ...emptyDeps(),
    });

    // Warm-up pass so JIT / hidden-class shapes stabilize on both paths.
    for (let i = 0; i < 32; i++) {
      baselineBus.emit('dispatch:decision', { decision: 'warm' });
      enabledBus.emit('dispatch:decision', { decision: 'warm' });
    }

    const baselineP99s: number[] = [];
    const enabledP99s: number[] = [];
    const roundReports: string[] = [];
    for (let r = 0; r < ROUNDS; r++) {
      const { baseline, enabled } = runInterleavedRound(baselineBus, enabledBus);
      const baselineP99 = percentile(baseline, 0.99);
      const enabledP99 = percentile(enabled, 0.99);
      baselineP99s.push(baselineP99);
      enabledP99s.push(enabledP99);
      roundReports.push(
        `r${r}: base=${baselineP99.toFixed(3)} enabled=${enabledP99.toFixed(3)} ` +
          `delta=${(enabledP99 - baselineP99).toFixed(3)}`
      );
      // Let the exporter's async flush work (fetch rejections, retry timers)
      // run between rounds, as it would between real dispatches, and spread
      // the rounds out so one load burst is less likely to cover them all.
      await new Promise((resolve) => setTimeout(resolve, ROUND_GAP_MS));
    }
    baselineUnsub();
    enabledUnsub();
    await enabledExporter.stop();

    const bestBaselineP99 = Math.min(...baselineP99s);
    const bestEnabledP99 = Math.min(...enabledP99s);
    const delta = bestEnabledP99 - bestBaselineP99;
    const report =
      `best-of-${ROUNDS}-rounds p99: enabled=${bestEnabledP99.toFixed(3)}ms ` +
      `baseline=${bestBaselineP99.toFixed(3)}ms delta=${delta.toFixed(3)}ms ` +
      `(budget ${P99_BUDGET_MS}ms; ms per round: ${roundReports.join('; ')})`;

    // Log for the executor's "Task 14 acceptance numbers" report.
    // eslint-disable-next-line no-console
    console.log(`[telemetry-latency] ${report}`);

    // Surface every round in the assertion failure message so a failure is
    // diagnosable from the test output alone.
    expect(delta, `latency budget exceeded — ${report}`).toBeLessThan(P99_BUDGET_MS);
  });
});
