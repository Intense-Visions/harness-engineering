import * as fs from 'node:fs';
import * as path from 'node:path';
import type { InteractionQueue } from '../core/interaction-queue';

/**
 * Fallback rescan period. `fs.watch` is not guaranteed to deliver: on a loaded
 * macOS host FSEvents was observed delivering NOTHING for 15 s+, so the watcher
 * also rescans on a timer. A rescan is one `readdir`, so this is cheap.
 */
const PLAN_WATCHER_POLL_MS = 2_000;

/**
 * Watches the plans directory for new .md files and auto-resolves
 * matching pending interactions in the InteractionQueue.
 *
 * A plan file "matches" an interaction if the filename contains the
 * interaction's issueId as a whole token: case-insensitive, and with no letter
 * or digit directly before or after it (see {@link planNameMatchesIssue}). So
 * `2026-04-14-CORE-42-plan.md` matches `CORE-42` but not `CORE-4` or `ORE-42`.
 */
export interface PlanWatcherOptions {
  /**
   * Fallback rescan period in ms (default {@link PLAN_WATCHER_POLL_MS}). `null`
   * disables polling so a test can prove the `fs.watch` path on its own.
   */
  pollMs?: number | null;
  /** Where a failed plan handling is reported. The orchestrator passes its
   *  StructuredLogger; defaults to `console`. */
  logger?: PlanWatcherLogger;
}

/** The slice of StructuredLogger (or `console`) PlanWatcher reports to. */
export interface PlanWatcherLogger {
  warn(message: string, context?: Record<string, unknown>): void;
}

/**
 * Whether plan file `filename` names issue `issueId`: the id occurs in the name
 * (case-insensitively) with no letter or digit immediately before or after it.
 * A plain substring test resolved the interaction for `CORE-4` when the plan for
 * `CORE-42` was written. An empty id never matches.
 */
export function planNameMatchesIssue(filename: string, issueId: string): boolean {
  if (issueId.length === 0) return false;
  const name = filename.toUpperCase();
  const id = issueId.toUpperCase();
  const isAlnum = (ch: string | undefined): boolean => ch !== undefined && /[A-Z0-9]/.test(ch);
  for (let at = name.indexOf(id); at !== -1; at = name.indexOf(id, at + 1)) {
    if (!isAlnum(name[at - 1]) && !isAlnum(name[at + id.length])) return true;
  }
  return false;
}

/** A plan whose handling failed is retried on later scans, at most this many
 *  attempts in all, then reported once and left alone until it changes again. */
const PLAN_MAX_ATTEMPTS = 5;

export class PlanWatcher {
  private plansDir: string;
  private queue: InteractionQueue;
  private pollMs: number | null;
  private watcher: fs.FSWatcher | null = null;
  /**
   * `.md` files present at the last scan, with the mtime seen then. A plan is
   * handled when its name is new OR its mtime changed: a plan overwritten under
   * the same name (write tmp file, rename over the plan) must still resolve, as
   * it did when the watcher acted on every `rename` event.
   */
  private knownPlans = new Map<string, number>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  /**
   * Plans are handled one at a time. A plan created and then appended to yields
   * two triggers (new name, then new mtime); run concurrently, both handlers saw
   * the interaction pending and both resolved it, emitting twice.
   */
  private handling: Promise<void> = Promise.resolve();
  private logger: PlanWatcherLogger;
  /** Failed attempts per plan name, for the mtime they were made against. A
   *  changed plan (new mtime) starts a fresh budget; the entry is dropped when
   *  the plan is handled successfully or disappears. One entry per plan name. */
  private failedAttempts = new Map<string, { mtimeMs: number; attempts: number }>();
  /** Aborted by stop(): no handling starts, and no rename retry runs, after it.
   *  A resolution whose rename already landed still emits. */
  private lifecycle = new AbortController();

  constructor(plansDir: string, queue: InteractionQueue, options: PlanWatcherOptions = {}) {
    this.plansDir = plansDir;
    this.queue = queue;
    this.pollMs = options.pollMs === undefined ? PLAN_WATCHER_POLL_MS : options.pollMs;
    this.logger = options.logger ?? console;
  }

