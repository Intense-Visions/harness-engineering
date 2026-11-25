import * as fs from 'node:fs';
import * as path from 'node:path';
import { z } from 'zod';
import {
  ESCAPED_FROM_STAGES,
  FULL_SHA_PATTERN,
  FINDING_CLASSES,
  REVIEW_GATE_FAILURE_CODES,
  REVIEW_TIERS,
  type FindingAttribution,
  type ReviewAttributionContext,
  type ReviewAttributionRecord,
  type ReviewGateFailureCode,
  type ReviewRunAttribution,
  type ReviewStampState,
  type ReviewTier,
  type UnmeasuredReviewAttribution,
} from '@harness-engineering/types';

/**
 * The attribution log: `.harness/metrics/review-attribution.jsonl` under `root`, which callers
 * resolve to the repository's main worktree so every worktree shares one log. It is
 * machine-local (`.harness/metrics/*` is ignored); the provenance stamp carries the same counts
 * so they travel with the PR.
 */
export function reviewAttributionPath(root: string): string {
  return path.join(root, '.harness', 'metrics', 'review-attribution.jsonl');
}

/**
 * A review label as the log holds it: one path-safe segment of at most 200 characters that does
 * not start with `.` or `-`. Every label the layout gives a review (`phase-N`, `final-all`, and a
 * standalone `<branch>-<head>`, which may start with `_`: layout.ts STANDALONE_REVIEW_LABEL)
 * matches it; `record` takes the label from the receipt directory with `reviewLabelOfDir`.
 */
export const ATTRIBUTION_REVIEW_LABEL = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,199}$/;
const NAME = '[^\\s\\p{C}]{1,255}';
const common = {
  schemaVersion: z.literal(1),
  ts: z.string().min(1),
  ref: z.string().regex(new RegExp(`^(?:pr:[1-9][0-9]*|branch:${NAME})$`, 'u')),
  branch: z.string().regex(new RegExp(`^${NAME}$`, 'u')),
  head: z.string().regex(FULL_SHA_PATTERN),
  review: z.string().regex(ATTRIBUTION_REVIEW_LABEL),
  run: z.number().int().nonnegative().exactOptional(),
};
/** The (moment, stamp) pairs that occur. Any other pair is not a record. */
const context = z.union([
  z.object({
    moment: z.literal('standalone'),
    stamp: z.enum(['stamped', 'stamp-stale', 'stamp-incomplete', 'unstamped', 'unknown']),
  }),
  z.object({ moment: z.enum(['phase', 'final']), stamp: z.literal('not-applicable') }),
]);
const kinds = [
  z.object({
    ...common,
    kind: z.literal('review'),
    tier: z.enum(REVIEW_TIERS),
    blocking: z.number().int().nonnegative(),
    dismissed: z.number().int().nonnegative().exactOptional(),
  }),
  z.object({
    ...common,
    kind: z.literal('finding'),
    findingId: z.string().min(1),
    file: z.string().min(1),
    line: z.number().int().nonnegative().exactOptional(),
    findingClass: z.enum(FINDING_CLASSES),
    escapedFrom: z.enum(ESCAPED_FROM_STAGES),
  }),
  z.object({
    ...common,
    kind: z.literal('not-measured'),
    codes: z.array(z.enum(REVIEW_GATE_FAILURE_CODES)),
  }),
] as const;

/** The stamp states that are about a PR's stamp, so the record names the PR. */
const NAMES_ITS_PR: ReadonlySet<ReviewStampState> = new Set([
  'stamped',
  'stamp-stale',
  'stamp-incomplete',
]);

export const ReviewAttributionRecordSchema = z
  .union([kinds[0].and(context), kinds[1].and(context), kinds[2].and(context)])
  .refine(
    (r) => !NAMES_ITS_PR.has(r.stamp) || r.ref.startsWith('pr:'),
    'a record of a stamped PR names its PR'
  );

/** What a run is about. The moment and the stamp state follow from it, so no other pair is built. */
export type AttributionSubject =
  | { moment: 'phase' | 'final' }
  | { moment: 'standalone'; stamp: 'stamped' | 'stamp-stale' | 'stamp-incomplete'; pr: number }
  | { moment: 'standalone'; stamp: 'unstamped'; pr?: number }
  | { moment: 'standalone'; stamp: 'unknown' };

export interface AttributionRunInput {
  /** The review's label: `phase-0`, `final-all`, or the standalone directory name. */
  review: string;
  /** The reviewed commit. */
  head: string;
  branch: string;
  subject: AttributionSubject;
  now: Date;
}

