import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MaintenanceScheduler } from '../../src/maintenance/scheduler';
import { SingleProcessLeaderElector } from '../../src/maintenance/leader-elector';
import type { MaintenanceConfig } from '@harness-engineering/types';
import type { TaskDefinition } from '../../src/maintenance/types';

// Minimal mock for LeaderElector
function createMockLeaderElector(claimResult: 'claimed' | 'rejected' = 'claimed') {
  return {
    electLeader: vi.fn().mockResolvedValue({ ok: true, value: claimResult }),
  };
}

// Minimal mock logger
function createMockLogger() {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };
}

describe('MaintenanceScheduler', () => {
  describe('constructor and config merging', () => {
    it('merges config overrides with built-in task defaults', () => {
      const config: MaintenanceConfig = {
        enabled: true,
        tasks: {
          'arch-violations': { schedule: '0 4 * * *' },
          'dead-code': { enabled: false },
        },
      };

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: createMockLogger() as any,
        onTaskDue: vi.fn(),
      });

      const tasks = scheduler.getResolvedTasks();

      // arch-violations should have overridden schedule
      const arch = tasks.find((t) => t.id === 'arch-violations')!;
      expect(arch.schedule).toBe('0 4 * * *');

      // dead-code should be disabled (filtered out)
      const dead = tasks.find((t) => t.id === 'dead-code');
      expect(dead).toBeUndefined();

      // Others should be present with defaults
      const dep = tasks.find((t) => t.id === 'dep-violations')!;
      expect(dep.schedule).toBe('0 2 * * *');
    });

    it('disables tasks with enabled: false override', () => {
      const config: MaintenanceConfig = {
        enabled: true,
        tasks: {
          'session-cleanup': { enabled: false },
          'perf-baselines': { enabled: false },
        },
      };

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: createMockLogger() as any,
        onTaskDue: vi.fn(),
      });

      const tasks = scheduler.getResolvedTasks();
      expect(tasks.find((t) => t.id === 'session-cleanup')).toBeUndefined();
      expect(tasks.find((t) => t.id === 'perf-baselines')).toBeUndefined();
      // Total should be 22 - 2 = 20 (Phase 4 added the provenance backfill task).
      expect(tasks).toHaveLength(20);
    });

    it('uses all 22 built-in tasks when no overrides are provided', () => {
      const config: MaintenanceConfig = { enabled: true };

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: createMockLogger() as any,
        onTaskDue: vi.fn(),
      });

      expect(scheduler.getResolvedTasks()).toHaveLength(22);
    });

    it('appends Hermes Phase 2 custom tasks after the built-ins', () => {
      const config: MaintenanceConfig = {
        enabled: true,
        customTasks: {
          'weekly-audit': {
            type: 'mechanical-ai',
            description: 'Custom audit',
            schedule: '0 9 * * 1',
            branch: 'harness-maint/weekly-audit',
            checkScript: { path: './bin/audit' },
            fixSkill: 'my-fix-skill',
          },
        },
      };

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: createMockLogger() as any,
        onTaskDue: vi.fn(),
      });

      const tasks = scheduler.getResolvedTasks();
      // 22 built-ins + 1 custom (Phase 4 added the provenance backfill task).
      expect(tasks).toHaveLength(23);
      const custom = tasks.find((t) => t.id === 'weekly-audit');
      expect(custom?.isCustom).toBe(true);
      expect(custom?.fixSkill).toBe('my-fix-skill');
      expect(custom?.checkScript?.path).toBe('./bin/audit');
    });

    it('honors enabled: false override for custom tasks', () => {
      const config: MaintenanceConfig = {
        enabled: true,
        customTasks: {
          'optional-task': {
            type: 'housekeeping',
            description: 'Disabled custom',
            schedule: '0 0 * * *',
            branch: null,
            checkCommand: ['echo'],
          },
        },
        tasks: { 'optional-task': { enabled: false } },
      };

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: createMockLogger() as any,
        onTaskDue: vi.fn(),
      });

      expect(scheduler.getResolvedTasks().find((t) => t.id === 'optional-task')).toBeUndefined();
    });
  });

  describe('leader election', () => {
    it('skips evaluation when leader claim is rejected', async () => {
      const config: MaintenanceConfig = { enabled: true, checkIntervalMs: 60_000 };
      const onTaskDue = vi.fn();
      const leaderElector = createMockLeaderElector('rejected');

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: leaderElector as any,
        logger: createMockLogger() as any,
        onTaskDue,
      });

      // Evaluate at a time when daily-2am tasks would be due
      await scheduler.evaluate(new Date('2026-04-17T02:00:00'));

      expect(leaderElector.electLeader).toHaveBeenCalled();
      expect(onTaskDue).not.toHaveBeenCalled();
    });

    it('proceeds with evaluation when leader claim succeeds', async () => {
      const config: MaintenanceConfig = { enabled: true };
      const onTaskDue = vi.fn().mockResolvedValue(undefined);
      const leaderElector = createMockLeaderElector('claimed');

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: leaderElector as any,
        logger: createMockLogger() as any,
        onTaskDue,
      });

      // 2am daily: arch-violations, dep-violations should be due
      await scheduler.evaluate(new Date('2026-04-17T02:00:00'));

      expect(onTaskDue).toHaveBeenCalled();
      const calledTaskIds = onTaskDue.mock.calls.map((c: any) => c[0].id);
      expect(calledTaskIds).toContain('arch-violations');
      expect(calledTaskIds).toContain('dep-violations');
    });

    it('sets isLeader to false when claim fails with error', async () => {
      const config: MaintenanceConfig = { enabled: true };
      const leaderElector = {
        electLeader: vi.fn().mockResolvedValue({ ok: false, error: { message: 'network error' } }),
      };

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: leaderElector as any,
        logger: createMockLogger() as any,
        onTaskDue: vi.fn(),
      });

      await scheduler.evaluate(new Date('2026-04-17T02:00:00'));

      const status = scheduler.getStatus();
      expect(status.isLeader).toBe(false);
    });

    it('regression: SingleProcessLeaderElector wins leadership without a tracker round-trip', async () => {
      // Reproduces the bug where a single orchestrator using a file-based
      // tracker logged "Not the maintenance leader" forever because the
      // leader-election protocol required the tracker to round-trip a
      // synthetic 'maintenance-leader' issue id, which file-based trackers
      // (e.g. RoadmapTrackerAdapter) do not store.
      const onTaskDue = vi.fn().mockResolvedValue(undefined);
      const scheduler = new MaintenanceScheduler({
        config: { enabled: true },
        leaderElector: new SingleProcessLeaderElector(),
        logger: createMockLogger() as any,
        onTaskDue,
      });

      expect(scheduler.getStatus().isLeader).toBe(false);

      await scheduler.evaluate(new Date('2026-04-17T02:00:00'));

      expect(scheduler.getStatus().isLeader).toBe(true);
      expect(onTaskDue).toHaveBeenCalled();
    });
  });

  describe('cron evaluation and deduplication', () => {
    it('does not re-run a task in the same calendar minute', async () => {
      const config: MaintenanceConfig = { enabled: true };
      const onTaskDue = vi.fn().mockResolvedValue(undefined);

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: createMockLogger() as any,
        onTaskDue,
      });

      const time = new Date('2026-04-17T02:00:00');

      await scheduler.evaluate(time);
      const firstCallCount = onTaskDue.mock.calls.length;
      expect(firstCallCount).toBeGreaterThan(0);

      // Same minute again
      await scheduler.evaluate(time);
      expect(onTaskDue.mock.calls.length).toBe(firstCallCount); // No new calls
    });

    it('runs the task again in the next matching minute', async () => {
      const config: MaintenanceConfig = {
        enabled: true,
        tasks: {
          // Disable all except one for easier counting
          ...Object.fromEntries(
            [
              'arch-violations',
              'dep-violations',
              'doc-drift',
              'security-findings',
              'entropy',
              'traceability',
              'cross-check',
              'dead-code',
              'dependency-health',
              'hotspot-remediation',
              'security-review',
              'perf-check',
              'decay-trends',
              'project-health',
              'stale-constraints',
              'graph-refresh',
              'session-cleanup',
              'perf-baselines',
              'main-sync',
            ].map((id) => [id, { enabled: false }])
          ),
          // Re-enable just one with a per-minute schedule for testing
          'arch-violations': { enabled: true, schedule: '* * * * *' },
        },
      };
      const onTaskDue = vi.fn().mockResolvedValue(undefined);

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: createMockLogger() as any,
        onTaskDue,
      });

      await scheduler.evaluate(new Date('2026-04-17T02:00:00'));
      expect(onTaskDue).toHaveBeenCalledTimes(1);

      await scheduler.evaluate(new Date('2026-04-17T02:01:00'));
      expect(onTaskDue).toHaveBeenCalledTimes(2);
    });
  });

  describe('start and stop lifecycle', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('start() begins interval and stop() clears it', async () => {
      const config: MaintenanceConfig = { enabled: true, checkIntervalMs: 1000 };
      const leaderElector = createMockLeaderElector('rejected'); // Don't actually run tasks
      const logger = createMockLogger();

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: leaderElector as any,
        logger: logger as any,
        onTaskDue: vi.fn(),
      });

      scheduler.start();

      // Should have called evaluate once immediately
      // Wait for the initial evaluate promise
      await vi.advanceTimersByTimeAsync(0);
      expect(leaderElector.electLeader).toHaveBeenCalledTimes(1);

      // Advance past one interval
      await vi.advanceTimersByTimeAsync(1000);
      expect(leaderElector.electLeader).toHaveBeenCalledTimes(2);

      scheduler.stop();

      // No more calls after stop
      await vi.advanceTimersByTimeAsync(5000);
      expect(leaderElector.electLeader).toHaveBeenCalledTimes(2);
    });

    it('start() called twice does not create duplicate intervals', async () => {
      const config: MaintenanceConfig = { enabled: true, checkIntervalMs: 1000 };
      const leaderElector = createMockLeaderElector('rejected');
      const logger = createMockLogger();

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: leaderElector as any,
        logger: logger as any,
        onTaskDue: vi.fn(),
      });

      scheduler.start();
      scheduler.start(); // Second call should be no-op

      await vi.advanceTimersByTimeAsync(0);
      // Only one initial evaluate call, not two
      expect(leaderElector.electLeader).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(1000);
      // One interval tick, not two
      expect(leaderElector.electLeader).toHaveBeenCalledTimes(2);

      scheduler.stop();
    });

    // Quality round 1 sweep: stop() cleared the interval but an evaluate()
    // already walking its due-task queue dispatched every remaining task after
    // stop() returned.
    it('stop() during an evaluate() dispatches no further queued task', async () => {
      const config: MaintenanceConfig = {
        enabled: true,
        tasks: Object.fromEntries(
          new MaintenanceScheduler({
            config: { enabled: true },
            leaderElector: createMockLeaderElector() as any,
            logger: createMockLogger() as any,
            onTaskDue: vi.fn(),
          })
            .getResolvedTasks()
            .map((t) => [t.id, { enabled: false }])
        ),
      };
      config.tasks!['arch-violations'] = { enabled: true, schedule: '* * * * *' };
      config.tasks!['dep-violations'] = { enabled: true, schedule: '* * * * *' };

      const ref: { scheduler?: MaintenanceScheduler } = {};
      const onTaskDue = vi.fn().mockImplementation(async () => {
        // The first task is running when the orchestrator shuts down.
        ref.scheduler!.stop();
      });
      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: createMockLogger() as any,
        onTaskDue,
      });
      ref.scheduler = scheduler;

      await scheduler.evaluate(new Date('2026-04-17T02:00:00'));
      expect(onTaskDue).toHaveBeenCalledTimes(1);
    });

    // stop() resolved while the running task was still going, so the task kept
    // reporting through a torn-down orchestrator. It now waits (bounded).
    describe('stop() drains an evaluation already running', () => {
      function oneTaskConfig(): MaintenanceConfig {
        const config: MaintenanceConfig = {
          enabled: true,
          tasks: Object.fromEntries(
            new MaintenanceScheduler({
              config: { enabled: true },
              leaderElector: createMockLeaderElector() as any,
              logger: createMockLogger() as any,
              onTaskDue: vi.fn(),
            })
              .getResolvedTasks()
              .map((t) => [t.id, { enabled: false }])
          ),
        };
        config.tasks!['arch-violations'] = { enabled: true, schedule: '* * * * *' };
        return config;
      }

      it('resolves only after the running task settles', async () => {
        let release!: () => void;
        const taskDone = vi.fn();
        const scheduler = new MaintenanceScheduler({
          config: oneTaskConfig(),
          leaderElector: createMockLeaderElector() as any,
          logger: createMockLogger() as any,
          onTaskDue: async () => {
            await new Promise<void>((r) => (release = r));
            taskDone();
          },
        });
        const evaluating = scheduler.evaluate(new Date('2026-04-17T02:00:00'));
        await vi.waitFor(() => expect(release).toBeDefined());

        let stopped = false;
        const stopping = scheduler.stop().then(() => (stopped = true));
        await vi.advanceTimersByTimeAsync(100);
        expect(stopped).toBe(false);

        release();
        await stopping;
        expect(taskDone).toHaveBeenCalledTimes(1);
        await evaluating;
      });

      it('gives up after the bound, warns, and still resolves', async () => {
        const logger = createMockLogger();
        let started = false;
        const scheduler = new MaintenanceScheduler({
          config: oneTaskConfig(),
          leaderElector: createMockLeaderElector() as any,
          logger: logger as any,
          onTaskDue: () => {
            started = true;
            return new Promise<void>(() => {}); // never settles
          },
        });
        void scheduler.evaluate(new Date('2026-04-17T02:00:00'));
        await vi.waitFor(() => expect(started).toBe(true));

        let stopped = false;
        const stopping = scheduler.stop(500).then(() => (stopped = true));
        await vi.advanceTimersByTimeAsync(499);
        expect(stopped).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        await stopping;
        expect(logger.warn).toHaveBeenCalledWith(
          expect.stringContaining('did not settle within 500ms')
        );
      });
    });

    // Quality round 2 S3: start() lowers the stop latch, so a scheduler that was
    // stopped and started again evaluates tasks again.
    it('a scheduler restarted after stop() dispatches tasks again', async () => {
      const config: MaintenanceConfig = {
        enabled: true,
        tasks: Object.fromEntries(
          new MaintenanceScheduler({
            config: { enabled: true },
            leaderElector: createMockLeaderElector() as any,
            logger: createMockLogger() as any,
            onTaskDue: vi.fn(),
          })
            .getResolvedTasks()
            .map((t) => [t.id, { enabled: false }])
        ),
      };
      config.tasks!['arch-violations'] = { enabled: true, schedule: '* * * * *' };
      const onTaskDue = vi.fn().mockResolvedValue(undefined);
      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: createMockLogger() as any,
        onTaskDue,
      });

      scheduler.start();
      scheduler.stop();
      await vi.advanceTimersByTimeAsync(0);
      onTaskDue.mockClear();

      scheduler.start();
      await scheduler.evaluate(new Date('2026-04-17T02:00:00'));
      expect(onTaskDue).toHaveBeenCalled();
      scheduler.stop();
    });

    it('stop() sets isLeader to false', async () => {
      const config: MaintenanceConfig = { enabled: true };
      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: createMockLogger() as any,
        onTaskDue: vi.fn().mockResolvedValue(undefined),
      });

      // Manually set leader state by running evaluate
      await scheduler.evaluate(new Date('2026-04-17T02:00:00'));
      expect(scheduler.getStatus().isLeader).toBe(true);

      scheduler.stop();
      expect(scheduler.getStatus().isLeader).toBe(false);
    });
  });

  describe('getStatus', () => {
    it('returns full status with schedule entries', () => {
      const config: MaintenanceConfig = { enabled: true };
      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: createMockLogger() as any,
        onTaskDue: vi.fn(),
      });

      const status = scheduler.getStatus();
      expect(status.isLeader).toBe(false);
      expect(status.lastLeaderClaim).toBeNull();
      expect(status.activeRun).toBeNull();
      expect(status.schedule).toHaveLength(22);
      expect(status.history).toHaveLength(0);

      // Each schedule entry should have a taskId and nextRun
      for (const entry of status.schedule) {
        expect(entry.taskId).toBeTruthy();
        expect(entry.nextRun).toBeTruthy();
        expect(entry.lastRun).toBeNull();
      }
    });

    it('records run results in history', () => {
      const config: MaintenanceConfig = { enabled: true };
      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: createMockLogger() as any,
        onTaskDue: vi.fn(),
      });

      scheduler.recordRun({
        taskId: 'arch-violations',
        startedAt: '2026-04-17T02:00:00Z',
        completedAt: '2026-04-17T02:01:00Z',
        status: 'success',
        findings: 3,
        fixed: 2,
        prUrl: 'https://github.com/example/repo/pull/1',
        prUpdated: false,
      });

      const status = scheduler.getStatus();
      expect(status.history).toHaveLength(1);
      expect(status.history[0]!.taskId).toBe('arch-violations');

      // The schedule entry for arch-violations should now have lastRun
      const archEntry = status.schedule.find((s) => s.taskId === 'arch-violations')!;
      expect(archEntry.lastRun).not.toBeNull();
      expect(archEntry.lastRun!.status).toBe('success');
    });
  });

  describe('error handling', () => {
    it('continues processing queue when a task callback throws', async () => {
      const config: MaintenanceConfig = {
        enabled: true,
        tasks: {
          // Enable only two tasks for easier testing
          ...Object.fromEntries(
            [
              'doc-drift',
              'security-findings',
              'entropy',
              'traceability',
              'cross-check',
              'dead-code',
              'dependency-health',
              'hotspot-remediation',
              'security-review',
              'perf-check',
              'decay-trends',
              'project-health',
              'stale-constraints',
              'graph-refresh',
              'session-cleanup',
              'perf-baselines',
            ].map((id) => [id, { enabled: false }])
          ),
        },
      };
      const callOrder: string[] = [];
      const onTaskDue = vi.fn().mockImplementation(async (task: TaskDefinition) => {
        callOrder.push(task.id);
        if (task.id === 'arch-violations') {
          throw new Error('simulated failure');
        }
      });
      const logger = createMockLogger();

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: createMockLeaderElector() as any,
        logger: logger as any,
        onTaskDue,
      });

      // Both arch-violations and dep-violations are due at 2am
      await scheduler.evaluate(new Date('2026-04-17T02:00:00'));

      // Both tasks should have been attempted despite first one throwing
      expect(callOrder).toContain('arch-violations');
      expect(callOrder).toContain('dep-violations');
      expect(logger.error).toHaveBeenCalled();

      // Failed task should be recorded in history
      const status = scheduler.getStatus();
      const failedRun = status.history.find((r) => r.taskId === 'arch-violations');
      expect(failedRun).toBeDefined();
      expect(failedRun!.status).toBe('failure');
      expect(failedRun!.error).toContain('simulated failure');
    });

    it('handles electLeader throwing an exception', async () => {
      const config: MaintenanceConfig = { enabled: true };
      const leaderElector = {
        electLeader: vi.fn().mockRejectedValue(new Error('connection lost')),
      };
      const logger = createMockLogger();
      const onTaskDue = vi.fn();

      const scheduler = new MaintenanceScheduler({
        config,
        leaderElector: leaderElector as any,
        logger: logger as any,
        onTaskDue,
      });

      // Should not throw
      await scheduler.evaluate(new Date('2026-04-17T02:00:00'));

      expect(onTaskDue).not.toHaveBeenCalled();
      expect(logger.error).toHaveBeenCalled();
    });
  });
});
