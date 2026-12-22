import { describe, it, expect } from 'vitest';
import type { ReviewAttributionRecord } from '@harness-engineering/types';
import {
  ReviewAttributionRecordSchema,
  buildAttributionRecords,
  effectiveAttribution,
} from '../../src/receipts/attribution';
import {
  renderReviewAttributionReport,
  summarizeReviewAttribution,
} from '../../src/receipts/attribution-report';
import { tallyReviewFindings, type ReviewerFindingsFile } from '../../src/receipts/schema';

/**
 * Unit 5b review fix: a `security` finding the reviewer could not prove is an `Unproven:`
 * suggestion. The tally counts them, the review record carries the count, merged runs keep the
 * most any run counted, and the report names them as left out of the measure.
 */
const HEAD = 'b'.repeat(40);
const file = (reviewerId: string, findings: ReviewerFindingsFile['findings']) =>
  ({
    schemaVersion: 1,
    reviewerId,
    base: 'a'.repeat(40),
    head: HEAD,
    examinedFiles: ['a.ts'],
    findings,
  }) as ReviewerFindingsFile;
const sugg = (id: string, title: string) => ({
  id,
  file: 'a.ts',
  lineRange: [1, 1] as [number, number],
  severity: 'suggestion' as const,
  title,
});

describe('tallyReviewFindings counts unproven security suggestions', () => {
  it.each([
    ['none', [file('security', [])], 0],
    ['one', [file('security', [sugg('s1', 'Unproven: SSRF')])], 1],
    [
      'a documented limit is not unproven',
      [file('security', [sugg('s1', 'Documented limit: x')])],
      0,
    ],
    ['another reviewer is not security', [file('bug', [sugg('b1', 'Unproven: race')])], 0],
    [
      'an important security finding titled Unproven: is blocking, not an unproven suggestion',
      [file('security', [{ ...sugg('s1', 'Unproven: SSRF'), severity: 'important' as const }])],
      0,
    ],
    [
      'a prefix in the middle of the title does not count',
      [file('security', [sugg('s1', 'SSRF (Unproven: no service)')])],
      0,
    ],
  ] as const)('%s', (_n, files, n) => {
    const t = tallyReviewFindings(files as unknown as ReviewerFindingsFile[]);
    expect(t.unprovenSecurity).toBe(n);
  });
});

let run = 1;
const recordRun = (unprovenSecurity: number): ReviewAttributionRecord[] => {
  const id = run++;
  return buildAttributionRecords({
    review: 'phase-0',
    head: HEAD,
    branch: 'feat/x',
    subject: { moment: 'phase' },
    tier: 'full',
    blockingFindings: [],
    unprovenSecurity,
    now: new Date(0),
  }).map((r) => ({ ...r, run: id }));
};

describe('the review record carries the count', () => {
  it('writes it when above zero, and the schema accepts it', () => {
    const [r] = recordRun(2);
    expect(r).toMatchObject({ kind: 'review', unprovenSecurity: 2 });
    expect(ReviewAttributionRecordSchema.safeParse(r).success).toBe(true);
  });
  it('omits it at zero', () => {
    expect(recordRun(0)[0]).not.toHaveProperty('unprovenSecurity');
  });
  it('merged runs of one review at one head keep the most any run counted', () => {
    const merged = effectiveAttribution([...recordRun(1), ...recordRun(3), ...recordRun(2)]);
    const review = merged.records.find((r) => r.kind === 'review');
    expect(review).toMatchObject({ unprovenSecurity: 3 });
  });
});

describe('the report names them as left out', () => {
  const present = { present: true, invalid: 0, file: '/x/review-attribution.jsonl' };
  it('prints the line with its reason', () => {
    const lines = renderReviewAttributionReport(summarizeReviewAttribution(recordRun(2)), present);
    expect(lines).toContain(
      '  unproven security findings: 2 (security findings the reviewer could not prove with an exploit and wrote as `Unproven:` suggestions; they neither block nor count, so a real vulnerability among them is missing from the measure)'
    );
  });
  it('prints nothing when there were none', () => {
    const lines = renderReviewAttributionReport(summarizeReviewAttribution(recordRun(0)), present);
    expect(lines.some((l) => l.includes('unproven security'))).toBe(false);
  });
});