/** The fields every record of one run shares. The run id is written by the append. */
function baseOf(input: AttributionRunInput) {
  const { subject } = input;
  const pr = 'pr' in subject ? subject.pr : undefined;
  const at: ReviewAttributionContext =
    subject.moment === 'standalone'
      ? { moment: subject.moment, stamp: subject.stamp }
      : { moment: subject.moment, stamp: 'not-applicable' };
  return {
    schemaVersion: 1 as const,
    ts: input.now.toISOString(),
    ref: pr !== undefined ? `pr:${pr}` : `branch:${input.branch}`,
    branch: input.branch,
    head: input.head,
    review: input.review,
    ...at,
  };
}

/** One `review` record for the run, then one `finding` record per blocking finding. */
export function buildAttributionRecords(
  input: AttributionRunInput & {
    tier: ReviewTier;
    /** The review's blocking findings (the gate's tally). */
    blockingFindings: ReadonlyArray<
      Pick<FindingAttribution, 'file' | 'findingClass' | 'escapedFrom'> & {
        id: string;
        lineRange: readonly [number, number];
      }
    >;
    /** Ids a recorded dismissal of this review and round set aside: not logged, only counted. */
    dismissedIds?: ReadonlySet<string>;
  }
): ReviewAttributionRecord[] {
  const base = baseOf(input);
  const dismissed = input.dismissedIds ?? new Set<string>();
  const kept = input.blockingFindings.filter((f) => !dismissed.has(f.id));
  const left = input.blockingFindings.length - kept.length;
  const run: ReviewRunAttribution = {
    ...base,
    kind: 'review',
    tier: input.tier,
    blocking: kept.length,
    ...(left > 0 && { dismissed: left }),
  };
  const findings = kept.map(
    (f): FindingAttribution => ({
      ...base,
      kind: 'finding',
      findingId: f.id,
      file: f.file,
      line: f.lineRange[0],
      findingClass: f.findingClass,
      escapedFrom: f.escapedFrom,
    })
  );
  return [run, ...findings];
}

/** The not-measured record for a review whose receipt failed its gate. */
export function buildUnmeasuredRecord(
  input: AttributionRunInput & { codes: readonly ReviewGateFailureCode[] }
): UnmeasuredReviewAttribution {
  return { ...baseOf(input), kind: 'not-measured', codes: [...new Set(input.codes)] };
}

const RANK: Record<ReviewStampState, number> = {
  'not-applicable': 0,
  unknown: 1,
  unstamped: 2,
  'stamp-incomplete': 3,
  'stamp-stale': 4,
  stamped: 5,
};
type Kind = 'measured' | 'not-measured' | 'incomplete';

/**
 * What kind of run the records of one run id are: measured (a review record and every finding
 * record it claims; an old-format run 0 is taken whole), not measured (a not-measured record and
 * no review record), or incomplete (anything else, including finding records with no review).
 */
function kindOf(run: number, records: readonly ReviewAttributionRecord[]): Kind {
  const review = records.find((r) => r.kind === 'review');
  if (review === undefined) {
    return records.some((r) => r.kind === 'not-measured') ? 'not-measured' : 'incomplete';
  }
  const findings = records.filter((r) => r.kind === 'finding').length;
  return run === 0 || findings === review.blocking ? 'measured' : 'incomplete';
}

/** The runs of one review at one head, earliest first, each with its kind. */
function runsOf(records: readonly ReviewAttributionRecord[]) {
  const byRun = new Map<number, ReviewAttributionRecord[]>();
  for (const r of records) {
    const id = r.run ?? 0;
    byRun.set(id, [...(byRun.get(id) ?? []), r]);
  }
  return [...byRun]
    .sort((a, b) => a[0] - b[0])
    .map(([id, rs]) => ({ id, records: rs, kind: kindOf(id, rs) }));
}

/** How the runs of one review at one head stand. One function for `record` and `report`. */
export interface RunStanding {
  /** Measured runs beyond the first: their findings are merged into one union. */
  mergedRuns: number;
  /** Not-measured runs after the first measured run. They change nothing. */
  laterNotMeasured: number;
  /** Not-measured runs before the first measured run. The measurement counts. */
  earlierNotMeasured: number;
  /** Runs that are neither measured nor not measured. Never counted, supersede nothing. */
  incomplete: number;
  /** No run was measured and at least one was not measured: the review is not measured. */
  unmeasured: boolean;
}

