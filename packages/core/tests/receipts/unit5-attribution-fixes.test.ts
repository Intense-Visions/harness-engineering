import { describe, it, expect } from 'vitest';
import type { ReadReviewDecision, ReviewAttributionRecord } from '@harness-engineering/types';
import {
  PROVENANCE_MARKER as MARKER,
  attributionStampState,
  dismissedFindingIds,
  parseProvenanceStamp,
  renderReviewAttributionReport,
  reviewLabelOfDir,
  summarizeReviewAttribution,
} from '../../src/receipts';
import { SESSION_REVIEW_LABEL, STANDALONE_REVIEW_LABEL } from '../../src/receipts/layout';
import {
  ATTRIBUTION_REVIEW_LABEL,
  ReviewAttributionRecordSchema,
  buildAttributionRecords,
  type AttributionSubject,
} from '../../src/receipts/attribution';
import type { BlockingReceiptFinding } from '../../src/receipts/schema';

const SHA = 'a'.repeat(40);

/**
 * Part E, unit 5, `bug-attribution-label-rejects-valid-standalone` and
 * `compliance-standalone-label-length`. Every label the receipt layout gives a review is a label
 * the log accepts: a standalone `<branch>-<head>` (leading `_` included, at most 200 characters)
 * and the session labels.
 */
describe('STANDALONE_REVIEW_LABEL: <sanitised branch>-<40-hex head>, at most 200 characters', () => {
  const rows: Array<[string, boolean]> = [
    [`main-${SHA}`, true],
    [`feat-x.y_z-${SHA}`, true],
    [`_wip-${SHA}`, true],
    [`feat-shift-left-pipeline-fidelity-${SHA}`, true],
    [`${'b'.repeat(159)}-${SHA}`, true],
    [`${'b'.repeat(160)}-${SHA}`, false],
    ['zzz', false],
    [SHA, false],
    [`-${SHA}`, false],
    [`.hidden-${SHA}`, false],
    // A cut that leaves a trailing `-` or `.` before the head's `-` is still a label (round 1).
    [`main--${SHA}`, true],
    [`main.-${SHA}`, true],
    [`main-${SHA.slice(1)}`, false],
    [`main-${'A'.repeat(40)}`, false],
    [`ma in-${SHA}`, false],
  ];
  it.each(rows)('%j -> %s', (label, ok) => {
    expect(STANDALONE_REVIEW_LABEL.test(label)).toBe(ok);
  });
});

describe('the log accepts every label reviewLabelOfDir gives', () => {
  const dirs: Array<[string, 'phase' | 'final' | 'standalone', string]> = [
    ['/r/.harness/reviews/_wip-' + SHA, 'standalone', `_wip-${SHA}`],
    ['/r/.harness/reviews/main-' + SHA, 'standalone', `main-${SHA}`],
    [`/r/.harness/reviews/${'b'.repeat(159)}-${SHA}`, 'standalone', `${'b'.repeat(159)}-${SHA}`],
    ['/r/.harness/sessions/s/reviews/phase-0', 'phase', 'phase-0'],
    ['/r/.harness/sessions/s/reviews/phase-12', 'phase', 'phase-12'],
    ['/r/.harness/sessions/s/reviews/final-all', 'final', 'final-all'],
  ];
  it.each(dirs)('%s', (dir, moment, label) => {
    expect(reviewLabelOfDir(dir, moment)).toBe(label);
    expect(ATTRIBUTION_REVIEW_LABEL.test(label)).toBe(true);
    const [record] = buildAttributionRecords({
      review: label,
      head: SHA,
      branch: 'main',
      subject: moment === 'standalone' ? { moment, stamp: 'unstamped' } : { moment },
      tier: 'full',
      blockingFindings: [],
      now: new Date(0),
    });
    expect(ReviewAttributionRecordSchema.safeParse(record).success).toBe(true);
  });
  it('a sample of session labels all match the log pattern', () => {
    for (const label of ['phase-0', 'phase-999999999', 'final-all']) {
      expect(SESSION_REVIEW_LABEL.test(label)).toBe(true);
      expect(ATTRIBUTION_REVIEW_LABEL.test(label)).toBe(true);
    }
  });
  it.each([
    ['a label for another moment', '/r/.harness/sessions/s/reviews/final-all', 'phase'],
    ['a standalone name that is not <branch>-<head>', '/r/.harness/reviews/zzz', 'standalone'],
    ['a lax session label', '/r/.harness/sessions/s/reviews/phase-01', 'phase'],
  ] as const)('%s is no label', (_name, dir, moment) => {
    expect(reviewLabelOfDir(dir, moment)).toBeUndefined();
  });
});

