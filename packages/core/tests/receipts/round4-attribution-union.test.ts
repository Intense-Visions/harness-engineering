import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { ReviewAttributionRecord, ReviewStampState } from '@harness-engineering/types';
import {
  appendReviewAttribution,
  buildAttributionRecords,
  buildUnmeasuredRecord,
  type AttributionSubject,
} from '../../src/receipts/attribution';
import {
  renderReviewAttributionReport,
  summarizeReviewAttribution,
} from '../../src/receipts/attribution-report';
import type { BlockingReceiptFinding } from '../../src/receipts/schema';

/**
 * Round 4, fix 5. For one (head, moment, review), the counted blocking findings are the UNION of
 * every measured run's, de-duplicated by (file, start line, findingClass); the stamp state is the
 * best any run read; a not-measured or incomplete run supersedes nothing; a run of finding
 * records alone is incomplete. Every sequence below is checked by its numbers and its sentences.
 */
const H1 = 'b'.repeat(40);
const H2 = 'c'.repeat(40);
const f = (id: string, line = 1, cls: BlockingReceiptFinding['findingClass'] = 'edge-case') =>
  ({
    id,
    file: 'src/a.ts',
    lineRange: [line, line],
    severity: 'important',
    title: id,
    findingClass: cls,
    escapedFrom: 'plan',
  }) as BlockingReceiptFinding;
const subject = (stamp: ReviewStampState): AttributionSubject =>
  stamp === 'stamped'
    ? { moment: 'standalone', stamp, pr: 42 }
    : stamp === 'not-applicable'
      ? { moment: 'phase' }
      : stamp === 'unstamped'
        ? { moment: 'standalone', stamp, pr: 42 }
        : { moment: 'standalone', stamp: 'unknown' };
const base = (stamp: ReviewStampState, head: string) => ({
  review: `main-${head}`,
  head,
  branch: 'main',
  subject: subject(stamp),
  now: new Date('2026-11-23T00:00:00.000Z'),
});

type Step =
  | {
      kind: 'M';
      findings: BlockingReceiptFinding[];
      stamp?: ReviewStampState;
      head?: string;
      tier?: 'light' | 'full';
    }
  | { kind: 'N'; stamp?: ReviewStampState; head?: string }
  | { kind: 'I'; findings: BlockingReceiptFinding[]; head?: string }
  | { kind: 'F'; findings: BlockingReceiptFinding[]; head?: string };

/** What a step says about its stamp and tier: only a measured or not-measured step says either. */
const stampOf = (s: Step): ReviewStampState =>
  (s.kind === 'M' || s.kind === 'N' ? s.stamp : undefined) ?? 'stamped';
const tierOf = (s: Step): 'light' | 'full' => (s.kind === 'M' ? s.tier : undefined) ?? 'full';

/** The records one step writes, before the run id. */
function stepRecords(s: Step, head: string): ReviewAttributionRecord[] {
  const at = base(stampOf(s), head);
  if (s.kind === 'N') return [buildUnmeasuredRecord({ ...at, codes: ['HEAD_MISMATCH'] })];
  const records = buildAttributionRecords({
    ...at,
    tier: tierOf(s),
    blockingFindings: s.findings,
  });
  // I: the review record claims every finding, one finding record was never written.
  if (s.kind === 'I') return records.slice(0, -1);
  // F: finding records with no review record.
  return s.kind === 'F' ? records.filter((r) => r.kind === 'finding') : records;
}

/** The log a sequence of runs writes, each run with its own growing run id. */
function log(steps: Step[]): ReviewAttributionRecord[] {
  return steps.flatMap((s, i) => stepRecords(s, s.head ?? H1).map((r) => ({ ...r, run: i + 1 })));
}

const M = (
  findings: BlockingReceiptFinding[],
  over: Partial<Extract<Step, { kind: 'M' }>> = {}
): Step => ({ kind: 'M', findings, ...over });
const N = (over: Partial<Extract<Step, { kind: 'N' }>> = {}): Step => ({ kind: 'N', ...over });

