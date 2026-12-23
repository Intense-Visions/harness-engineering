import * as fs from 'node:fs';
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
export class PlanWatcher {
  private plansDir: string;
  private queue: InteractionQueue;
  private watcher: fs.FSWatcher | null = null;
  /** `.md` files present at the last scan; a plan is "new" when it is not in here. */
  private knownPlans = new Set<string>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  constructor(plansDir: string, queue: InteractionQueue) {
    this.plansDir = plansDir;
    this.queue = queue;
  }

  /**
   * Start watching the plans directory.
   * Creates the directory if it does not exist.
   */
  start(): void {
    // Ensure directory exists
    fs.mkdirSync(this.plansDir, { recursive: true });

    // Plans already on disk are not "new"; only files that appear afterwards are.
    this.knownPlans = new Set(this.listPlans());
    this.watcher = fs.watch(this.plansDir, (eventType, filename) => {
      this.onFsEvent(eventType, filename);
    });
    this.pollTimer = setInterval(() => this.onFsEvent('poll', null), PLAN_WATCHER_POLL_MS);
    this.pollTimer.unref?.();
  }

  /**
   * Any event in the directory triggers a rescan. The event's own `filename` is
   * NOT trusted to name the new file: macOS FSEvents coalesces bursts and then
   * reports a `change` against the watched directory's own name instead of a
   * `rename` for the created file, so filtering on `rename` + `*.md` silently
   * missed new plans (and their interactions never resolved).
   */
  private onFsEvent(_eventType: string, _filename: string | null): void {
    const current = new Set(this.listPlans());
    for (const name of current) {
      if (!this.knownPlans.has(name)) {
        void this.handleNewPlan(name);
      }
    }
    // Forget deleted plans so a re-created file is handled again.
    this.knownPlans = current;
  }

  private listPlans(): string[] {
    try {
      return fs
        .readdirSync(this.plansDir, { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith('.md'))
        .map((e) => e.name);
    } catch {
      return [];
    }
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
