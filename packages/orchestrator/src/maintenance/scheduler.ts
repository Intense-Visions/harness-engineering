import type { MaintenanceConfig } from '@harness-engineering/types';
import type { TaskDefinition, MaintenanceStatus, RunResult, ScheduleEntry } from './types';
import type { LeaderElector } from './leader-elector';
import { BUILT_IN_TASKS } from './task-registry';
import { cronMatchesNow } from './cron-matcher';

/**
 * Unified logger interface for all maintenance classes.
 * Matches StructuredLogger's shape.
 */
export interface MaintenanceLogger {
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
  debug?(message: string, context?: Record<string, unknown>): void;
}

/** @deprecated Use MaintenanceLogger instead */
export type SchedulerLogger = MaintenanceLogger;

/** Interface for providing run history to the scheduler's getStatus(). */
export interface RunHistoryProvider {
  getHistory(limit: number, offset: number): RunResult[];
}

export interface MaintenanceSchedulerOptions {
  config: MaintenanceConfig;
  leaderElector: LeaderElector;
  logger: MaintenanceLogger;
  /** Callback invoked when a task is due. The scheduler calls this for each queued task sequentially. */
  onTaskDue: (task: TaskDefinition) => Promise<void>;
  /** Optional history provider for getStatus(). When set, getStatus() reads history from here instead of internal state. */
  historyProvider?: RunHistoryProvider;
}

/**
 * Upper bound on how long {@link MaintenanceScheduler.stop} waits for an
 * evaluation already running. Matches the orchestrator's tick drain bound.
 */
export const MAINTENANCE_STOP_DRAIN_MS = 10_000;

/**
 * MaintenanceScheduler evaluates cron schedules on an interval timer,
 * claims leader election via ClaimManager, and invokes onTaskDue for
 * each task whose schedule matches the current time.
 */
export class MaintenanceScheduler {
  private config: MaintenanceConfig;
  private leaderElector: LeaderElector;
  private logger: MaintenanceLogger;
  private onTaskDue: (task: TaskDefinition) => Promise<void>;
  private historyProvider: RunHistoryProvider | null;

  private resolvedTasks: TaskDefinition[];
  private interval: ReturnType<typeof setInterval> | null = null;
  /**
   * Shutdown latch. stop() clears the interval, but an evaluate() already in
   * flight kept walking its due-task queue and dispatched every remaining task
   * AFTER stop() returned. evaluate() checks this after its leader-claim await
   * and before each task; start() lowers it so a restart runs again.
   */
  private stopped = false;
  /** Every evaluate() still running (a task that outlasts the interval lets two
   *  overlap), so stop() can wait for them to settle. */
  private inFlightEvaluates = new Set<Promise<void>>();
  private isLeader = false;
  private lastLeaderClaim: string | null = null;

  /** Tracks which minute (as epoch-minute) each task last ran to prevent re-runs. */
  private lastRunMinute: Map<string, number> = new Map();

  /** Fallback history when no historyProvider is set (for backward compat in tests). */
  private internalHistory: RunResult[] = [];
  private activeRun: { taskId: string; startedAt: string } | null = null;

  constructor(options: MaintenanceSchedulerOptions) {
    this.config = options.config;
    this.leaderElector = options.leaderElector;
    this.logger = options.logger;
    this.historyProvider = options.historyProvider ?? null;
    this.onTaskDue = options.onTaskDue;

    this.resolvedTasks = this.resolveTasks();
  }

