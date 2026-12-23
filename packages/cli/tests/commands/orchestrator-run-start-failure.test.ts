import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Command } from 'commander';

// Issue #1868: `harness orchestrator run` called `daemon.start()` without
// awaiting it, so a bind failure on the API port (EADDRINUSE, or EACCES on
// Windows) surfaced as an unhandled rejection with no owner. It must instead
// log an attributable error, stop the daemon, and exit with ExitCode.ERROR.

const { mockStart, mockStop } = vi.hoisted(() => ({
  mockStart: vi.fn(),
  mockStop: vi.fn(),
}));

vi.mock('@harness-engineering/orchestrator', () => ({
  Orchestrator: class {
    start = mockStart;
    stop = mockStop;
  },
  WorkflowLoader: class {
    loadWorkflow = vi.fn().mockResolvedValue({
      ok: true,
      value: { config: {}, promptTemplate: 'Prompt', warnings: [] },
    });
  },
  launchTUI: vi.fn(),
  discoverCandidates: vi.fn(),
}));

vi.mock('../../src/commands/orchestrator-black-box', () => ({
  createBlackBoxCommand: () => new Command('black-box'),
}));

vi.mock('../../src/output/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), success: vi.fn() },
}));

import { logger } from '../../src/output/logger';
import { createOrchestratorCommand } from '../../src/commands/orchestrator';
import { ExitCode } from '../../src/utils/errors';

class ExitCalled extends Error {
  constructor(readonly code: number | string | null | undefined) {
    super(`process.exit(${String(code)})`);
  }
}

describe('harness orchestrator run — start() failure (#1868)', () => {
  let exitSpy: ReturnType<typeof vi.spyOn>;
  const listenersBefore = {
    SIGINT: process.listenerCount('SIGINT'),
    SIGTERM: process.listenerCount('SIGTERM'),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    exitSpy = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      throw new ExitCalled(code);
    }) as never);
  });

  afterEach(() => {
    exitSpy.mockRestore();
    // The action registers SIGINT/SIGTERM shutdown handlers; drop the ones it added.
    for (const sig of ['SIGINT', 'SIGTERM'] as const) {
      const listeners = process.listeners(sig);
      for (const l of listeners.slice(listenersBefore[sig])) process.removeListener(sig, l);
    }
  });

  it('logs the bind error, stops the daemon and exits with ExitCode.ERROR', async () => {
    mockStart.mockRejectedValue(
      new Error('Orchestrator API failed to bind 127.0.0.1:8080: listen EADDRINUSE')
    );
    mockStop.mockResolvedValue(undefined);

    const program = new Command();
    program.exitOverride();
    program.addCommand(createOrchestratorCommand());

    const run = program.parseAsync(['node', 'harness', 'orchestrator', 'run', '--headless']);

    await expect(run).rejects.toBeInstanceOf(ExitCalled);
    await run.catch((err: ExitCalled) => expect(err.code).toBe(ExitCode.ERROR));
    expect(logger.error).toHaveBeenCalledWith(
      'Orchestrator failed to start: Orchestrator API failed to bind 127.0.0.1:8080: listen EADDRINUSE'
    );
    expect(mockStop).toHaveBeenCalledTimes(1);
  });
});
