import type { ReviewAttributionRecord } from '@harness-engineering/types';
import { effectiveAttribution, findingPlaceKey, reviewAtHeadKey } from './attribution';
import { countsText, plural } from './stamp-grammar';

export interface StandalonePrLeak {
  /** `pr:N`. */
  ref: string;
  /** Full standalone reviews recorded for this PR. */
  reviews: number;
  /**
   * Blocking findings those reviews raised, counted from the log's finding records: per reviewed
   * head, once per place (file, start line, class) whatever the number of reviews of that head
   * (the most any one of them raised there), summed over the heads. This is the success measure:
   * lower is better.
   */
  blocking: number;
}

export interface ReviewAttributionSummary {
  reviews: number;
  findings: number;
  /** Finding counts by escaped-from stage, largest first. A ranking, not exact counts. */
  byStage: Record<string, number>;
  byClass: Record<string, number>;
  /** The per-PR measure: FULL standalone reviews of stamped PRs. */
  standaloneStamped: StandalonePrLeak[];
  /** Light standalone reviews of stamped PRs: listed, and not in the per-PR measure. */
  standaloneLight: Array<{ ref: string; reviews: number }>;
  standaloneUnstamped: number;
  /** Standalone reviews of PRs whose stamp's final review is not at the PR head. Not the measure. */
  standaloneStampStale: number;
  /** Standalone reviews of PRs whose stamp has no passing or overridden final-all row. Not the measure. */
  standaloneStampIncomplete: number;
  /** Standalone reviews whose PR could not be read. They are not in the per-PR measure. */
  standaloneUnknown: number;
  /** Standalone reviews whose receipt failed its gate and that were never measured. */
  notMeasured: number;
  /** Measured runs beyond the first of a review at a head: merged into one union of findings. */
  mergedRuns: number;
  /**
   * Full standalone reviews of a stamped PR at a head another label already measured (two branch
   * names for one head): merged into one union per head in the per-PR measure.
   */
  mergedReviews: number;
  /** Not-measured runs after a measured run of the same review at the same head. */
  laterNotMeasured: number;
  /** Not-measured runs before a measured run of the same review at the same head. */
  earlierNotMeasured: number;
  /** Runs with a review record that claims more findings than were written, or no review record. */
  incompleteRuns: number;
  /** Blocking findings a recorded dismissal set aside before the review was logged. Not counted. */
  dismissed: number;
  /**
   * `security` findings written as `Unproven:` suggestions because the reviewer could not prove
   * them with an exploit. They never block and have no finding record: not counted.
   */
  unprovenSecurity: number;
}

function ranked(counts: Map<string, number>): Record<string, number> {
  return Object.fromEntries([...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)));
}

function bump(counts: Map<string, number>, key: string): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

const byPrNumber = (a: { ref: string }, b: { ref: string }) =>
  Number(a.ref.replace(/^pr:/, '')) - Number(b.ref.replace(/^pr:/, ''));

/** What one review run is to the per-PR measure. */
type Standing =
  | 'measure'
  | 'light'
  | 'unstamped'
  | 'unknown'
  | 'stamp-stale'
  | 'stamp-incomplete'
  | 'other';

/** Only a full standalone review of a stamped PR measures the leak. */
function standingOf(run: Extract<ReviewAttributionRecord, { kind: 'review' }>): Standing {
  if (run.moment !== 'standalone') return 'other';
  if (run.stamp !== 'stamped') return run.stamp;
  return run.tier === 'full' ? 'measure' : 'light';
}

type Finding = Extract<ReviewAttributionRecord, { kind: 'finding' }>;

/**
 * The per-PR measure from the full standalone reviews of stamped PRs (`reviews`, by review) and
 * their finding records: for each PR and reviewed head, the union over the labels that reviewed
 * it, by place, the most any one review raised there; summed over the heads of a PR.
 */