  /**
   * Merge built-in task definitions with config overrides, then append
   * Hermes Phase 2 `customTasks` (also respecting `tasks.<id>.enabled`
   * overrides). Tasks with `enabled: false` are filtered out. Schedule
   * overrides replace the default cron expression.
   */
  private resolveTasks(): TaskDefinition[] {
    const overrides = this.config.tasks ?? {};
    const customs = this.config.customTasks ?? {};

    const merged: TaskDefinition[] = [];

    for (const task of BUILT_IN_TASKS) {
      const override = overrides[task.id];
      if (override?.enabled === false) continue;
      merged.push({
        ...task,
        ...(override?.schedule !== undefined && { schedule: override.schedule }),
      });
    }

    for (const [id, def] of Object.entries(customs)) {
      const override = overrides[id];
      if (override?.enabled === false) continue;
      merged.push({
        id,
        type: def.type,
        description: def.description,
        schedule: override?.schedule ?? def.schedule,
        branch: def.branch,
        ...(def.checkCommand !== undefined && { checkCommand: def.checkCommand }),
        ...(def.checkScript !== undefined && { checkScript: def.checkScript }),
        ...(def.fixSkill !== undefined && { fixSkill: def.fixSkill }),
        ...(def.inlineSkills !== undefined && { inlineSkills: def.inlineSkills }),
        ...(def.inlineSkillsBudgetTokens !== undefined && {
          inlineSkillsBudgetTokens: def.inlineSkillsBudgetTokens,
        }),
        ...(def.contextFrom !== undefined && { contextFrom: def.contextFrom }),
        ...(def.contextFromMaxAgeMinutes !== undefined && {
          contextFromMaxAgeMinutes: def.contextFromMaxAgeMinutes,
        }),
        ...(def.outputRetention !== undefined && { outputRetention: def.outputRetention }),
        ...(def.costCeiling !== undefined && { costCeiling: def.costCeiling }),
        isCustom: true,
      });
    }

    return merged;
  }

  /** Returns the resolved (merged) task list. Useful for testing and dashboard. */
  getResolvedTasks(): readonly TaskDefinition[] {
    return this.resolvedTasks;
  }

  /** Returns the onTaskDue callback for direct invocation (manual trigger). */
  getOnTaskDue(): (task: TaskDefinition) => Promise<void> {
    return this.onTaskDue;
  }

  /**
   * Start the scheduler interval timer.
   * Immediately performs the first evaluation, then repeats every checkIntervalMs.
   */
  start(): void {
    if (this.interval) return; // Already started
    this.stopped = false;

    const intervalMs = this.config.checkIntervalMs ?? 60_000;
    this.logger.info('MaintenanceScheduler starting', {
      intervalMs,
      taskCount: this.resolvedTasks.length,
    });

    // Run immediately, then on interval
    void this.evaluate();
    this.interval = setInterval(() => {
      void this.evaluate();
    }, intervalMs);
  }

