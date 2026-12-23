import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { Orchestrator } from '../../src/orchestrator';
import { WorkflowConfig, Ok } from '@harness-engineering/types';
import { MockBackend } from '../../src/agent/backends/mock';
import { WorkspaceManager } from '../../src/workspace/manager';
import { MaintenanceScheduler } from '../../src/maintenance/scheduler';
import { noopExecFile } from '../helpers/noop-exec-file';

// Orchestrator-level wiring for the queue/teardown fixes: start() sweeps the
// interaction queue's orphaned temp files, and stop() waits for the maintenance
// scheduler's drain instead of firing it and moving on.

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

/** Fails fast instead of hanging the suite when `p` never settles. */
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

describe('Orchestrator: queue and teardown wiring', () => {
  let orchestrator: Orchestrator;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-orch-teardown-'));
    execSync(
      'git init && git config user.email "test@test" && git config user.name "test" && git commit --allow-empty -m "init"',
      { cwd: tmpDir, stdio: 'ignore' }
    );
    fs.mkdirSync(path.join(tmpDir, '.harness', 'workspaces'), { recursive: true });
    vi.spyOn(WorkspaceManager.prototype, 'sweepStaleBranches').mockResolvedValue([]);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await orchestrator.stop();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('start() removes interaction-queue temp files a crashed process left behind', async () => {
    const interactions = path.join(tmpDir, '.harness', 'interactions');
    fs.mkdirSync(interactions, { recursive: true });
    const orphan = path.join(interactions, 'int-x.json.999.1700000000000.1.tmp');
    fs.writeFileSync(orphan, '{"id":');
    const longAgo = new Date(Date.now() - 10 * 60_000);
    fs.utimesSync(orphan, longAgo, longAgo);

    orchestrator = new Orchestrator(makeConfig(null), 'Prompt', {
      tracker: makeTracker(),
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });
    await orchestrator.start();
    await vi.waitFor(() => expect(fs.existsSync(orphan)).toBe(false), { timeout: 10_000 });
  }, 20_000);

  it('stop() waits for the maintenance scheduler to drain', async () => {
    const config = makeConfig(null);
    (config as unknown as { maintenance: unknown }).maintenance = { enabled: true };
    orchestrator = new Orchestrator(config, 'Prompt', {
      tracker: makeTracker(),
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });
    await orchestrator.start();

    let release!: () => void;
    const drained = new Promise<void>((r) => (release = r));
    const realStop = MaintenanceScheduler.prototype.stop;
    vi.spyOn(MaintenanceScheduler.prototype, 'stop').mockImplementation(async function (
      this: MaintenanceScheduler
    ) {
      await realStop.call(this);
      await drained;
    });

    let stopped = false;
    const stopping = orchestrator.stop().then(() => (stopped = true));
    await vi.waitFor(() => expect(MaintenanceScheduler.prototype.stop).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(stopped).toBe(false);
    release();
    await stopping;
    expect(stopped).toBe(true);
  }, 20_000);
});
