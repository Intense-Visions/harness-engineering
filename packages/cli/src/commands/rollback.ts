import { execFileSync } from 'node:child_process';
import { Command, Option } from 'commander';
import { classifyRevert } from '@harness-engineering/core';
import type { BoundedList, RollbackDecision, RollbackIO } from '@harness-engineering/core';
import { composeRevertPr, ROLLBACK_LABEL, type ComposeGhSeam } from '../rollback/compose';
import { appendRollbackEvent, linkRollbackEventToGraph } from '../rollback/breadcrumb';
import { createNodeRollbackIO } from '../rollback/io';
import {
  runRollbackSweep,
  createTimelineReader,
  createPrResolver,
  type SweepSignalRule,
  type SweepSignalReport,
} from '../rollback/sweep';
import { resolveConfig } from '../config/loader';
import { logger } from '../output/logger';
import { integerFlag } from '../utils/flag-parsers';

export interface RollbackEvaluateArgs {
  pr: number;
  trigger?: 'signal' | 'eval';
  reason?: string;
  dryRun?: boolean;
}

export interface RollbackEvaluateDeps {
  io: RollbackIO;
  gh: ComposeGhSeam;
  root?: string;
  print?: (line: string) => void;
}

/** resolve → classify → compose → breadcrumb, all over injected seams (testable). */
export async function runRollbackEvaluate(
  args: RollbackEvaluateArgs,
  deps: RollbackEvaluateDeps
): Promise<RollbackDecision> {
  const trigger = args.trigger ?? 'signal';
  const target = await deps.io.resolveTarget(args.pr);
  const laterMerges = await deps.io.listLaterMerges(args.pr);

  const decision = await classifyRevert(
    {
      targetPr: args.pr,
      trigger,
      mergeSha: target.mergeSha,
      changedFiles: target.changedFiles,
      laterMerges,
    },
    deps.io
  );

  const composed = await composeRevertPr(decision, target.title, {
    gh: deps.gh,
    ...(args.dryRun ? { dryRun: true } : {}),
    ...(deps.print ? { print: deps.print } : {}),
    ...(args.reason !== undefined ? { reason: args.reason } : {}),
  });

  // Composer may downgrade proposed->skipped (a revert PR is already open) or
  // proposed->blocked (it could not tell); reflect it, with its reason.
  const finalDecision: RollbackDecision = {
    ...decision,
    action: composed.action,
    revertReady: decision.revertReady && composed.action !== 'blocked',
    ...(composed.reason !== undefined ? { reasons: [...decision.reasons, composed.reason] } : {}),
    ...(composed.prUrl ? { prUrl: composed.prUrl } : {}),
  };

  await appendRollbackEvent(
    {
      targetPr: finalDecision.targetPr,
      trigger: finalDecision.trigger,
      revertReady: finalDecision.revertReady,
      action: finalDecision.action,
      ...(finalDecision.prUrl ? { prUrl: finalDecision.prUrl } : {}),
      // #4: record the human-provided reason on the breadcrumb (help text promises it).
      ...(args.reason !== undefined ? { reason: args.reason } : {}),
    },
    deps.root !== undefined ? { root: deps.root } : {}
  );

  return finalDecision;
}

/** Stdout of `gh <args>` (no shell). The buffer holds a full page cap of PR bodies. */
const gh = (args: string[]): string =>
  execFileSync('gh', args, { encoding: 'utf-8', maxBuffer: 256 * 1024 * 1024 }).toString();

/**
 * Whether `text` references PR number `targetPr` on a non-digit boundary
 * (finding #2). A bare `includes('#' + targetPr)` collides with longer numbers
 * that share the prefix (evaluating PR 42 would match a body referencing 420,
 * 421, or 4200). This anchors on the number NOT preceded or followed by another
 * digit, so 42 never matches 420. The composer also writes a structured
 * `Target PR: <n>` marker line, which this reliably matches.
 */
