import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  runReviewAttributionRecord,
  runReviewAttributionReport,
} from '../../src/review-receipts/attribution';
import {
  HEAD,
  blockingFinding,
  fakeGit,
  readLog,
  stampAt,
  writeReview,
} from './round4-attribution-helpers';

/**
 * Round 4, fix 4. The review label of a record is the receipt directory's own name, valid for
 * the review's moment; `--review` may only repeat it; an invalid label is an error (exit 1),
 * never a warning; a missing standalone review reads the same as a directory or as receipt.json.
 */
let tmp: string;
beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cli-r4-attr-id-')));
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));
const git = fakeGit(() => tmp);
const stamped = () => ({ number: 42, body: stampAt(HEAD), headSha: HEAD });
const record = (
  receiptPath: string,
  extra: { review?: string; moment?: 'phase' | 'final' | 'standalone' } = {}
) =>
  runReviewAttributionRecord({
    receiptPath,
    cwd: tmp,
    git,
    readPr: stamped,
    now: () => new Date('2026-11-23T00:00:00.000Z'),
    ...extra,
  });
const standaloneDir = (name: string) => path.join(tmp, '.harness', 'reviews', name);
const phaseDir = (label: string) => path.join(tmp, '.harness', 'sessions', 's1', 'reviews', label);

describe('the label comes from the directory', () => {
  const rows: Array<[string, () => string, boolean, string | undefined]> = [
    [
      'a standalone directory <branch>-<head>',
      () => standaloneDir(`main-${HEAD}`),
      true,
      `main-${HEAD}`,
    ],
    ['a phase directory phase-0', () => phaseDir('phase-0'), true, 'phase-0'],
    ['a final directory final-all', () => phaseDir('final-all'), true, 'final-all'],
    ['a standalone directory named zzz', () => standaloneDir('zzz'), false, undefined],
    [
      'a standalone directory over 200 characters',
      () => standaloneDir(`${'x'.repeat(200)}-${HEAD}`),
      false,
      undefined,
    ],
  ];
  it.each(rows)('%s', (_name, dirOf, ok, label) => {
    const dir = dirOf();
    const moment = dir.includes('final-all')
      ? 'final'
      : dir.includes('phase-')
        ? 'phase'
        : 'standalone';
    writeReview(dir, { moment, findings: [blockingFinding('f1')] });
    const out = record(dir);
    expect(out.ok).toBe(ok);
    if (ok) expect(readLog(tmp)[0]?.review).toBe(label);
    else {
      // A standalone review is never left out of the report: one not-measured record, under a
      // fixed label, since the directory name is no label the log can hold.
      expect(readLog(tmp)).toEqual([
        expect.objectContaining({ kind: 'not-measured', review: `unlabelled-${HEAD}`, codes: [] }),
      ]);
      expect(!out.ok && out.message).toMatch(/not a valid .* review label/);
      expect(!out.ok && out.message).toMatch(/recorded as not measured/);
    }
  });
  it('a session directory with a lax label (phase-01) is refused with --moment phase too', () => {
    writeReview(phaseDir('phase-01'), { moment: 'phase' });
    const out = record(phaseDir('phase-01'), { moment: 'phase' });
    expect(out.ok).toBe(false);
    expect(readLog(tmp)).toEqual([]);
  });
});

describe('--review may only repeat the directory label', () => {
  it('equal to the directory name: recorded', () => {
    writeReview(standaloneDir(`main-${HEAD}`), { moment: 'standalone' });
    expect(record(standaloneDir(`main-${HEAD}`), { review: `main-${HEAD}` }).ok).toBe(true);
  });
  it("different (the reviewer's supersede repro): refused, nothing appended, the earlier review intact", () => {
    writeReview(standaloneDir(`main-${HEAD}`), {
      moment: 'standalone',
      findings: ['f1', 'f2', 'f3'].map((id) => blockingFinding(id)),
    });
    expect(record(standaloneDir(`main-${HEAD}`)).ok).toBe(true);
    writeReview(standaloneDir('zzz'), { moment: 'standalone' });
    const out = record(standaloneDir('zzz'), { review: `main-${HEAD}` });
    expect(out.ok).toBe(false);
    expect(!out.ok && out.message).toMatch(/not a valid standalone review label/);
    // The earlier review is intact; the unlabelled directory is counted as not measured.
    expect(readLog(tmp)).toHaveLength(5);
    expect(readLog(tmp)[4]).toMatchObject({ kind: 'not-measured', review: `unlabelled-${HEAD}` });
    expect(runReviewAttributionReport({ cwd: tmp, git }).lines[0]).toBe(
      'Review attribution: 1 review, 3 blocking findings'
    );
  });
});

describe('--review naming another valid label', () => {
  it('a valid directory and a --review of another valid label: refused with the --review message', () => {
    writeReview(standaloneDir(`feat-${HEAD}`), { moment: 'standalone' });
    const out = record(standaloneDir(`feat-${HEAD}`), { review: `main-${HEAD}` });
    expect(out.ok).toBe(false);
    expect(!out.ok && out.message).toMatch(
      /--review "main-b+" is not the receipt directory's label "feat-b+"/
    );
    expect(readLog(tmp)).toEqual([]);
  });
});

describe('a missing standalone review: the directory form and the receipt.json form agree', () => {
  it.each([
    ['the directory', (d: string) => d],
    ['the receipt.json path', (d: string) => path.join(d, 'receipt.json')],
  ])('given as %s: one not-measured record, RECEIPT_MISSING, exit 1', (_n, form) => {
    const out = record(form(standaloneDir(`main-${HEAD}`)));
    expect(out.ok).toBe(false);
    const log = readLog(tmp);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({
      kind: 'not-measured',
      moment: 'standalone',
      review: `main-${HEAD}`,
      codes: ['RECEIPT_MISSING'],
    });
  });
});
