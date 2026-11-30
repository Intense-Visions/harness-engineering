import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  REVIEW_STAMP_STATES,
  STANDALONE_STAMP_STATES,
  type ReviewAttributionRecord,
} from '@harness-engineering/types';
import {
  REVIEW_ATTRIBUTION_LOG_MAX_BYTES,
  appendReviewAttribution,
  buildAttributionRecords,
  effectiveAttribution,
  findingPlaceKey,
  readReviewAttribution,
  reviewAtHeadKey,
  reviewAttributionPath,
} from '../../src/receipts/attribution';
import {
  renderReviewAttributionReport,
  summarizeReviewAttribution,
} from '../../src/receipts/attribution-report';
import type { BlockingReceiptFinding } from '../../src/receipts/schema';

/**
 * Unit 5 review round 1: the log's place is never followed through a link nor read from a file
 * that is not regular; a finding a later dismissal set aside is dismissed, not also blocking; one
 * definition of the union keys; the stamp states derived from one list.
 */
let project: string;
let outside: string;
beforeEach(() => {
  project = fs.mkdtempSync(path.join(os.tmpdir(), 'core-attr-r1-'));
  outside = fs.mkdtempSync(path.join(os.tmpdir(), 'core-attr-r1-out-'));
});
afterEach(() => {
  fs.rmSync(project, { recursive: true, force: true });
  fs.rmSync(outside, { recursive: true, force: true });
});

const HEAD = 'b'.repeat(40);
const finding = (id: string, line = 1): BlockingReceiptFinding => ({
  id,
  file: 'src/a.ts',
  lineRange: [line, line],
  severity: 'critical',
  title: id,
  findingClass: 'stale-claim',
  escapedFrom: 'plan',
});
const build = (over: Partial<Parameters<typeof buildAttributionRecords>[0]> = {}) =>
  buildAttributionRecords({
    review: 'feat-x-' + HEAD,
    head: HEAD,
    branch: 'feat/x',
    subject: { moment: 'standalone', stamp: 'stamped', pr: 12 },
    tier: 'full',
    blockingFindings: [finding('f1')],
    now: new Date('2026-11-20T10:00:00.000Z'),
    ...over,
  });
const metrics = () => path.join(project, '.harness', 'metrics');
const posixOnly = it.skipIf(process.platform === 'win32');

/**
 * Input partition for the log's place: each of `.harness`, `.harness/metrics` and the log is
 * absent, a real directory/file, a symbolic link (out of the repository), or the wrong kind (a
 * file where a directory belongs, a directory or a FIFO where the log belongs). Every link and
 * every wrong kind is refused by both read and append, and the append writes nothing anywhere.
 */
describe('the log is used only as a regular file reached through no link', () => {
  posixOnly(
    'a log that is a symbolic link out of the repository: refused, the target untouched',
    () => {
      fs.mkdirSync(metrics(), { recursive: true });
      const victim = path.join(outside, 'victim.txt');
      fs.writeFileSync(victim, 'keep\n');
      fs.symlinkSync(victim, reviewAttributionPath(project));
      const res = appendReviewAttribution(project, build());
      expect(res).toMatchObject({ appended: 0 });
      expect(res.error).toMatch(/symbolic link/);
      expect(fs.readFileSync(victim, 'utf-8')).toBe('keep\n');
      expect(readReviewAttribution(project)).toMatchObject({ present: true, records: [] });
      expect(readReviewAttribution(project).error).toMatch(/symbolic link/);
    }
  );
  posixOnly(
    'a .harness/metrics that is a symbolic link: refused, nothing created through it',
    () => {
      fs.mkdirSync(path.join(project, '.harness'));
      fs.symlinkSync(outside, metrics());
      expect(appendReviewAttribution(project, build()).error).toMatch(
        /\.harness\/metrics is a symbolic link/
      );
      expect(fs.readdirSync(outside)).toEqual([]);
      expect(readReviewAttribution(project).error).toMatch(/symbolic link/);
    }
  );
  posixOnly('a .harness that is a symbolic link: refused', () => {
    fs.symlinkSync(outside, path.join(project, '.harness'));
    expect(appendReviewAttribution(project, build()).error).toMatch(/\.harness is a symbolic link/);
    expect(fs.readdirSync(outside)).toEqual([]);
  });
  posixOnly('a log that is a FIFO: refused at once, never read (it would never end)', () => {
    fs.mkdirSync(metrics(), { recursive: true });
    execFileSync('mkfifo', [reviewAttributionPath(project)]);
    expect(readReviewAttribution(project).error).toMatch(/not a regular file/);
    expect(appendReviewAttribution(project, build()).error).toMatch(/not a regular file/);
  });
  posixOnly('a log that is a link to a character device: refused', () => {
    fs.mkdirSync(metrics(), { recursive: true });
    fs.symlinkSync('/dev/zero', reviewAttributionPath(project));
    expect(readReviewAttribution(project).error).toMatch(/symbolic link/);
    expect(appendReviewAttribution(project, build()).error).toMatch(/symbolic link/);
  });
  it('a directory at the log path: refused by read and append', () => {
    fs.mkdirSync(reviewAttributionPath(project), { recursive: true });
    expect(readReviewAttribution(project).error).toMatch(/not a regular file/);
    expect(appendReviewAttribution(project, build())).toMatchObject({ appended: 0 });
  });
  it('a file where .harness/metrics belongs: refused', () => {
    fs.mkdirSync(path.join(project, '.harness'));
    fs.writeFileSync(metrics(), 'x');
    expect(appendReviewAttribution(project, build()).error).toMatch(/not a directory/);
  });
  it('a log over the size limit is refused, not read whole', () => {
    fs.mkdirSync(metrics(), { recursive: true });
    const fd = fs.openSync(reviewAttributionPath(project), 'w');
    fs.ftruncateSync(fd, REVIEW_ATTRIBUTION_LOG_MAX_BYTES + 1);
    fs.closeSync(fd);
    expect(readReviewAttribution(project).error).toMatch(/over the .*-byte limit/);
    expect(appendReviewAttribution(project, build()).error).toMatch(/over the .*-byte limit/);
    expect(fs.statSync(reviewAttributionPath(project)).size).toBe(
      REVIEW_ATTRIBUTION_LOG_MAX_BYTES + 1
    );
  });
  it('absent at every level: the append creates the directories and the log', () => {
    expect(appendReviewAttribution(project, build())).toMatchObject({ appended: 2 });
    expect(readReviewAttribution(project)).toMatchObject({ present: true, invalid: 0 });
  });
});