function perPrMeasure(
  reviews: ReadonlyMap<string, { ref: string; head: string }>,
  findings: readonly Finding[]
): { perPr: StandalonePrLeak[]; mergedReviews: number } {
  const heads = new Map<string, Map<string, Map<string, number>>>();
  for (const [review, r] of reviews) {
    const key = `${r.ref}|${r.head}`;
    const labels = heads.get(key) ?? new Map<string, Map<string, number>>();
    labels.set(review, new Map());
    heads.set(key, labels);
  }
  for (const f of findings) {
    const counts = heads.get(`${f.ref}|${f.head}`)?.get(reviewAtHeadKey(f));
    const place = findingPlaceKey(f);
    if (counts !== undefined) counts.set(place, (counts.get(place) ?? 0) + 1);
  }
  const perPr = new Map<string, StandalonePrLeak>();
  let mergedReviews = 0;
  for (const [key, labels] of heads) {
    const ref = key.slice(0, key.indexOf('|'));
    const most = new Map<string, number>();
    for (const counts of labels.values())
      for (const [k, n] of counts) most.set(k, Math.max(n, most.get(k) ?? 0));
    const union = [...most.values()].reduce((a, b) => a + b, 0);
    const leak = perPr.get(ref) ?? { ref, reviews: 0, blocking: 0 };
    perPr.set(ref, { ref, reviews: leak.reviews + labels.size, blocking: leak.blocking + union });
    mergedReviews += labels.size - 1;
  }
  return { perPr: [...perPr.values()].sort(byPrNumber), mergedReviews };
}

export function summarizeReviewAttribution(
  records: readonly ReviewAttributionRecord[]
): ReviewAttributionSummary {
  const effective = effectiveAttribution(records);
  const byStage = new Map<string, number>();
  const byClass = new Map<string, number>();
  const measured = new Map<string, { ref: string; head: string }>();
  const light = new Map<string, number>();
  const count = {
    reviews: 0,
    unstamped: 0,
    unknown: 0,
    'stamp-stale': 0,
    'stamp-incomplete': 0,
    notMeasured: 0,
    dismissed: 0,
    unprovenSecurity: 0,
  };
  for (const r of effective.records) {
    if (r.kind === 'not-measured') count.notMeasured++;
    if (r.kind !== 'review') continue;
    count.reviews++;
    count.dismissed += r.dismissed ?? 0;
    count.unprovenSecurity += r.unprovenSecurity ?? 0;
    const how = standingOf(r);
    if (how !== 'measure' && how !== 'light' && how !== 'other') count[how]++;
    if (how === 'light') light.set(r.ref, (light.get(r.ref) ?? 0) + 1);
    if (how === 'measure') measured.set(reviewAtHeadKey(r), { ref: r.ref, head: r.head });
  }
  const findings = effective.records.filter((r): r is Finding => r.kind === 'finding');
  for (const r of findings) {
    bump(byStage, r.escapedFrom);
    bump(byClass, r.findingClass);
  }
  // Counted from the same finding records as the headline total, never from a review record's
  // own `blocking` claim, and by the same place key as the union (findingPlaceKey): the per-PR
  // total can never exceed the headline.
  const { perPr, mergedReviews } = perPrMeasure(measured, findings);
  return {
    reviews: count.reviews,
    findings: findings.length,
    byStage: ranked(byStage),
    byClass: ranked(byClass),
    standaloneStamped: perPr,
    standaloneLight: [...light].map(([ref, reviews]) => ({ ref, reviews })).sort(byPrNumber),
    standaloneUnstamped: count.unstamped,
    standaloneStampStale: count['stamp-stale'],
    standaloneStampIncomplete: count['stamp-incomplete'],
    standaloneUnknown: count.unknown,
    notMeasured: count.notMeasured,
    mergedRuns: effective.mergedRuns,
    mergedReviews,
    laterNotMeasured: effective.laterNotMeasured,
    earlierNotMeasured: effective.earlierNotMeasured,
    incompleteRuns: effective.incomplete,
    dismissed: count.dismissed,
    unprovenSecurity: count.unprovenSecurity,
  };
}

/** A string from the log as printable text: a control character is written as `\xNN`. */
function printable(text: string): string {
  // eslint-disable-next-line no-control-regex -- escaping control characters is the point
  return text.replace(/[\u0000-\u001f\u007f-\u009f]/g, (c) => {
    return `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`;
  });
}

function measureLines(summary: ReviewAttributionSummary): string[] {
  const { standaloneStamped: perPr, standaloneLight: light } = summary;
  const lines: string[] = [];
  if (perPr.length === 0) {
    lines.push(
      '  standalone reviews of stamped PRs: none recorded (no measurement yet, not a zero leak)'
    );
  } else {
    const total = perPr.reduce((n, p) => n + p.blocking, 0);
    lines.push(
      `  standalone reviews of stamped PRs: ${plural(perPr.length, 'PR')}, ${plural(total, 'blocking finding')}`
    );
    for (const p of perPr) {
      lines.push(
        `    ${printable(p.ref)}: ${p.blocking} blocking across ${plural(p.reviews, 'review')}`
      );
    }
  }
  if (light.length > 0) {
    const n = light.reduce((sum, p) => sum + p.reviews, 0);
    lines.push(`  light standalone reviews of stamped PRs: ${n} (not in the per-PR measure)`);
    for (const p of light)
      lines.push(`    ${printable(p.ref)}: light review; not a full measurement`);
  }
  return lines;
}

