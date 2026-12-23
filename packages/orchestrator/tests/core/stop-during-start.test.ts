import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { Orchestrator } from '../../src/orchestrator';
import { WorkflowConfig, Ok } from '@harness-engineering/types';
import { MockBackend } from '../../src/agent/backends/mock';
import { WorkspaceManager } from '../../src/workspace/manager';
import { OrchestratorServer } from '../../src/server/http';
import { noopExecFile } from '../helpers/noop-exec-file';

// Quality round 1 (I3): `start()` awaits several times (API bind, local-model
// probe, claim manager, startup reconciliation) before it arms the poll timer and
// the heartbeat, and it lowered the shutdown latch (`stopRequested = false`) only
// AFTER those awaits. So `const s = o.start(); await o.stop(); await s;` ended
// with the poll timer and heartbeat armed, the latch down, and the loop polling a
// "stopped" orchestrator forever.
//
// Contract (documented on Orchestrator.start): stop wins. start() unwinds what it
// started, arms nothing, and RESOLVES (a shutdown during startup is not a
// startup failure).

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

function makeTracker(): import('@harness-engineering/core').IssueTrackerClient {
  return {
    fetchCandidateIssues: vi.fn().mockResolvedValue(Ok([])),
    fetchIssuesByStates: vi.fn().mockResolvedValue(Ok([])),
    fetchIssueStatesByIds: vi.fn().mockResolvedValue(Ok(new Map())),
    markIssueComplete: vi.fn().mockResolvedValue(Ok(undefined)),
    claimIssue: vi.fn().mockResolvedValue(Ok(undefined)),
    releaseIssue: vi.fn().mockResolvedValue(Ok(undefined)),
  } as unknown as import('@harness-engineering/core').IssueTrackerClient;
}

type Priv = {
  interval?: NodeJS.Timeout;
  heartbeatInterval?: NodeJS.Timeout;
  stopRequested: boolean;
};

describe('Orchestrator: stop() while start() is still running', () => {
  let orchestrator: Orchestrator;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-qr1-stop-during-start-'));
    execSync(
      'git init && git config user.email "test@test" && git config user.name "test" && git commit --allow-empty -m "init"',
      { cwd: tmpDir, stdio: 'ignore' }
    );
    fs.mkdirSync(path.join(tmpDir, '.harness', 'workspaces'), { recursive: true });
    vi.spyOn(WorkspaceManager.prototype, 'sweepStaleBranches').mockResolvedValue([]);
  });

  afterEach(async () => {
    // Defuse anything the defect left armed so the suite can exit.
    const priv = orchestrator as unknown as Priv;
    if (priv.interval) clearTimeout(priv.interval);
    if (priv.heartbeatInterval) clearInterval(priv.heartbeatInterval);
    await orchestrator.stop();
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

  it('a stop() during start() leaves nothing armed, and start() resolves', async () => {
    orchestrator = new Orchestrator(makeConfig(null), 'Prompt', {
      tracker: makeTracker(),
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });

    const starting = orchestrator.start();
    await orchestrator.stop();
    // Stop wins: start() resolves rather than rejecting.
    await expect(starting).resolves.toBeUndefined();

    const priv = orchestrator as unknown as Priv;
    expect(priv.interval).toBeUndefined();
    expect(priv.heartbeatInterval).toBeUndefined();
    expect(priv.stopRequested).toBe(true);
  }, 20_000);

  it('a stop() during the API bind closes the server start() brought up', async () => {
    // Hold the bind open until stop() has run, so the server finishes binding
    // AFTER stop()'s teardown — the window where only start() can clean it up.
    let releaseBind!: () => void;
    const bindGate = new Promise<void>((r) => (releaseBind = r));
    const realStart = OrchestratorServer.prototype.start;
    vi.spyOn(OrchestratorServer.prototype, 'start').mockImplementation(async function (
      this: OrchestratorServer
    ) {
      await bindGate;
      return realStart.call(this);
    });
    const stopSpy = vi.spyOn(OrchestratorServer.prototype, 'stop');

    const prevHost = process.env['HOST'];
    process.env['HOST'] = '127.0.0.1';
    try {
      orchestrator = new Orchestrator(makeConfig(0), 'Prompt', {
        tracker: makeTracker(),
        backend: new MockBackend(),
        execFileFn: noopExecFile,
      });
      const starting = orchestrator.start();
      const stopping = orchestrator.stop();
      await stopping;
      const stopsBeforeBind = stopSpy.mock.calls.length;
      releaseBind();
      await expect(starting).resolves.toBeUndefined();

      // start() re-ran the teardown after its server finished binding.
      expect(stopSpy.mock.calls.length).toBeGreaterThan(stopsBeforeBind);
      const server = (orchestrator as unknown as { server: { httpServer: { listening: boolean } } })
        .server;
      expect(server.httpServer.listening).toBe(false);
      const priv = orchestrator as unknown as Priv;
      expect(priv.interval).toBeUndefined();
      expect(priv.heartbeatInterval).toBeUndefined();
    } finally {
      if (prevHost === undefined) delete process.env['HOST'];
      else process.env['HOST'] = prevHost;
    }
  }, 20_000);

  it('a start() after a completed stop() still arms the loop (latch is lowered)', async () => {
    orchestrator = new Orchestrator(makeConfig(null), 'Prompt', {
      tracker: makeTracker(),
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });
    const first = orchestrator.start();
    await orchestrator.stop();
    await first;

    await orchestrator.start();
    const priv = orchestrator as unknown as Priv;
    expect(priv.stopRequested).toBe(false);
    expect(priv.interval).toBeDefined();
    expect(priv.heartbeatInterval).toBeDefined();
  }, 20_000);
});
