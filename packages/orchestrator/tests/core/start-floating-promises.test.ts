import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as net from 'node:net';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { Orchestrator } from '../../src/orchestrator';
import { WorkflowConfig, Ok } from '@harness-engineering/types';
import { MockBackend } from '../../src/agent/backends/mock';
import { WorkspaceManager } from '../../src/workspace/manager';
import { noopExecFile } from '../helpers/noop-exec-file';

// Issue #1868: `Orchestrator.start()` launched the HTTP server with
// `void this.server.start()` and the poll loop with `void this.tick()`. Both
// promises were discarded, so a bind failure (EADDRINUSE, or EACCES on Windows)
// or a throwing tick surfaced as a process-level unhandled rejection that no
// test or caller owned. In CI run 33905194260 that alone took a whole job red
// while every test file passed.

let tmpDir: string;

function makeConfig(port: number | null): WorkflowConfig {
  return {
    tracker: { kind: 'mock', activeStates: ['planned'], terminalStates: ['done'] },
    polling: { intervalMs: 60_000 },
    workspace: { root: path.join(tmpDir, '.harness', 'workspaces') },
    hooks: {
      afterCreate: null,
      beforeRun: null,
      afterRun: null,
      beforeRemove: null,
      timeoutMs: 1000,
    },
    agent: {
      backend: 'mock',
      maxConcurrentAgents: 2,
      maxTurns: 3,
      maxRetryBackoffMs: 1000,
      maxRetries: 5,
      maxConcurrentAgentsByState: { planned: 1 },
      turnTimeoutMs: 5000,
      readTimeoutMs: 5000,
      stallTimeoutMs: 5000,
    },
    server: { port },
  } as unknown as WorkflowConfig;
}

function makeTracker(
  fetchCandidateIssues: () => Promise<unknown>
): import('@harness-engineering/core').IssueTrackerClient {
  return {
    fetchCandidateIssues: vi.fn().mockImplementation(fetchCandidateIssues),
    fetchIssuesByStates: vi.fn().mockResolvedValue(Ok([])),
    fetchIssueStatesByIds: vi.fn().mockResolvedValue(Ok(new Map())),
    markIssueComplete: vi.fn().mockResolvedValue(Ok(undefined)),
    claimIssue: vi.fn().mockResolvedValue(Ok(undefined)),
    releaseIssue: vi.fn().mockResolvedValue(Ok(undefined)),
  } as unknown as import('@harness-engineering/core').IssueTrackerClient;
}

/** Let any pending rejection reach the process 'unhandledRejection' hook. */
function flushMacrotasks(): Promise<void> {
  return new Promise((resolve) => setImmediate(() => setImmediate(resolve)));
}

