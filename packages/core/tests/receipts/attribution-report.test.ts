import { describe, it, expect } from 'vitest';
import type { ReviewAttributionRecord, ReviewTier } from '@harness-engineering/types';
import {
  buildAttributionRecords,
  buildUnmeasuredRecord,
  type AttributionSubject,
} from '../../src/receipts/attribution';
import {
  renderReviewAttributionReport,
  summarizeReviewAttribution,
} from '../../src/receipts/attribution-report';
import type { BlockingReceiptFinding } from '../../src/receipts/schema';

const HEAD = 'b'.repeat(40);
const finding = (
  id: string,
  findingClass: BlockingReceiptFinding['findingClass'] = 'stale-claim',
  escapedFrom: BlockingReceiptFinding['escapedFrom'] = 'plan'
): BlockingReceiptFinding => ({
  id,
  file: 'src/a.ts',
  lineRange: [1, 1],
  severity: 'critical',
  title: id,
  findingClass,
  escapedFrom,
});
const stamped = (pr: number): AttributionSubject => ({
  moment: 'standalone',
  stamp: 'stamped',
  pr,
});
let nextRun = 1;
/** One recorded run: a review record and one record per finding, all with one new run id. */
function run(
  subject: AttributionSubject,
  review: string,
  findings: BlockingReceiptFinding[] = [],
  over: { tier?: ReviewTier; head?: string } = {}
): ReviewAttributionRecord[] {
  const id = nextRun++;
  return buildAttributionRecords({
    review,
    head: over.head ?? HEAD,
    branch: 'feat/x',
    subject,
    tier: over.tier ?? 'full',
    blockingFindings: findings,
    now: new Date(0),
  }).map((r) => ({ ...r, run: id }));
}
const notMeasured = (subject: AttributionSubject, review: string): ReviewAttributionRecord => ({
  ...buildUnmeasuredRecord({
    review,
    head: HEAD,
    branch: 'feat/x',
    subject,
    now: new Date(0),
    codes: ['HEAD_MISMATCH'],
  }),
  run: 1,
});
const present = { present: true, invalid: 0, file: '/x/review-attribution.jsonl' };
const report = (records: ReviewAttributionRecord[]) =>
  renderReviewAttributionReport(summarizeReviewAttribution(records), present);

describe('summarizeReviewAttribution', () => {
  const records = [
    ...run({ moment: 'phase' }, 'phase-0', [finding('a'), finding('b', 'edge-case', 'execution')]),
    ...run({ moment: 'final' }, 'final-all', [finding('c', 'stale-claim', 'plan')]),
    ...run(stamped(12), 'feat-x-1', [finding('d', 'design', 'spec')]),
    ...run(stamped(12), 'feat-x-2', [], { head: 'c'.repeat(40) }),
    ...run(stamped(3), 'feat-y-1'),
    ...run({ moment: 'standalone', stamp: 'unstamped' }, 'feat-z-1', [finding('e')]),
  ];
  it('counts reviews and findings, by stage and by class, largest first', () => {
    const s = summarizeReviewAttribution(records);
    expect(s).toMatchObject({ reviews: 6, findings: 5 });
    expect(Object.entries(s.byStage)).toEqual([
      ['plan', 3],
      ['execution', 1],
      ['spec', 1],
    ]);
    expect(Object.keys(s.byClass)[0]).toBe('stale-claim');
  });
  it('SC8: reports blocking findings per PR for standalone reviews of stamped PRs only, by PR number', () => {
    expect(summarizeReviewAttribution(records).standaloneStamped).toEqual([
      { ref: 'pr:3', reviews: 1, blocking: 0 },
      { ref: 'pr:12', reviews: 2, blocking: 1 },
    ]);
    expect(summarizeReviewAttribution(records).standaloneUnstamped).toBe(1);
  });
  it('the per-PR totals come from the finding records and never exceed the headline', () => {
    const s = summarizeReviewAttribution(records);
    const perPr = s.standaloneStamped.reduce((n, p) => n + p.blocking, 0);
    expect(perPr).toBeLessThanOrEqual(s.findings);
  });
});

/**
 * Fix 14. Input partition for a standalone review in the report: tier {full, light} x stamp
 * {stamped, unstamped, unknown}, plus a PR that has one of each tier. A light review of a
 * stamped PR is listed apart and is not in the per-PR measure: a zero from one reviewer that
 * read one file is not the pipeline's success criterion.
 */
