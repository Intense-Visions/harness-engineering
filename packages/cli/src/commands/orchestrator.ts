import { Command } from 'commander';
import * as path from 'node:path';
import {
  Orchestrator,
  WorkflowLoader,
  launchTUI,
  discoverCandidates,
} from '@harness-engineering/orchestrator';
import { logger } from '../output/logger';
import { ExitCode, type ExitCodeType } from '../utils/errors';
import { createBlackBoxCommand } from './orchestrator-black-box';

/**
 * How long `harness orchestrator run` waits for `Orchestrator.stop()` before it
 * exits anyway. stop() is itself bounded (tick drain 10 s, maintenance drain
 * 10 s, webhook drain 30 s), so this only cuts off a teardown that hangs.
 */
export const ORCHESTRATOR_SHUTDOWN_TIMEOUT_MS = 60_000;

/**
 * Await `stop()`, bounded by `timeoutMs`. Resolves true when stop() settled
 * (a rejection is logged and still counts as settled) and false on timeout.
 * Never throws, so the caller always reaches its `process.exit`.
 */
export async function stopWithin(
  stop: () => Promise<void>,
  timeoutMs: number = ORCHESTRATOR_SHUTDOWN_TIMEOUT_MS
): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const settled = await Promise.race([
    Promise.resolve()
      .then(stop)
      .then(
        () => true,
        (err: unknown) => {
          logger.warn(`Orchestrator stop failed: ${String(err)}`);
          return true;
        }
      ),
    new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
      timer.unref?.();
    }),
  ]);
  if (timer) clearTimeout(timer);
  if (!settled) {
    logger.warn(`Orchestrator stop did not finish within ${timeoutMs}ms; exiting anyway`);
  }
  return settled;
}

export function createOrchestratorCommand(): Command {
  const orchestrator = new Command('orchestrator');

  orchestrator.addCommand(createBlackBoxCommand());

  orchestrator
    .command('run')
    .description('Run the orchestrator daemon')
    .option('-w, --workflow <path>', 'Path to harness.orchestrator.md', 'harness.orchestrator.md')
    .option('--headless', 'Run without TUI (server-only mode for use with web dashboard)')
    .action(async (opts) => {
      const workflowPath = path.resolve(process.cwd(), opts.workflow);
      const loader = new WorkflowLoader();

      const result = await loader.loadWorkflow(workflowPath);

      if (!result.ok) {
        logger.error(`Failed to load workflow: ${result.error.message}`);
        process.exit(ExitCode.ERROR);
      }

      const { config, promptTemplate, localPromptTemplate, warnings } = result.value;
      // Spec B Phase 2 / S3: surface non-blocking routing warnings at startup.
      for (const w of warnings) logger.warn(w);

      // Wire live HuggingFace candidate discovery at the composition root (the
      // Orchestrator defaults to a no-op so tests never touch the network).
      // Phase 1 (local-backend-full-workflow): thread the backend-aware local
      // dispatch template through when the loader found one. `exactOptional-
      // PropertyTypes` is on repo-wide, so spread the key only when defined —
      // an absent local file leaves it out and dispatch falls back to the
      // default template (SC5).
      const daemon = new Orchestrator(config, promptTemplate, {
        discoverCandidates,
        ...(localPromptTemplate !== undefined ? { localPromptTemplate } : {}),
      });

      // Await the teardown (bounded) before exiting: a bare `daemon.stop()`
      // followed by `process.exit` cut off everything stop() does after its
      // first await (the tick drain), including the webhook drain and the API
      // server close.
      //
      // Every exit path (a signal, the TUI closing, a failed start) goes
      // through `shutdown`, so daemon.stop() runs at most once per process and
      // any signal that arrives while it runs exits at once. In TUI mode Ink
      // owns the first Ctrl+C (raw mode: it unmounts the TUI, no SIGINT); once
      // the TUI has unmounted, a second Ctrl+C arrives here as SIGINT.
      let shuttingDown = false;
      let stopping: Promise<boolean> | null = null;
      const shutdown = async (code: ExitCodeType = ExitCode.SUCCESS): Promise<void> => {
        if (shuttingDown) {
          logger.warn('Second interrupt: exiting without waiting for shutdown to finish');
          process.exit(ExitCode.ERROR);
          return;
        }
        shuttingDown = true;
        stopping ??= stopWithin(() => daemon.stop());
        await stopping;
        process.exit(code);
      };
      const onSignal = (): void => {
        void shutdown();
      };

      process.on('SIGINT', onSignal);
      process.on('SIGTERM', onSignal);

      // Await startup (#1868): a bind failure on the API port (EADDRINUSE, or
      // EACCES on Windows) rejects here as an attributable error. Left floating
      // it surfaced as an unhandled rejection with no owner.
      try {
        await daemon.start();
      } catch (err) {
        logger.error(
          `Orchestrator failed to start: ${err instanceof Error ? err.message : String(err)}`
        );
        // A signal that arrived during start() already owns the shutdown and
        // its exit; do not stop the daemon a second time. Park until it exits.
        // That exit is SUCCESS, not ERROR, on purpose: the user asked the
        // process to stop, and a start() cut short by that stop (for example a
        // bind aborted by the server closing) is the stop working, not a failure
        // to report. The error above is still logged.
        if (shuttingDown) await new Promise<never>(() => {});
        await shutdown(ExitCode.ERROR);
        return;
      }

      // A signal during start() makes start() resolve (the stop cut it short).
      // Do not bring up the TUI or the headless wait for a daemon that is
      // already stopping: Ink's raw mode would take the next Ctrl+C as a
      // keypress, so it would no longer exit at once. The in-flight shutdown
      // owns the exit; park until it exits.
      if (shuttingDown) await new Promise<never>(() => {});

      if (opts.headless) {
        logger.info(
          'Orchestrator running in headless mode (no TUI). Use the web dashboard or Ctrl+C to stop.'
        );
        // Keep the process alive until a signal is received
        await new Promise(() => {});
      } else {
        const { waitUntilExit } = launchTUI(daemon);
        await waitUntilExit();
        // The TUI unmounts on 'q' or Ctrl+C and leaves stopping the daemon to
        // this command. If a signal already started the shutdown, it owns the
        // exit; otherwise start it here, so a later Ctrl+C exits at once.
        if (!shuttingDown) await shutdown();
      }
    });

  return orchestrator;
}