describe('Orchestrator.start() leaves no floating promise (#1868)', () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  let orchestrator: Orchestrator | undefined;
  let blocker: net.Server | undefined;

  beforeEach(() => {
    unhandled.length = 0;
    process.on('unhandledRejection', onUnhandled);
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-1868-'));
    execSync(
      'git init && git config user.email "test@test" && git config user.name "test" && git commit --allow-empty -m "init"',
      { cwd: tmpDir, stdio: 'ignore' }
    );
    fs.mkdirSync(path.join(tmpDir, '.harness', 'workspaces'), { recursive: true });
    vi.spyOn(WorkspaceManager.prototype, 'sweepStaleBranches').mockResolvedValue([]);
  });

  afterEach(async () => {
    await orchestrator?.stop();
    orchestrator = undefined;
    if (blocker) {
      await new Promise<void>((resolve) => blocker!.close(() => resolve()));
      blocker = undefined;
    }
    process.removeListener('unhandledRejection', onUnhandled);
    vi.restoreAllMocks();
    for (let i = 0; i < 3; i++) {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
        break;
      } catch {
        if (i < 2) await new Promise((r) => setTimeout(r, 200));
      }
    }
  });

  it('rejects start() with an attributable bind error when the API port is taken', async () => {
    // Hold a real port on the orchestrator's bind host, then ask the
    // orchestrator to bind the same one. The OS reports EADDRINUSE (EACCES on
    // Windows, where libuv sets SO_EXCLUSIVEADDRUSE). Port 0 + read-back: the
    // port is never guessed (#1827).
    blocker = net.createServer();
    await new Promise<void>((resolve, reject) => {
      blocker!.once('error', reject);
      blocker!.listen(0, '127.0.0.1', () => resolve());
    });
    const takenPort = (blocker.address() as AddressInfo).port;

    const prevHost = process.env['HOST'];
    process.env['HOST'] = '127.0.0.1';
    try {
      orchestrator = new Orchestrator(makeConfig(takenPort), 'Prompt', {
        tracker: makeTracker(() => Promise.resolve(Ok([]))),
        backend: new MockBackend(),
        execFileFn: noopExecFile,
      });

      await expect(orchestrator.start()).rejects.toThrow(
        new RegExp(`Orchestrator API failed to bind 127\\.0\\.0\\.1:${takenPort}`)
      );
    } finally {
      if (prevHost === undefined) delete process.env['HOST'];
      else process.env['HOST'] = prevHost;
    }

    await flushMacrotasks();
    expect(unhandled).toEqual([]);
    // Fail fast: no poll loop was armed behind the failed bind.
    expect((orchestrator as unknown as { interval?: NodeJS.Timeout }).interval).toBeUndefined();
  });

  it('logs a throwing poll tick instead of leaking an unhandled rejection', async () => {
    const boom = new Error('tracker exploded');
    orchestrator = new Orchestrator(makeConfig(null), 'Prompt', {
      tracker: makeTracker(() => Promise.reject(boom)),
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });
    const logger = (orchestrator as unknown as { logger: { error: (...a: unknown[]) => void } })
      .logger;
    const errorSpy = vi.spyOn(logger, 'error');

    await orchestrator.start();

    await vi.waitFor(
      () => {
        expect(errorSpy).toHaveBeenCalledWith(
          'Orchestrator poll tick failed',
          expect.objectContaining({ error: expect.stringContaining('tracker exploded') })
        );
      },
      { timeout: 10_000 }
    );
    await flushMacrotasks();
    expect(unhandled).toEqual([]);
  });

  // Quality round 1 (I1): the test above only proves the INITIAL tick
  // (`void this.runTickLogged()` in start()) is guarded. The scheduled poll tick
  // inside `scheduleNextTick` is a separate call site; reverting it to
  // `void this.tick().finally(...)` left every test green. Here the initial tick
  // succeeds and a LATER, timer-fired tick rejects.
  it('logs a throwing SCHEDULED poll tick (not just the initial one) and keeps polling', async () => {
    const boom = new Error('scheduled tick exploded');
    let calls = 0;
    const config = makeConfig(null);
    (config.polling as { intervalMs: number }).intervalMs = 20;
    orchestrator = new Orchestrator(config, 'Prompt', {
      tracker: makeTracker(() => {
        calls++;
        return calls === 1 ? Promise.resolve(Ok([])) : Promise.reject(boom);
      }),
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });
    const logger = (orchestrator as unknown as { logger: { error: (...a: unknown[]) => void } })
      .logger;
    const errorSpy = vi.spyOn(logger, 'error');

    await orchestrator.start();

    await vi.waitFor(
      () => {
        expect(errorSpy).toHaveBeenCalledWith(
          'Orchestrator poll tick failed',
          expect.objectContaining({ error: expect.stringContaining('scheduled tick exploded') })
        );
        // The loop re-armed after the failed scheduled tick.
        expect(calls).toBeGreaterThanOrEqual(3);
      },
      { timeout: 10_000 }
    );
    await flushMacrotasks();
    expect(unhandled).toEqual([]);
  });
});