describe('fix 14: a light standalone review is not a full measurement', () => {
  it.each([
    ['full', 'stamped', { perPr: ['pr:42'], light: [] }],
    ['light', 'stamped', { perPr: [], light: ['pr:42'] }],
    ['full', 'unstamped', { perPr: [], light: [] }],
    ['light', 'unstamped', { perPr: [], light: [] }],
    ['full', 'unknown', { perPr: [], light: [] }],
    ['light', 'unknown', { perPr: [], light: [] }],
  ] as const)('tier %s, %s', (tier, stamp, expected) => {
    const subject: AttributionSubject =
      stamp === 'stamped' ? stamped(42) : { moment: 'standalone', stamp };
    const s = summarizeReviewAttribution(run(subject, 'feat-x-1', [], { tier }));
    expect(s.standaloneStamped.map((p) => p.ref)).toEqual(expected.perPr);
    expect(s.standaloneLight.map((p) => p.ref)).toEqual(expected.light);
    expect(s.reviews).toBe(1);
  });
  it("a light review that found nothing is not printed as 'pr:42: 0 blocking' (the reviewers' reproduction)", () => {
    const lines = report(run(stamped(42), 'feat-x-1', [], { tier: 'light' }));
    expect(lines.join('\n')).not.toMatch(/pr:42: 0 blocking/);
    expect(lines).toContain(
      '  standalone reviews of stamped PRs: none recorded (no measurement yet, not a zero leak)'
    );
    expect(lines).toContain(
      '  light standalone reviews of stamped PRs: 1 (not in the per-PR measure)'
    );
    expect(lines).toContain('    pr:42: light review; not a full measurement');
  });
  it('a PR with a full and a light review: the full one is the measure, the light one is listed', () => {
    const records = [
      ...run(stamped(42), 'feat-x-1', [finding('a')]),
      ...run(stamped(42), 'feat-x-2', [finding('b')], { tier: 'light', head: 'c'.repeat(40) }),
    ];
    const s = summarizeReviewAttribution(records);
    expect(s.standaloneStamped).toEqual([{ ref: 'pr:42', reviews: 1, blocking: 1 }]);
    expect(s.standaloneLight).toEqual([{ ref: 'pr:42', reviews: 1 }]);
    expect(s.findings).toBe(2);
  });
});

describe('renderReviewAttributionReport', () => {
  it('prints the per-PR leak, including a PR whose standalone review found nothing', () => {
    const lines = report([
      ...run(stamped(12), 'feat-x-1', [finding('d')]),
      ...run(stamped(3), 'feat-y-1'),
    ]);
    expect(lines[0]).toBe('Review attribution: 2 reviews, 1 blocking finding');
    expect(lines).toContain('  standalone reviews of stamped PRs: 2 PRs, 1 blocking finding');
    expect(lines).toContain('    pr:3: 0 blocking across 1 review');
    expect(lines).toContain('    pr:12: 1 blocking across 1 review');
  });
  it('does not present an empty measure as a zero leak', () => {
    expect(report(run({ moment: 'phase' }, 'phase-0'))).toContain(
      '  standalone reviews of stamped PRs: none recorded (no measurement yet, not a zero leak)'
    );
  });
  it('says the log is absent rather than reporting zeros', () => {
    const lines = renderReviewAttributionReport(summarizeReviewAttribution([]), {
      ...present,
      present: false,
    });
    expect(lines).toEqual([
      'No review attribution recorded (no log file at /x/review-attribution.jsonl).',
    ]);
  });
  it('reports a log that exists and could not be read as an error, not as no log', () => {
    const lines = renderReviewAttributionReport(summarizeReviewAttribution([]), {
      ...present,
      error: 'EACCES',
    });
    expect(lines).toEqual([
      'Review attribution log at /x/review-attribution.jsonl could not be read (EACCES).',
    ]);
  });
  it('lists what the per-PR measure leaves out: unknown stamp state, not measured, unreadable lines', () => {
    const records = [
      ...run({ moment: 'standalone', stamp: 'unknown' }, 'feat-a-1', [finding('a')]),
      notMeasured({ moment: 'standalone', stamp: 'unstamped' }, 'feat-b-1'),
    ];
    const lines = renderReviewAttributionReport(summarizeReviewAttribution(records), {
      ...present,
      invalid: 2,
    });
    expect(lines).toContain(
      '  standalone reviews with unknown stamp state: 1 (the PR, its head or its stamp could not be read; not in the per-PR measure)'
    );
    expect(lines).toContain(
      '  standalone reviews not measured: 1 (the receipt failed its gate, or its directory name is not a review label; their findings are not in the per-PR measure)'
    );
    expect(lines).toContain('  WARNING: 2 unreadable lines were skipped');
  });
  it('round 4, fix 5: prints merged runs (a union) and incomplete runs', () => {
    const first = run(stamped(12), 'feat-x-1', [finding('a')]);
    const second = run(stamped(12), 'feat-x-1', [finding('b')]);
    const partial = run(stamped(12), 'feat-x-1', [finding('c'), finding('d')]).slice(0, 2);
    const lines = report([...first, ...second, ...partial]);
    expect(lines).toContain(
      '  merged runs: 1 (a review measured again at the same head; the blocking findings of all its measured runs are counted once each, as a union)'
    );
    expect(lines).toContain(
      '  incomplete runs: 1 (not every record of the run was written, or it has no review record; not counted, and it supersedes nothing)'
    );
    // a and b are at one place (file, line, class): counted once.
    expect(lines).toContain('    pr:12: 1 blocking across 1 review');
  });
  it('prints neither line when there is nothing to say', () => {
    const lines = report(run(stamped(12), 'feat-x-1')).join('\n');
    expect(lines).not.toMatch(/merged|not measured|incomplete|light/);
  });
  it('fix 14: escapes control characters in anything it prints from the log', () => {
    const [record] = run(stamped(12), 'feat-x-1');
    const forged = {
      ...record,
      ref: 'pr:9\u001b[2K\r  pr:9: 0 blocking across 50 reviews\u001b[8m',
    };
    // The schema refuses such a line; a caller that hands one in still gets inert output.
    const lines = report([forged as ReviewAttributionRecord]).join('\n');
    // eslint-disable-next-line no-control-regex -- the assertion is that no control character is printed
    expect(lines).not.toMatch(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/);
    expect(lines).toContain('\\x1b[2K\\x0d');
  });
});