type CountKey =
  | 'standaloneUnstamped'
  | 'standaloneStampStale'
  | 'standaloneStampIncomplete'
  | 'standaloneUnknown'
  | 'notMeasured'
  | 'mergedRuns'
  | 'mergedReviews'
  | 'laterNotMeasured'
  | 'earlierNotMeasured'
  | 'incompleteRuns'
  | 'dismissed'
  | 'unprovenSecurity';

/** What the measure leaves out, and why: a count of the summary and the sentence after it. */
const LEFT_OUT: ReadonlyArray<readonly [CountKey, string, string]> = [
  ['standaloneUnstamped', 'standalone reviews recorded as unstamped', ''],
  [
    'standaloneStampStale',
    'standalone reviews of PRs with a stale stamp',
    "the stamp has one final-all row that passed or was overridden, but not at the commit the review read, or not at the PR head, or with commits after it; not in the per-PR measure. When the clone's default branch was out of date, recording the review again after `git fetch` upgrades it",
  ],
  [
    'standaloneStampIncomplete',
    'standalone reviews of PRs with an incomplete stamp',
    'the stamp has no final-all row, more than one, or one that neither passed nor was overridden; not in the per-PR measure',
  ],
  [
    'standaloneUnknown',
    'standalone reviews with unknown stamp state',
    'the PR, its head or its stamp could not be read; not in the per-PR measure',
  ],
  [
    'notMeasured',
    'standalone reviews not measured',
    'the receipt failed its gate, or its directory name is not a review label; their findings are not in the per-PR measure',
  ],
  [
    'mergedRuns',
    'merged runs',
    'a review measured again at the same head; the blocking findings of all its measured runs are counted once each, as a union',
  ],
  [
    'mergedReviews',
    'merged reviews',
    'a full standalone review of a PR head another label already measured; the blocking findings of both are counted once each per place, as a union',
  ],
  [
    'laterNotMeasured',
    'later runs not measured',
    'a run after a measured run of the same review at the same head failed its gate; it changes nothing',
  ],
  [
    'earlierNotMeasured',
    'earlier runs not measured',
    'a later run of the same review at the same head was measured, and counts',
  ],
  [
    'incompleteRuns',
    'incomplete runs',
    'not every record of the run was written, or it has no review record; not counted, and it supersedes nothing',
  ],
  [
    'dismissed',
    'dismissed',
    'blocking findings a recorded dismissal set aside; not counted, and never also counted as blocking',
  ],
  [
    'unprovenSecurity',
    'unproven security findings',
    'security findings the reviewer could not prove with an exploit and wrote as `Unproven:` suggestions; they neither block nor count, so a real vulnerability among them is missing from the measure',
  ],
];

/** One line per count that is above zero: what the measure leaves out, and why. */
function leftOutLines(
  summary: ReviewAttributionSummary,
  log: { invalid: number; stopped?: boolean }
): string[] {
  const { invalid } = log;
  const lines = LEFT_OUT.filter(([key]) => summary[key] > 0).map(([key, what, why]) =>
    why === '' ? `  ${what}: ${summary[key]}` : `  ${what}: ${summary[key]} (${why})`
  );
  if (invalid > 0) {
    const verb = invalid === 1 ? 'was' : 'were';
    lines.push(`  WARNING: ${plural(invalid, 'unreadable line')} ${verb} skipped`);
  }
  if (log.stopped === true) {
    lines.push(
      `  WARNING: reading stopped after ${plural(invalid, 'unreadable line')}; the rest of the log was not read and is not counted`
    );
  }
  return lines;
}

export function renderReviewAttributionReport(
  summary: ReviewAttributionSummary,
  log: { present: boolean; invalid: number; file: string; error?: string; stopped?: boolean }
): string[] {
  if (log.error !== undefined) {
    return [`Review attribution log at ${log.file} could not be read (${log.error}).`];
  }
  if (!log.present) return [`No review attribution recorded (no log file at ${log.file}).`];
  return [
    `Review attribution: ${plural(summary.reviews, 'review')}, ${plural(summary.findings, 'blocking finding')}`,
    `  escaped from: ${countsText(summary.byStage)}`,
    `  by class: ${countsText(summary.byClass)}`,
    ...measureLines(summary),
    ...leftOutLines(summary, log),
  ];
}
