import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { ReviewAttributionRecord, ReviewStampState } from '@harness-engineering/types';
import {
  ReviewAttributionRecordSchema,
  appendReviewAttribution,
  buildAttributionRecords,
  buildUnmeasuredRecord,
  effectiveAttribution,
  readReviewAttribution,
  reviewAttributionPath,
  type AttributionSubject,
} from '../../src/receipts/attribution';
import type { BlockingReceiptFinding } from '../../src/receipts/schema';

let project: string;
beforeEach(() => {
  project = fs.mkdtempSync(path.join(os.tmpdir(), 'core-attribution-'));
});
afterEach(() => fs.rmSync(project, { recursive: true, force: true }));

const HEAD = 'b'.repeat(40);
const OTHER = 'c'.repeat(40);
const REVIEW = 'feat-x-bbbb';
const finding = (id: string, line = 1): BlockingReceiptFinding => ({
  id,
  file: 'src/a.ts',
  lineRange: [line, line],
  severity: 'critical',
  title: id,
  findingClass: 'stale-claim',
  escapedFrom: 'plan',
});
const STAMPED: AttributionSubject = { moment: 'standalone', stamp: 'stamped', pr: 12 };
const subjectOf = (stamp: ReviewStampState): AttributionSubject => {
  if (stamp === 'stamped') return STAMPED;
  if (stamp === 'unstamped') return { moment: 'standalone', stamp };
  if (stamp === 'unknown') return { moment: 'standalone', stamp };
  return { moment: 'phase' };
};
const build = (over: Partial<Parameters<typeof buildAttributionRecords>[0]> = {}) =>
  buildAttributionRecords({
    review: REVIEW,
    head: HEAD,
    branch: 'feat/x',
    subject: STAMPED,
    tier: 'full',
    blockingFindings: [finding('f1'), finding('f2')],
    now: new Date('2026-11-20T10:00:00.000Z'),
    ...over,
  });
const logText = () => fs.readFileSync(reviewAttributionPath(project), 'utf-8');

describe('buildAttributionRecords', () => {
  it('SC7: writes one review record and one record per blocking finding', () => {
    const records = build();
    expect(records.map((r) => r.kind)).toEqual(['review', 'finding', 'finding']);
    expect(records[0]).toMatchObject({
      ref: 'pr:12',
      branch: 'feat/x',
      head: HEAD,
      moment: 'standalone',
      review: REVIEW,
      stamp: 'stamped',
      tier: 'full',
      blocking: 2,
    });
    expect(records[1]).toMatchObject({ findingId: 'f1', file: 'src/a.ts', line: 1 });
  });
  it('writes a review record with blocking 0 for a clean review, so the run leaves a trace', () => {
    expect(build({ blockingFindings: [] })).toEqual([
      expect.objectContaining({ kind: 'review', blocking: 0 }),
    ]);
  });
  /**
   * Input partition for the subject of a run: a phase review, a final review, and a standalone
   * review whose PR is stamped, unstamped with a PR, unstamped with no PR, and unreadable. The
   * moment and the stamp state come from the subject, so no impossible pair can be built.
   */
  it.each<[string, AttributionSubject, Record<string, unknown>]>([
    [
      'a phase review',
      { moment: 'phase' },
      { moment: 'phase', stamp: 'not-applicable', ref: 'branch:feat/x' },
    ],
    [
      'a final review',
      { moment: 'final' },
      { moment: 'final', stamp: 'not-applicable', ref: 'branch:feat/x' },
    ],
    ['a stamped PR', STAMPED, { moment: 'standalone', stamp: 'stamped', ref: 'pr:12' }],
    [
      'an unstamped PR',
      { moment: 'standalone', stamp: 'unstamped', pr: 9 },
      { stamp: 'unstamped', ref: 'pr:9' },
    ],
    [
      'a branch with no PR',
      { moment: 'standalone', stamp: 'unstamped' },
      { stamp: 'unstamped', ref: 'branch:feat/x' },
    ],
    [
      'an unreadable PR',
      { moment: 'standalone', stamp: 'unknown' },
      { stamp: 'unknown', ref: 'branch:feat/x' },
    ],
  ])('%s', (_name, subject, expected) => {
    for (const record of build({ subject })) {
      expect(record).toMatchObject(expected);
      expect(ReviewAttributionRecordSchema.safeParse(record).success).toBe(true);
    }
  });
  it('buildUnmeasuredRecord records the ref, head and distinct failure codes', () => {
    const record = buildUnmeasuredRecord({
      review: REVIEW,
      head: HEAD,
      branch: 'feat/x',
      subject: { moment: 'standalone', stamp: 'unstamped' },
      now: new Date('2026-11-20T10:00:00.000Z'),
      codes: ['HEAD_MISMATCH', 'HEAD_MISMATCH', 'COUNTS_MISMATCH'],
    });
    expect(record).toMatchObject({
      kind: 'not-measured',
      ref: 'branch:feat/x',
      head: HEAD,
      codes: ['HEAD_MISMATCH', 'COUNTS_MISMATCH'],
    });
  });
});

