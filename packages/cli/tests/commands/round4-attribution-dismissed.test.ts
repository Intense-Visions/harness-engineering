import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  runReviewAttributionRecord,
  runReviewAttributionReport,
} from '../../src/review-receipts/attribution';
import { BASE, blockingFinding, fakeGit, readLog, writeReview } from './round4-attribution-helpers';

/**
 * Round 4, fix 15. `record` reads the session's dismissals of the same review and round and
 * leaves the findings they name out of the log; `report` says how many. Partition of the
 * decisions: no `decisions` key, none, unreadable decisions, a dismissal of this review and
 * round, of another round, of another phase, naming an id that is not a finding, naming all.
 */
let tmp: string;
beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cli-r4-attr-dismissed-')));
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));
const session = () => path.join(tmp, '.harness', 'sessions', 's1');
const dir = () => path.join(session(), 'reviews', 'phase-0');
const dismissal = (over: Record<string, unknown> = {}) => ({
  state: 'REVIEW',
  phase: 0,
  kind: 'dismissed',
  findingIds: ['b1'],
  rationale: 'not applicable',
  decidedBy: 'human',
  ...over,
});
const writeState = (decisions: unknown) => {
  fs.mkdirSync(session(), { recursive: true });
  fs.writeFileSync(
    path.join(session(), 'autopilot-state.json'),
    JSON.stringify({ startingCommit: BASE, phases: [{ name: 'P' }], decisions })
  );
};
const record = () =>
  runReviewAttributionRecord({ receiptPath: dir(), cwd: tmp, git: fakeGit(() => tmp) });

const rows: Array<[string, () => void, number, number]> = [
  // A phase receipt's base is the session's starting commit, so a state file is always there:
  // the partition starts at a state with no `decisions` key.
  ['a state with no decisions key', () => writeState(undefined), 2, 0],
  ['no decisions', () => writeState([]), 2, 0],
  ['a dismissal of this review and round', () => writeState([dismissal()]), 1, 1],
  [
    'a dismissal of round 2 (the receipt is round 1)',
    () => writeState([dismissal({ round: 2 })]),
    2,
    0,
  ],
  ['a dismissal of phase 1', () => writeState([dismissal({ phase: 1 })]), 2, 0],
  [
    'a dismissal naming an id that is not a finding',
    () => writeState([dismissal({ findingIds: ['zz'] })]),
    2,
    0,
  ],
  [
    'a dismissal naming both findings',
    () => writeState([dismissal({ findingIds: ['b1', 'b2'] })]),
    0,
    2,
  ],
  ['decisions that cannot be read: nothing is excluded', () => writeState('not a list'), 2, 0],
];

describe('record leaves dismissed findings out', () => {
  it.each(rows)('%s', (_name, arrange, written, dismissed) => {
    writeReview(dir(), {
      moment: 'phase',
      findings: [blockingFinding('b1'), blockingFinding('b2', 2)],
    });
    arrange();
    const out = record();
    expect(out).toMatchObject({ ok: true, blocking: written });
    const log = readLog(tmp);
    expect(log.filter((r) => r.kind === 'finding').map((r) => r.findingId)).toHaveLength(written);
    expect(log.find((r) => r.kind === 'review')).toMatchObject({ blocking: written });
    expect(log.find((r) => r.kind === 'review')?.dismissed ?? 0).toBe(dismissed);
  });
  it('report prints the dismissed count', () => {
    writeReview(dir(), {
      moment: 'phase',
      findings: [blockingFinding('b1'), blockingFinding('b2', 2)],
    });
    writeState([dismissal()]);
    record();
    const r = runReviewAttributionReport({ cwd: tmp, git: fakeGit(() => tmp) });
    expect(r.lines[0]).toBe('Review attribution: 1 review, 1 blocking finding');
    expect(r.lines).toContain(
      '  dismissed: 1 (blocking findings a recorded dismissal set aside; not counted, and never also counted as blocking)'
    );
  });
});
