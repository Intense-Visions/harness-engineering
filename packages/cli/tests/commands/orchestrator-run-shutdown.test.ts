import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Command } from 'commander';

// `harness orchestrator run` exited right after a bare `daemon.stop()` (Ctrl+C,
// SIGTERM, and after the TUI unmounted), so everything stop() does after its
// first await never ran: the webhook drain, the API server close, the
// maintenance drain. Each exit path must now await stop(), bounded.

const { mockStart, mockStop, mockLaunchTUI } = vi.hoisted(() => ({
  mockStart: vi.fn(),
  mockStop: vi.fn(),
  mockLaunchTUI: vi.fn(),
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
  launchTUI: mockLaunchTUI,
  discoverCandidates: vi.fn(),
}));

vi.mock('../../src/commands/orchestrator-black-box', () => ({
  createBlackBoxCommand: () => new Command('black-box'),
}));

vi.mock('../../src/output/logger', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), success: vi.fn() },
}));

import { logger } from '../../src/output/logger';
import { createOrchestratorCommand, stopWithin } from '../../src/commands/orchestrator';
import { ExitCode } from '../../src/utils/errors';

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

describe('harness orchestrator run: shutdown awaits stop()', () => {
  let exitCodes: Array<number | undefined>;
  let exitSpy: ReturnType<typeof vi.spyOn>;
  const listenersBefore = {
    SIGINT: process.listenerCount('SIGINT'),
    SIGTERM: process.listenerCount('SIGTERM'),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    exitCodes = [];
    // Record instead of exiting; the action's own promise is never awaited
    // for the headless case (it parks on a never-settling promise).
    exitSpy = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      exitCodes.push(code);
      return undefined as never;
    }) as never);
    mockStart.mockResolvedValue(undefined);
  });

  afterEach(() => {
    exitSpy.mockRestore();
    for (const sig of ['SIGINT', 'SIGTERM'] as const) {
      const listeners = process.listeners(sig);
      for (const l of listeners.slice(listenersBefore[sig])) process.removeListener(sig, l);
    }
  });

  function run(args: string[]): void {
    const program = new Command();
    program.exitOverride();
    program.addCommand(createOrchestratorCommand());
    void program.parseAsync(['node', 'harness', 'orchestrator', 'run', ...args]);
  }

  it('SIGINT exits only after stop() resolves', async () => {
    const stopping = deferred();
    mockStop.mockReturnValue(stopping.promise);
    run(['--headless']);
    await vi.waitFor(() => expect(mockStart).toHaveBeenCalled());
    await vi.waitFor(() =>
      expect(process.listenerCount('SIGINT')).toBeGreaterThan(listenersBefore.SIGINT)
    );

    process.emit('SIGINT');
    await vi.waitFor(() => expect(mockStop).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(exitCodes).toEqual([]);

    stopping.resolve();
    await vi.waitFor(() => expect(exitCodes).toEqual([ExitCode.SUCCESS]));
  });

  it('a second SIGINT while stopping exits at once', async () => {
    mockStop.mockReturnValue(new Promise<void>(() => {}));
    run(['--headless']);
    await vi.waitFor(() =>
      expect(process.listenerCount('SIGINT')).toBeGreaterThan(listenersBefore.SIGINT)
    );
    process.emit('SIGINT');
    await vi.waitFor(() => expect(mockStop).toHaveBeenCalledTimes(1));
    process.emit('SIGINT');
    await vi.waitFor(() => expect(exitCodes).toEqual([ExitCode.ERROR]));
  });

  it('stops the daemon after the TUI unmounts, before exiting', async () => {
    const tuiExit = deferred();
    mockLaunchTUI.mockReturnValue({ waitUntilExit: () => tuiExit.promise });
    const stopping = deferred();
    mockStop.mockReturnValue(stopping.promise);
    run([]);
    await vi.waitFor(() => expect(mockLaunchTUI).toHaveBeenCalled());

    tuiExit.resolve();
    await vi.waitFor(() => expect(mockStop).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(exitCodes).toEqual([]);

    stopping.resolve();
    await vi.waitFor(() => expect(exitCodes).toEqual([ExitCode.SUCCESS]));
  });

  // review9 on #2808: in TUI mode Ink takes the first Ctrl+C (it unmounts the
  // TUI; no SIGINT). The post-TUI stop did not set the shutdown latch, so the
  // second Ctrl+C (now a SIGINT) started a SECOND stop() and waited again.
  it('TUI closed by Ctrl+C: a second Ctrl+C (SIGINT) exits at once and stop() runs once', async () => {
    const tuiExit = deferred();
    mockLaunchTUI.mockReturnValue({ waitUntilExit: () => tuiExit.promise });
    mockStop.mockReturnValue(new Promise<void>(() => {}));
    run([]);
    await vi.waitFor(() => expect(mockLaunchTUI).toHaveBeenCalled());
    tuiExit.resolve();
    await vi.waitFor(() => expect(mockStop).toHaveBeenCalledTimes(1));

    process.emit('SIGINT');
    await vi.waitFor(() => expect(exitCodes).toEqual([ExitCode.ERROR]));
    await new Promise((r) => setTimeout(r, 20));
    expect(mockStop).toHaveBeenCalledTimes(1);
  });

  it('a signal during the TUI owns the shutdown: stop() runs once when the TUI then unmounts', async () => {
    const tuiExit = deferred();
    mockLaunchTUI.mockReturnValue({ waitUntilExit: () => tuiExit.promise });
    const stopping = deferred();
    mockStop.mockReturnValue(stopping.promise);
    run([]);
    await vi.waitFor(() => expect(mockLaunchTUI).toHaveBeenCalled());
    process.emit('SIGTERM');
    await vi.waitFor(() => expect(mockStop).toHaveBeenCalledTimes(1));
    tuiExit.resolve();
    await new Promise((r) => setTimeout(r, 20));
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(exitCodes).toEqual([]);
    stopping.resolve();
    await vi.waitFor(() => expect(exitCodes).toEqual([ExitCode.SUCCESS]));
  });

  it('a signal during a failing start() stops the daemon once', async () => {
    let rejectStart!: (e: Error) => void;
    mockStart.mockReturnValue(
      new Promise<void>((_, reject) => {
        rejectStart = reject;
      })
    );
    const stopping = deferred();
    mockStop.mockReturnValue(stopping.promise);
    run(['--headless']);
    await vi.waitFor(() => expect(mockStart).toHaveBeenCalled());
    process.emit('SIGINT');
    await vi.waitFor(() => expect(mockStop).toHaveBeenCalledTimes(1));
    rejectStart(new Error('bind failed'));
    await new Promise((r) => setTimeout(r, 20));
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(exitCodes).toEqual([]);
    stopping.resolve();
    await vi.waitFor(() => expect(exitCodes).toEqual([ExitCode.SUCCESS]));
  });
});

describe('stopWithin', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves false and warns when stop() outlives the bound', async () => {
    vi.useFakeTimers();
    const result = stopWithin(() => new Promise<void>(() => {}), 500);
    await vi.advanceTimersByTimeAsync(500);
    expect(await result).toBe(false);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('within 500ms'));
  });

  it('resolves true when stop() rejects, and logs it', async () => {
    expect(await stopWithin(() => Promise.reject(new Error('boom')), 500)).toBe(true);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('boom'));
  });
});