type Row = [
  name: string,
  steps: Step[],
  expect: Partial<ReturnType<typeof summarizeReviewAttribution>>,
  sentences: string[],
];
const rows: Row[] = [
  [
    'one measured run',
    [M([f('a'), f('b', 2)])],
    { reviews: 1, findings: 2, mergedRuns: 0 },
    ['    pr:42: 2 blocking across 1 review'],
  ],
  [
    'a later cleaner run does not lower the count (adversarial repro)',
    [M([f('a'), f('b', 2), f('c', 3)]), M([])],
    { reviews: 1, findings: 3, mergedRuns: 1 },
    [
      '    pr:42: 3 blocking across 1 review',
      '  merged runs: 1 (a review measured again at the same head; the blocking findings of all its measured runs are counted once each, as a union)',
    ],
  ],
  [
    'a later run adds a finding',
    [M([f('a')]), M([f('a'), f('z', 9)])],
    { findings: 2, mergedRuns: 1 },
    ['    pr:42: 2 blocking across 1 review'],
  ],
  [
    'a later not-measured run supersedes nothing',
    [M([f('a')]), N()],
    { findings: 1, mergedRuns: 0, laterNotMeasured: 1, notMeasured: 0 },
    [
      '  later runs not measured: 1 (a run after a measured run of the same review at the same head failed its gate; it changes nothing)',
    ],
  ],
  [
    'an earlier not-measured run, then a measured one',
    [N(), M([f('a')])],
    { findings: 1, earlierNotMeasured: 1, notMeasured: 0 },
    [
      '  earlier runs not measured: 1 (a later run of the same review at the same head was measured, and counts)',
    ],
  ],
  [
    'only not-measured runs: one review not measured',
    [N(), N()],
    { reviews: 0, findings: 0, notMeasured: 1 },
    [
      '  standalone reviews not measured: 1 (the receipt failed its gate, or its directory name is not a review label; their findings are not in the per-PR measure)',
    ],
  ],
  [
    'a later incomplete run supersedes nothing',
    [M([f('a')]), { kind: 'I', findings: [f('x'), f('y', 2)] }],
    { findings: 1, incompleteRuns: 1 },
    [
      '  incomplete runs: 1 (not every record of the run was written, or it has no review record; not counted, and it supersedes nothing)',
    ],
  ],
  [
    'finding records without a review record are incomplete (ts repro)',
    [{ kind: 'F', findings: [f('a'), f('b', 2)] }],
    { reviews: 0, findings: 0, incompleteRuns: 1, notMeasured: 0 },
    ['  standalone reviews of stamped PRs: none recorded (no measurement yet, not a zero leak)'],
  ],
  [
    'a light run then a full run: one full review, findings united',
    [M([f('a')], { tier: 'light' }), M([f('b', 2)])],
    { findings: 2, mergedRuns: 1, standaloneLight: [] },
    ['    pr:42: 2 blocking across 1 review'],
  ],
  [
    'a light run alone is not the measure',
    [M([f('a')], { tier: 'light' })],
    { findings: 1, standaloneStamped: [] },
    ['  light standalone reviews of stamped PRs: 1 (not in the per-PR measure)'],
  ],
  [
    'two heads are two reviews',
    [M([f('a')]), M([f('b')], { head: H2 })],
    { reviews: 2, findings: 2, mergedRuns: 0 },
    ['    pr:42: 2 blocking across 2 reviews'],
  ],
  [
    'a later run that could not read the PR keeps the stamp (no downgrade)',
    [M([f('a')]), M([], { stamp: 'unknown' })],
    { findings: 1, standaloneUnknown: 0 },
    ['    pr:42: 1 blocking across 1 review'],
  ],
  [
    'measured, not measured, measured: union, one merged, one later not measured',
    [M([f('a')]), N(), M([f('b', 2)])],
    { findings: 2, mergedRuns: 1, laterNotMeasured: 1 },
    ['    pr:42: 2 blocking across 1 review'],
  ],
  [
    'one location and class under two ids counts once',
    [M([f('a', 5)]), M([f('a-renamed', 5)])],
    { findings: 1 },
    ['    pr:42: 1 blocking across 1 review'],
  ],
  [
    'one id at two lines counts twice',
    [M([f('a', 5)]), M([f('a', 6)])],
    { findings: 2 },
    ['    pr:42: 2 blocking across 1 review'],
  ],
  [
    'one line under two classes counts twice',
    [M([f('a', 5, 'edge-case')]), M([f('a', 5, 'design')])],
    { findings: 2 },
    ['    pr:42: 2 blocking across 1 review'],
  ],
];

describe('summarizeReviewAttribution over run sequences', () => {
  it.each(rows)('%s', (_name, steps, numbers, sentences) => {
    const records = log(steps);
    const summary = summarizeReviewAttribution(records);
    expect(summary).toMatchObject(numbers);
    const text = renderReviewAttributionReport(summary, { present: true, invalid: 0, file: 'log' });
    for (const s of sentences) expect(text).toContain(s);
    expect(text.join('\n')).not.toMatch(/superseded/);
  });
});

describe('record and report use one function for the merged-runs number', () => {
  let root: string;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'core-r4-union-'));
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));
  const append = (step: Step) => appendReviewAttribution(root, log([step]));
  it.each([
    ['M', [M([f('a')])], 0],
    ['M M', [M([f('a')]), M([])], 1],
    ['M N', [M([f('a')]), N()], 0],
    ['N M', [N(), M([f('a')])], 0],
    ['M I', [M([f('a')]), { kind: 'I', findings: [f('x'), f('y', 2)] } as Step], 0],
    ['M M M', [M([f('a')]), M([]), M([])], 2],
  ])('%s: the last append reports what report reports', (_n, steps, merged) => {
    let last = append(steps[0]!);
    for (const s of steps.slice(1)) last = append(s);
    expect(last.mergedRuns).toBe(merged);
    const all = fs
      .readFileSync(path.join(root, '.harness', 'metrics', 'review-attribution.jsonl'), 'utf-8')
      .trimEnd()
      .split('\n')
      .map((l) => JSON.parse(l) as ReviewAttributionRecord);
    expect(summarizeReviewAttribution(all).mergedRuns).toBe(merged);
  });
});