describe('a finding a later dismissal set aside is dismissed, never also blocking', () => {
  const withRun = (records: ReviewAttributionRecord[], run: number) =>
    records.map((r) => ({ ...r, run }));
  it('run 1 logs f1 and f2, a dismissal of f1, run 2: f1 is dismissed, f2 counted once', () => {
    const run1 = withRun(build({ blockingFindings: [finding('f1', 1), finding('f2', 2)] }), 1);
    const run2 = withRun(
      build({
        blockingFindings: [finding('f1', 1), finding('f2', 2)],
        dismissedIds: new Set(['f1']),
      }),
      2
    );
    const out = effectiveAttribution([...run1, ...run2]);
    const ids = out.records.flatMap((r) => (r.kind === 'finding' ? [r.findingId] : []));
    expect(ids).toEqual(['f2']);
    const review = out.records.find((r) => r.kind === 'review');
    expect(review).toMatchObject({
      blocking: 1,
      dismissed: 1,
      dismissedPlaces: ['src/a.ts|1|stale-claim'],
    });
    const summary = summarizeReviewAttribution([...run1, ...run2]);
    expect(summary).toMatchObject({ findings: 1, dismissed: 1 });
  });
  it('a dismissal before the first run only: the same finding is dismissed in every run', () => {
    const dismissedIds = new Set(['f1']);
    const run1 = withRun(build({ blockingFindings: [finding('f1')], dismissedIds }), 1);
    const run2 = withRun(build({ blockingFindings: [finding('f1')], dismissedIds }), 2);
    expect(summarizeReviewAttribution([...run1, ...run2])).toMatchObject({
      findings: 0,
      dismissed: 1,
    });
  });
  it('the review record names the places of the findings it set aside', () => {
    const [review] = build({
      blockingFindings: [finding('f1'), finding('f2', 2)],
      dismissedIds: new Set(['f2']),
    });
    expect(review).toMatchObject({
      blocking: 1,
      dismissed: 1,
      dismissedPlaces: ['src/a.ts|2|stale-claim'],
    });
  });
});

describe('one definition of the union keys', () => {
  it('reviewAtHeadKey and findingPlaceKey are what the union and the per-PR measure group by', () => {
    const [review, f] = build();
    if (review === undefined || f === undefined || f.kind !== 'finding') throw new Error('built');
    expect(reviewAtHeadKey(review)).toBe(`${HEAD}|standalone|feat-x-${HEAD}`);
    expect(findingPlaceKey(f)).toBe('src/a.ts|1|stale-claim');
  });
});

describe('report wording', () => {
  it('one unreadable line was skipped (singular verb)', () => {
    const lines = renderReviewAttributionReport(summarizeReviewAttribution([]), {
      present: true,
      invalid: 1,
      file: 'log',
    });
    expect(lines).toContain('  WARNING: 1 unreadable line was skipped');
  });
});

describe('the stamp states are one list', () => {
  it('REVIEW_STAMP_STATES is the standalone states plus not-applicable', () => {
    expect(REVIEW_STAMP_STATES).toEqual([...STANDALONE_STAMP_STATES, 'not-applicable']);
  });
});
