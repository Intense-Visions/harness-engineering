import {
  REVIEW_MOMENTS,
  appendReviewAttribution,
  attributionStampState,
  buildAttributionRecords,
  buildUnmeasuredRecord,
  computeContentHash,
  dismissedFindingIds,
  escapeTerminalText,
  expectedReviewMoment,
  parseProvenanceStamp,
  readReviewAttribution,
  readSessionReviewState,
  renderReviewAttributionReport,
  reviewAttributionPath,
  reviewLabelOfDir,
  sessionDirOfReviewDir,
  summarizeReviewAttribution,
  type AttributionSubject,
  type ReviewAttributionSummary,
  type ReviewGateFailure,
  type ReviewMoment,
  type ReviewStampState,
} from '@harness-engineering/core';
import { gateReviewReceipt, type GatedReviewReceipt } from './gate';
import {
  defaultBranchRef,
  isAncestor,
  mainWorktreeOf,
  readSessionStateText,
  remoteTrackingRef,
  resolveCommit,
  resolveRepoRoots,
  runGitIn,
  tryGit,
  type CwdGit,
} from './io';
import { defaultPrReader, resolvePrNumber, type PrReader } from '../github/pr';

/**
 * `harness review-attribution record|report`: the attribution log of the review receipts
 * (docs/changes/shift-left-pipeline-fidelity/proposal.md, Attribution). The command file only
 * parses flags and prints; the policies (stamp state, dismissals, runs, the per-PR measure) are
 * core's, and this module reads git, the PR and the files they need.
 */
export { REVIEW_MOMENTS };
export type { CwdGit, PrReader, ReviewMoment };

const NOT_A_REPOSITORY =
  "not inside a git repository: the attribution log is kept in the repository's main worktree";
const NO_MAIN_WORKTREE =
  'this repository has no main worktree (a bare repository, or one git cannot place): ' +
  'the attribution log is kept in the main worktree, so there is nowhere to keep it';

/**
 * Where the log lives, or why there is no such place, and whether git tracks the log there (a
 * committed log is a file the repository holds, not this machine's measurement: core refuses it).
 */
function logRoot(
  git: CwdGit,
  cwd: string
): { root: string; log: { tracked: boolean } } | { error: string } {
  if (resolveRepoRoots(git, cwd) === undefined) return { error: NOT_A_REPOSITORY };
  const main = mainWorktreeOf(git, cwd);
  if (main === undefined) return { error: NO_MAIN_WORKTREE };
  const rel = '.harness/metrics/review-attribution.jsonl';
  const tracked = tryGit(git, ['ls-files', '--error-unmatch', '--', rel], main) !== undefined;
  return { root: main, log: { tracked } };
}

export interface ReviewAttributionReport {
  file: string;
  present: boolean;
  invalid: number;
  /** Set when reading stopped at too many unreadable lines (core REVIEW_ATTRIBUTION_MAX_INVALID_LINES). */
  stopped?: boolean;
  /** Set when the log could not be read, or there is no repository to find it in. */
  error?: string;
  summary: ReviewAttributionSummary;
  lines: string[];
}

export function runReviewAttributionReport(
  opts: { cwd?: string; git?: CwdGit } = {}
): ReviewAttributionReport {
  const at = logRoot(opts.git ?? runGitIn, opts.cwd ?? process.cwd());
  if ('error' in at) {
    const summary = summarizeReviewAttribution([]);
    return { file: '', present: false, invalid: 0, error: at.error, summary, lines: [at.error] };
  }
  const file = reviewAttributionPath(at.root);
  const read = readReviewAttribution(at.root, at.log);
  const summary = summarizeReviewAttribution(read.records);
  const log = { present: read.present, invalid: read.invalid, file };
  const error = {
    ...(read.error !== undefined && { error: read.error }),
    ...(read.stopped === true && { stopped: true }),
  };
  const lines = renderReviewAttributionReport(summary, { ...log, ...error });
  return { ...log, ...error, summary, lines };
}

export interface ReviewAttributionRecordOptions {
  receiptPath: string;
  /**
   * The review's label as the caller states it. The label is always the receipt directory's
   * name; a value that differs is an error, never an override.
   */
  review?: string;
  /** Which review this is, for a receipt directory that does not say (as check-review-receipt). */
  moment?: ReviewMoment;
  /**
   * The PR a standalone review read (`--pr`, as given: digits only, a safe integer). Without it
   * the PR is the checked-out branch's, and on a detached HEAD it is unknown.
   */
  pr?: unknown;
  cwd?: string;
  git?: CwdGit;
  readPr?: PrReader;
  now?: () => Date;
}