/**
 * Part E, unit 5, `architecture-decision-matching-in-cli`: which findings a session dismissed is
 * decided in core. A dismissal applies to the review its label names and the round it was taken
 * in (no round: round 1), and only to the ids it names.
 */
describe('dismissedFindingIds', () => {
  const d = (over: Partial<ReadReviewDecision> & Record<string, unknown> = {}) =>
    ({
      state: 'REVIEW',
      phase: 0,
      kind: 'dismissed',
      findingIds: ['b1'],
      rationale: 'r',
      decidedBy: 'human',
      ...over,
    }) as ReadReviewDecision;
  const state = (decisions: Record<string, ReadReviewDecision[]>) => ({
    decisions: new Map(Object.entries(decisions)),
  });
  it.each<[string, Record<string, ReadReviewDecision[]>, number, string[]]>([
    ['no decisions', {}, 1, []],
    ['a dismissal of this review, round 1 (round absent)', { 'phase-0': [d()] }, 1, ['b1']],
    ['a dismissal of round 2, read at round 1', { 'phase-0': [d({ round: 2 })] }, 1, []],
    ['a dismissal of round 2, read at round 2', { 'phase-0': [d({ round: 2 })] }, 2, ['b1']],
    ['a dismissal of another review', { 'phase-1': [d({ phase: 1 })] }, 1, []],
    [
      'an override and a dismissal',
      {
        'phase-0': [
          d({ kind: 'findings' } as Partial<ReadReviewDecision>),
          d({ findingIds: ['b1', 'b2'] }),
        ],
      },
      1,
      ['b1', 'b2'],
    ],
  ])('%s', (_name, decisions, round, ids) => {
    expect([...dismissedFindingIds(state(decisions), 'phase-0', round)].sort()).toEqual(ids);
  });
});

const HEADER =
  '| Review | Moment | Tier | Backend | Reviewers | Diff | Coverage | Gate | Blocking | By class | Escaped from | Override |';
const RULE = '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |';
const row = (review: string, diff: string, gate: string) =>
  `| ${review} | ${review === 'final-all' ? 'final' : 'phase'} | full | agent | 5/5 | ${diff} | 9/9 files | ${gate} | 0 | none | none | none |`;
const body = (...rows: string[]) =>
  [MARKER, '### Review provenance', '', HEADER, RULE, ...rows, '', MARKER].join('\n');
const PR_HEAD = 'bbbbbbb' + '1'.repeat(33);
const OLD = 'aaaaaaa' + '2'.repeat(33);
const AT_HEAD = row('final-all', '0000000..bbbbbbb', 'pass at bbbbbbb');
const AT_OLD = row('final-all', '0000000..aaaaaaa', 'pass at aaaaaaa');

/**
 * Part E, unit 5: the stamp-state policy, in core. Partition: the PR body {no stamp, a stamp that
 * was not read, read with no final row, two final rows, one final row that failed, one that
 * passed at the PR head, at another commit, with commits counted after it} x the PR head {a full
 * sha, unknown} x the reviewed head {the PR head, another commit} x the commits after an older
 * final row {only merges of the base branch, anything else, unknown}.
 * `bug-stamped-ignores-reviewed-head`: a review of another commit than the PR head is never
 * `stamped`. `adversarial-done-commits-starve-measure`: merges of the base branch after the final
 * review (GitHub's "Update branch") do not make the stamp stale.
 */
