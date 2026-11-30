import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { ReviewAttributionRecord } from '@harness-engineering/types';
import {
  REVIEW_ATTRIBUTION_LOG_MAX_BYTES,
  REVIEW_ATTRIBUTION_MAX_INVALID_LINES,
  appendReviewAttribution,
  buildAttributionRecords,
  effectiveAttribution,
  readReviewAttribution,
  reviewAttributionPath,
} from '../../src/receipts/attribution';
import {
  renderReviewAttributionReport,
  summarizeReviewAttribution,
} from '../../src/receipts/attribution-report';
import type { BlockingReceiptFinding } from '../../src/receipts/schema';

/**
 * Unit 5 fix round 2: a log git tracks is refused (security-1); a run id past the safe-integer
 * range is refused before anything is written (security-2); the log is read up to 8 MB, a line
 * that cannot be a record is never parsed, and reading stops after 1,000 unreadable lines
 * (security-3); dismissals are matched by place, never by id (adversarial-6).
 */
let project: string;
beforeEach(() => {
  project = fs.mkdtempSync(path.join(os.tmpdir(), 'core-attr-r2-'));
});
afterEach(() => {
  fs.rmSync(project, { recursive: true, force: true });
  vi.restoreAllMocks();
});

const HEAD = 'c'.repeat(40);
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
const logFile = () => reviewAttributionPath(project);
const writeLog = (text: string) => {
  fs.mkdirSync(path.dirname(logFile()), { recursive: true });
  fs.writeFileSync(logFile(), text);
};
const lineOf = (r: ReviewAttributionRecord, run: number) => JSON.stringify({ ...r, run });

describe('a log git tracks is refused (security-1)', () => {
  it('read: an error naming the reason, never the committed records', () => {
    writeLog(
      build()
        .map((r) => lineOf(r, 5))
        .join('\n') + '\n'
    );
    const read = readReviewAttribution(project, { tracked: true });
    expect(read).toMatchObject({ present: true, records: [], invalid: 0 });
    expect(read.error).toMatch(/tracked by git/);
    expect(readReviewAttribution(project, { tracked: false }).records).toHaveLength(2);
  });
  it('append: nothing appended, the committed file left as it was', () => {
    const text =
      build()
        .map((r) => lineOf(r, 5))
        .join('\n') + '\n';
    writeLog(text);
    const res = appendReviewAttribution(project, build(), { tracked: true });
    expect(res).toMatchObject({ appended: 0 });
    expect(res.error).toMatch(/tracked by git/);
    expect(fs.readFileSync(logFile(), 'utf-8')).toBe(text);
  });
});

describe('run ids stay safe integers (security-2)', () => {
  it('a log whose last run id is Number.MAX_SAFE_INTEGER: refused, nothing appended', () => {
    const text =
      build()
        .map((r) => lineOf(r, Number.MAX_SAFE_INTEGER))
        .join('\n') + '\n';
    writeLog(text);
    expect(readReviewAttribution(project).records).toHaveLength(2);
    const res = appendReviewAttribution(project, build());
    expect(res).toMatchObject({ appended: 0 });
    expect(res.error).toMatch(/safe integer/);
    expect(fs.readFileSync(logFile(), 'utf-8')).toBe(text);
  });
  it('an ordinary log: the new run id is above the last and every appended line reads back', () => {
    writeLog(
      build()
        .map((r) => lineOf(r, 7))
        .join('\n') + '\n'
    );
    const res = appendReviewAttribution(project, build());
    expect(res.appended).toBe(2);
    expect(res.run).toBeGreaterThan(7);
    expect(readReviewAttribution(project)).toMatchObject({ invalid: 0 });
    expect(readReviewAttribution(project).records).toHaveLength(4);
  });
});

