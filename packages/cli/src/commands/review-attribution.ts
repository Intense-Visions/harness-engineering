import { Command, Option } from 'commander';
import {
  REVIEW_MOMENTS,
  formatRecordOutcome,
  runReviewAttributionRecord,
  runReviewAttributionReport,
  type CwdGit,
  type PrReader,
  type ReviewMoment,
} from '../review-receipts/attribution';
import { logger } from '../output/logger';
import { ExitCode } from '../utils/errors';

/** Injected inputs for tests. */
export interface ReviewAttributionDeps {
  cwd?: () => string;
  git?: CwdGit;
  readPr?: PrReader;
  now?: () => Date;
}

type RecordFlags = { receipt: string; review?: string; moment?: ReviewMoment; pr?: string };

/** The injected inputs `record` passes on, only those given. */
function injected(deps: ReviewAttributionDeps) {
  return {
    ...(deps.cwd !== undefined && { cwd: deps.cwd() }),
    ...(deps.git !== undefined && { git: deps.git }),
    ...(deps.readPr !== undefined && { readPr: deps.readPr }),
    ...(deps.now !== undefined && { now: deps.now }),
  };
}

function createRecordCommand(deps: ReviewAttributionDeps): Command {
  return new Command('record')
    .description(
      "Append a review's run and its blocking findings to .harness/metrics/review-attribution.jsonl " +
        "in the clone's main worktree. Runs the receipt gate first: exits 1 and appends no finding " +
        'when the receipt fails it (a standalone review is then recorded as not measured)'
    )
    .requiredOption('--receipt <path>', 'Path to receipt.json or to its review directory')
    .option(
      '--review <label>',
      "The review's label, which is always the receipt directory's name: a different value exits 1"
    )
    .addOption(
      new Option(
        '--moment <moment>',
        'Which review this is, for a receipt directory that does not say (as check-review-receipt)'
      ).choices([...REVIEW_MOMENTS])
    )
    .option(
      '--pr <number>',
      "The PR a standalone review read (digits only). Default: the checked-out branch's PR; " +
        'on a detached HEAD without it the stamp state is unknown'
    )
    .action((opts: RecordFlags, cmd: Command) => {
      const out = runReviewAttributionRecord({
        receiptPath: opts.receipt,
        ...(opts.review !== undefined && { review: opts.review }),
        ...(opts.moment !== undefined && { moment: opts.moment }),
        ...(opts.pr !== undefined && { pr: opts.pr }),
        ...injected(deps),
      });
      if ((cmd.optsWithGlobals() as { json?: boolean }).json) {
        console.log(JSON.stringify(out, null, 2));
      } else {
        for (const line of formatRecordOutcome(out)) logger[line.level](line.text);
      }
      if (!out.ok) process.exitCode = ExitCode.VALIDATION_FAILED;
    });
}

function createReportCommand(deps: ReviewAttributionDeps): Command {
  return new Command('report')
    .description(
      'Print blocking findings by escaped-from stage and class, and per PR for full standalone ' +
        'reviews of stamped PRs, with what the measure leaves out or merged'
    )
    .action((_opts: unknown, cmd: Command) => {
      const report = runReviewAttributionReport({
        ...(deps.cwd !== undefined && { cwd: deps.cwd() }),
        ...(deps.git !== undefined && { git: deps.git }),
      });
      if (report.error !== undefined) process.exitCode = ExitCode.VALIDATION_FAILED;
      if ((cmd.optsWithGlobals() as { json?: boolean }).json) {
        console.log(JSON.stringify(report, null, 2));
        return;
      }
      for (const line of report.lines) logger[report.error === undefined ? 'info' : 'error'](line);
    });
}

export function createReviewAttributionCommand(deps: ReviewAttributionDeps = {}): Command {
  const command = new Command('review-attribution').description(
    'Record and report which pipeline stage each blocking review finding escaped from'
  );
  command.addCommand(createReportCommand(deps));
  command.addCommand(createRecordCommand(deps));
  return command;
}