describe('attributionStampState', () => {
  const state = (
    text: string,
    over: { prHead?: string | undefined; reviewed?: string; merges?: boolean | undefined } = {}
  ) => {
    const asked: string[] = [];
    const out = attributionStampState({
      stamp: parseProvenanceStamp(text),
      prHead: 'prHead' in over ? over.prHead : PR_HEAD,
      reviewedHead: over.reviewed ?? PR_HEAD,
      onlyBaseMergesAfter: (finalHead) => {
        asked.push(finalHead);
        return over.merges;
      },
    });
    return { out, asked };
  };
  it.each<[string, string, Parameters<typeof state>[1], string]>([
    ['no stamp in the body', 'Summary', {}, 'unstamped'],
    ['two visible stamps', `${body(AT_HEAD)}\n\n${body(AT_HEAD)}`, {}, 'unknown'],
    [
      'a stamp with no final row',
      body(row('phase-0', '0000000..bbbbbbb', 'pass at bbbbbbb')),
      {},
      'stamp-incomplete',
    ],
    ['two final rows', body(AT_HEAD, AT_HEAD), {}, 'stamp-incomplete'],
    [
      'a final row that failed at the PR head',
      body(row('final-all', '0000000..bbbbbbb', 'FAIL: FINAL_NOT_FULL')),
      {},
      'stamp-incomplete',
    ],
    ['a final row that passed at the PR head', body(AT_HEAD), {}, 'stamped'],
    [
      'an overridden final row at the PR head',
      body(row('final-all', '0000000..bbbbbbb', 'FAIL: FINAL_NOT_FULL (overridden)')),
      {},
      'stamped',
    ],
    ['no PR head', body(AT_HEAD), { prHead: undefined }, 'unknown'],
    [
      'no PR head and a stamp with no final row',
      body(row('phase-0', '0000000..bbbbbbb', 'pass at bbbbbbb')),
      { prHead: undefined },
      'unknown',
    ],
    ['a PR head that is not a full sha', body(AT_HEAD), { prHead: 'bbbbbbb' }, 'unknown'],
    [
      'a review of another commit than the PR head',
      body(AT_HEAD),
      { reviewed: OLD },
      'stamp-stale',
    ],
    ['a final row at an older commit, commits after it unknown', body(AT_OLD), {}, 'stamp-stale'],
    [
      'a final row at an older commit, other commits after it',
      body(AT_OLD),
      { merges: false },
      'stamp-stale',
    ],
    [
      'a final row at an older commit, only base merges after it',
      body(AT_OLD),
      { merges: true },
      'stamped',
    ],
    [
      'only base merges after it, but the review read another commit',
      body(AT_OLD),
      { merges: true, reviewed: OLD },
      'stamp-stale',
    ],
    [
      'a final row with commits counted after it',
      body(row('final-all', '0000000..bbbbbbb', 'pass at bbbbbbb, +2 commits not reviewed')),
      { merges: true },
      'stamp-stale',
    ],
    [
      'a final row that failed at an older commit',
      body(row('final-all', '0000000..aaaaaaa', 'FAIL: FINAL_NOT_FULL')),
      { merges: true },
      'stamp-incomplete',
    ],
  ])('%s -> %s', (_name, text, over, expected) => {
    expect(state(text, over).out).toBe(expected);
  });
  it('asks about the commits after the final row only when that decides, with its abbreviated head', () => {
    expect(state(body(AT_HEAD)).asked).toEqual([]);
    expect(state(body(AT_OLD), { merges: true }).asked).toEqual(['aaaaaaa']);
    expect(state(body(AT_OLD), { reviewed: OLD }).asked).toEqual([]);
  });
});