export function runStanding(records: readonly ReviewAttributionRecord[]): RunStanding {
  const runs = runsOf(records);
  const first = runs.findIndex((r) => r.kind === 'measured');
  const notMeasured = runs
    .map((r, i) => ({ i, nm: r.kind === 'not-measured' }))
    .filter((r) => r.nm);
  const measured = runs.filter((r) => r.kind === 'measured').length;
  return {
    mergedRuns: Math.max(0, measured - 1),
    laterNotMeasured: first < 0 ? 0 : notMeasured.filter((r) => r.i > first).length,
    earlierNotMeasured: first < 0 ? 0 : notMeasured.filter((r) => r.i < first).length,
    incomplete: runs.filter((r) => r.kind === 'incomplete').length,
    unmeasured: first < 0 && notMeasured.length > 0,
  };
}

/** The record of the best stamp state any run read: the highest rank, the latest among equals. */
function bestStamp(
  records: readonly ReviewAttributionRecord[]
): ReviewAttributionRecord | undefined {
  const later = (a: ReviewAttributionRecord, b: ReviewAttributionRecord) =>
    RANK[b.stamp] - RANK[a.stamp] || (b.run ?? 0) - (a.run ?? 0);
  return [...records].sort(later)[0];
}

type FindingRecord = Extract<ReviewAttributionRecord, { kind: 'finding' }>;

/** Where a finding is: its file, start line and class. Runs at one head raise it there again. */
const findingKey = (r: FindingRecord) => `${r.file}|${r.line ?? ''}|${r.findingClass}`;

/** A run's finding records, an old-format line written twice counted once, grouped by key. */
function findingsByKey(records: readonly ReviewAttributionRecord[]): Map<string, FindingRecord[]> {
  const seen = new Set<string>();
  const out = new Map<string, FindingRecord[]>();
  for (const r of records) {
    if (r.kind !== 'finding') continue;
    const id = `${r.findingId}|${r.file}|${r.line ?? ''}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.set(findingKey(r), [...(out.get(findingKey(r)) ?? []), r]);
  }
  return out;
}

/**
 * The union of measured runs' findings, de-duplicated by (file, start line, class): for each
 * place, as many findings as the run that raised most there (the latest such run's records). A
 * finding raised again by a later run is not counted twice; one a later run missed is kept.
 */
function unionOf(runsLatestFirst: ReadonlyArray<{ records: ReviewAttributionRecord[] }>) {
  const union = new Map<string, FindingRecord[]>();
  for (const run of runsLatestFirst) {
    for (const [key, found] of findingsByKey(run.records)) {
      if (found.length > (union.get(key)?.length ?? 0)) union.set(key, found);
    }
  }
  return [...union.values()].flat();
}

/**
 * The records one review at one head counts as: for a measured review one review record (the
 * latest measured run's, full when any measured run was full, its `blocking` the union's size)
 * and the union of every measured run's findings; for a review never measured its latest
 * not-measured record. The stamp state is the best any run read.
 */
function countedRecords(records: readonly ReviewAttributionRecord[]): ReviewAttributionRecord[] {
  const runs = runsOf(records);
  const measured = runs.filter((r) => r.kind === 'measured').reverse();
  const best = bestStamp(records);
  const stamp = best === undefined ? {} : stampOf(best);
  if (measured.length === 0) return unmeasuredRecord(runs, stamp);
  const union = unionOf(measured);
  const reviews = measured.flatMap((run) => run.records.filter((r) => r.kind === 'review'));
  const review = mergedReview(reviews, union.length);
  return review === undefined
    ? []
    : [{ ...review, ...stamp }, ...union.map((r) => ({ ...r, ...stamp }))];
}

type StampFields = ReturnType<typeof stampOf> | Record<string, never>;

/** A review never measured: its latest not-measured record. */
function unmeasuredRecord(runs: ReturnType<typeof runsOf>, stamp: StampFields) {
  const last = runs.filter((r) => r.kind === 'not-measured').at(-1)?.records;
  const record = last?.find((r) => r.kind === 'not-measured');
  return record === undefined ? [] : [{ ...record, ...stamp }];
}

/** The latest measured review record, full when any was, counting the union and the most dismissed. */
function mergedReview(reviews: ReviewRunAttribution[], blocking: number) {
  const latest = reviews[0];
  if (latest === undefined) return undefined;
  const tier = reviews.some((r) => r.tier === 'full') ? ('full' as const) : latest.tier;
  const dismissed = Math.max(0, ...reviews.map((r) => r.dismissed ?? 0));
  return { ...latest, tier, blocking, ...(dismissed > 0 ? { dismissed } : {}) };
}

/** A record's stamp state and ref. Written per branch so the (moment, stamp) pair stays one of the pairs that occur. */
const stampOf = (r: ReviewAttributionRecord): ReviewAttributionContext & { ref: string } =>
  r.moment === 'standalone'
    ? { moment: r.moment, stamp: r.stamp, ref: r.ref }
    : { moment: r.moment, stamp: r.stamp, ref: r.ref };

export interface EffectiveAttribution extends Omit<RunStanding, 'unmeasured'> {
  /** The records a report counts: for each review at each head, one review and its union. */
  records: ReviewAttributionRecord[];
}

/** The records of one review at one head: (head, moment, review). */
function groupsOf(records: readonly ReviewAttributionRecord[]) {
  const groups = new Map<string, ReviewAttributionRecord[]>();
  for (const r of records) {
    const key = `${r.head}|${r.moment}|${r.review}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return groups;
}

/**
 * The one rule for what a review's runs count as. A run is (head, moment, review, run id). For a
 * review at a head the blocking findings are the union of every measured run's, by file, start
 * line and class, so a later run never lowers the count (the code at a head does not change);
 * a not-measured or incomplete run supersedes nothing; a review counts as not measured only when
 * no run of it was measured. The stamp state is the best one any run read.
 */
export function effectiveAttribution(
  records: readonly ReviewAttributionRecord[]
): EffectiveAttribution {
  const out: EffectiveAttribution = {
    records: [],
    mergedRuns: 0,
    laterNotMeasured: 0,
    earlierNotMeasured: 0,
    incomplete: 0,
  };
  for (const group of groupsOf(records).values()) {
    const standing = runStanding(group);
    out.records.push(...countedRecords(group));
    out.mergedRuns += standing.mergedRuns;
    out.laterNotMeasured += standing.laterNotMeasured;
    out.earlierNotMeasured += standing.earlierNotMeasured;
    out.incomplete += standing.incomplete;
  }
  return out;
}

export interface ReviewAttributionRead {
  /** False when the log file does not exist. An absent log is not a log of zero findings. */
  present: boolean;
  records: ReviewAttributionRecord[];
  /** Lines that are not valid records. */
  invalid: number;
  /** Set when the log exists and could not be read (the errno code). */
  error?: string;
}

export function readReviewAttribution(root: string): ReviewAttributionRead {
  let text: string;
  try {
    text = fs.readFileSync(reviewAttributionPath(root), 'utf-8');
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code ?? 'unreadable';
    const absent = code === 'ENOENT' || code === 'ENOTDIR';
    return { present: !absent, records: [], invalid: 0, ...(!absent && { error: code }) };
  }
  const records: ReviewAttributionRecord[] = [];
  let invalid = 0;
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    try {
      const parsed = ReviewAttributionRecordSchema.safeParse(JSON.parse(line));
      if (parsed.success) records.push(parsed.data);
      else invalid++;
    } catch {
      invalid++;
    }
  }
  return { present: true, records, invalid };
}