/**
 * Fix 14. Input partition for one line of the log, as the schema reads it: every (moment, stamp)
 * pair (12, of which 5 can occur), a stamped record whose ref is not a PR, a ref, head, review
 * or branch outside its pattern (control characters, an escape sequence, a short sha), an
 * unknown failure code, and a run id that is absent, zero, positive, negative or a fraction.
 */
describe('ReviewAttributionRecordSchema: only records that can occur are records', () => {
  const line = (over: Record<string, unknown> = {}) => ({
    schemaVersion: 1,
    ts: '2026-11-20T10:00:00.000Z',
    ref: 'pr:12',
    branch: 'feat/x',
    head: HEAD,
    moment: 'standalone',
    review: REVIEW,
    stamp: 'stamped',
    kind: 'review',
    tier: 'full',
    blocking: 0,
    ...over,
  });
  const ok = (over: Record<string, unknown>) =>
    ReviewAttributionRecordSchema.safeParse(line(over)).success;
  const moments = ['phase', 'final', 'standalone'] as const;
  const stamps = ['stamped', 'unstamped', 'unknown', 'not-applicable'] as const;
  const pairs = moments.flatMap((moment) =>
    stamps.map((stamp) => {
      const occurs = (moment === 'standalone') !== (stamp === 'not-applicable');
      return [moment, stamp, occurs] as const;
    })
  );
  it.each(pairs)('moment %s with stamp %s -> a record: %s', (moment, stamp, occurs) => {
    const ref = stamp === 'stamped' ? 'pr:12' : 'branch:feat/x';
    expect(ok({ moment, stamp, ref })).toBe(occurs);
  });
  it('five of the twelve pairs occur', () => {
    expect(pairs.filter(([, , occurs]) => occurs)).toHaveLength(5);
  });
  it.each([
    ['a stamped record whose ref is a branch', { ref: 'branch:feat/x' }],
    ['a ref with an escape sequence', { ref: 'pr:9\u001b[2K\r  pr:9: 0 blocking\u001b[8m' }],
    ['a ref that is neither a PR nor a branch', { ref: 'issue:9' }],
    ['a PR ref with a leading zero', { ref: 'pr:09' }],
    ['a PR ref that is not a number', { ref: 'pr:NaN' }],
    ['a branch ref with a space', { stamp: 'unstamped', ref: 'branch:a b' }],
    ['a branch ref with a newline', { stamp: 'unstamped', ref: 'branch:a\nb' }],
    ['an empty branch ref', { stamp: 'unstamped', ref: 'branch:' }],
    ['a short head', { head: 'abc1234' }],
    ['an upper-case head', { head: HEAD.toUpperCase() }],
    ['a review label with a slash', { review: 'a/b' }],
    ['a review label with a control character', { review: 'a\u0007b' }],
    ['a review label starting with a dot', { review: '.hidden' }],
    ['an empty review label', { review: '' }],
    ['a branch with a control character', { branch: 'a\u001bb' }],
    ['an unknown tier', { tier: 'heavy' }],
    ['a negative blocking count', { blocking: -1 }],
    ['a negative run', { run: -1 }],
    ['a fractional run', { run: 1.5 }],
    ['a run that is a string', { run: '7' }],
    ['a not-measured record with an unknown code', { kind: 'not-measured', codes: ['NOPE'] }],
  ])('%s is not a record', (_name, over) => {
    expect(ok(over)).toBe(false);
  });
  it.each([
    ['no run (a line written before runs existed)', {}],
    ['run 0', { run: 0 }],
    ['a positive run', { run: 1795453422205 }],
    ['a branch ref with slashes and dots', { stamp: 'unstamped', ref: 'branch:feat/x.y_z-1' }],
    ['a detached HEAD branch', { stamp: 'unknown', ref: 'branch:HEAD', branch: 'HEAD' }],
    ['a not-measured record with real codes', { kind: 'not-measured', codes: ['HEAD_MISMATCH'] }],
  ])('%s is a record', (_name, over) => {
    expect(ok(over)).toBe(true);
  });
});