export type ReviewAttributionRecordOutcome =
  | {
      ok: true;
      ref: string;
      stamp: ReviewStampState;
      blocking: number;
      /** Records appended: the review record and one per blocking finding. Zero when the append failed. */
      appended: number;
      /** Other measured runs of this review at this head, merged with it (as `report` counts them). */
      mergedRuns: number;
      /** Set when the append failed. The review does not fail on it. */
      warning?: string;
    }
  | {
      ok: false;
      message: string;
      /** The gate failures the receipt was refused for. */
      failures: ReviewGateFailure[];
    };

/**
 * The refusal for a receipt that is absent, unreadable or fails its gate. No finding is
 * appended. `noted` says what was written instead: a not-measured record, nothing because the
 * review is not a standalone one, or nothing because the append failed (with the reason).
 */
function gateRefusal(gated: GatedReviewReceipt, noted: string): ReviewAttributionRecordOutcome {
  const { failures, receiptPath } = gated.report;
  const why = failures.map((f) => `[${f.code}] ${f.message}`).join('; ');
  return {
    ok: false,
    message: `review receipt at ${receiptPath} did not pass the gate; ${noted}: ${why}`,
    failures,
  };
}

/** The most merges after the final row that are checked; a longer chain is stale. */
const MAX_BASE_MERGES = 200;

/**
 * Whether every commit after `finalHead` (abbreviated, as the stamp writes it) up to `prHead` is
 * a clean merge of the base branch in: the PR head's first-parent chain back to the final row's
 * head is at most MAX_BASE_MERGES two-parent merge commits only, each first parent the commit
 * before it, every second parent in a base ref (the default branch's remote-tracking ref, the
 * one the final review's base comes from, or `target`, the remote-tracking branch a stacked PR
 * merges into, from the receipt's `diff.target`), and each merge's tree exactly the automatic
 * merge of its parents (isCleanMerge): no conflict resolved by hand, no change of the PR's own
 * added. undefined when git cannot say: a commit not in this clone, no base ref, a final head
 * that is no ancestor of the PR head. false for any other merge, a longer chain, and when
 * `merge-tree` fails (a conflict, or a git without `--write-tree` or `--attr-source`).
 */
function onlyBaseMergesAfter(
  git: CwdGit,
  cwd: string,
  heads: { finalHead: string; prHead: string; target?: string | undefined }
) {
  const { finalHead, prHead } = heads;
  const final = /^[0-9a-f]{7,40}$/.test(finalHead) ? resolveCommit(git, finalHead, cwd) : undefined;
  const target = heads.target === undefined ? undefined : remoteTrackingRef(git, heads.target, cwd);
  const bases = [defaultBranchRef(git, cwd), target].filter((b) => b !== undefined);
  if (final === undefined || bases.length === 0) return undefined;
  if (isAncestor(git, final, prHead, cwd) !== true) return undefined;
  // One more than the cap is asked for, so a longer chain is seen without listing all of it.
  const list = ['rev-list', '--first-parent', '--parents', `--max-count=${MAX_BASE_MERGES + 1}`];
  const chain = tryGit(git, [...list, `${final}..${prHead}`], cwd);
  if (chain !== undefined && chain.split('\n').length > MAX_BASE_MERGES) return false;
  const merges = chain === undefined ? undefined : baseMergesOf(chain, final);
  if (merges === undefined) return chain === undefined ? undefined : false;
  const empty = tryGit(git, ['hash-object', '-t', 'tree', '/dev/null'], cwd);
  if (empty === undefined || !/^[0-9a-f]{40,64}$/.test(empty)) return false;
  const fromBase = (m: ChainMerge) => bases.some((b) => isAncestor(git, m.merged, b, cwd) === true);
  return merges.every((m) => fromBase(m) && isCleanMerge(git, cwd, m, empty));
}

interface ChainMerge {
  commit: string;
  first: string;
  merged: string;
}

/**
 * The merges of a first-parent chain (`rev-list --first-parent --parents`, newest first), when
 * it is two-parent merge commits only and leads back to `final`; undefined otherwise.
 */
