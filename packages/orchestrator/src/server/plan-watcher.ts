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
 * interaction's issueId (case-insensitive comparison).
 */
export interface PlanWatcherOptions {
  /**
   * Fallback rescan period in ms (default {@link PLAN_WATCHER_POLL_MS}). `null`
   * disables polling so a test can prove the `fs.watch` path on its own.
   */
  pollMs?: number | null;
}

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

  constructor(plansDir: string, queue: InteractionQueue, options: PlanWatcherOptions = {}) {
    this.plansDir = plansDir;
    this.queue = queue;
    this.pollMs = options.pollMs === undefined ? PLAN_WATCHER_POLL_MS : options.pollMs;
  }

  /**
   * Start watching the plans directory.
   * Creates the directory if it does not exist.
   */
  start(): void {
    // Ensure directory exists
    fs.mkdirSync(this.plansDir, { recursive: true });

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
        this.handling = this.handling.then(() => this.handleNewPlan(name));
      }
    }
    // Forget deleted plans so a re-created file is handled again.
    this.knownPlans = current;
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
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async handleNewPlan(filename: string): Promise<void> {
    const upperFilename = filename.toUpperCase();

    try {
      const pending = await this.queue.listPending();

      for (const interaction of pending) {
        const upperIssueId = interaction.issueId.toUpperCase();
        if (upperFilename.includes(upperIssueId)) {
          await this.queue.updateStatus(interaction.id, 'resolved');
        }
      }
    } catch {
      // Silently ignore errors -- watcher is best-effort
    }
  }
}
