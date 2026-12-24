import { Command } from 'commander';
import {
  Ok,
  Err,
  createIvWorkContext,
  buildEvidenceSnapshotReport,
  resolveRoadmapStore,
  roadmapSourceExists,
  ivworkRefOf,
  IVWORK_NOT_SIGNED_IN,
} from '@harness-engineering/core';
import type {
  Result,
  RoadmapStore,
  EvidenceDeps,
  EvidenceReport,
  EvidenceAnswer,
  EvidenceObservation,
  EvidenceSkippedRow,
} from '@harness-engineering/core';
import { logger } from '../../output/logger';
import { CLIError, ExitCode } from '../../utils/errors';
import { CLI_VERSION } from '../../version';

/** How long `harness roadmap report` waits for IV Work (a snapshot is one call). */
const REPORT_TIMEOUT_MS = 60_000;

export interface RoadmapReportOptions {
  /** Project root (defaults to `process.cwd()`). */
  cwd?: string;
  /** Build and print the snapshot, send nothing. */
  dryRun?: boolean;
  /** Injectable store (defaults to {@link resolveRoadmapStore} over `cwd`). */
  store?: RoadmapStore;
  /** Injectable ports (fetch, home directory, environment). */
  deps?: EvidenceDeps;
}

export interface RoadmapReportOutcome {
  report: EvidenceReport;
  /** Null for a dry run. */
  answer: EvidenceAnswer | null;
  skipped: EvidenceSkippedRow[];
  dryRun: boolean;
  /** 0 when every row landed and none was skipped; 1 otherwise. */
  exitCode: number;
}

/**
 * `harness roadmap report`: one snapshot of every row linked to the configured
 * evidence sink (`roadmap.evidence`). It only READS the roadmap, so it works
 * where the write guard refuses a hand-edited monolith. A missed write-time
 * report, an offline laptop or a deleted roadmap file settle on the next run.
 */
export async function runRoadmapReport(
  opts: RoadmapReportOptions = {}
): Promise<Result<RoadmapReportOutcome, CLIError>> {
  const cwd = opts.cwd ?? process.cwd();
  const deps: EvidenceDeps = { userAgent: `harness-engineering/${CLI_VERSION}`, ...opts.deps };

  const ctx = createIvWorkContext(cwd, deps);
  if (!ctx.ok) return Err(new CLIError(ctx.error.message, ExitCode.ERROR));
  if (ctx.value === null) {
    return Err(
      new CLIError(
        "roadmap.evidence isn't configured in harness.config.json; nothing to report",
        ExitCode.ERROR
      )
    );
  }
  const { config, auth, sink } = ctx.value;

  if (!opts.store && !roadmapSourceExists(cwd)) {
    return Err(new CLIError('No roadmap found; nothing to report', ExitCode.ERROR));
  }
  const store = opts.store ?? resolveRoadmapStore({ projectRoot: cwd });
  const loaded = await store.load();
  if (!loaded.ok) {
    return Err(new CLIError(`Couldn't read the roadmap: ${loaded.error.message}`, ExitCode.ERROR));
  }

  const built = buildEvidenceSnapshotReport(loaded.value, config.source, {
    kind: sink.kind,
    refOf: ivworkRefOf,
    observedAt: new Date().toISOString(),
  });
  if (!built.ok) return Err(new CLIError(built.error, ExitCode.ERROR));
  const { report, skipped } = built;
  const skippedExit = skipped.length > 0 ? ExitCode.VALIDATION_FAILED : ExitCode.SUCCESS;

  if (opts.dryRun) {
    return Ok({ report, answer: null, skipped, dryRun: true, exitCode: skippedExit });
  }

  if (auth.kind === 'none') return Err(new CLIError(IVWORK_NOT_SIGNED_IN, ExitCode.ERROR));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REPORT_TIMEOUT_MS);
  timer.unref?.();
  let answer: EvidenceAnswer;
  try {
    answer = await sink.send(report, { signal: controller.signal });
  } catch (err) {
    const why = controller.signal.aborted
      ? `no answer within ${REPORT_TIMEOUT_MS / 1000} s`
      : err instanceof Error
        ? err.message
        : String(err);
    return Err(new CLIError(`IV Work evidence report failed: ${why}`, ExitCode.ERROR));
  } finally {
    clearTimeout(timer);
  }

  const rowFailed = answer.results.some((r) => r.result === 'invalid' || r.result === 'not_found');
  const exitCode = rowFailed ? ExitCode.VALIDATION_FAILED : skippedExit;
  return Ok({ report, answer, skipped, dryRun: false, exitCode });
}

type RowAnswer = EvidenceAnswer['results'][number];

function observationLine(o: EvidenceObservation, result: string, r: RowAnswer | undefined): string {
  const message = r?.message ? `  ${r.message}` : '';
  const status = o.status ?? 'removed';
  return `${o.feature.padEnd(9)} ${status.padEnd(12)} ${result.padEnd(11)} ${o.name ?? o.key}${message}`;
}

function reportHeading(outcome: RoadmapReportOutcome): string {
  const n = outcome.report.observations.length;
  const source = outcome.report.source;
  if (outcome.dryRun) return `Dry run: would send a snapshot of ${n} linked row(s) for ${source}`;
  const removed = outcome.answer?.removedBySnapshot ?? 0;
  const tail = removed > 0 ? `; ${removed} no longer linked were marked removed` : '';
  return `Reported ${n} linked row(s) for ${source}${tail}`;
}

/** The per-row table `harness roadmap report` prints. */
export function formatReportTable(outcome: RoadmapReportOutcome): string {
  const results = new Map<number, RowAnswer>(
    (outcome.answer?.results ?? []).map((r) => [r.index, r])
  );
  const lines = outcome.report.observations.map((o, i) => {
    const r = results.get(i);
    const result = outcome.dryRun ? 'would send' : (r?.result ?? 'no answer');
    return observationLine(o, result, r);
  });
  for (const s of outcome.skipped) {
    lines.push(`${'—'.padEnd(9)} ${'—'.padEnd(12)} ${'skipped'.padEnd(11)} ${s.name}  ${s.reason}`);
  }
  return [reportHeading(outcome), ...lines].join('\n');
}

export function createRoadmapReportCommand(): Command {
  return new Command('report')
    .description(
      'Send a snapshot of every roadmap row linked to the configured evidence sink ' +
        '(roadmap.evidence). Reads the roadmap only; exits non-zero on a failed report ' +
        'or a row that did not land, so CI notices.'
    )
    .option('--cwd <dir>', 'Project root (defaults to the current working directory)')
    .option('--dry-run', 'Print what would be sent; send nothing')
    .option('--json', 'Print the report and the per-row answers as JSON')
    .action(async (options: { cwd?: string; dryRun?: boolean; json?: boolean }) => {
      const result = await runRoadmapReport({
        ...(options.cwd !== undefined ? { cwd: options.cwd } : {}),
        ...(options.dryRun ? { dryRun: true } : {}),
      });
      if (!result.ok) {
        logger.error(result.error.message);
        process.exit(result.error.exitCode);
      }
      const outcome = result.value;
      if (options.json) {
        process.stdout.write(
          `${JSON.stringify(
            {
              dryRun: outcome.dryRun,
              report: outcome.report,
              answer: outcome.answer,
              skipped: outcome.skipped,
            },
            null,
            2
          )}\n`
        );
      } else {
        process.stdout.write(`${formatReportTable(outcome)}\n`);
      }
      if (outcome.exitCode !== 0) process.exit(outcome.exitCode);
    });
}
