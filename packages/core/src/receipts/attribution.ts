import * as fs from 'node:fs';
import * as path from 'node:path';
import { z } from 'zod';
import {
  ESCAPED_FROM_STAGES,
  FULL_SHA_PATTERN,
  FINDING_CLASSES,
  REVIEW_GATE_FAILURE_CODES,
  REVIEW_TIERS,
  STANDALONE_STAMP_STATES,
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
    stamp: z.enum(STANDALONE_STAMP_STATES),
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
    dismissedPlaces: z.array(z.string().min(1)).exactOptional(),
    unprovenSecurity: z.number().int().nonnegative().exactOptional(),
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
    /**
     * Ids a recorded dismissal of this review and round set aside: not logged, only counted. The
     * review record names them by place (placeKey), which is how a later run's union matches them.
     */
    dismissedIds?: ReadonlySet<string>;
    /**
     * The review's `Unproven:` security suggestions (the gate's tally): no finding record, only
     * counted on the review record, so the report can say the measure left them out.
     */
    unprovenSecurity?: number;
  }
): ReviewAttributionRecord[] {
  const base = baseOf(input);
  const dismissed = input.dismissedIds ?? new Set<string>();
  const kept = input.blockingFindings.filter((f) => !dismissed.has(f.id));
  const left = input.blockingFindings
    .filter((f) => dismissed.has(f.id))
    .map((f) => placeKey(f.file, f.lineRange[0], f.findingClass));
  const run: ReviewRunAttribution = {
    ...base,
    kind: 'review',
    tier: input.tier,
    blocking: kept.length,
    ...(left.length > 0 && { dismissed: left.length, dismissedPlaces: left }),
    ...((input.unprovenSecurity ?? 0) > 0 && { unprovenSecurity: input.unprovenSecurity }),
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
 * record it claims), not measured (a not-measured record and no review record), or incomplete
 * (anything else, including finding records with no review). A record with no run id is run 0
 * and is checked the same way.
 */
function kindOf(records: readonly ReviewAttributionRecord[]): Kind {
  const review = records.find((r) => r.kind === 'review');
  if (review === undefined) {
    return records.some((r) => r.kind === 'not-measured') ? 'not-measured' : 'incomplete';
  }
  const findings = records.filter((r) => r.kind === 'finding').length;
  return findings === review.blocking ? 'measured' : 'incomplete';
}

/** The runs of one review at one head, earliest first, each with its kind. */
function runsOf(records: readonly ReviewAttributionRecord[]) {
  const byRun = groupBy(records, (r) => r.run ?? 0);
  return [...byRun]
    .sort((a, b) => a[0] - b[0])
    .map(([id, rs]) => ({ id, records: rs, kind: kindOf(rs) }));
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

/**
 * Which review at which head a record is about: (head, moment, review label). The runs of one
 * such review are merged; the report's per-PR measure groups by it too. One definition for both.
 */
export const reviewAtHeadKey = (r: ReviewAttributionRecord): string =>
  `${r.head}|${r.moment}|${r.review}`;

/** Records grouped by a key, in order. Linear: a long log is grouped in one pass. */
function groupBy<K, T>(items: readonly T[], key: (item: T) => K): Map<K, T[]> {
  const out = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const group = out.get(k);
    if (group === undefined) out.set(k, [item]);
    else group.push(item);
  }
  return out;
}

/** A place as the union keys it: file, start line and class. */
const placeKey = (file: string, line: number | undefined, findingClass: string): string =>
  `${file}|${line ?? ''}|${findingClass}`;

/**
 * Where a finding is: its file, start line and class. Runs at one head raise it there again, so
 * the union (and the per-PR measure) counts a place once, and a dismissal is matched by it too
 * (never by id: ids are a run's own). One definition for all three.
 */
export const findingPlaceKey = (r: FindingRecord): string =>
  placeKey(r.file, r.line, r.findingClass);

/** A run's finding records, less those at a place `setAside` names, grouped by place. */
function findingsByKey(
  records: readonly ReviewAttributionRecord[],
  setAside: ReadonlySet<string>
): Map<string, FindingRecord[]> {
  const found = records.filter(
    (r): r is FindingRecord => r.kind === 'finding' && !setAside.has(findingPlaceKey(r))
  );
  return groupBy(found, findingPlaceKey);
}

/** The places a run's review record says a dismissal set aside. */
const dismissedPlacesOf = (records: readonly ReviewAttributionRecord[]): string[] =>
  records.flatMap((r) => (r.kind === 'review' ? (r.dismissedPlaces ?? []) : []));

/**
 * The union of measured runs' findings, de-duplicated by (file, start line, class): for each
 * place, as many findings as the run that raised most there (the latest such run's records). A
 * finding raised again by a later run is not counted twice; one a later run missed is kept,
 * unless a later run's dismissal set aside a finding at its place (then it is dismissed, never
 * also blocking).
 */
function unionOf(runsLatestFirst: ReadonlyArray<{ records: ReviewAttributionRecord[] }>) {
  const union = new Map<string, FindingRecord[]>();
  const dismissedLater = new Set<string>();
  for (const run of runsLatestFirst) {
    for (const [key, found] of findingsByKey(run.records, dismissedLater)) {
      if (found.length > (union.get(key)?.length ?? 0)) union.set(key, found);
    }
    for (const place of dismissedPlacesOf(run.records)) dismissedLater.add(place);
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

/**
 * The latest measured review record, full when any was, counting the union, and as dismissed
 * every place any run's dismissal set aside (or the most any run counted, for a run that wrote
 * no places).
 */
function mergedReview(reviews: ReviewRunAttribution[], blocking: number) {
  const latest = reviews[0];
  if (latest === undefined) return undefined;
  const tier = reviews.some((r) => r.tier === 'full') ? ('full' as const) : latest.tier;
  const places = [...new Set(reviews.flatMap((r) => r.dismissedPlaces ?? []))];
  const dismissed = Math.max(places.length, ...reviews.map((r) => r.dismissed ?? 0));
  const { dismissed: _d, dismissedPlaces: _p, unprovenSecurity: _u, ...rest } = latest;
  return {
    ...rest,
    tier,
    blocking,
    ...(dismissed > 0 && { dismissed }),
    ...(places.length > 0 && { dismissedPlaces: places }),
    ...mergedUnproven(reviews),
  };
}

/** Unproven suggestions have no place in the log, so runs merge by the most any one counted. */
function mergedUnproven(reviews: ReviewRunAttribution[]): { unprovenSecurity?: number } {
  const most = Math.max(...reviews.map((r) => r.unprovenSecurity ?? 0));
  return most > 0 ? { unprovenSecurity: most } : {};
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
  return groupBy(records, reviewAtHeadKey);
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

/**
 * The most the log is read at: 8 MB, tens of thousands of runs. A larger log is refused (`report`
 * says why; `record` warns and appends nothing) rather than read whole into memory.
 */
export const REVIEW_ATTRIBUTION_LOG_MAX_BYTES = 8 * 1024 * 1024;

/**
 * Unreadable lines after which the log is no longer read: a log that holds this many is not one
 * `record` wrote, and parsing the rest would only cost time. The report says it stopped, and
 * `record` appends nothing to it (its run ids could not be checked against the unread rest).
 */
export const REVIEW_ATTRIBUTION_MAX_INVALID_LINES = 1000;

/** How the caller found the log in git: a log git tracks is refused (`trackedLogError`). */
export interface AttributionLogOptions {
  /** True when git tracks the log (`git ls-files --error-unmatch`, asked by the caller). */
  tracked?: boolean;
}

/**
 * Why a log git tracks is refused: it is a file a repository committed, not this machine's
 * measurement, so it is neither read as one nor appended to.
 */
const TRACKED_LOG =
  'the log is tracked by git (a committed .harness/metrics/review-attribution.jsonl is not ' +
  "this machine's measurement): it is neither read nor appended to";

/** Open flags that never follow a symbolic link or block on a FIFO (0 where the OS has none). */
const NO_FOLLOW = (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0);

type LogPlace = { status: 'absent' } | { status: 'present' } | { status: 'refused'; error: string };

/**
 * Whether the log's place is safe to use. `.harness`, `.harness/metrics` and the log are each
 * looked at without following links: a symbolic link at any of them, a `.harness` or `metrics`
 * that is not a directory, or a log that is not a regular file (a FIFO, a device, a directory) is
 * refused. A checked-out repository can commit any of those, and the log must never be written
 * outside the repository nor read from a file that never ends.
 */
function logPlace(root: string): LogPlace {
  const harness = path.join(root, '.harness');
  const steps: ReadonlyArray<readonly [string, string, 'dir' | 'file']> = [
    [harness, '.harness', 'dir'],
    [path.join(harness, 'metrics'), '.harness/metrics', 'dir'],
    [reviewAttributionPath(root), '.harness/metrics/review-attribution.jsonl', 'file'],
  ];
  for (const [p, name, want] of steps) {
    const step = placeStep(p, name, want);
    if (step !== undefined) return step;
  }
  return { status: 'present' };
}

/** One step of logPlace: undefined when this part of the path is what it should be. */
function placeStep(p: string, name: string, want: 'dir' | 'file'): LogPlace | undefined {
  let st: fs.Stats;
  try {
    st = fs.lstatSync(p);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code ?? 'unreadable';
    return code === 'ENOENT'
      ? { status: 'absent' }
      : { status: 'refused', error: `${name}: ${code}` };
  }
  const refused = (why: string): LogPlace => ({ status: 'refused', error: `${name} ${why}` });
  if (st.isSymbolicLink())
    return refused('is a symbolic link; the log is never followed through one');
  if (want === 'dir' && !st.isDirectory()) return refused('is not a directory');
  if (want === 'file' && !st.isFile()) return refused('is not a regular file');
  return undefined;
}

/** The text of an open log, after checking it is a regular file within the size limit. */
function readOpenLog(fd: number): { text: string } | { error: string } {
  const st = fs.fstatSync(fd);
  if (!st.isFile()) return { error: 'the log is not a regular file' };
  if (st.size > REVIEW_ATTRIBUTION_LOG_MAX_BYTES) {
    return {
      error: `the log is ${st.size} bytes, over the ${REVIEW_ATTRIBUTION_LOG_MAX_BYTES}-byte limit`,
    };
  }
  const buf = Buffer.alloc(st.size);
  let read = 0;
  while (read < st.size) {
    const n = fs.readSync(fd, buf, read, st.size - read, read);
    if (n === 0) break;
    read += n;
  }
  return { text: buf.subarray(0, read).toString('utf-8') };
}

interface ParsedLog {
  records: ReviewAttributionRecord[];
  /** Lines that are not valid records. */
  invalid: number;
  /** Set when reading stopped at REVIEW_ATTRIBUTION_MAX_INVALID_LINES unreadable lines. */
  stopped?: true;
}

/** One line as a record, or undefined. A line that cannot be one is not parsed at all. */
function parseLine(line: string): ReviewAttributionRecord | undefined {
  if (!line.startsWith('{') || !line.includes('"kind"')) return undefined;
  try {
    const parsed = ReviewAttributionRecordSchema.safeParse(JSON.parse(line));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The log's lines as records, and how many lines are not valid records. Reading stops after
 * REVIEW_ATTRIBUTION_MAX_INVALID_LINES unreadable lines.
 */
function parseLog(text: string): ParsedLog {
  const records: ReviewAttributionRecord[] = [];
  let invalid = 0;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (line === '') continue;
    const record = parseLine(line);
    if (record !== undefined) records.push(record);
    else if (++invalid >= REVIEW_ATTRIBUTION_MAX_INVALID_LINES) {
      return { records, invalid, stopped: true };
    }
  }
  return { records, invalid };
}

/** The errno code of an error, or its message. */
const errorText = (err: unknown): string =>
  (err as NodeJS.ErrnoException).code ?? (err instanceof Error ? err.message : String(err));

export interface ReviewAttributionRead {
  /** False when the log file does not exist. An absent log is not a log of zero findings. */
  present: boolean;
  records: ReviewAttributionRecord[];
  /** Lines that are not valid records. */
  invalid: number;
  /** Set when reading stopped at REVIEW_ATTRIBUTION_MAX_INVALID_LINES unreadable lines. */
  stopped?: true;
  /** Set when the log exists and could not be read (the errno code), or is refused. */
  error?: string;
}

/**
 * Read the log: only a regular file git does not track, reached through no symbolic link
 * (logPlace), of at most REVIEW_ATTRIBUTION_LOG_MAX_BYTES. Anything else is an error, never an
 * empty log.
 */
export function readReviewAttribution(
  root: string,
  opts: AttributionLogOptions = {}
): ReviewAttributionRead {
  const place = logPlace(root);
  if (place.status === 'absent') return { present: false, records: [], invalid: 0 };
  const unread = (error: string): ReviewAttributionRead => ({
    present: true,
    records: [],
    invalid: 0,
    error,
  });
  if (place.status === 'refused') return unread(place.error);
  if (opts.tracked === true) return unread(TRACKED_LOG);
  let fd: number | undefined;
  try {
    fd = fs.openSync(reviewAttributionPath(root), fs.constants.O_RDONLY | NO_FOLLOW);
    const read = readOpenLog(fd);
    return 'error' in read ? unread(read.error) : { present: true, ...parseLog(read.text) };
  } catch (err) {
    return unread(errorText(err));
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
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
 * A new run id: the run's time in microseconds plus a random part below 1000, and always above
 * every run id already in the log. Two runs appended in the same millisecond, from two worktrees
 * that read the log before either wrote, get different ids but for a one-in-a-thousand draw.
 * undefined when no such id is a safe integer (a log whose last run id is at the limit).
 */
function nextRunId(
  records: readonly ReviewAttributionRecord[],
  ts: string | undefined
): number | undefined {
  const last = records.reduce((max, r) => Math.max(max, r.run ?? 0), 0);
  const micros = (Date.parse(ts ?? '') || 0) * 1000;
  // Not a secret, only a tie-breaker between writers: Math.random is enough.
  const run = Math.max(micros, last + 1) + Math.floor(Math.random() * 1000);
  return Number.isSafeInteger(last + 1) && Number.isSafeInteger(run) ? run : undefined;
}

/** The first record of a run that the log could not read back, as an error; undefined if none. */
function invalidRecord(records: readonly ReviewAttributionRecord[]): string | undefined {
  const bad = records
    .map((r) => ReviewAttributionRecordSchema.safeParse(r))
    .find((p) => !p.success);
  const issue = bad?.error?.issues[0];
  return bad === undefined ? undefined : `${issue?.path.join('.')}: ${issue?.message}`;
}

/** Write all of `text` at the descriptor's end, however many writes it takes. */
function writeAll(fd: number, text: string): void {
  const buf = Buffer.from(text, 'utf-8');
  for (let at = 0; at < buf.length; ) at += fs.writeSync(fd, buf, at, buf.length - at);
}

/** The directories the log lives in, created where absent (logPlace has refused any link). */
function ensureLogDirectories(root: string): void {
  fs.mkdirSync(path.dirname(reviewAttributionPath(root)), { recursive: true });
}

/**
 * Append one run: every record gets one new run id, greater than any in the log, and the lines
 * are written in one append. The log is opened once, without following a link, and must be a
 * regular file within the size limit that git does not track; it is read through that one
 * descriptor (for the run ids and the trailing newline) and written through it. A record the
 * log could not read back (with its real run id) is refused, with the whole run, and so is a log
 * whose reading stopped early. Never throws.
 */
export function appendReviewAttribution(
  root: string,
  records: readonly ReviewAttributionRecord[],
  opts: AttributionLogOptions = {}
): AppendAttributionResult {
  const failed = (error: string): AppendAttributionResult => ({
    appended: 0,
    mergedRuns: 0,
    error,
  });
  // Checked before the log is touched: a run with a record the log could not read back is
  // refused whole, and leaves no file behind.
  const bad = invalidRecord(records.map((r) => ({ ...r, run: 0 })));
  if (bad !== undefined) return failed(`a record is not valid (${bad})`);
  const place = logPlace(root);
  if (place.status === 'refused') return failed(place.error);
  if (opts.tracked === true) return failed(TRACKED_LOG);
  let fd: number | undefined;
  try {
    ensureLogDirectories(root);
    const flags = fs.constants.O_RDWR | fs.constants.O_APPEND | fs.constants.O_CREAT | NO_FOLLOW;
    fd = fs.openSync(reviewAttributionPath(root), flags, 0o644);
    const existing = readOpenLog(fd);
    if ('error' in existing) return failed(existing.error);
    const log = parseLog(existing.text);
    if (log.stopped === true) {
      return failed(
        `the log has ${REVIEW_ATTRIBUTION_MAX_INVALID_LINES} or more unreadable lines; ` +
          'its run ids cannot be checked'
      );
    }
    const run = nextRunId(log.records, records[0]?.ts);
    if (run === undefined) return failed('the next run id would not be a safe integer');
    const lines = records.map((r) => ({ ...r, run }));
    const unreadable = invalidRecord(lines);
    if (unreadable !== undefined) return failed(`a record is not valid (${unreadable})`);
    const prefix = existing.text !== '' && !existing.text.endsWith('\n') ? '\n' : '';
    writeAll(fd, prefix + lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
    const first = lines[0];
    const group =
      first === undefined
        ? []
        : log.records.filter((r) => reviewAtHeadKey(r) === reviewAtHeadKey(first));
    const { mergedRuns } = runStanding([...group, ...lines]);
    return { appended: lines.length, run, mergedRuns };
  } catch (err) {
    return failed(errorText(err));
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
