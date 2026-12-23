import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Orchestrator } from '../../src/orchestrator';
import { WorkflowConfig, Ok } from '@harness-engineering/types';
import { MockBackend } from '../../src/agent/backends/mock';
import { WorkspaceManager } from '../../src/workspace/manager';
import { noopExecFile } from '../helpers/noop-exec-file';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { execSync } from 'node:child_process';

// main CI run 51224186402 (macOS): every orchestrator test passed, but vitest
// failed the run with `EnvironmentTeardownError: Closing rpc while
// "onUserConsoleLog" was pending`, attributed to
// tests/integration/intelligence-pipeline-routing.test.ts. `start()` fires its
// initial tick fire-and-forget (`void this.tick()`) and `stop()` never waited for
// it, so a test (or an embedder) that awaited `stop()` still had a live tick that
// went on logging ("No persisted graph data found…", "Lane read-back on
// startup…") after the environment was torn down. `stop()` must not resolve while
// a tick it could have waited for is still running.

let tmpDir: string;

function createMockConfig(): WorkflowConfig {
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
    server: { port: null },
  } as unknown as WorkflowConfig;
}

function makeTracker(fetchCandidateIssues: () => Promise<unknown>) {
  return {
    fetchCandidateIssues: vi.fn(fetchCandidateIssues),
    fetchIssuesByStates: vi.fn().mockResolvedValue(Ok([])),
    fetchIssueStatesByIds: vi.fn().mockResolvedValue(Ok(new Map())),
    markIssueComplete: vi.fn().mockResolvedValue(Ok(undefined)),
    claimIssue: vi.fn().mockResolvedValue(Ok(undefined)),
    releaseIssue: vi.fn().mockResolvedValue(Ok(undefined)),
  };
}

describe('Orchestrator.stop() drains the in-flight tick', () => {
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-stop-drain-'));
    execSync(
      'git init && git config user.email "test@test" && git config user.name "test" && git commit --allow-empty -m "init"',
      { cwd: tmpDir, stdio: 'ignore' }
    );
    fs.mkdirSync(path.join(tmpDir, '.harness', 'workspaces'), { recursive: true });
    vi.spyOn(WorkspaceManager.prototype, 'sweepStaleBranches').mockResolvedValue([]);
  });

  afterEach(async () => {
    vi.useRealTimers();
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

  it('does not resolve until the initial tick has finished its work', async () => {
    // Delay the tracker so the initial tick is guaranteed to still be running
    // when stop() is called; the rest of the tick runs after this resolves.
    const tracker = makeTracker(
      () => new Promise((resolve) => setTimeout(() => resolve(Ok([])), 300))
    );
    const orchestrator = new Orchestrator(createMockConfig(), 'Prompt', {
      tracker: tracker as unknown as import('@harness-engineering/core').IssueTrackerClient,
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });

    await orchestrator.start();
    const priv = orchestrator as unknown as { tickInProgress: boolean };
    expect(priv.tickInProgress).toBe(true);

    await orchestrator.stop();

    // The tick reached the step that runs only AFTER the delayed tracker call,
    // and it is over: nothing of it can log after stop() resolved.
    expect(tracker.fetchIssueStatesByIds).toHaveBeenCalled();
    expect(priv.tickInProgress).toBe(false);
  }, 20_000);

  it('a tick pinned on a hung call cannot hang stop() (bounded drain)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    const tracker = makeTracker(() => new Promise<never>(() => {}));
    const orchestrator = new Orchestrator(createMockConfig(), 'Prompt', {
      tracker: tracker as unknown as import('@harness-engineering/core').IssueTrackerClient,
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });
    const warn = vi.spyOn(
      (orchestrator as unknown as { logger: { warn: (...a: unknown[]) => void } }).logger,
      'warn'
    );

    await orchestrator.start();
    let stopped = false;
    const stopping = orchestrator.stop().then(() => {
      stopped = true;
    });
    await vi.advanceTimersByTimeAsync(9_000);
    expect(stopped).toBe(false);
    await vi.advanceTimersByTimeAsync(1_500);
    await stopping;
    expect(stopped).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('did not settle'));
  }, 20_000);
});
