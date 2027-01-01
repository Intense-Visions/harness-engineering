import { execFileSync } from 'node:child_process';
import { SignalTimelineStore, type SignalPoint } from '@harness-engineering/signals';
import type { SignalId } from '@harness-engineering/signals';
import type { BoundedList, RollbackDecision } from '@harness-engineering/core';

/** Reads stored daily points for a signal name (empty for unknown/absent). */
export type TimelineReader = (signalName: string) => SignalPoint[];

/**
 * Resolves PR numbers merged within [startIso, nowIso] (inclusive). Incomplete, with the reason,
 * when the window holds more than the resolver reads or the lookup failed.
 */
export type PrResolver = (startIso: string, nowIso: string) => Promise<BoundedList<number>>;

/** Injected clock for deterministic window math. */
export type Clock = () => Date;

/** Config rule shape the sweep consumes (mirrors RollbackSignalRuleSchema). */
export interface SweepSignalRule {
  threshold: number;
  direction: 'above' | 'below';
  window: string;
}

/**
 * Per-signal outcome of a single sweep pass (finding S4: make the breaker's
 * hourly work visible in the Actions log). Emitted for EVERY configured signal
 * — both non-crossings (so a quiet sweep still logs "checked, no crossing") and
 * crossings (with each forwarded PR's resulting action + prUrl).
 */
export interface SweepSignalReport {
  signal: string;
  window: string;
  crossed: boolean;
  /** Decisions for each PR forwarded to evaluate (empty when `crossed` is false). */
  forwarded: {
    pr: number;
    action: RollbackDecision['action'];
    prUrl?: string;
    /** Why no revert was proposed (absent when one was). */
    reasons?: string[];
  }[];
  /** Why the PR lookup is not the whole window (absent when it is). */
  lookupIncomplete?: string;
}

/** Emits a concise per-signal summary line so the hourly sweep is auditable. */
export type SweepReporter = (report: SweepSignalReport) => void;

export interface RollbackSweepDeps {
  readTimeline: TimelineReader;
  resolveMergedPrs: PrResolver;
  evaluate: (pr: number) => Promise<RollbackDecision>;
  now?: Clock;
  /** Optional observability seam; called once per configured signal. */
  report?: SweepReporter;
}

const WINDOW_UNIT_MS = {
  h: 3_600_000,
  d: 86_400_000,
  w: 604_800_000,
} as const satisfies Record<string, number>;

type WindowUnit = keyof typeof WINDOW_UNIT_MS;

/**
 * Parse a lookback window like `"24h"`, `"7d"`, `"2w"` into milliseconds. Single
 * source of truth for both the schema-validation intent and window-start math.
 * Throws on any string not matching `/^\d+[hdw]$/`.
 */
export function parseWindow(window: string): number {
  const match = /^(\d+)([hdw])$/.exec(window);
  if (!match) throw new Error(`invalid window: ${window}`);
  const count = Number.parseInt(match[1] ?? '', 10);
  const unit = match[2] as WindowUnit;
  return count * WINDOW_UNIT_MS[unit];
}

/**
 * Edge-crossing detection over oldest→newest points. A crossing fires only when
 * the immediately prior point is on one side of the threshold and the latest
 * point is on the other — NOT a sustained plateau past the threshold (which
 * would re-fire every sweep). Fewer than two points → no crossing.
 *
 * By design this examines ONLY the most-recent adjacent in-window pair
 * (`.at(-2)` vs `.at(-1)`). Two consequences follow deliberately:
 *   - A crossing immediately followed by a same-window reversal (e.g. over →
 *     back-under before the next sweep) is NOT fired — only the final adjacent
 *     transition is considered, so a self-reverting blip is intentionally
 *     ignored rather than treated as a crossing.
 *   - The "prior point" (`.at(-2)`) is simply the previous stored point, which
 *     may be many calendar days older than the latest when the timeline has gap
 *     days (signals are only recorded on days they were sampled). Adjacency here
 *     means "adjacent in the point series," not "one day apart."
 */
export function detectCrossing(points: SignalPoint[], rule: SweepSignalRule): boolean {
  const prev = points.at(-2);
  const curr = points.at(-1);
  if (!prev || !curr) return false;
  if (rule.direction === 'above') {
    return prev.value < rule.threshold && curr.value >= rule.threshold;
  }
  return prev.value > rule.threshold && curr.value <= rule.threshold;
}

/** ISO timestamp of the window start (`now - window`). */
export function windowStart(now: Date, window: string): string {
  return new Date(now.getTime() - parseWindow(window)).toISOString();
}

/**
 * Keep only points whose `YYYY-MM-DD` date falls within `[windowStart, now]`.
 * Points are `SignalPoint` (date is a `YYYY-MM-DD` string); ISO-date string
 * comparison is order-preserving, so a lexical range check is exact.
 */