describe('appendReviewAttribution / readReviewAttribution', () => {
  it('creates .harness/metrics, appends one JSON line per record and reads them back', () => {
    const res = appendReviewAttribution(project, build());
    expect(res).toMatchObject({ appended: 3, mergedRuns: 0 });
    expect(res.error).toBeUndefined();
    expect(logText().trim().split('\n')).toHaveLength(3);
    const read = readReviewAttribution(project);
    expect(read).toMatchObject({ present: true, invalid: 0 });
    expect(read.records.map((r) => r.kind)).toEqual(['review', 'finding', 'finding']);
  });
  it('writes one run id on every record of a call, and a later call gets a later one', () => {
    const first = appendReviewAttribution(project, build());
    const second = appendReviewAttribution(project, build());
    const runs = readReviewAttribution(project).records.map((r) => r.run);
    expect(new Set(runs.slice(0, 3))).toEqual(new Set([first.run]));
    expect(new Set(runs.slice(3))).toEqual(new Set([second.run]));
    expect(second.run).toBeGreaterThan(first.run ?? Infinity);
    expect(second).toMatchObject({ appended: 3, mergedRuns: 1 });
  });
  it('the run id is monotonic even when the clock goes back', () => {
    const late = appendReviewAttribution(project, build({ now: new Date('2030-01-01T00:00:00Z') }));
    const early = appendReviewAttribution(
      project,
      build({ now: new Date('2020-01-01T00:00:00Z') })
    );
    expect(early.run).toBeGreaterThan(late.run ?? Infinity);
    // Above the last run by less than the random part: no gap a clock could close.
    expect((early.run ?? 0) - (late.run ?? 0)).toBeLessThanOrEqual(1000);
  });
  it('repairs a log whose last line has no newline instead of gluing a record onto it', () => {
    appendReviewAttribution(project, build({ blockingFindings: [] }));
    fs.writeFileSync(reviewAttributionPath(project), logText().trimEnd());
    appendReviewAttribution(project, build({ head: OTHER, blockingFindings: [] }));
    expect(readReviewAttribution(project)).toMatchObject({ invalid: 0 });
    expect(readReviewAttribution(project).records).toHaveLength(2);
  });
  it('never throws: a failed append is returned as an error (the review must not fail)', () => {
    fs.mkdirSync(reviewAttributionPath(project), { recursive: true });
    const res = appendReviewAttribution(project, build());
    expect(res.appended).toBe(0);
    expect(res.error).toBeDefined();
  });
  it('refuses to write a record it could not read back, and writes none of the run', () => {
    const res = appendReviewAttribution(project, build({ review: 'not a label' }));
    expect(res).toMatchObject({ appended: 0 });
    expect(res.error).toMatch(/review/);
    expect(readReviewAttribution(project).present).toBe(false);
  });
  it('distinguishes an absent log from an empty one', () => {
    expect(readReviewAttribution(project)).toEqual({ present: false, records: [], invalid: 0 });
  });
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'a log that exists and cannot be read is an error, not an absent log',
    () => {
      appendReviewAttribution(project, build());
      fs.chmodSync(reviewAttributionPath(project), 0o000);
      expect(readReviewAttribution(project)).toMatchObject({ present: true, error: 'EACCES' });
      expect(appendReviewAttribution(project, build())).toMatchObject({
        appended: 0,
        error: 'EACCES',
      });
    }
  );
  it('counts lines that are not records, and reads the rest', () => {
    appendReviewAttribution(project, build({ blockingFindings: [] }));
    fs.appendFileSync(reviewAttributionPath(project), '{nope\n\n{"kind":"review"}\n');
    expect(readReviewAttribution(project)).toMatchObject({ invalid: 2 });
    expect(readReviewAttribution(project).records).toHaveLength(1);
  });
});

