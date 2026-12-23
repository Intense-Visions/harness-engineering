import { describe, it, expect, beforeEach, afterEach, type TestOptions } from 'vitest';

const RETRY: TestOptions = { retry: 2 };
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { EventEmitter } from 'node:events';
import { PlanWatcher, planNameMatchesIssue } from '../../src/server/plan-watcher';
import { OrchestratorServer } from '../../src/server/http';
import { InteractionQueue } from '../../src/core/interaction-queue';

/** Poll until a condition is met or timeout expires. */
async function waitFor(
  fn: () => Promise<boolean>,
  timeoutMs = 5000,
  intervalMs = 100
): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

describe('PlanWatcher', () => {
  let plansDir: string;
  let interactionsDir: string;
  let queue: InteractionQueue;
  let watcher: PlanWatcher;

  beforeEach(async () => {
    plansDir = await fs.mkdtemp(path.join(os.tmpdir(), 'plan-watcher-plans-'));
    interactionsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'plan-watcher-int-'));
    queue = new InteractionQueue(interactionsDir);
  });

  afterEach(async () => {
    if (watcher) watcher.stop();
    await fs.rm(plansDir, { recursive: true, force: true });
    await fs.rm(interactionsDir, { recursive: true, force: true });
  });

  it('resolves a pending interaction when a matching plan file is created', RETRY, async () => {
    // Push an interaction for issue "CORE-42"
    await queue.push({
      id: 'int-core42',
      issueId: 'CORE-42',
      type: 'needs-human',
      reasons: ['full-exploration'],
      context: {
        issueTitle: 'CORE-42: Implement feature',
        issueDescription: null,
        specPath: null,
        planPath: null,
        relatedFiles: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      status: 'pending',
    });

    watcher = new PlanWatcher(plansDir, queue);
    watcher.start();

    // Create a plan file that matches the issueId
    await fs.writeFile(
      path.join(plansDir, '2026-04-14-CORE-42-feature-plan.md'),
      '# Plan for CORE-42'
    );

    // Poll until the watcher detects and processes the file
    await waitFor(async () => {
      const list = await queue.list();
      return list.find((i) => i.id === 'int-core42')?.status === 'resolved';
    });

    const interactions = await queue.list();
    const resolved = interactions.find((i) => i.id === 'int-core42');
    expect(resolved?.status).toBe('resolved');
  });

  it('does not resolve interactions for non-matching plan files', async () => {
    await queue.push({
      id: 'int-core99',
      issueId: 'CORE-99',
      type: 'needs-human',
      reasons: ['full-exploration'],
      context: {
        issueTitle: 'CORE-99: Other feature',
        issueDescription: null,
        specPath: null,
        planPath: null,
        relatedFiles: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      status: 'pending',
    });

    watcher = new PlanWatcher(plansDir, queue);
    watcher.start();

    // Create a plan file that does NOT match CORE-99
    await fs.writeFile(
      path.join(plansDir, '2026-04-14-CORE-50-other-plan.md'),
      '# Plan for CORE-50'
    );

    await new Promise((r) => setTimeout(r, 1500));

    const interactions = await queue.list();
    const pending = interactions.find((i) => i.id === 'int-core99');
    expect(pending?.status).toBe('pending');
  });

  it('ignores non-.md files', async () => {
    await queue.push({
      id: 'int-core10',
      issueId: 'CORE-10',
      type: 'needs-human',
      reasons: ['test'],
      context: {
        issueTitle: 'CORE-10',
        issueDescription: null,
        specPath: null,
        planPath: null,
        relatedFiles: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      status: 'pending',
    });

    watcher = new PlanWatcher(plansDir, queue);
    watcher.start();

    await fs.writeFile(path.join(plansDir, 'CORE-10-notes.txt'), 'notes');

    await new Promise((r) => setTimeout(r, 1500));

    const interactions = await queue.list();
    expect(interactions.find((i) => i.id === 'int-core10')?.status).toBe('pending');
  });

  it('resolves on a coalesced directory-level event (macOS FSEvents: change + dir name)', async () => {
    // Deterministic: replay the event shape FSEvents delivers under load instead of
    // waiting on the OS. The created file is NOT named by the event; the watcher
    // must still find it.
    await queue.push({
      id: 'int-core77',
      issueId: 'CORE-77',
      type: 'needs-human',
      reasons: ['test'],
      context: {
        issueTitle: 'CORE-77',
        issueDescription: null,
        specPath: null,
        planPath: null,
        relatedFiles: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      status: 'pending',
    });
    // A plan already on disk at start() is not "new".
    await fs.writeFile(path.join(plansDir, 'old-CORE-77-plan.md'), '# old');

    watcher = new PlanWatcher(plansDir, queue, { pollMs: null });
    watcher.start();
    // Silence the real OS watcher so ONLY the replayed event below can drive the
    // watcher: otherwise a well-behaved `rename` from the OS would mask the bug.
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();
    const onFsEvent = (
      watcher as unknown as { onFsEvent: (t: string, f: string | null) => void }
    ).onFsEvent.bind(watcher);

    onFsEvent('change', path.basename(plansDir));
    await new Promise((r) => setTimeout(r, 100));
    expect((await queue.list()).find((i) => i.id === 'int-core77')?.status).toBe('pending');

    await fs.writeFile(path.join(plansDir, '2026-04-14-CORE-77-plan.md'), '# Plan');
    onFsEvent('change', path.basename(plansDir));

    await waitFor(async () => {
      const list = await queue.list();
      return list.find((i) => i.id === 'int-core77')?.status === 'resolved';
    });
    expect((await queue.list()).find((i) => i.id === 'int-core77')?.status).toBe('resolved');
  });

  it('still resolves when fs.watch delivers no event at all (poll fallback)', async () => {
    await queue.push({
      id: 'int-core88',
      issueId: 'CORE-88',
      type: 'needs-human',
      reasons: ['test'],
      context: {
        issueTitle: 'CORE-88',
        issueDescription: null,
        specPath: null,
        planPath: null,
        relatedFiles: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      status: 'pending',
    });

    watcher = new PlanWatcher(plansDir, queue);
    watcher.start();
    // Simulate a host whose FSEvents queue delivers nothing (observed under load).
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();

    await fs.writeFile(path.join(plansDir, '2026-04-14-CORE-88-plan.md'), '# Plan');

    await waitFor(async () => {
      const list = await queue.list();
      return list.find((i) => i.id === 'int-core88')?.status === 'resolved';
    }, 8000);
    expect((await queue.list()).find((i) => i.id === 'int-core88')?.status).toBe('resolved');
  });

  it('resolves when a plan is overwritten under the same name (tmp file + rename)', async () => {
    await queue.push({
      id: 'int-core66',
      issueId: 'CORE-66',
      type: 'needs-human',
      reasons: ['test'],
      context: {
        issueTitle: 'CORE-66',
        issueDescription: null,
        specPath: null,
        planPath: null,
        relatedFiles: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      status: 'pending',
    });
    const planPath = path.join(plansDir, '2026-04-14-CORE-66-plan.md');
    await fs.writeFile(planPath, '# draft');
    // Pin the existing plan's mtime in the past so the overwrite's mtime differs
    // even on filesystems with coarse timestamps.
    const past = new Date(Date.now() - 60_000);
    await fs.utimes(planPath, past, past);

    watcher = new PlanWatcher(plansDir, queue, { pollMs: null });
    watcher.start();
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();
    const onFsEvent = (
      watcher as unknown as { onFsEvent: (t: string, f: string | null) => void }
    ).onFsEvent.bind(watcher);

    const tmp = path.join(plansDir, '.plan.tmp');
    await fs.writeFile(tmp, '# final');
    await fs.rename(tmp, planPath);
    onFsEvent('rename', path.basename(planPath));

    await waitFor(async () => {
      const list = await queue.list();
      return list.find((i) => i.id === 'int-core66')?.status === 'resolved';
    });
    expect((await queue.list()).find((i) => i.id === 'int-core66')?.status).toBe('resolved');
  });

  it('emits interaction.resolved exactly once for create + append + change in quick succession', async () => {
    const bus = new EventEmitter();
    const emitted: unknown[] = [];
    bus.on('interaction.resolved', (e) => emitted.push(e));
    const busQueue = new InteractionQueue(interactionsDir, bus);
    await busQueue.push({
      id: 'int-core55',
      issueId: 'CORE-55',
      type: 'needs-human',
      reasons: ['test'],
      context: {
        issueTitle: 'CORE-55',
        issueDescription: null,
        specPath: null,
        planPath: null,
        relatedFiles: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      status: 'pending',
    });

    // Widen the read-then-resolve window so overlapping handlers deterministically
    // both read the interaction as pending (the race review6 hit 6/8 times).
    const realListPending = busQueue.listPending.bind(busQueue);
    busQueue.listPending = async () => {
      const result = await realListPending();
      await new Promise((r) => setTimeout(r, 50));
      return result;
    };

    watcher = new PlanWatcher(plansDir, busQueue, { pollMs: null });
    watcher.start();
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();
    const onFsEvent = (
      watcher as unknown as { onFsEvent: (t: string, f: string | null) => void }
    ).onFsEvent.bind(watcher);

    const planPath = path.join(plansDir, '2026-04-14-CORE-55-plan.md');
    await fs.writeFile(planPath, '# Plan');
    onFsEvent('rename', path.basename(planPath));
    // Append, and force a distinct mtime even on coarse-timestamp filesystems.
    await fs.appendFile(planPath, '\nmore');
    const later = new Date(Date.now() + 5_000);
    await fs.utimes(planPath, later, later);
    onFsEvent('change', path.basename(planPath));
    onFsEvent('change', path.basename(plansDir));

    await waitFor(async () => emitted.length > 0);
    // Let any second (duplicate) resolution land before counting.
    await new Promise((r) => setTimeout(r, 300));
    expect(emitted).toHaveLength(1);
    expect((await busQueue.list()).find((i) => i.id === 'int-core55')?.status).toBe('resolved');
  });

  // review6 S6 (survived mutation M18): `onFsEvent` chains every handleNewPlan
  // onto `this.handling` so plans are handled one at a time. The queue's own
  // per-id lock hid a regression to concurrent handling in the test above, so
  // this one stubs the queue and counts overlapping updateStatus calls directly.
  it('handles plans one at a time (no overlapping updateStatus calls)', async () => {
    let active = 0;
    let maxActive = 0;
    const resolved: string[] = [];
    // Like the real queue, a resolved interaction is no longer pending, so a
    // repeat trigger for the same plan finds nothing to resolve.
    const pending = new Map([
      ['int-a', { id: 'int-a', issueId: 'SER-1', status: 'pending' }],
      ['int-b', { id: 'int-b', issueId: 'SER-2', status: 'pending' }],
    ]);
    const stubQueue = {
      listPending: async () => [...pending.values()],
      updateStatus: async (id: string) => {
        active++;
        maxActive = Math.max(maxActive, active);
        // Hold the call open long enough that a concurrent handler would overlap.
        await new Promise((r) => setTimeout(r, 30));
        pending.delete(id);
        resolved.push(id);
        active--;
        return true;
      },
    } as unknown as InteractionQueue;

    watcher = new PlanWatcher(plansDir, stubQueue, { pollMs: null });
    watcher.start();
    // Close the real fs.watch so only the scan below triggers handlers: on Linux
    // inotify delivered extra events for the writes, each a separate trigger.
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();
    // Two new plans in one scan → two handleNewPlan triggers from one event.
    await fs.writeFile(path.join(plansDir, 'SER-1-plan.md'), '# 1');
    await fs.writeFile(path.join(plansDir, 'SER-2-plan.md'), '# 2');
    (watcher as unknown as { onFsEvent: (e: string, f: string | null) => void }).onFsEvent(
      'poll',
      null
    );
    await waitFor(async () => resolved.length === 2);
    // Settle any straggler handler before asserting.
    await (watcher as unknown as { handling: Promise<void> }).handling;

    expect(resolved.sort()).toEqual(['int-a', 'int-b']);
    expect(maxActive).toBe(1);
  });

  // Windows CI (#2767 run 51255979321): one failed resolution was swallowed
  // silently, and the plan was already recorded as seen, so it was never retried
  // and the interaction stayed pending forever.
  it('logs a failed resolution and retries the plan on the next scan', async () => {
    const pending = new Map([['int-r', { id: 'int-r', issueId: 'RETRY-1', status: 'pending' }]]);
    let calls = 0;
    const stubQueue = {
      listPending: async () => [...pending.values()],
      updateStatus: async (id: string) => {
        if (++calls === 1) throw Object.assign(new Error('EPERM: rename'), { code: 'EPERM' });
        pending.delete(id);
        return true;
      },
    } as unknown as InteractionQueue;
    const warnings: unknown[][] = [];
    watcher = new PlanWatcher(plansDir, stubQueue, {
      pollMs: null,
      logger: { warn: (...a: unknown[]) => void warnings.push(a) },
    });
    watcher.start();
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();
    const priv = watcher as unknown as {
      onFsEvent: (e: string, f: string | null) => void;
      handling: Promise<void>;
    };

    await fs.writeFile(path.join(plansDir, 'RETRY-1-plan.md'), '# plan');
    priv.onFsEvent('poll', null);
    await priv.handling;
    expect(calls).toBe(1);
    expect(pending.size).toBe(1);
    expect(warnings).toHaveLength(1);
    expect(String(warnings[0]![0])).toContain('RETRY-1-plan.md');

    // The next scan (a poll tick) retries the same, unchanged plan.
    priv.onFsEvent('poll', null);
    await priv.handling;
    expect(calls).toBe(2);
    expect(pending.size).toBe(0);
  });

  it('stops retrying an unchanged plan after the attempt budget', async () => {
    let calls = 0;
    const stubQueue = {
      listPending: async () => [{ id: 'int-s', issueId: 'STUCK-1', status: 'pending' }],
      updateStatus: async () => {
        calls++;
        throw Object.assign(new Error('EPERM: rename'), { code: 'EPERM' });
      },
    } as unknown as InteractionQueue;
    const warnings: unknown[][] = [];
    watcher = new PlanWatcher(plansDir, stubQueue, {
      pollMs: null,
      logger: { warn: (...a: unknown[]) => void warnings.push(a) },
    });
    watcher.start();
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();
    const priv = watcher as unknown as {
      onFsEvent: (e: string, f: string | null) => void;
      handling: Promise<void>;
    };
    await fs.writeFile(path.join(plansDir, 'STUCK-1-plan.md'), '# plan');
    for (let i = 0; i < 8; i++) {
      priv.onFsEvent('poll', null);
      await priv.handling;
    }
    expect(calls).toBe(5);
    expect(String(warnings.at(-1)![0])).toContain('giving up');
  });

  it('resolves through a real queue whose first rename fails EPERM (the Windows CI failure)', async () => {
    let renames = 0;
    const winQueue = new InteractionQueue(interactionsDir, undefined, {
      renameRetryDelaysMs: [1, 1],
      platform: 'win32',
      rename: async (from, to) => {
        if (++renames === 1) throw Object.assign(new Error('EPERM: rename'), { code: 'EPERM' });
        await fs.rename(from, to);
      },
    });
    await queue.push({
      id: 'int-core77',
      issueId: 'CORE-77',
      type: 'needs-human',
      reasons: ['test'],
      context: {
        issueTitle: 'CORE-77',
        issueDescription: null,
        specPath: null,
        planPath: null,
        relatedFiles: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      status: 'pending',
    });
    watcher = new PlanWatcher(plansDir, winQueue, { pollMs: null });
    watcher.start();
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();
    await fs.writeFile(path.join(plansDir, 'CORE-77-plan.md'), '# plan');
    const priv = watcher as unknown as {
      onFsEvent: (e: string, f: string | null) => void;
      handling: Promise<void>;
    };
    priv.onFsEvent('poll', null);
    await priv.handling;
    expect((await queue.list()).find((i) => i.id === 'int-core77')?.status).toBe('resolved');
  });

  // review9 W4: a plan that has given up must get a fresh budget once it changes.
  it('a changed plan gets a fresh retry budget after giving up', async () => {
    let calls = 0;
    const stubQueue = {
      listPending: async () => [{ id: 'int-f', issueId: 'FRESH-1', status: 'pending' }],
      updateStatus: async () => {
        calls++;
        throw Object.assign(new Error('EPERM: rename'), { code: 'EPERM' });
      },
    } as unknown as InteractionQueue;
    const warnings: unknown[][] = [];
    watcher = new PlanWatcher(plansDir, stubQueue, {
      pollMs: null,
      logger: { warn: (...a: unknown[]) => void warnings.push(a) },
    });
    watcher.start();
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();
    const priv = watcher as unknown as {
      onFsEvent: (e: string, f: string | null) => void;
      handling: Promise<void>;
      failedAttempts: Map<string, unknown>;
    };
    const plan = path.join(plansDir, 'FRESH-1-plan.md');
    const scan = async (n: number) => {
      for (let i = 0; i < n; i++) {
        priv.onFsEvent('poll', null);
        await priv.handling;
      }
    };

    await fs.writeFile(plan, '# v1');
    await scan(8);
    expect(calls).toBe(5); // gave up on v1

    // The plan changes: a new version, a new budget of 5.
    const later = new Date(Date.now() + 60_000);
    await fs.utimes(plan, later, later);
    await scan(8);
    expect(calls).toBe(10);
    expect(String(warnings.at(-1)![0])).toContain('attempt 5/5');
    // One counter entry per plan name, not per version.
    expect(priv.failedAttempts.size).toBe(1);

    // A deleted plan's counter is dropped.
    await fs.rm(plan);
    await scan(1);
    expect(priv.failedAttempts.size).toBe(0);
  });

  // Quality round 3 S-C: a stop() that lands while a plan is being handled
  // (here, during listPending) must leave every interaction pending and emit
  // nothing. Two checks guard it, the watcher's per-interaction abort check and
  // the queue's abort check before it writes; each covers the other.
  it('resolves nothing after stop() lands during plan handling', async () => {
    const bus = new EventEmitter();
    const emitted: unknown[] = [];
    bus.on('interaction.resolved', (e) => emitted.push(e));
    const busQueue = new InteractionQueue(interactionsDir, bus);
    await busQueue.push({
      id: 'int-mid',
      issueId: 'MID-1',
      type: 'needs-human',
      reasons: ['test'],
      context: {
        issueTitle: 'MID-1',
        issueDescription: null,
        specPath: null,
        planPath: null,
        relatedFiles: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      status: 'pending',
    });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let listing!: () => void;
    const listed = new Promise<void>((r) => (listing = r));
    const realListPending = busQueue.listPending.bind(busQueue);
    busQueue.listPending = async () => {
      const pending = await realListPending();
      listing();
      await gate;
      return pending;
    };
    watcher = new PlanWatcher(plansDir, busQueue, { pollMs: null });
    watcher.start();
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();
    await fs.writeFile(path.join(plansDir, 'MID-1-plan.md'), '# plan');
    const priv = watcher as unknown as {
      onFsEvent: (e: string, f: string | null) => void;
      handling: Promise<void>;
    };
    priv.onFsEvent('poll', null);
    await listed;
    watcher.stop();
    release();
    await priv.handling;

    expect((await queue.list()).find((i) => i.id === 'int-mid')?.status).toBe('pending');
    expect(emitted).toEqual([]);
  });

  // review9: the rename backoff widened the window in which a stopped watcher
  // still resolved (and emitted interaction.resolved). After stop(), no retry
  // runs and nothing is emitted.
  it('emits nothing after stop() while a rename retry is backing off', async () => {
    const bus = new EventEmitter();
    const emitted: unknown[] = [];
    bus.on('interaction.resolved', (e) => emitted.push(e));
    let renames = 0;
    let firstRenameFailed!: () => void;
    const failed = new Promise<void>((r) => (firstRenameFailed = r));
    const winQueue = new InteractionQueue(interactionsDir, bus, {
      renameRetryDelaysMs: [200, 200],
      platform: 'win32',
      rename: async (from, to) => {
        if (++renames === 1) {
          firstRenameFailed();
          throw Object.assign(new Error('EPERM: rename'), { code: 'EPERM' });
        }
        await fs.rename(from, to);
      },
    });
    await queue.push({
      id: 'int-stop',
      issueId: 'STOP-1',
      type: 'needs-human',
      reasons: ['test'],
      context: {
        issueTitle: 'STOP-1',
        issueDescription: null,
        specPath: null,
        planPath: null,
        relatedFiles: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      status: 'pending',
    });
    const warnings: unknown[][] = [];
    watcher = new PlanWatcher(plansDir, winQueue, {
      pollMs: null,
      logger: { warn: (...a: unknown[]) => void warnings.push(a) },
    });
    watcher.start();
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();
    await fs.writeFile(path.join(plansDir, 'STOP-1-plan.md'), '# plan');
    const priv = watcher as unknown as {
      onFsEvent: (e: string, f: string | null) => void;
      handling: Promise<void>;
    };
    priv.onFsEvent('poll', null);
    await failed; // the first rename failed; the retry is now backing off
    watcher.stop();
    await priv.handling;
    await new Promise((r) => setTimeout(r, 500));

    expect(renames).toBe(1);
    expect(emitted).toEqual([]);
    expect(warnings).toEqual([]); // a shutdown is not a failure
    expect((await queue.list()).find((i) => i.id === 'int-stop')?.status).toBe('pending');
    expect((await fs.readdir(interactionsDir)).filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('OrchestratorServer passes its structured logger to the plan watcher', async () => {
    const logger = { warn: () => undefined };
    const orch = Object.assign(new EventEmitter(), {
      getSnapshot: () => ({ running: [], retryAttempts: [], claimed: [] }),
    });
    const server = new OrchestratorServer(orch as never, 0, {
      interactionQueue: queue,
      plansDir,
      logger,
    });
    const prevHost = process.env['HOST'];
    process.env['HOST'] = '127.0.0.1';
    try {
      await server.start();
      const pw = (server as unknown as { planWatcher: { logger: unknown } }).planWatcher;
      expect(pw.logger).toBe(logger);
    } finally {
      server.stop();
      if (prevHost === undefined) delete process.env['HOST'];
      else process.env['HOST'] = prevHost;
    }
  });

  // review9 (mutant A5): stop() aborts the watcher's lifecycle signal, so start()
  // must renew it. Otherwise a restarted watcher returns from every plan early
  // and never resolves anything again.
  it('a watcher restarted after stop() resolves plans again', async () => {
    await queue.push({
      id: 'int-restart',
      issueId: 'RESTART-1',
      type: 'needs-human',
      reasons: ['test'],
      context: {
        issueTitle: 'RESTART-1',
        issueDescription: null,
        specPath: null,
        planPath: null,
        relatedFiles: [],
      },
      createdAt: '2026-01-01T00:00:00Z',
      status: 'pending',
    });
    watcher = new PlanWatcher(plansDir, queue, { pollMs: null });
    watcher.start();
    watcher.stop();
    watcher.start();
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();
    await fs.writeFile(path.join(plansDir, 'RESTART-1-plan.md'), '# plan');
    const priv = watcher as unknown as {
      onFsEvent: (e: string, f: string | null) => void;
      handling: Promise<void>;
    };
    priv.onFsEvent('poll', null);
    await priv.handling;
    expect((await queue.list()).find((i) => i.id === 'int-restart')?.status).toBe('resolved');
  });

  // A second start() replaced the fs.watch handle and the poll timer without
  // closing the first ones, which kept polling and kept the process alive.
  it('start() twice keeps one watcher and one poll timer', () => {
    watcher = new PlanWatcher(plansDir, queue);
    watcher.start();
    const priv = watcher as unknown as { watcher: unknown; pollTimer: unknown };
    const firstWatcher = priv.watcher;
    const firstTimer = priv.pollTimer;
    expect(firstWatcher).not.toBeNull();
    expect(firstTimer).not.toBeNull();
    watcher.start();
    expect(priv.watcher).toBe(firstWatcher);
    expect(priv.pollTimer).toBe(firstTimer);
  });

  it('OrchestratorServer.start() without a stop() in between stops the old watcher', async () => {
    const orch = Object.assign(new EventEmitter(), {
      getSnapshot: () => ({ running: [], retryAttempts: [], claimed: [] }),
    });
    const server = new OrchestratorServer(orch as never, 0, { interactionQueue: queue, plansDir });
    const prevHost = process.env['HOST'];
    process.env['HOST'] = '127.0.0.1';
    const pw = () => (server as unknown as { planWatcher: { watcher: unknown } }).planWatcher;
    try {
      await server.start();
      const first = pw();
      expect(first.watcher).not.toBeNull();
      // The second bind fails (the server is already listening); the old
      // watcher must not be left running either way.
      await server.start().catch(() => undefined);
      expect(first.watcher).toBeNull();
    } finally {
      server.stop();
      if (prevHost === undefined) delete process.env['HOST'];
      else process.env['HOST'] = prevHost;
    }
  });

  // A plain substring test resolved CORE-4's interaction when the plan for
  // CORE-42 was written (or edited in place).
  it('resolves only the interaction whose issueId is a whole token of the plan name', async () => {
    for (const [id, issueId] of [
      ['int-4', 'CORE-4'],
      ['int-42', 'CORE-42'],
      ['int-ore', 'ORE-42'],
    ] as const) {
      await queue.push({
        id,
        issueId,
        type: 'needs-human',
        reasons: ['test'],
        context: {
          issueTitle: issueId,
          issueDescription: null,
          specPath: null,
          planPath: null,
          relatedFiles: [],
        },
        createdAt: '2026-01-01T00:00:00Z',
        status: 'pending',
      });
    }
    watcher = new PlanWatcher(plansDir, queue, { pollMs: null });
    watcher.start();
    (watcher as unknown as { watcher: { close(): void } | null }).watcher?.close();
    const priv = watcher as unknown as {
      onFsEvent: (e: string, f: string | null) => void;
      handling: Promise<void>;
    };
    const plan = path.join(plansDir, '2026-04-14-core-42-feature-plan.md');
    await fs.writeFile(plan, '# v1');
    priv.onFsEvent('poll', null);
    await priv.handling;
    // An in-place edit of the same plan is handled again; still no false match.
    const later = new Date(Date.now() + 60_000);
    await fs.utimes(plan, later, later);
    priv.onFsEvent('poll', null);
    await priv.handling;

    const status = async (id: string) => (await queue.list()).find((i) => i.id === id)?.status;
    expect(await status('int-42')).toBe('resolved');
    expect(await status('int-4')).toBe('pending');
    expect(await status('int-ore')).toBe('pending');
  });

  it('planNameMatchesIssue matches whole tokens only', () => {
    expect(planNameMatchesIssue('2026-04-14-CORE-42-plan.md', 'CORE-42')).toBe(true);
    expect(planNameMatchesIssue('CORE-42.md', 'core-42')).toBe(true);
    expect(planNameMatchesIssue('x_CORE-42_y.md', 'CORE-42')).toBe(true);
    expect(planNameMatchesIssue('2026-04-14-CORE-42-plan.md', 'CORE-4')).toBe(false);
    expect(planNameMatchesIssue('2026-04-14-CORE-42-plan.md', 'ORE-42')).toBe(false);
    // A later whole-token occurrence still matches after an embedded one.
    expect(planNameMatchesIssue('CORE-42-and-CORE-4-plan.md', 'CORE-4')).toBe(true);
    expect(planNameMatchesIssue('plan.md', '')).toBe(false);
  });
});