function baseMergesOf(chain: string, final: string): ChainMerge[] | undefined {
  const commits = chain
    .split('\n')
    .filter((l) => l !== '')
    .map((l) => l.split(' '));
  // Each commit's first parent is the next one, and the last one's is the final head.
  const linked = commits.every(([, first], i) => first === (commits[i + 1]?.[0] ?? final));
  const merges = commits.every((c) => c.length === 3);
  if (commits.length === 0 || !linked || !merges) return undefined;
  return commits.map(([commit = '', first = '', merged = '']) => ({ commit, first, merged }));
}

/**
 * Whether a merge commit's tree is the automatic, conflict-free merge of its two parents, as
 * GitHub's server-side merge makes it: repository attributes neutralised (`--attr-source` the
 * empty tree, so no `merge=` driver in `.gitattributes` and no clone's driver config applies)
 * and the rename settings pinned to git's defaults, so the answer is the same in every clone.
 * `empty` is the empty tree's id (`git hash-object -t tree /dev/null`). false when git cannot
 * say (a git without `--attr-source` or `--write-tree`): stale.
 */
function isCleanMerge(git: CwdGit, cwd: string, m: ChainMerge, empty: string): boolean {
  const pinned = ['merge.renames=true', 'merge.directoryRenames=false', 'diff.renames=true'];
  const args = [...pinned.flatMap((c) => ['-c', c]), `--attr-source=${empty}`];
  const auto = tryGit(git, [...args, 'merge-tree', '--write-tree', m.first, m.merged], cwd);
  const tree = tryGit(git, ['rev-parse', '--verify', '--quiet', `${m.commit}^{tree}`], cwd);
  return auto !== undefined && /^[0-9a-f]{40,64}$/.test(auto) && auto === tree;
}

/**
 * What a review is about. Only a standalone review asks for its PR. A branch with no PR, or a
 * PR with no stamp, is `unstamped`; a PR that could not be read (no gh, no authentication, an
 * API error) is `unknown`, which is a different fact. The stamp state is core's policy.
 */
function subjectOf(
  moment: ReviewMoment,
  reviewedHead: string | undefined,
  env: {
    readPr: PrReader;
    git: CwdGit;
    cwd: string;
    pr?: number;
    detached: boolean;
    target?: string | undefined;
  }
): AttributionSubject {
  if (moment !== 'standalone') return { moment };
  // On a detached HEAD there is no branch to find a PR by: without --pr the PR is unknown,
  // which is not "no PR".
  if (env.pr === undefined && env.detached) return { moment, stamp: 'unknown' };
  let found: ReturnType<PrReader>;
  try {
    found = env.readPr(env.cwd, env.pr);
  } catch {
    return { moment, stamp: 'unknown' };
  }
  if (found === undefined) return { moment, stamp: 'unstamped' };
  const { body, headSha: prHead } = found;
  const stamp = attributionStampState({
    stamp: parseProvenanceStamp(body),
    prHead,
    reviewedHead: reviewedHead ?? '',
    onlyBaseMergesAfter: (finalHead) =>
      prHead === undefined
        ? undefined
        : onlyBaseMergesAfter(env.git, env.cwd, { finalHead, prHead, target: env.target }),
  });
  return stamp === 'unknown' ? { moment, stamp } : { moment, stamp, pr: found.number };
}

/**
 * Append the one not-measured record of a standalone review that failed its gate (or whose
 * directory name is no review label); nothing for any other review. Returns what was written,
 * as the sentence the refusal says.
 */
function appendUnmeasuredRecord(
  at: { root: string; log: { tracked: boolean } },
  run: Omit<Parameters<typeof buildUnmeasuredRecord>[0], 'codes' | 'head'>,
  head: string | undefined,
  gated: GatedReviewReceipt
): string {
  if (run.subject.moment !== 'standalone') return 'nothing was recorded';
  if (!head) return 'nothing was recorded (HEAD could not be resolved)';
  const codes = gated.report.pass ? [] : gated.report.failures.map((f) => f.code);
  const record = buildUnmeasuredRecord({ ...run, head, codes });
  const res = appendReviewAttribution(at.root, [record], at.log);
  return res.error === undefined
    ? 'the review was recorded as not measured'
    : `nothing was recorded (the append failed: ${res.error})`;
}

/**
 * The finding ids the session's `dismissed` decisions of this review and round set aside (core
 * `dismissedFindingIds`), for a review in a session directory. None for a standalone review, or
 * when the decisions cannot be read (then nothing is left out of the measure).
 */