  /**
   * Stop the scheduler: clear the interval timer, raise the shutdown latch so no
   * further task is dispatched, then wait for an evaluate() already running to
   * settle, bounded by `drainTimeoutMs`, so its task does not keep running (and
   * reporting) after stop() resolved. A task that outlives the bound is reported
   * as a warning and left to finish on its own; stop() never throws.
   */
  async stop(drainTimeoutMs: number = MAINTENANCE_STOP_DRAIN_MS): Promise<void> {
    this.stopped = true;
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
    this.isLeader = false;
    if (this.inFlightEvaluates.size > 0) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const settled = await Promise.race([
        Promise.allSettled([...this.inFlightEvaluates]).then(() => true),
        new Promise<false>((resolve) => {
          timer = setTimeout(() => resolve(false), drainTimeoutMs);
          timer.unref?.();
        }),
      ]);
      if (timer) clearTimeout(timer);
      if (!settled) {
        this.logger.warn(
          `MaintenanceScheduler stop: in-flight evaluation did not settle within ${drainTimeoutMs}ms; continuing shutdown`
        );
      }
    }
    this.logger.info('MaintenanceScheduler stopped');
  }

  /**
   * Core evaluation loop. Called every checkIntervalMs.
   *
   * 1. Attempt leader claim
   * 2. If leader, evaluate cron for each task
   * 3. Process due tasks sequentially
   */
  async evaluate(now?: Date): Promise<void> {
    const run = this.evaluateOnce(now);
    this.inFlightEvaluates.add(run);
    try {
      await run;
    } finally {
      this.inFlightEvaluates.delete(run);
    }
  }

  private async evaluateOnce(now?: Date): Promise<void> {
    const evalTime = now ?? new Date();

    const isLeader = await this.attemptLeaderClaim(evalTime);
    if (!isLeader || this.stopped) return;

    const epochMinute = Math.floor(evalTime.getTime() / 60_000);
    const queue = this.buildQueue(evalTime, epochMinute);
    await this.processQueue(queue, epochMinute);
  }

  /**
   * Attempt to claim leadership via the configured LeaderElector.
   * Returns true if this instance is the leader.
   */
  private async attemptLeaderClaim(evalTime: Date): Promise<boolean> {
    try {
      const result = await this.leaderElector.electLeader();
      if (!result.ok) {
        this.isLeader = false;
        this.logger.warn('Maintenance leader claim failed', { error: result.error?.message });
        return false;
      }
      if (result.value === 'rejected') {
        this.isLeader = false;
        if (this.logger.debug) {
          this.logger.debug('Not the maintenance leader, skipping evaluation');
        }
        return false;
      }

      this.isLeader = true;
      this.lastLeaderClaim = evalTime.toISOString();
      return true;
    } catch (err) {
      this.isLeader = false;
      this.logger.error('Maintenance leader claim threw', { error: String(err) });
      return false;
    }
  }

  /**
   * Evaluate cron for each task and return those due for execution.
   * Skips tasks that have already run in the current minute.
   */
  private buildQueue(evalTime: Date, epochMinute: number): TaskDefinition[] {
    const queue: TaskDefinition[] = [];

    for (const task of this.resolvedTasks) {
      if (this.lastRunMinute.get(task.id) === epochMinute) continue;

      if (cronMatchesNow(task.schedule, evalTime)) {
        queue.push(task);
      }
    }

    return queue;
  }

  /**
   * Process queued tasks sequentially, invoking onTaskDue for each.
   */
  private async processQueue(queue: TaskDefinition[], epochMinute: number): Promise<void> {
    for (const task of queue) {
      // A stop() that landed while an earlier task ran: dispatch nothing more.
      if (this.stopped) return;
      this.activeRun = { taskId: task.id, startedAt: new Date().toISOString() };

      const startedAt = this.activeRun.startedAt;
      try {
        await this.onTaskDue(task);
        this.lastRunMinute.set(task.id, epochMinute);
      } catch (err) {
        this.logger.error(`Maintenance task ${task.id} failed`, { error: String(err) });
        this.recordRun({
          taskId: task.id,
          startedAt,
          completedAt: new Date().toISOString(),
          status: 'failure',
          findings: 0,
          fixed: 0,
          prUrl: null,
          prUpdated: false,
          error: String(err),
        });
      }

      this.activeRun = null;
    }
  }

  /**
   * Record a completed run result.
   * Kept for backward compat (tests that don't inject historyProvider).
   * In production, the orchestrator records via the reporter directly.
   */
  recordRun(result: RunResult): void {
    this.internalHistory.unshift(result);
    if (this.internalHistory.length > 200) {
      this.internalHistory.length = 200;
    }
  }

  /** Returns the current maintenance status for the dashboard API. */
  getStatus(): MaintenanceStatus {
    // Use historyProvider (reporter) when available; fall back to internal history
    const history = this.historyProvider
      ? this.historyProvider.getHistory(200, 0)
      : this.internalHistory;

    const schedule: ScheduleEntry[] = this.resolvedTasks.map((task) => ({
      taskId: task.id,
      type: task.type,
      nextRun: this.computeNextRun(task.schedule),
      lastRun: history.find((r) => r.taskId === task.id) ?? null,
    }));

    return {
      isLeader: this.isLeader,
      lastLeaderClaim: this.lastLeaderClaim,
      schedule,
      activeRun: this.activeRun,
      history,
    };
  }

  /**
   * Compute a rough next-run ISO string for a cron expression.
   * Scans the next 1440 minutes (24 hours) to find the next match.
   */
  private computeNextRun(cronExpr: string): string {
    const now = new Date();
    // Start from the next minute
    const start = new Date(now);
    start.setSeconds(0, 0);
    start.setMinutes(start.getMinutes() + 1);

    for (let i = 0; i < 1440; i++) {
      const candidate = new Date(start.getTime() + i * 60_000);
      if (cronMatchesNow(cronExpr, candidate)) {
        return candidate.toISOString();
      }
    }

    // Fallback: scan up to 31 days for monthly schedules
    for (let i = 1440; i < 44_640; i++) {
      const candidate = new Date(start.getTime() + i * 60_000);
      if (cronMatchesNow(cronExpr, candidate)) {
        return candidate.toISOString();
      }
    }

    return 'unknown';
  }
}
