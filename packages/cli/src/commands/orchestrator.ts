import { Command } from 'commander';
import * as path from 'node:path';
import {
  Orchestrator,
  WorkflowLoader,
  launchTUI,
  discoverCandidates,
} from '@harness-engineering/orchestrator';
import { logger } from '../output/logger';
import { ExitCode } from '../utils/errors';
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
      // server close. A second signal while stopping exits at once.
      let shuttingDown = false;
      const shutdown = async (): Promise<void> => {
        if (shuttingDown) {
          logger.warn('Second interrupt: exiting without waiting for shutdown to finish');
          process.exit(ExitCode.ERROR);
        }
        shuttingDown = true;
        await stopWithin(() => daemon.stop());
        process.exit(ExitCode.SUCCESS);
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
        await daemon.stop().catch((stopErr: unknown) => {
          logger.warn(`Orchestrator cleanup after failed start also failed: ${String(stopErr)}`);
        });
        process.exit(ExitCode.ERROR);
      }

      if (opts.headless) {
        logger.info(
          'Orchestrator running in headless mode (no TUI). Use the web dashboard or Ctrl+C to stop.'
        );
        // Keep the process alive until a signal is received
        await new Promise(() => {});
      } else {
        const { waitUntilExit } = launchTUI(daemon);
        await waitUntilExit();
        // The TUI exits on 'q' or Ctrl+C (Ink handles Ctrl+C in raw mode, so
        // no SIGINT reaches the handler above). Stop the daemon before exiting.
        await stopWithin(() => daemon.stop());
      }

      process.exit(ExitCode.SUCCESS);
    });

  return orchestrator;
}