function sessionDismissals(dir: string, label: string, round: number): Set<string> {
  const sessionDir = sessionDirOfReviewDir(dir);
  if (sessionDir === undefined) return new Set();
  const state = readSessionReviewState(readSessionStateText(sessionDir));
  return dismissedFindingIds(state, label, round);
}

/**
 * Which review a record is about: the moment the directory states (or `--moment` where it states
 * none; the directory decides, as in the gate) and the directory's own name as the label. An
 * error, before anything is appended, when the name is not a valid label for that moment or
 * `--review` names another.
 */
function reviewIdentity(
  dir: string,
  opts: Pick<ReviewAttributionRecordOptions, 'review' | 'moment'>
): { moment: ReviewMoment; label: string } | { error: string; unlabelledStandalone?: true } {
  const expected = expectedReviewMoment(dir, opts.moment);
  if (expected.status === 'unknown') {
    return {
      error:
        'the receipt directory does not say which review this is (phase-N, final-all, or a ' +
        'directory under .harness/reviews); state it with --moment',
    };
  }
  const moment = expected.status === 'known' ? expected.moment : expected.directory;
  const label = reviewLabelOfDir(dir, moment);
  if (label === undefined) {
    const name =
      dir
        .replace(/[\\/]+$/, '')
        .split(/[\\/]+/)
        .pop() ?? '';
    return {
      error:
        `"${name}" is not a valid ${moment} review label (phase-N, final-all, or a standalone ` +
        'directory named for its branch and 40-character head, at most 200 characters)',
      ...(moment === 'standalone' && { unlabelledStandalone: true as const }),
    };
  }
  if (opts.review !== undefined && opts.review !== label) {
    return {
      error:
        `--review "${opts.review}" is not the receipt directory's label "${label}"; the label ` +
        'is always the directory name',
    };
  }
  return { moment, label };
}

/** The label a standalone review whose directory name is no review label is recorded under. */
const unlabelled = (head: string | undefined) => `unlabelled-${head ?? 'unknown'}`;

/** A branch name as the log holds it: at most 255 code points, no whitespace or control/format character. */
const BRANCH_LIMIT = 255;

/**
 * The checked-out branch, as the log can hold it, and whether HEAD is detached. A git branch
 * the log's alphabet cannot hold (whitespace or a format character, more than 255 code points)
 * has each such run replaced by `-` and is cut to fit, never refused; a cut name ends in `-` and
 * eight hex digits of a hash of the whole name, so two long names that share their first 246
 * code points stay apart. A detached HEAD (or a git that cannot say) is no branch:
 * `(detached:<head>)`, which no git branch can be (`:` is not allowed in one), so detached
 * reviews of different commits are never grouped under one name.
 */
function branchOf(
  git: CwdGit,
  cwd: string,
  head: string | undefined
): { branch: string; detached: boolean } {
  const name = tryGit(git, ['rev-parse', '--abbrev-ref', 'HEAD'], cwd);
  if (!name || name === 'HEAD')
    return { branch: `(detached:${head ?? 'unknown'})`, detached: true };
  const points = Array.from(name.replace(/[\s\p{C}]+/gu, '-'));
  const cut = points.length <= BRANCH_LIMIT ? points : points.slice(0, BRANCH_LIMIT - 9);
  const suffix = cut === points ? '' : `-${computeContentHash(name).slice(0, 8)}`;
  const safe = cut.join('') + suffix;
  return { branch: safe === '' ? '(unnamed)' : safe, detached: false };
}

/**
 * Append a review's run and its blocking findings to the attribution log, which lives in the
 * repository's main worktree. It runs the receipt gate first and refuses a receipt that fails
 * it, appending no finding. A standalone review (a receipt under `.harness/reviews`, whatever
 * the receipt itself says) that fails its gate is appended as one `not-measured` record, so the
 * report can count what the measure is missing.
 */
