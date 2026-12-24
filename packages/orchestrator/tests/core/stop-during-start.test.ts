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
import { MaintenanceReporter } from '../../src/maintenance/reporter';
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

/** Fails fast instead of hanging the suite when `p` never settles. */
function within<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} did not settle within ${ms}ms`)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

async function withLoopbackHost<T>(fn: () => Promise<T>): Promise<T> {
  const prevHost = process.env['HOST'];
  process.env['HOST'] = '127.0.0.1';
  try {
    return await fn();
  } finally {
    if (prevHost === undefined) delete process.env['HOST'];
    else process.env['HOST'] = prevHost;
  }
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

function fakeResolver() {
  const r = {
    running: false,
    start: async () => {
      r.running = true;
    },
    stop: () => {
      r.running = false;
    },
    refresh: () => undefined,
    onStatusChange: () => () => undefined,
    resolveModel: () => null,
    getStatus: () => ({
      available: false,
      resolved: null,
      configured: [],
      detected: [],
      lastProbeAt: null,
      lastError: null,
      warnings: [],
    }),
  };
  return r;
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

  // review9 #3: Node cancels a bind when the server is closed between listen()
  // and 'listening'. It emits 'close' and never 'listening' or 'error', so the
  // bind promise, and start() with it, never settled. Real server, port 0.
  it('OrchestratorServer.start() settles when the server is closed mid-bind', async () => {
    await withLoopbackHost(async () => {
      orchestrator = new Orchestrator(makeConfig(0), 'Prompt', {
        tracker: makeTracker(),
        backend: new MockBackend(),
        execFileFn: noopExecFile,
      });
      const server = (orchestrator as unknown as { server: OrchestratorServer }).server;
      const binding = server.start();
      server.stop(); // before the async bind completes
      await expect(within(binding, 5_000, 'server.start()')).rejects.toThrow(
        /closed before it bound/
      );
    });
  }, 20_000);

  // Quality round 3 S-B (mutant N7): the close listener is registered with
  // `.on`, not `.once`. A stale 'close' (from an earlier stop()) returns early
  // without rejecting; under `.once` it would also consume the listener, and the
  // real close of a mid-bind stop() would then find none: start() would hang.
  it('a stale close does not use up the listener a real mid-bind stop() needs', async () => {
    await withLoopbackHost(async () => {
      orchestrator = new Orchestrator(makeConfig(0), 'Prompt', {
        tracker: makeTracker(),
        backend: new MockBackend(),
        execFileFn: noopExecFile,
      });
      const server = (orchestrator as unknown as { server: OrchestratorServer }).server;
      const httpServer = (server as unknown as { httpServer: import('node:http').Server })
        .httpServer;
      const binding = server.start();
      httpServer.emit('close'); // stale: no stop() since this start()
      server.stop(); // a real stop before the async bind completes
      await expect(within(binding, 5_000, 'server.start()')).rejects.toThrow(
        /closed before it bound/
      );
    });
  }, 20_000);

  it('start() resolves when stop() lands during a real bind (no hang)', async () => {
    await withLoopbackHost(async () => {
      orchestrator = new Orchestrator(makeConfig(0), 'Prompt', {
        tracker: makeTracker(),
        backend: new MockBackend(),
        execFileFn: noopExecFile,
      });
      const starting = orchestrator.start();
      await orchestrator.stop();
      await expect(within(starting, 5_000, 'start()')).resolves.toBeUndefined();
      const priv = orchestrator as unknown as Priv;
      expect(priv.interval).toBeUndefined();
      expect(priv.heartbeatInterval).toBeUndefined();
      const http = (orchestrator as unknown as { server: { httpServer: { listening: boolean } } })
        .server.httpServer;
      expect(http.listening).toBe(false);
    });
  }, 20_000);

  // review9 #2 + quality round 2 S1: start A is abandoning (waiting for the
  // stop in flight) when a newer start B begins. Neither A's re-run of stop()
  // nor the in-flight stop's teardown tail may tear down B: with a server, a
  // maintenance scheduler and a resolver, all three must still be up at the end.
  it('an abandoning start() and the in-flight stop() leave a newer start() intact', async () => {
    await withLoopbackHost(async () => {
      const config = makeConfig(0);
      (config as unknown as { maintenance: unknown }).maintenance = { enabled: true };
      orchestrator = new Orchestrator(config, 'Prompt', {
        tracker: makeTracker(),
        backend: new MockBackend(),
        execFileFn: noopExecFile,
      });
      const resolver = fakeResolver();
      const o = orchestrator as unknown as {
        ensureClaimManager: () => Promise<void>;
        drainInFlightTick: (ms: number) => Promise<boolean>;
        logger: { info: (...a: unknown[]) => void };
        maintenanceScheduler: unknown;
        localResolvers: Map<string, unknown>;
        server: { httpServer: { listening: boolean } };
      };
      o.localResolvers.set('fake-local', resolver);

      // Hold start A inside ensureClaimManager (first call only).
      let releaseA!: () => void;
      const gateA = new Promise<void>((r) => (releaseA = r));
      const realEnsure = o.ensureClaimManager.bind(orchestrator);
      let ensureCalls = 0;
      vi.spyOn(o, 'ensureClaimManager').mockImplementation(async () => {
        if (++ensureCalls === 1) await gateA;
        return realEnsure();
      });
      // Hold the first stop() in flight at its tick drain.
      let releaseStop!: () => void;
      const gateStop = new Promise<void>((r) => (releaseStop = r));
      vi.spyOn(o, 'drainInFlightTick').mockImplementationOnce(async () => {
        await gateStop;
        return true;
      });
      const infoSpy = vi.spyOn(o.logger, 'info');

      const startA = orchestrator.start();
      await vi.waitFor(() => expect(ensureCalls).toBe(1), { timeout: 10_000 });
      const stopping = orchestrator.stop();
      releaseA();
      // A reaches abandonStart and waits for the stop in flight.
      await vi.waitFor(() =>
        expect(infoSpy).toHaveBeenCalledWith(
          'Orchestrator start() abandoned: stop() was requested during startup'
        )
      );

      // B is issued while the stop is still held at its drain.
      const startB = orchestrator.start();
      releaseStop();
      await within(stopping, 10_000, 'stop()');
      await within(startB, 10_000, 'start B');
      await within(startA, 10_000, 'start A');

      const priv = orchestrator as unknown as Priv;
      expect(priv.stopRequested).toBe(false);
      expect(priv.interval).toBeDefined();
      expect(priv.heartbeatInterval).toBeDefined();
      expect(o.server.httpServer.listening).toBe(true);
      expect(o.maintenanceScheduler).not.toBeNull();
      expect(resolver.running).toBe(true);
    });
  }, 20_000);

  // Quality round 3 S-A (mutant N2): a start() waiting behind a stop() in
  // flight is superseded by a second stop() that arrives during the wait. It
  // must return without bringing anything up; without the check it bound the
  // API server again (briefly, until a later checkpoint unwound it).
  it('a start() superseded by a stop() while it waits brings nothing up', async () => {
    await withLoopbackHost(async () => {
      orchestrator = new Orchestrator(makeConfig(0), 'Prompt', {
        tracker: makeTracker(),
        backend: new MockBackend(),
        execFileFn: noopExecFile,
      });
      await orchestrator.start();
      const serverStart = vi.spyOn(OrchestratorServer.prototype, 'start');
      const o = orchestrator as unknown as {
        drainInFlightTick: (ms: number) => Promise<boolean>;
        server: { httpServer: { listening: boolean } };
      };
      let releaseStop!: () => void;
      const gateStop = new Promise<void>((r) => (releaseStop = r));
      vi.spyOn(o, 'drainInFlightTick').mockImplementationOnce(async () => {
        await gateStop;
        return true;
      });
      const firstStop = orchestrator.stop();
      const startB = orchestrator.start(); // waits behind firstStop
      const secondStop = orchestrator.stop(); // supersedes startB during its wait
      releaseStop();
      await within(firstStop, 10_000, 'first stop()');
      await within(secondStop, 10_000, 'second stop()');
      await within(startB, 10_000, 'start B');

      expect(serverStart).not.toHaveBeenCalled();
      expect(o.server.httpServer.listening).toBe(false);
      const priv = orchestrator as unknown as Priv;
      expect(priv.stopRequested).toBe(true);
      expect(priv.interval).toBeUndefined();
    });
  }, 20_000);

  // Quality round 2 S1 (probes P3/P4): a start() issued while a stop() is held
  // at its tick drain. The stop's tail used to run over the new start: the API
  // server re-listen threw "Listen method has been called more than once", and
  // the maintenance scheduler was nulled behind a live poll loop.
  it('a start() issued during an in-flight stop() keeps its server and scheduler', async () => {
    await withLoopbackHost(async () => {
      const config = makeConfig(0);
      (config as unknown as { maintenance: unknown }).maintenance = { enabled: true };
      orchestrator = new Orchestrator(config, 'Prompt', {
        tracker: makeTracker(),
        backend: new MockBackend(),
        execFileFn: noopExecFile,
      });
      await orchestrator.start();
      const o = orchestrator as unknown as {
        drainInFlightTick: (ms: number) => Promise<boolean>;
        maintenanceScheduler: unknown;
        server: { httpServer: { listening: boolean } };
      };
      let releaseStop!: () => void;
      const gateStop = new Promise<void>((r) => (releaseStop = r));
      vi.spyOn(o, 'drainInFlightTick').mockImplementationOnce(async () => {
        await gateStop;
        return true;
      });
      const stopping = orchestrator.stop();
      const startB = orchestrator.start();
      releaseStop();
      await within(stopping, 10_000, 'stop()');
      await expect(within(startB, 10_000, 'start B')).resolves.toBeUndefined();

      const priv = orchestrator as unknown as Priv;
      expect(priv.interval).toBeDefined();
      expect(priv.heartbeatInterval).toBeDefined();
      expect(o.server.httpServer.listening).toBe(true);
      expect(o.maintenanceScheduler).not.toBeNull();
    });
  }, 20_000);

  // Quality round 2 S2 (probe P2): A is abandoned only AFTER a stop() and a newer
  // start() have both completed. With no stop requested, A must not stop B.
  it('a start() abandoned after a newer start() completed leaves it running', async () => {
    orchestrator = new Orchestrator(makeConfig(null), 'Prompt', {
      tracker: makeTracker(),
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });
    const o = orchestrator as unknown as { ensureClaimManager: () => Promise<void> };
    let releaseA!: () => void;
    const gateA = new Promise<void>((r) => (releaseA = r));
    const realEnsure = o.ensureClaimManager.bind(orchestrator);
    let calls = 0;
    vi.spyOn(o, 'ensureClaimManager').mockImplementation(async () => {
      if (++calls === 1) await gateA;
      return realEnsure();
    });
    const startA = orchestrator.start();
    await vi.waitFor(() => expect(calls).toBe(1), { timeout: 10_000 });
    await orchestrator.stop();
    await within(orchestrator.start(), 10_000, 'start B');
    releaseA();
    await within(startA, 10_000, 'start A');

    const priv = orchestrator as unknown as Priv;
    expect(priv.stopRequested).toBe(false);
    expect(priv.interval).toBeDefined();
    expect(priv.heartbeatInterval).toBeDefined();
  }, 20_000);

  // review9 on #2799: `start(); stop(); start();` with nothing awaited. B waits
  // behind the stop with the shutdown latch still raised, so the latch cannot
  // tell A that a newer start() exists; A used to stop() again and supersede B,
  // which then returned having started nothing while its caller believed the
  // loop was running.
  it('start(); stop(); start() with nothing awaited leaves the newest start() running', async () => {
    orchestrator = new Orchestrator(makeConfig(null), 'Prompt', {
      tracker: makeTracker(),
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });
    const startA = orchestrator.start();
    const stopping = orchestrator.stop();
    const startB = orchestrator.start();
    await within(startA, 10_000, 'start A');
    await within(stopping, 10_000, 'stop()');
    await within(startB, 10_000, 'start B');

    const priv = orchestrator as unknown as Priv;
    expect(priv.stopRequested).toBe(false);
    expect(priv.interval).toBeDefined();
    expect(priv.heartbeatInterval).toBeDefined();
  }, 20_000);

  // Quality round 2 I1 (mutant O5, probe P1): the checkpoint after
  // reconcileOnStartup, the last await before the loop is armed.
  it('a stop() during startup reconciliation leaves nothing armed', async () => {
    orchestrator = new Orchestrator(makeConfig(null), 'Prompt', {
      tracker: makeTracker(),
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });
    const o = orchestrator as unknown as {
      ensureClaimManager: () => Promise<void>;
      claimManager: { reconcileOnStartup: (s: Set<string>) => Promise<unknown> };
    };
    const realEnsure = o.ensureClaimManager.bind(orchestrator);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let inReconcile = false;
    vi.spyOn(o, 'ensureClaimManager').mockImplementation(async () => {
      await realEnsure();
      const cm = o.claimManager;
      const real = cm.reconcileOnStartup.bind(cm);
      cm.reconcileOnStartup = async (ids) => {
        inReconcile = true;
        await gate;
        return real(ids);
      };
    });
    const starting = orchestrator.start();
    await vi.waitFor(() => expect(inReconcile).toBe(true), { timeout: 10_000 });
    await orchestrator.stop();
    release();
    await within(starting, 10_000, 'start()');

    const priv = orchestrator as unknown as Priv;
    expect(priv.interval).toBeUndefined();
    expect(priv.heartbeatInterval).toBeUndefined();
  }, 20_000);

  // Quality round 2 I1 (mutant O7): the checkpoint after the flight-recorder
  // await. Without it, a stop() that lands there is followed by startup
  // reconciliation, which releases tracker claims after stop().
  it('a stop() during the flight-recorder await skips startup reconciliation', async () => {
    orchestrator = new Orchestrator(makeConfig(null), 'Prompt', {
      tracker: makeTracker(),
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });
    const o = orchestrator as unknown as {
      ensureClaimManager: () => Promise<void>;
      orchestratorIdPromise: Promise<string>;
      claimManager: { reconcileOnStartup: (s: Set<string>) => Promise<unknown> };
    };
    const realEnsure = o.ensureClaimManager.bind(orchestrator);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let reconciled = 0;
    let atRecorder = false;
    vi.spyOn(o, 'ensureClaimManager').mockImplementation(async () => {
      await realEnsure();
      const cm = o.claimManager;
      const real = cm.reconcileOnStartup.bind(cm);
      cm.reconcileOnStartup = async (ids) => {
        reconciled++;
        return real(ids);
      };
      // The flight-recorder block awaits the orchestrator id next: hold it there.
      const id = await o.orchestratorIdPromise;
      o.orchestratorIdPromise = (async () => {
        atRecorder = true;
        await gate;
        return id;
      })();
    });
    const starting = orchestrator.start();
    await vi.waitFor(() => expect(atRecorder).toBe(true), { timeout: 10_000 });
    await orchestrator.stop();
    release();
    await within(starting, 10_000, 'start()');

    expect(reconciled).toBe(0);
    const priv = orchestrator as unknown as Priv;
    expect(priv.interval).toBeUndefined();
  }, 20_000);

  // review9 #4: a stop() during initMaintenance runs before the scheduler
  // exists; start() must tear down the scheduler it creates afterwards.
  it('a stop() during maintenance init leaves no scheduler running', async () => {
    const config = makeConfig(null);
    (config as unknown as { maintenance: unknown }).maintenance = { enabled: true };
    orchestrator = new Orchestrator(config, 'Prompt', {
      tracker: makeTracker(),
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });
    let releaseLoad!: () => void;
    const gateLoad = new Promise<void>((r) => (releaseLoad = r));
    let loadCalled = false;
    vi.spyOn(MaintenanceReporter.prototype, 'load').mockImplementation(async () => {
      loadCalled = true;
      await gateLoad;
    });

    const starting = orchestrator.start();
    await vi.waitFor(() => expect(loadCalled).toBe(true), { timeout: 10_000 });
    await orchestrator.stop();
    releaseLoad();
    await within(starting, 10_000, 'start()');

    const priv = orchestrator as unknown as Priv & { maintenanceScheduler: unknown };
    expect(priv.maintenanceScheduler).toBeNull();
    expect(priv.interval).toBeUndefined();
    expect(priv.heartbeatInterval).toBeUndefined();
  }, 20_000);

  // review9 (optional): the orchestrator hands its StructuredLogger to the server,
  // which passes it on to the plan watcher.
  it('passes its structured logger to the API server', () => {
    orchestrator = new Orchestrator(makeConfig(0), 'Prompt', {
      tracker: makeTracker(),
      backend: new MockBackend(),
      execFileFn: noopExecFile,
    });
    const o = orchestrator as unknown as { logger: unknown; server: { logger: unknown } };
    expect(o.server.logger).toBe(o.logger);
  });
});