export function referencesTargetPr(text: string | undefined, targetPr: number): boolean {
  if (!text) return false;
  return new RegExp(`(?<!\\d)#${targetPr}(?!\\d)`).test(text);
}

/** Most the search API serves for one query. */
const OPEN_REVERT_LIMIT = 1000;

/**
 * The OPEN revert PRs labeled ROLLBACK_LABEL that reference `targetPr`. Throws when gh fails: a
 * failed lookup is not "no existing PR".
 */
function findOpenRevertPrNodes(targetPr: number): BoundedList<{ number: number; url: string }> {
  const raw = gh([
    'pr',
    'list',
    '--state',
    'open',
    '--label',
    ROLLBACK_LABEL,
    '--search',
    `#${targetPr}`,
    '--limit',
    String(OPEN_REVERT_LIMIT),
    '--json',
    'number,url,body,title',
  ]);
  const list = JSON.parse(raw) as { number: number; url: string; body: string; title: string }[];
  // finding #2: non-digit-boundary match so PR 42 does NOT match a revert PR
  // whose body references 420, 421, or 4200.
  const items = list
    .filter((p) => referencesTargetPr(p.body, targetPr) || referencesTargetPr(p.title, targetPr))
    .map(({ number, url }) => ({ number, url }));
  if (list.length < OPEN_REVERT_LIMIT) return { complete: true, items };
  return {
    complete: false,
    items,
    reason: `the open-revert lookup stopped at its limit of ${OPEN_REVERT_LIMIT}`,
  };
}

/**
 * Real gh seam for the composer: what a found or cut-off lookup means is decided
 * in `composeRevertPr`. `openPr` shells `gh pr create`
 * with the body on stdin (`--body-file -`) so long bodies never hit the arg limit.
 */
export function createGhSeam(): ComposeGhSeam {
  return {
    async findOpenRevertPrs(targetPr) {
      return findOpenRevertPrNodes(targetPr);
    },
    async openPr({ title, body, label }) {
      return execFileSync(
        'gh',
        ['pr', 'create', '--title', title, '--body-file', '-', '--label', label],
        { input: body, encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }
      )
        .toString()
        .trim();
    },
  };
}

/** `#12 → blocked (url): why`, the outcome of one forwarded PR. */
function summarizeForwarded(f: SweepSignalReport['forwarded'][number]): string {
  const url = f.prUrl ? ` (${f.prUrl})` : '';
  const why = f.reasons && f.reasons.length > 0 ? `: ${f.reasons.join('; ')}` : '';
  return `#${f.pr} → ${f.action}${url}${why}`;
}

/**
 * One-line, human-readable summary of a single signal's sweep outcome (finding
 * S4). Non-crossings render "no crossing"; crossings list each forwarded PR and
 * its resulting action, with the prUrl when there is one and the reason when no
 * revert was proposed. A lookup that failed or filled its cap says so, because
 * the hourly Actions log is where that is read.
 */
export function summarizeSweepReport(r: SweepSignalReport): string {
  const head = `rollback sweep: ${r.signal} (${r.window}) — `;
  if (!r.crossed) return `${head}no crossing`;
  const parts: string[] = [];
  if (r.forwarded.length > 0) {
    parts.push(`forwarded ${r.forwarded.map(summarizeForwarded).join(', ')}`);
  }
  if (r.lookupIncomplete !== undefined) parts.push(r.lookupIncomplete);
  if (parts.length === 0) return `${head}crossed, no PRs in window`;
  return `${head}crossed; ${parts.join('; ')}`;
}

/** Injectable seams for the sweep command action (finding I2/S4 testability). */
export interface RollbackSweepCommandDeps {
  resolveConfig: typeof resolveConfig;
  runSweep: typeof runRollbackSweep;
  makeReader: (root: string) => ReturnType<typeof createTimelineReader>;
  makeResolver: () => ReturnType<typeof createPrResolver>;
  evaluate: (pr: number) => Promise<RollbackDecision>;
  root: string;
  /** stdout observability line (finding S4). */
  info: (line: string) => void;
  /** stderr disarm warning (finding I2). */
  warn: (line: string) => void;
}