  /**
   * Start watching the plans directory.
   * Creates the directory if it does not exist.
   */
  start(): void {
    // Idempotent: a second start() while running would otherwise replace the
    // watcher and the poll timer and leak the first ones (a live fs.watch handle
    // keeps the process alive). stop() clears both, so a restart still works.
    if (this.watcher !== null || this.pollTimer !== null) return;
    // Ensure directory exists
    fs.mkdirSync(this.plansDir, { recursive: true });

    this.lifecycle = new AbortController();
    // Plans already on disk are not "new"; only files that appear (or change) afterwards are.
    this.knownPlans = this.scanPlans();
    this.watcher = fs.watch(this.plansDir, (eventType, filename) => {
      this.onFsEvent(eventType, filename);
    });
    if (this.pollMs !== null) {
      this.pollTimer = setInterval(() => this.onFsEvent('poll', null), this.pollMs);
      this.pollTimer.unref?.();
    }
  }

  /**
   * Any event in the directory triggers a rescan. The event's own `filename` is
   * NOT trusted to name the new file: macOS FSEvents coalesces bursts and then
   * reports a `change` against the watched directory's own name instead of a
   * `rename` for the created file, so filtering on `rename` + `*.md` silently
   * missed new plans (and their interactions never resolved).
   */
  private onFsEvent(_eventType: string, _filename: string | null): void {
    const current = this.scanPlans();
    for (const [name, mtimeMs] of current) {
      if (this.knownPlans.get(name) !== mtimeMs) {
        this.handling = this.handling.then(() => this.handleNewPlan(name, mtimeMs));
      }
    }
    // Forget deleted plans so a re-created file is handled again.
    this.knownPlans = current;
    for (const name of this.failedAttempts.keys()) {
      if (!current.has(name)) this.failedAttempts.delete(name);
    }
  }

  private scanPlans(): Map<string, number> {
    const plans = new Map<string, number>();
    let names: string[];
    try {
      names = fs
        .readdirSync(this.plansDir, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith('.md'))
        .map((e) => e.name);
    } catch {
      return plans;
    }
    for (const name of names) {
      try {
        plans.set(name, fs.statSync(path.join(this.plansDir, name)).mtimeMs);
      } catch {
        // Removed between readdir and stat: not a plan any more.
      }
    }
    return plans;
  }

  /**
   * Stop watching.
   */
  stop(): void {
    this.lifecycle.abort();
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async handleNewPlan(filename: string, mtimeMs: number): Promise<void> {
    const signal = this.lifecycle.signal;
    if (signal.aborted) return;

    try {
      const pending = await this.queue.listPending();

      for (const interaction of pending) {
        if (signal.aborted) return;
        if (planNameMatchesIssue(filename, interaction.issueId)) {
          await this.queue.updateStatus(interaction.id, 'resolved', { signal });
        }
      }
      this.failedAttempts.delete(filename);
    } catch (err) {
      // Stopped mid-handling: not a failure, and nothing to retry.
      if (signal.aborted) return;
      // Never swallow silently: a lost resolution leaves the interaction pending
      // forever. Forget the plan so the next scan (poll or fs event) treats it as
      // new and retries, up to PLAN_MAX_ATTEMPTS per plan version.
      const prev = this.failedAttempts.get(filename);
      const attempts = prev && prev.mtimeMs === mtimeMs ? prev.attempts + 1 : 1;
      const retrying = attempts < PLAN_MAX_ATTEMPTS;
      this.failedAttempts.set(filename, { mtimeMs, attempts });
      if (retrying) this.knownPlans.delete(filename);
      this.logger.warn(
        `[plan-watcher] handling plan ${filename} failed (attempt ${attempts}/${PLAN_MAX_ATTEMPTS}` +
          `${retrying ? ', will retry on the next scan' : ', giving up until the plan changes'})`,
        { error: String(err), ...(err instanceof Error && err.stack ? { stack: err.stack } : {}) }
      );
    }
  }
}