export function runReviewAttributionRecord(
  opts: ReviewAttributionRecordOptions
): ReviewAttributionRecordOutcome {
  const cwd = opts.cwd ?? process.cwd();
  const git = opts.git ?? runGitIn;
  const pr = resolvePrNumber(opts.pr, undefined);
  if (!pr.ok) return { ok: false, message: `${pr.error}. Nothing was recorded`, failures: [] };
  const at = logRoot(git, cwd);
  if ('error' in at) return { ok: false, message: at.error, failures: [] };
  // A review that failed its gate is not a measurement: recording it would log a count the
  // gate could not verify (a missing findings file reads as zero findings).
  const gated = gateReviewReceipt({
    receiptPath: opts.receiptPath,
    cwd,
    git,
    ...(opts.moment !== undefined && { moment: opts.moment }),
  });
  const checked = gated.read && gated.result.checked ? gated.result : undefined;
  const identity = reviewIdentity(gated.dir, opts);
  const head = checked?.receipt.diff.head ?? tryGit(git, ['rev-parse', 'HEAD'], cwd);
  const { branch, detached } = branchOf(git, cwd, head);
  const subjectFor = (moment: ReviewMoment) =>
    subjectOf(moment, head, {
      readPr: opts.readPr ?? defaultPrReader,
      git,
      cwd,
      detached,
      target: checked?.receipt.diff.target,
      ...(pr.pr !== undefined && { pr: pr.pr }),
    });
  const now = (opts.now ?? (() => new Date()))();
  if ('error' in identity) {
    // Said with the gate's own failures, so a missing receipt still reads RECEIPT_MISSING.
    const failures = gated.report.pass ? [] : gated.report.failures;
    const also = failures.map((f) => `[${f.code}] ${f.message}`).join('; ');
    // A standalone review is never left out of the report: it is counted as not measured.
    const noted =
      identity.unlabelledStandalone === true
        ? appendUnmeasuredRecord(
            at,
            { review: unlabelled(head), branch, subject: subjectFor('standalone'), now },
            head,
            gated
          ) + (head ? ` under the label ${unlabelled(head)}` : '')
        : 'Nothing was recorded';
    const said = `${identity.error}. ${noted[0]?.toUpperCase()}${noted.slice(1)}`;
    const message = also === '' ? said : `${said}; the gate also failed: ${also}`;
    return { ok: false, message, failures };
  }
  const run = { review: identity.label, branch, subject: subjectFor(identity.moment), now };
  if (checked === undefined || !checked.pass) {
    const noted = appendUnmeasuredRecord(at, run, head, gated);
    return gateRefusal(gated, noted);
  }
  const findings = checked.tally.blocking;
  const dismissedIds = sessionDismissals(gated.dir, identity.label, checked.round);
  const records = buildAttributionRecords({
    ...run,
    head: checked.receipt.diff.head,
    tier: checked.receipt.tier,
    blockingFindings: findings,
    dismissedIds,
    // Unproven security suggestions neither block nor count: logged as a number, so the report
    // can say what the measure left out.
    unprovenSecurity: checked.tally.unprovenSecurity ?? 0,
  });
  const res = appendReviewAttribution(at.root, records, at.log);
  const ref = records[0]?.ref ?? `branch:${run.branch}`;
  return {
    ok: true,
    ref,
    stamp: records[0]?.stamp ?? 'not-applicable',
    blocking: findings.filter((f) => !dismissedIds.has(f.id)).length,
    appended: res.appended,
    mergedRuns: res.mergedRuns,
    ...(res.error !== undefined && {
      warning:
        `review attribution for ${ref} was not recorded: the append failed (${res.error}). ` +
        'Nothing was recorded; the review itself is unaffected.',
    }),
  };
}

export interface RecordOutcomeLine {
  level: 'error' | 'warn' | 'info';
  text: string;
}

/** Human output for `record`. A failed append is a warning, not a failure. */
export function formatRecordOutcome(out: ReviewAttributionRecordOutcome): RecordOutcomeLine[] {
  // Gate failure messages, directory names and refs come from files a repository can hold:
  // printed inert, so a control or bidi character cannot repaint the line.
  if (!out.ok) return [{ level: 'error', text: escapeTerminalText(out.message) }];
  // An append that failed recorded nothing: say that, and never print "Recorded" beside it.
  if (out.warning !== undefined) return [{ level: 'warn', text: escapeTerminalText(out.warning) }];
  return [
    {
      level: 'info',
      text:
        `Recorded review for ${escapeTerminalText(out.ref)} (${out.stamp}): ${out.blocking} blocking, ` +
        `${out.appended} record(s) appended` +
        (out.mergedRuns > 0
          ? `; merged with ${out.mergedRuns} other measured run(s) of this review at this ` +
            'head (their blocking findings are counted once each, as a union).'
          : '.'),
    },
  ];
}
