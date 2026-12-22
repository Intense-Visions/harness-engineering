import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { renderProvenanceBlock } from '@harness-engineering/core';
import {
  runReviewAttributionRecord,
  runReviewAttributionReport,
} from '../../src/review-receipts/attribution';
import type { PrReader } from '../../src/github/pr';
import {
  HEAD,
  blockingFinding,
  fakeGit,
  missingRow,
  stampAt,
  writeReview,
} from './round4-attribution-helpers';

/**
 * Round 4, fix 6, at the command: the stamp state recorded for a standalone review, from the PR
 * body and the PR head gh returns, and how the report counts each state.
 */
let tmp: string;
beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cli-r4-attr-stamp-')));
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));
const dir = () => path.join(tmp, '.harness', 'reviews', `main-${HEAD}`);
const record = (readPr: PrReader) =>
  runReviewAttributionRecord({ receiptPath: dir(), cwd: tmp, git: fakeGit(() => tmp), readPr });
const report = () => runReviewAttributionReport({ cwd: tmp, git: fakeGit(() => tmp) });

describe('the stamp state of a standalone review', () => {
  const MISSING_FINAL = renderProvenanceBlock([missingRow('final-all')]);
  const rows: Array<[string, string, PrReader]> = [
    [
      'final-all passed at the PR head',
      'stamped',
      () => ({ number: 42, body: stampAt(HEAD), headSha: HEAD }),
    ],
    [
      'final-all passed at another commit',
      'stamp-stale',
      () => ({ number: 42, body: stampAt('c'.repeat(40)), headSha: HEAD }),
    ],
    [
      'final-all MISSING (adversarial repro, head 0000000)',
      'stamp-incomplete',
      () => ({ number: 42, body: MISSING_FINAL, headSha: '0'.repeat(40) }),
    ],
    [
      'only a phase row passed',
      'stamp-incomplete',
      () => ({ number: 42, body: stampAt(HEAD, true, 'phase-0'), headSha: HEAD }),
    ],
    [
      'final-all failed',
      'stamp-incomplete',
      () => ({ number: 42, body: stampAt(HEAD, false), headSha: HEAD }),
    ],
    ['gh gave no PR head', 'unknown', () => ({ number: 42, body: stampAt(HEAD) })],
    [
      // Part E, unit 5, bug-stamped-ignores-reviewed-head: the PR moved on after this review.
      'final-all passed at the PR head, and the review read an older commit',
      'stamp-stale',
      () => ({ number: 42, body: stampAt('c'.repeat(40)), headSha: 'c'.repeat(40) }),
    ],
    [
      'a stamp the reader cannot place (ambiguous)',
      'unknown',
      () => ({ number: 42, body: `<details>\n\n${stampAt(HEAD)}`, headSha: HEAD }),
    ],
    [
      'two visible stamps (conflicting)',
      'unknown',
      () => ({ number: 42, body: `${stampAt(HEAD)}\n\n${stampAt(HEAD)}`, headSha: HEAD }),
    ],
    ['no stamp in the body', 'unstamped', () => ({ number: 42, body: 'Summary', headSha: HEAD })],
  ];
  it.each(rows)('%s -> %s', (_name, stamp, readPr) => {
    writeReview(dir(), { moment: 'standalone', findings: [blockingFinding('f1')] });
    const out = record(readPr);
    expect(out).toMatchObject({ ok: true, stamp });
  });
});

describe('the report keeps stale and incomplete stamps out of the per-PR measure', () => {
  it('stamp-stale and stamp-incomplete are listed on their own lines', () => {
    writeReview(dir(), { moment: 'standalone', findings: [blockingFinding('f1')] });
    record(() => ({ number: 42, body: stampAt('c'.repeat(40)), headSha: HEAD }));
    const other = path.join(tmp, '.harness', 'reviews', `feat-${HEAD}`);
    writeReview(other, { moment: 'standalone', findings: [blockingFinding('f2', 2)] });
    runReviewAttributionRecord({
      receiptPath: other,
      cwd: tmp,
      git: fakeGit(() => tmp),
      readPr: () => ({
        number: 43,
        body: renderProvenanceBlock([missingRow('final-all')]),
        headSha: HEAD,
      }),
    });
    const r = report();
    expect(r.summary.standaloneStamped).toEqual([]);
    expect(r.summary).toMatchObject({ standaloneStampStale: 1, standaloneStampIncomplete: 1 });
    expect(r.lines).toContain(
      "  standalone reviews of PRs with a stale stamp: 1 (the stamp has one final-all row that passed or was overridden, but not at the commit the review read, or not at the PR head, or with commits after it; not in the per-PR measure. When the clone's default branch was out of date, recording the review again after `git fetch` upgrades it)"
    );
    expect(r.lines).toContain(
      '  standalone reviews of PRs with an incomplete stamp: 1 (the stamp has no final-all row, more than one, or one that neither passed nor was overridden; not in the per-PR measure)'
    );
    expect(r.lines).toContain(
      '  standalone reviews of stamped PRs: none recorded (no measurement yet, not a zero leak)'
    );
  });
});