export function pointsInWindow(points: SignalPoint[], now: Date, window: string): SignalPoint[] {
  const startDate = windowStart(now, window).slice(0, 10);
  const nowDate = now.toISOString().slice(0, 10);
  return points.filter((p) => p.date >= startDate && p.date <= nowDate);
}

/**
 * Signal arm of the rollback circuit breaker. For each configured signal, read
 * its timeline, restrict to the window, and if the in-window points cross the
 * threshold, resolve the PRs merged in that same window and forward each to the
 * injected `evaluate` (which binds `trigger: 'signal'`). PR de-duplication is
 * NOT this function's job — duplicate suppression is the composer's `harness:
 * rollback`-label idempotency (see composeRevertPr). All seams are injected so
 * this is fully unit-testable without touching real git/gh/timeline.
 *
 * When `deps.report` is provided it is invoked once per configured signal with
 * a `SweepSignalReport` (finding S4) — whether the signal crossed and, for
 * crossings, each forwarded PR's resulting action/prUrl — so the hourly sweep
 * leaves an auditable trail even on a quiet (no-crossing) run.
 */
export async function runRollbackSweep(
  signals: Record<string, SweepSignalRule>,
  deps: RollbackSweepDeps
): Promise<void> {
  const now = (deps.now ?? (() => new Date()))();
  for (const [name, rule] of Object.entries(signals)) {
    const pts = pointsInWindow(deps.readTimeline(name), now, rule.window);
    const crossed = detectCrossing(pts, rule);
    const forwarded: SweepSignalReport['forwarded'] = [];
    let lookupIncomplete: string | undefined;
    if (crossed) {
      const prs = await deps.resolveMergedPrs(windowStart(now, rule.window), now.toISOString());
      if (!prs.complete) lookupIncomplete = prs.reason;
      for (const pr of prs.items) {
        const decision = await deps.evaluate(pr);
        forwarded.push({
          pr,
          action: decision.action,
          ...(decision.prUrl ? { prUrl: decision.prUrl } : {}),
          ...(decision.action !== 'proposed' ? { reasons: decision.reasons } : {}),
        });
      }
    }
    deps.report?.({
      signal: name,
      window: rule.window,
      crossed,
      forwarded,
      ...(lookupIncomplete !== undefined ? { lookupIncomplete } : {}),
    });
  }
}

/**
 * Real timeline reader over `SignalTimelineStore`. Untested-by-design (thin
 * shim); `read` keys straight into the record and returns `[]` for unknown
 * names, so config signal names (arbitrary strings) cast narrowly to `SignalId`
 * at the boundary.
 */
export function createTimelineReader(root: string): TimelineReader {
  const store = new SignalTimelineStore(root);
  return (name) => store.read(name as SignalId);
}

/**
 * Pull requests forwarded per crossing. Each one costs an evaluation and may open a revert PR,
 * so a window that holds more is reported, not read further.
 */
const MAX_PRS_PER_CROSSING = 100;

/** The first line gh printed about a failure, else the error's own first line. */
function failureLine(err: unknown): string {
  const { stderr, message } = err as { stderr?: string; message?: string };
  const text = stderr?.trim() || message || String(err);
  return text.split('\n')[0] ?? text;
}

/**
 * Real PR resolver over `gh pr list` (no shell). Degrade-safe: a gh failure never
 * crashes the sweep, and is reported as a failed lookup, not as an empty window.
 *
 * Honors BOTH ends of the `[startIso, nowIso]` contract with a bounded
 * `merged:<start>..<end>` range so out-of-window PRs are never forwarded to
 * evaluate (finding I1). We deliberately pass the FULL ISO timestamps rather
 * than date-truncating (`.slice(0, 10)`): gh's `merged:` qualifier accepts
 * full `YYYY-MM-DDTHH:MM:SSZ` timestamps, so a 24h window ending at 10:00 does
 * NOT bleed in ~10 extra hours of PRs from 00:00 that a date-only bound would
 * capture. The window is thus honored to the second, not the calendar day.
 */
export function createPrResolver(): PrResolver {
  return async (startIso, nowIso) => {
    try {
      const raw = execFileSync(
        'gh',
        [
          'pr',
          'list',
          '--state',
          'merged',
          '--search',
          `merged:${startIso}..${nowIso}`,
          '--json',
          'number',
          '--limit',
          String(MAX_PRS_PER_CROSSING),
        ],
        { encoding: 'utf-8' }
      );
      const items = (JSON.parse(raw) as { number: number }[]).map((p) => p.number);
      if (items.length < MAX_PRS_PER_CROSSING) return { complete: true, items };
      return {
        complete: false,
        items,
        reason: `PR lookup stopped at its cap of ${MAX_PRS_PER_CROSSING}; any other PR in the window was not evaluated`,
      };
    } catch (err) {
      return { complete: false, items: [], reason: `PR lookup failed: ${failureLine(err)}` };
    }
  };
}