/**
 * `harness rollback sweep` core, over injected seams. On a config error it warns
 * (stderr) that the breaker is inactive — never silently disarming (finding I2)
 * — and still returns normally (exit 0). For each configured signal it emits a
 * per-signal summary line (finding S4).
 */
export async function runRollbackSweepCommand(deps: RollbackSweepCommandDeps): Promise<void> {
  const cfg = deps.resolveConfig();
  if (!cfg.ok) {
    deps.warn(`rollback sweep: config error, breaker inactive: ${cfg.error.message}`);
  }
  const signals: Record<string, SweepSignalRule> = cfg.ok
    ? (cfg.value.rollback?.signals ?? {})
    : {};
  await deps.runSweep(signals, {
    readTimeline: deps.makeReader(deps.root),
    resolveMergedPrs: deps.makeResolver(),
    evaluate: deps.evaluate,
    report: (r) => deps.info(summarizeSweepReport(r)),
  });
}

/**
 * `harness rollback evaluate` — classify a merged PR for revert-readiness and, if
 * ready, propose a full-context revert PR (or print its body under `--dry-run`).
 * All verdicts (proposed/skipped/blocked) exit 0 — they are legitimate outcomes.
 */
export function createRollbackCommand(): Command {
  const rollback = new Command('rollback').description(
    'Post-ship revert circuit breaker (propose-only in v1)'
  );
  rollback
    .command('evaluate')
    .description('Classify a merged PR for revert-readiness and, if ready, propose a revert PR')
    .requiredOption('--pr <n>', 'target merged PR number', integerFlag())
    .addOption(
      new Option('--trigger <trigger>', 'what fired this evaluation')
        .choices(['signal', 'eval'])
        .default('signal')
    )
    .option('--reason <str>', 'human-readable reason recorded on the proposal')
    .option('--dry-run', 'print the revert PR body without opening a PR', false)
    .action(async (opts: Record<string, unknown>) => {
      const reason = opts.reason as string | undefined;
      const dryRun = opts.dryRun as boolean | undefined;
      const decision = await runRollbackEvaluate(
        {
          pr: opts.pr as number,
          trigger: opts.trigger as 'signal' | 'eval',
          ...(reason !== undefined ? { reason } : {}),
          ...(dryRun !== undefined ? { dryRun } : {}),
        },
        { io: createNodeRollbackIO(), gh: createGhSeam() }
      );
      // Best-effort graph link (never blocks the verdict).
      await linkRollbackEventToGraph({
        targetPr: decision.targetPr,
        trigger: decision.trigger,
        revertReady: decision.revertReady,
        action: decision.action,
        ...(decision.prUrl ? { prUrl: decision.prUrl } : {}),
      });
      // The decision is the command's result: stdout, unprefixed, even under --json.
      logger.raw(decision);
      // Non-proposed verdicts are legitimate outcomes, not failures — exit 0.
    });

  rollback
    .command('sweep')
    .description(
      'Read the signal timeline and propose reverts for threshold crossings (signal arm)'
    )
    .action(async () => {
      await runRollbackSweepCommand({
        resolveConfig,
        runSweep: runRollbackSweep,
        makeReader: createTimelineReader,
        makeResolver: createPrResolver,
        evaluate: (pr) =>
          runRollbackEvaluate(
            { pr, trigger: 'signal' },
            { io: createNodeRollbackIO(), gh: createGhSeam() }
          ),
        root: process.cwd(),
        // #S4: per-signal summary on stdout so the sweep's work is auditable.
        info: (line) => logger.info(line),
        // #I2: config error → disarm warning on stderr, never silent.
        warn: (line) => logger.error(line),
      });
    });
  return rollback;
}
