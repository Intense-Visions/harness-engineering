#!/usr/bin/env node
// First: snapshot the launch environment before a repository's .env is loaded.
import './launch-env';
// Then the project's .env, without the variables it may not set (NODE_OPTIONS, GIT_*, ...).
import './load-project-env';
import { createProgram, handleError } from '../index';
import { runUpdateCheckAtStartup, printUpdateNotification } from './update-check-hooks';
import { runFreshnessCheckAtStartup, printFreshnessNotification } from './freshness-check-hooks';
import { installCommandTelemetry } from './command-telemetry';
import { printFirstRunWelcome } from '../utils/first-run';
import { sessionStartDispatch, formatDispatchBanner } from '../skill/dispatch-session';
import type { SessionDispatchResult } from '../skill/dispatch-session';
import { makeStdioPipesBlocking } from './blocking-stdio';
import { installErrorJsonSerialization } from '../output/error-json';
import { flushEvidence } from '@harness-engineering/core';

async function main(): Promise<void> {
  // #2254: piped stdout must not lose queued bytes to a command's explicit
  // process.exit(). Must run before anything writes.
  makeStdioPipesBlocking();

  // `--json` documents that embed an Error must carry its `message` (an Error
  // stringifies to `{}` by default). Installed before any command runs.
  installErrorJsonSerialization();

  // Show welcome message on first run (before any other output)
  printFirstRunWelcome();

  // Fire-and-forget: spawn background version check if cooldown elapsed
  runUpdateCheckAtStartup();

  // Fire-and-forget: spawn background skill-provider freshness check
  runFreshnessCheckAtStartup();

  // Fire-and-forget: session-start skill dispatch (prints banner at end)
  const dispatchPromise: Promise<SessionDispatchResult> = sessionStartDispatch(process.cwd()).catch(
    () => ({ dispatched: false }) as SessionDispatchResult
  );

  const program = createProgram();

  // Install command telemetry — records usage and flushes pending records
  installCommandTelemetry(program, process.cwd());

  try {
    await program.parseAsync(process.argv);
  } catch (error) {
    handleError(error);
  }

  // Give background roadmap evidence reports (opt-in, roadmap.evidence) at most
  // 5 s to finish; resolves at once when none is installed or pending.
  await flushEvidence(5000);

  // Show update notification from previous check's cached result.
  // Skip on the `update` subcommand: that flow already reports update status
  // from a fresh `npm view`, and the cached state can disagree with it
  // (cache TTL 24h), producing contradictory output on the same invocation.
  if (process.argv[2] !== 'update') {
    printUpdateNotification();
    printFreshnessNotification();
  }

  // Show skill dispatch recommendations if HEAD changed
  const dispatchResult = await dispatchPromise;
  const banner = formatDispatchBanner(dispatchResult);
  if (banner) {
    console.error(`\n${banner}\n`);
  }
}

void main();