const finding = (id: string, line = 1): BlockingReceiptFinding => ({
  id,
  file: 'src/a.ts',
  lineRange: [line, line],
  severity: 'critical',
  title: id,
  findingClass: 'stale-claim',
  escapedFrom: 'plan',
});
let nextRun = 100;
const run = (
  subject: AttributionSubject,
  review: string,
  findings: BlockingReceiptFinding[],
  head = SHA
): ReviewAttributionRecord[] => {
  const id = nextRun++;
  return buildAttributionRecords({
    review,
    head,
    branch: 'main',
    subject,
    tier: 'full',
    blockingFindings: findings,
    now: new Date(0),
  }).map((r) => ({ ...r, run: id }));
};
const STAMPED: AttributionSubject = { moment: 'standalone', stamp: 'stamped', pr: 42 };

/**
 * Part E, unit 5, `adversarial-per-pr-double-count-across-labels`: two cold full reviews of one
 * PR head under two labels (two branch names) are one measurement of that head: their findings
 * are counted once each per place, as the runs of one review are.
 */
describe('the per-PR measure counts one head once', () => {
  it('two labels at one head: the union, and the extra review is said', () => {
    const records = [
      ...run(STAMPED, `main-${SHA}`, [finding('a'), finding('b', 2)]),
      ...run(STAMPED, `feat-${SHA}`, [finding('a2'), finding('c', 3)]),
    ];
    const s = summarizeReviewAttribution(records);
    expect(s.standaloneStamped).toEqual([{ ref: 'pr:42', reviews: 2, blocking: 3 }]);
    expect(s.mergedReviews).toBe(1);
    const lines = renderReviewAttributionReport(s, { present: true, invalid: 0, file: 'log' });
    expect(lines).toContain('    pr:42: 3 blocking across 2 reviews');
    expect(lines).toContain(
      '  merged reviews: 1 (a full standalone review of a PR head another label already measured; the blocking findings of both are counted once each per place, as a union)'
    );
  });
  it('two labels at two heads: summed, nothing merged', () => {
    const s = summarizeReviewAttribution([
      ...run(STAMPED, `main-${SHA}`, [finding('a')]),
      ...run(STAMPED, `main-${'c'.repeat(40)}`, [finding('a')], 'c'.repeat(40)),
    ]);
    expect(s.standaloneStamped).toEqual([{ ref: 'pr:42', reviews: 2, blocking: 2 }]);
    expect(s.mergedReviews).toBe(0);
  });
  it('the per-PR total never exceeds the headline', () => {
    const s = summarizeReviewAttribution([
      ...run(STAMPED, `main-${SHA}`, [finding('a')]),
      ...run(STAMPED, `feat-${SHA}`, [finding('a')]),
    ]);
    expect(s.standaloneStamped[0]?.blocking).toBe(1);
    expect(s.findings).toBe(2);
  });
});

/**
 * Part E, unit 5, `bug-report-stale-incomplete-sentences`: each sentence of the report is true of
 * every review it counts.
 */
describe('the report says what each left-out count holds', () => {
  const lines = (stamp: 'stamp-stale' | 'stamp-incomplete' | 'unknown') =>
    renderReviewAttributionReport(
      summarizeReviewAttribution(
        run(
          stamp === 'unknown' ? { moment: 'standalone', stamp } : { ...STAMPED, stamp },
          `main-${SHA}`,
          []
        )
      ),
      { present: true, invalid: 0, file: 'log' }
    );
  it.each([
    [
      'stamp-stale',
      "  standalone reviews of PRs with a stale stamp: 1 (the stamp has one final-all row that passed or was overridden, but not at the commit the review read, or not at the PR head, or with commits after it; not in the per-PR measure. When the clone's default branch was out of date, recording the review again after `git fetch` upgrades it)",
    ],
    [
      'stamp-incomplete',
      '  standalone reviews of PRs with an incomplete stamp: 1 (the stamp has no final-all row, more than one, or one that neither passed nor was overridden; not in the per-PR measure)',
    ],
    [
      'unknown',
      '  standalone reviews with unknown stamp state: 1 (the PR, its head or its stamp could not be read; not in the per-PR measure)',
    ],
  ] as const)('%s', (stamp, sentence) => {
    expect(lines(stamp)).toContain(sentence);
  });
});
