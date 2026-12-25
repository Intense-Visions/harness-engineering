/**
 * The roadmap evidence reporter: an opt-in, module-level installable seam
 * (the install pattern of the Waypoint emitter, not its contract).
 *
 * THE HARD INVARIANT (non-adopter invariance): with nothing installed,
 * {@link noteRoadmapWrite} returns at once: no file, no network, no work. A
 * project installs a reporter only by configuring `roadmap.evidence`.
 *
 * When installed, a roadmap write's linked-row changes go out as a partial
 * report in the background, each send bounded by a timeout. Nothing the
 * reporter does can fail or delay the write: every error is caught, recorded
 * and printed once.
 */
import * as path from 'node:path';
import type { Roadmap } from '@harness-engineering/types';
import { linkedRowDiff } from './diff';
import type { RefOutcome } from './ivwork/ref';
import { EVIDENCE_LIMITS } from './types';
import type {
  EvidenceAnswer,
  EvidenceObservation,
  EvidenceReport,
  EvidenceSink,
  EvidenceSkippedRow,
} from './types';

export interface EvidenceReporterOptions {
  projectRoot: string;
  source: string;
  sink: EvidenceSink;
  refOf: (initiative: string) => RefOutcome;
  /** Per send (default 5 s). */
  timeoutMs?: number;
  /** Where once-only notices go (default stderr). */
  warn?: (message: string) => void;
  now?: () => Date;
}

const DEFAULT_TIMEOUT_MS = 5000;
const PREFIX = 'IV Work evidence';

function defaultWarn(message: string): void {
  try {
    process.stderr.write(`${message}\n`);
  } catch {
    // A closed stderr must not fail the write either.
  }
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** The text of a row's own line in a once-only notice. */
function rowLabel(obs: EvidenceObservation): string {
  return obs.name !== undefined ? `"${obs.name}"` : `"${obs.key}"`;
}

/** The abort reason of a send stopped by a flush that ran out of time. */
const FLUSH_ENDED = Symbol('flush ended');

export class EvidenceReporter {
  readonly projectRoot: string;
  readonly source: string;
  private readonly sink: EvidenceSink;
  private readonly refOf: (initiative: string) => RefOutcome;
  private readonly timeoutMs: number;
  private readonly warnFn: (message: string) => void;
  private readonly now: () => Date;
  private readonly told = new Set<string>();
  private readonly pending = new Set<Promise<void>>();
  /** One per pending send, so a flush that runs out of time can stop them. */
  private readonly inFlight = new Set<AbortController>();
  private readonly failureLog: string[] = [];
  private disabledReason: string | null = null;

  constructor(options: EvidenceReporterOptions) {
    this.projectRoot = path.resolve(options.projectRoot);
    this.source = options.source;
    this.sink = options.sink;
    this.refOf = options.refOf;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.warnFn = options.warn ?? defaultWarn;
    this.now = options.now ?? ((): Date => new Date());
  }

  /** Recorded send failures (observable, never thrown). */
  get failures(): readonly string[] {
    return this.failureLog;
  }

  /** Why the reporter stopped sending for this process, or null. */
  get disabled(): string | null {
    return this.disabledReason;
  }

  private tellOnce(message: string): void {
    if (this.told.has(message)) return;
    this.told.add(message);
    this.warnFn(message);
  }

  private tellSkipped(skipped: EvidenceSkippedRow[]): void {
    for (const s of skipped) {
      this.tellOnce(`${PREFIX}: row "${s.name}" (${s.initiative}) isn't reported: ${s.reason}`);
    }
  }

  private tellAnswer(observations: EvidenceObservation[], answer: EvidenceAnswer): void {
    for (const r of answer.results) {
      if (r.result !== 'invalid' && r.result !== 'not_found') continue;
      const obs = observations[r.index];
      if (!obs) continue;
      const why = r.message ? `: ${r.message}` : '';
      this.tellOnce(`${PREFIX}: row ${rowLabel(obs)} (${obs.feature}) was ${r.result}${why}`);
    }
  }

  private fail(err: unknown): void {
    const message = messageOf(err);
    this.failureLog.push(message);
    const code = (err as { code?: unknown }).code;
    if (code === 'workspace_mismatch' || code === 'invalid_key') {
      this.disabledReason = message;
    }
    this.tellOnce(`${PREFIX}: ${message}`);
  }

  private sendInBackground(report: EvidenceReport): void {
    const controller = new AbortController();
    this.inFlight.add(controller);
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    timer.unref?.();
    const work = (async (): Promise<void> => {
      try {
        const answer = await this.sink.send(report, { signal: controller.signal });
        this.tellAnswer(report.observations, answer);
      } catch (err) {
        this.fail(
          !controller.signal.aborted
            ? err
            : controller.signal.reason === FLUSH_ENDED
              ? new Error('no answer before the run ended')
              : new Error(`no answer within ${this.timeoutMs} ms`)
        );
      } finally {
        clearTimeout(timer);
        this.inFlight.delete(controller);
      }
    })();
    this.pending.add(work);
    void work.finally(() => this.pending.delete(work));
  }

  /** Called after a successful roadmap write. Synchronous; never throws. */
  noteWrite(before: Roadmap, after: Roadmap): void {
    if (this.disabledReason !== null) return;
    try {
      const { observations, skipped } = linkedRowDiff(before, after, {
        kind: this.sink.kind,
        refOf: this.refOf,
        observedAt: this.now().toISOString(),
      });
      this.tellSkipped(skipped);
      for (let i = 0; i < observations.length; i += EVIDENCE_LIMITS.observations) {
        this.sendInBackground({
          source: this.source,
          snapshot: false,
          observations: observations.slice(i, i + EVIDENCE_LIMITS.observations),
        });
      }
    } catch (err) {
      this.fail(err);
    }
  }

  /**
   * Wait for pending sends, at most `timeoutMs`. Never rejects. A send still
   * pending at the limit is aborted, so no request (or timer) it holds keeps the
   * process alive after the flush, and its failure is recorded.
   */
  async flush(timeoutMs: number): Promise<void> {
    if (this.pending.size === 0) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    const limit = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        timedOut = true;
        resolve();
      }, timeoutMs);
      timer.unref?.();
    });
    await Promise.race([Promise.allSettled([...this.pending]).then(() => undefined), limit]);
    if (timer) clearTimeout(timer);
    if (!timedOut) return;
    for (const controller of this.inFlight) controller.abort(FLUSH_ENDED);
    // Let the aborted sends settle (and record their failures) before returning.
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

