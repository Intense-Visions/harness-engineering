import { describe, it, expect } from 'vitest';
import { buildAttributionRecords, effectiveAttribution } from '../../src/receipts/attribution';

/** Round 4, fix 4: a run's identity is (head, moment, review, run id). */
describe('run identity includes the moment', () => {
  const at = (moment: 'phase' | 'final', run: number) =>
    buildAttributionRecords({
      review: 'x-label',
      head: 'b'.repeat(40),
      branch: 'feat/x',
      subject: { moment },
      tier: 'full',
      blockingFindings: [],
      now: new Date('2026-11-23T00:00:00.000Z'),
    }).map((r) => ({ ...r, run }));
  it('the same head and label under two moments are two reviews, neither supersedes the other', () => {
    const eff = effectiveAttribution([...at('phase', 1), ...at('final', 2)]);
    expect(eff.records.filter((r) => r.kind === 'review')).toHaveLength(2);
  });
});