describe('a large or hostile log is read in bounded work (security-3)', () => {
  it('the read cap is 8 MB', () => {
    expect(REVIEW_ATTRIBUTION_LOG_MAX_BYTES).toBe(8 * 1024 * 1024);
    expect(REVIEW_ATTRIBUTION_MAX_INVALID_LINES).toBe(1000);
  });
  it('a line that cannot be a record (no `{` first, or no "kind") is never JSON-parsed', () => {
    writeLog('{}\n'.repeat(500) + 'x"kind"\n'.repeat(400));
    const parse = vi.spyOn(JSON, 'parse');
    const read = readReviewAttribution(project);
    expect(parse).not.toHaveBeenCalled();
    expect(read).toMatchObject({ records: [], invalid: 900 });
    expect(read.stopped).toBeUndefined();
  });
  it('reading stops after 1,000 unreadable lines; the report says so, and record appends nothing', () => {
    const valid = build()
      .map((r) => lineOf(r, 3))
      .join('\n');
    writeLog('{"kind": broken\n'.repeat(1000) + valid + '\n');
    const read = readReviewAttribution(project);
    expect(read).toMatchObject({ present: true, records: [], invalid: 1000, stopped: true });
    const lines = renderReviewAttributionReport(summarizeReviewAttribution(read.records), {
      present: true,
      invalid: read.invalid,
      file: 'log',
      stopped: true,
    });
    expect(lines).toContain(
      '  WARNING: reading stopped after 1000 unreadable lines; the rest of the log was not read and is not counted'
    );
    const before = fs.readFileSync(logFile(), 'utf-8');
    const res = appendReviewAttribution(project, build());
    expect(res).toMatchObject({ appended: 0 });
    expect(res.error).toMatch(/1000 or more unreadable lines/);
    expect(fs.readFileSync(logFile(), 'utf-8')).toBe(before);
  });
  it('999 unreadable lines: read to the end, the records after them counted', () => {
    const valid = build()
      .map((r) => lineOf(r, 3))
      .join('\n');
    writeLog('{"kind": broken\n'.repeat(999) + valid + '\n');
    const read = readReviewAttribution(project);
    expect(read).toMatchObject({ invalid: 999 });
    expect(read.records).toHaveLength(2);
    expect(read.stopped).toBeUndefined();
  });
  it('a cap-sized log of lines that look like records: stops at the 1,000th unreadable line', () => {
    const line = '{"kind":"review","x":"' + 'y'.repeat(200) + '"}\n';
    writeLog(line.repeat(Math.floor(REVIEW_ATTRIBUTION_LOG_MAX_BYTES / line.length)));
    const parse = vi.spyOn(JSON, 'parse');
    const read = readReviewAttribution(project);
    expect(read).toMatchObject({ invalid: 1000, stopped: true, records: [] });
    expect(parse).toHaveBeenCalledTimes(1000);
  }, 60_000);
  it('a cap-sized log of valid records in one review: every record is read and summarized', () => {
    const [review] = build({ blockingFindings: [] });
    if (review === undefined) throw new Error('built');
    const one = lineOf(review, 1) + '\n';
    const n = Math.floor(REVIEW_ATTRIBUTION_LOG_MAX_BYTES / (one.length + 4));
    const text = Array.from({ length: n }, (_, i) => lineOf(review, i + 1)).join('\n') + '\n';
    expect(text.length).toBeLessThanOrEqual(REVIEW_ATTRIBUTION_LOG_MAX_BYTES);
    writeLog(text);
    const read = readReviewAttribution(project);
    expect(read).toMatchObject({ invalid: 0 });
    expect(read.records).toHaveLength(n);
    const summary = summarizeReviewAttribution(read.records);
    expect(summary).toMatchObject({ reviews: 1, mergedRuns: n - 1 });
  }, 60_000);
});

describe('dismissals are matched by place, never by id (adversarial-6)', () => {
  const withRun = (records: ReviewAttributionRecord[], run: number) =>
    records.map((r) => ({ ...r, run }));
  it('a later run dismisses id f1 at another place: the earlier f1 is still blocking', () => {
    const run1 = withRun(build({ blockingFindings: [finding('f1', 1)] }), 1);
    const run2 = withRun(
      build({ blockingFindings: [finding('f1', 9)], dismissedIds: new Set(['f1']) }),
      2
    );
    const out = effectiveAttribution([...run1, ...run2]);
    const kept = out.records.flatMap((r) => (r.kind === 'finding' ? [r.line] : []));
    expect(kept).toEqual([1]);
    expect(summarizeReviewAttribution([...run1, ...run2])).toMatchObject({
      findings: 1,
      dismissed: 1,
    });
  });
  it('a later run dismisses another id at the same place: the earlier finding is dismissed', () => {
    const run1 = withRun(build({ blockingFindings: [finding('f7', 4)] }), 1);
    const run2 = withRun(
      build({ blockingFindings: [finding('f2', 4)], dismissedIds: new Set(['f2']) }),
      2
    );
    const out = effectiveAttribution([...run1, ...run2]);
    expect(out.records.filter((r) => r.kind === 'finding')).toEqual([]);
    expect(out.records.find((r) => r.kind === 'review')).toMatchObject({
      blocking: 0,
      dismissed: 1,
      dismissedPlaces: ['src/a.ts|4|stale-claim'],
    });
  });
});