// ---- The process-wide registry ----

const reporters = new Map<string, EvidenceReporter>();

/** Install a reporter for its project. `undefined` / `null` installs nothing. */
export function installEvidenceReporter(reporter: EvidenceReporter | null | undefined): void {
  if (!reporter) return;
  reporters.set(reporter.projectRoot, reporter);
}

/** Remove the reporter of one project. */
export function uninstallEvidenceReporter(projectRoot: string): void {
  reporters.delete(path.resolve(projectRoot));
}

/**
 * The reporter for `projectRoot`, or, with no root given, the only installed
 * one; null when none applies.
 */
export function getEvidenceReporter(projectRoot?: string): EvidenceReporter | null {
  if (reporters.size === 0) return null;
  if (projectRoot !== undefined) return reporters.get(path.resolve(projectRoot)) ?? null;
  if (reporters.size === 1) return reporters.values().next().value ?? null;
  return null;
}

/**
 * The one call the roadmap write seam makes after a successful write. A no-op
 * when no reporter applies (no file, no network); never throws.
 */
export function noteRoadmapWrite(before: Roadmap, after: Roadmap, projectRoot?: string): void {
  if (reporters.size === 0) return;
  try {
    getEvidenceReporter(projectRoot)?.noteWrite(before, after);
  } catch {
    // The reporter already catches; this is the second seatbelt.
  }
}

/** Wait at most `timeoutMs` for every installed reporter's pending sends. */
export async function flushEvidence(timeoutMs = DEFAULT_TIMEOUT_MS): Promise<void> {
  if (reporters.size === 0) return;
  await Promise.all([...reporters.values()].map((r) => r.flush(timeoutMs)));
}

/** Test-only: clears every installed reporter. */
export function resetEvidenceReportersForTests(): void {
  reporters.clear();
}
