import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as os from 'node:os';
import * as path from 'node:path';

/**
 * Unit 5 fix round 2, security-5: `writeSync` may write fewer bytes than asked. The append loops
 * until every byte of the run is written, so a short write never leaves a cut line in the log.
 */
const short = vi.hoisted(() => ({ on: false, calls: 0 }));
vi.mock('node:fs', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs')>();
  const writeSync = (
    fd: number,
    buf: unknown,
    offset?: unknown,
    length?: unknown,
    pos?: unknown
  ) => {
    if (!short.on || !Buffer.isBuffer(buf)) {
      return (real.writeSync as (...a: unknown[]) => number)(fd, buf, offset, length, pos);
    }
    short.calls++;
    const at = typeof offset === 'number' ? offset : 0;
    const len = Math.min(typeof length === 'number' ? length : buf.length - at, 7);
    return real.writeSync(fd, buf, at, len);
  };
  return { ...real, default: { ...real, writeSync }, writeSync };
});

const fs = await import('node:fs');
const { appendReviewAttribution, buildAttributionRecords, readReviewAttribution } =
  await import('../../src/receipts/attribution');

let project: string;
beforeEach(() => {
  project = fs.mkdtempSync(path.join(os.tmpdir(), 'core-attr-short-'));
  short.on = true;
  short.calls = 0;
});
afterEach(() => {
  short.on = false;
  fs.rmSync(project, { recursive: true, force: true });
});

describe('a short write is continued until the whole run is written', () => {
  it('writes every line in pieces of at most 7 bytes and the log reads back whole', () => {
    const records = buildAttributionRecords({
      review: 'feat-x-' + 'd'.repeat(40),
      head: 'd'.repeat(40),
      branch: 'feat/x',
      subject: { moment: 'standalone', stamp: 'stamped', pr: 3 },
      tier: 'full',
      blockingFindings: [],
      now: new Date('2026-11-20T10:00:00.000Z'),
    });
    const res = appendReviewAttribution(project, records);
    expect(res).toMatchObject({ appended: 1 });
    expect(short.calls).toBeGreaterThan(10);
    short.on = false;
    const read = readReviewAttribution(project);
    expect(read).toMatchObject({ invalid: 0 });
    expect(read.records).toHaveLength(1);
  });
});