export interface AppendAttributionResult {
  appended: number;
  /** The run id written on every appended record. */
  run?: number;
  /** Other measured runs of this review at this head, merged with it (runStanding). */
  mergedRuns: number;
  /** Set when nothing was appended. The caller says so; a review never fails on it. */
  error?: string;
}

/**
 * Append one run: every record gets one new run id, greater than any in the log, and the lines
 * are written in one append. A record the log could not read back is refused, with the whole
 * run. Never throws.
 */
export function appendReviewAttribution(
  root: string,
  records: readonly ReviewAttributionRecord[]
): AppendAttributionResult {
  const failed = (error: string): AppendAttributionResult => ({
    appended: 0,
    mergedRuns: 0,
    error,
  });
  try {
    const file = reviewAttributionPath(root);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const log = readReviewAttribution(root);
    if (log.error !== undefined) return failed(log.error);
    const last = log.records.reduce((max, r) => Math.max(max, r.run ?? 0), 0);
    const run = Math.max(Date.parse(records[0]?.ts ?? '') || 0, last + 1);
    const lines = records.map((r) => ({ ...r, run }));
    const bad = lines
      .map((l) => ReviewAttributionRecordSchema.safeParse(l))
      .find((p) => !p.success);
    if (bad?.error !== undefined) {
      const issue = bad.error.issues[0];
      return failed(`a record is not valid (${issue?.path.join('.')}: ${issue?.message})`);
    }
    const existing = log.present ? fs.readFileSync(file, 'utf-8') : '';
    const prefix = existing !== '' && !existing.endsWith('\n') ? '\n' : '';
    fs.appendFileSync(file, prefix + lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
    const first = lines[0];
    const group = log.records.filter(
      (r) => r.head === first?.head && r.moment === first.moment && r.review === first.review
    );
    const { mergedRuns } = runStanding([...group, ...lines]);
    return { appended: lines.length, run, mergedRuns };
  } catch (err) {
    return failed(err instanceof Error ? err.message : String(err));
  }
}