/**
 * Fix 13. One function decides which run of a review at a head counts. A run is (head, review,
 * run id). The table below is every transition between two runs, and the three-run cases that
 * differ from them:
 *   kind of each run: measured (a review record and all its findings), not-measured, or
 *     incomplete (a review record claiming more findings than were written);
 *   stamp state of each run: unknown, unstamped, stamped;
 *   findings of each run.
 * Rules: the latest measured, complete run is the effective one, as a whole; a not-measured or
 * incomplete run never supersedes a measured one; the stamp state is the best one any run at
 * that head read (unknown < unstamped < stamped), so it upgrades and never downgrades.
 */
describe('effectiveAttribution: one rule for which run counts', () => {
  type Run = {
    run: number | undefined;
    kind: 'measured' | 'not-measured' | 'incomplete';
    stamp: 'unknown' | 'unstamped' | 'stamped';
    ids: string[];
  };
  const records = (r: Run): ReviewAttributionRecord[] => {
    const subject = subjectOf(r.stamp);
    const at = { review: REVIEW, head: HEAD, branch: 'feat/x', subject, now: new Date(0) };
    const built =
      r.kind === 'not-measured'
        ? [buildUnmeasuredRecord({ ...at, codes: ['COUNTS_MISMATCH'] })]
        : buildAttributionRecords({
            ...at,
            tier: 'full',
            blockingFindings: r.ids.map((id) => finding(id)),
          });
    const kept = r.kind === 'incomplete' ? built.slice(0, -1) : built;
    return kept.map((record) => (r.run === undefined ? record : { ...record, run: r.run }));
  };
  const m = (run: number | undefined, stamp: Run['stamp'], ...ids: string[]): Run => ({
    run,
    kind: 'measured',
    stamp,
    ids,
  });
  const nm = (run: number, stamp: Run['stamp']): Run => ({
    run,
    kind: 'not-measured',
    stamp,
    ids: [],
  });
  const inc = (run: number, stamp: Run['stamp'], ...ids: string[]): Run => ({
    run,
    kind: 'incomplete',
    stamp,
    ids,
  });
  type Expected = {
    ids: string[];
    stamp: string;
    ref: string;
    measured: boolean;
    /** Round 4, fix 5: measured runs beyond the first (was `superseded`). */
    merged: number;
    incomplete?: number;
  };
  const row = (name: string, runs: Run[], expected: Expected) => [name, runs, expected] as const;
  const BR = 'branch:feat/x';
  it.each([
    row('one measured run', [m(1, 'stamped', 'a')], {
      ids: ['a'],
      stamp: 'stamped',
      ref: 'pr:12',
      measured: true,
      merged: 0,
    }),
    row('one clean measured run', [m(1, 'stamped')], {
      ids: [],
      stamp: 'stamped',
      ref: 'pr:12',
      measured: true,
      merged: 0,
    }),
    row('one not-measured run', [nm(1, 'unstamped')], {
      ids: [],
      stamp: 'unstamped',
      ref: BR,
      measured: false,
      merged: 0,
    }),
    row(
      "measured then measured, same stamp: the later run's findings only (the bug reviewer's reproduction)",
      [m(1, 'stamped', 'bug-1'), m(2, 'stamped', 'bug-2')],
      { ids: ['bug-2'], stamp: 'stamped', ref: 'pr:12', measured: true, merged: 1 }
    ),
    row(
      'measured then measured with the same ids: counted once',
      [m(1, 'stamped', 'a', 'b'), m(2, 'stamped', 'a', 'b')],
      { ids: ['a', 'b'], stamp: 'stamped', ref: 'pr:12', measured: true, merged: 1 }
    ),
    row(
      // Round 4, fix 5: a later cleaner run never lowers the count; the stamp still upgrades.
      'unknown then stamped with fewer findings: the union, stamped',
      [m(1, 'unknown', 'a', 'b'), m(2, 'stamped')],
      { ids: ['a', 'b'], stamp: 'stamped', ref: 'pr:12', measured: true, merged: 1 }
    ),
    row('unknown then unstamped', [m(1, 'unknown', 'a'), m(2, 'unstamped', 'a')], {
      ids: ['a'],
      stamp: 'unstamped',
      ref: BR,
      measured: true,
      merged: 1,
    }),
    row(
      "unstamped then stamped: upgraded, findings kept (the adversarial reviewer's reproduction)",
      [m(1, 'unstamped', 'a', 'b'), m(2, 'stamped', 'a', 'b')],
      { ids: ['a', 'b'], stamp: 'stamped', ref: 'pr:12', measured: true, merged: 1 }
    ),
    row(
      'stamped then unknown (gh failed on the re-run): stays stamped, the later findings',
      [m(1, 'stamped', 'a'), m(2, 'unknown', 'a', 'c')],
      { ids: ['a', 'c'], stamp: 'stamped', ref: 'pr:12', measured: true, merged: 1 }
    ),
    row('stamped then unstamped: stays stamped', [m(1, 'stamped', 'a'), m(2, 'unstamped', 'a')], {
      ids: ['a'],
      stamp: 'stamped',
      ref: 'pr:12',
      measured: true,
      merged: 1,
    }),
    row('unstamped then unknown: stays unstamped', [m(1, 'unstamped', 'a'), m(2, 'unknown', 'a')], {
      ids: ['a'],
      stamp: 'unstamped',
      ref: BR,
      measured: true,
      merged: 1,
    }),
    row(
      'not-measured then measured: the measured run',
      [nm(1, 'unstamped'), m(2, 'unstamped', 'a')],
      { ids: ['a'], stamp: 'unstamped', ref: BR, measured: true, merged: 0 }
    ),
    row(
      'measured then not-measured: the measured run stays, findings kept',
      [m(1, 'stamped', 'a'), nm(2, 'stamped')],
      { ids: ['a'], stamp: 'stamped', ref: 'pr:12', measured: true, merged: 0 }
    ),
    row(
      'measured (unknown) then not-measured (stamped): the findings, upgraded to stamped',
      [m(1, 'unknown', 'a'), nm(2, 'stamped')],
      { ids: ['a'], stamp: 'stamped', ref: 'pr:12', measured: true, merged: 0 }
    ),
    row('not-measured then not-measured: one, the later', [nm(1, 'unknown'), nm(2, 'stamped')], {
      ids: [],
      stamp: 'stamped',
      ref: 'pr:12',
      measured: false,
      merged: 0,
    }),
    row(
      'measured then incomplete: the incomplete run supersedes nothing',
      [m(1, 'stamped', 'a'), inc(2, 'stamped', 'b', 'c')],
      { ids: ['a'], stamp: 'stamped', ref: 'pr:12', measured: true, merged: 0, incomplete: 1 }
    ),
    row(
      'incomplete then measured: the measured run',
      [inc(1, 'stamped', 'b', 'c'), m(2, 'stamped', 'a')],
      { ids: ['a'], stamp: 'stamped', ref: 'pr:12', measured: true, merged: 0, incomplete: 1 }
    ),
    row(
      'a run with no run id then a new run: run 0, merged into the union',
      [m(undefined, 'unstamped', 'a', 'b'), m(5, 'stamped', 'c')],
      { ids: ['a', 'b'], stamp: 'stamped', ref: 'pr:12', measured: true, merged: 1 }
    ),
    row(
      'three runs: the union (the most any run raised at one place), the best stamp',
      [m(1, 'unknown', 'a'), m(2, 'stamped', 'a', 'b'), m(3, 'unknown', 'c')],
      { ids: ['a', 'b'], stamp: 'stamped', ref: 'pr:12', measured: true, merged: 2 }
    ),
    row(
      'runs written out of order in the file: the run id decides, not the position',
      [m(9, 'stamped', 'late'), m(3, 'stamped', 'early')],
      { ids: ['late'], stamp: 'stamped', ref: 'pr:12', measured: true, merged: 1 }
    ),
  ])('%s', (_name, runs, expected) => {
    const out = effectiveAttribution(runs.flatMap(records));
    const findings = out.records.filter((r) => r.kind === 'finding');
    expect(findings.map((r) => r.kind === 'finding' && r.findingId)).toEqual(expected.ids);
    expect(out.records.filter((r) => r.kind === 'review')).toHaveLength(expected.measured ? 1 : 0);
    expect(out.records.filter((r) => r.kind === 'not-measured')).toHaveLength(
      expected.measured ? 0 : 1
    );
    for (const r of out.records)
      expect(r).toMatchObject({ stamp: expected.stamp, ref: expected.ref });
    expect(out.mergedRuns).toBe(expected.merged);
    expect(out.incomplete).toBe(expected.incomplete ?? 0);
  });
  it('records with no run id are run 0 and are checked like any run: lines written twice are incomplete', () => {
    const old = records(m(undefined, 'stamped', 'a', 'b'));
    const out = effectiveAttribution([...old, ...old]);
    expect(out.records).toHaveLength(0);
    expect(out).toMatchObject({ mergedRuns: 0, incomplete: 1 });
  });
  it('runs of other heads and other reviews are never superseded by one another', () => {
    const here = records(m(1, 'stamped', 'a'));
    const otherHead = here.map((r) => ({ ...r, head: OTHER, run: 2 }));
    const otherReview = here.map((r) => ({ ...r, review: 'other-review', run: 3 }));
    const out = effectiveAttribution([...here, ...otherHead, ...otherReview]);
    expect(out.records).toHaveLength(6);
    expect(out.mergedRuns).toBe(0);
  });
  it('a phase or final review keeps stamp not-applicable through a re-run', () => {
    const phase = (run: number, id: string) =>
      buildAttributionRecords({
        review: 'phase-0',
        head: HEAD,
        branch: 'feat/x',
        subject: { moment: 'phase' },
        tier: 'light',
        blockingFindings: [finding(id)],
        now: new Date(0),
      }).map((r) => ({ ...r, run }));
    const out = effectiveAttribution([...phase(1, 'a'), ...phase(2, 'b')]);
    expect(out.records.map((r) => r.stamp)).toEqual(['not-applicable', 'not-applicable']);
    expect(out.mergedRuns).toBe(1);
  });
  it('through the log: recording a review twice at one head counts each place once', () => {
    appendReviewAttribution(project, build({ blockingFindings: [finding('bug-1', 1)] }));
    appendReviewAttribution(project, build({ blockingFindings: [finding('bug-1b', 1)] }));
    appendReviewAttribution(project, build({ blockingFindings: [finding('bug-2', 2)] }));
    const out = effectiveAttribution(readReviewAttribution(project).records);
    // Round 4, fix 5: a union by (file, line, class): line 1 once, line 2 once.
    expect(out.records.filter((r) => r.kind === 'finding')).toHaveLength(2);
    expect(out.mergedRuns).toBe(2);
  });
});
