import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  runReviewAttributionRecord,
  runReviewAttributionReport,
} from '../../src/review-receipts/attribution';
import { BASE, HEAD, fakeGit, readLog, writeReview } from './round4-attribution-helpers';

/**
 * Unit 5b review fix: a `security` finding the reviewer could not prove with an exploit is
 * written as a `suggestion` titled `Unproven: …`. It neither blocks nor gets a finding record, so
 * `record` logs how many there were on the review record and `report` names them as left out of
 * the measure. Partition: none, one, a `Documented limit:` suggestion (not unproven), an
 * `Unproven:` title from another reviewer (not security), a blocking security finding with an
 * exploit (proven).
 */
let tmp: string;
beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cli-u5b-attr-unproven-')));
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));
const dir = () => path.join(tmp, '.harness', 'sessions', 's1', 'reviews', 'phase-0');

const suggestion = (id: string, title: string) => ({
  id,
  file: 'a.ts',
  lineRange: [1, 1],
  severity: 'suggestion',
  title,
});
const proven = {
  id: 'security-proven',
  file: 'a.ts',
  lineRange: [2, 2],
  severity: 'important',
  title: 'Path traversal',
  findingClass: 'edge-case',
  escapedFrom: 'execution',
  exploit: { attacker: 'outside-contributor', steps: 'ran probe', observed: 'read /etc/hosts' },
};

/** Rewrite one reviewer's findings file and the receipt's counts to match it. */
function setFindings(files: Record<string, unknown[]>): void {
  writeReview(dir(), { moment: 'phase' });
  let blocking = 0;
  let advisory = 0;
  for (const [id, findings] of Object.entries(files)) {
    const file = {
      schemaVersion: 1,
      reviewerId: id,
      base: BASE,
      head: HEAD,
      examinedFiles: ['a.ts'],
      findings,
    };
    fs.writeFileSync(path.join(dir(), `${id}.json`), JSON.stringify(file));
    for (const f of findings as Array<{ severity: string }>) {
      if (f.severity === 'suggestion') advisory++;
      else blocking++;
    }
  }
  const receiptPath = path.join(dir(), 'receipt.json');
  const receipt = JSON.parse(fs.readFileSync(receiptPath, 'utf-8')) as Record<string, unknown>;
  fs.writeFileSync(receiptPath, JSON.stringify({ ...receipt, blocking, advisory }));
}
const git = () => fakeGit(() => tmp);
const record = () => runReviewAttributionRecord({ receiptPath: dir(), cwd: tmp, git: git() });
const review = () => readLog(tmp).find((r) => r.kind === 'review');
const LINE =
  '  unproven security findings: 1 (security findings the reviewer could not prove with an exploit and wrote as `Unproven:` suggestions; they neither block nor count, so a real vulnerability among them is missing from the measure)';

const rows: Array<[string, Record<string, unknown[]>, number]> = [
  ['no unproven suggestion', { security: [] }, 0],
  [
    'one Unproven: security suggestion',
    { security: [suggestion('security-1', 'Unproven: SSRF')] },
    1,
  ],
  [
    'two, one with leading space',
    {
      security: [
        suggestion('security-1', 'Unproven: SSRF'),
        suggestion('security-2', '  Unproven: token leak'),
      ],
    },
    2,
  ],
  [
    'a Documented limit: suggestion is not unproven',
    { security: [suggestion('security-1', 'Documented limit: local-user')] },
    0,
  ],
  [
    'an Unproven: title from another reviewer is not a security finding',
    { bug: [suggestion('bug-1', 'Unproven: race')] },
    0,
  ],
  ['a proven blocking security finding', { security: [proven] }, 0],
];

describe('record logs the unproven security suggestions on the review record', () => {
  it.each(rows)('%s', (_name, files, unproven) => {
    setFindings(files);
    const out = record();
    expect(out).toMatchObject({ ok: true });
    expect(review()?.unprovenSecurity ?? 0).toBe(unproven);
    // Never a finding record: they are not in the measure.
    const findingIds = readLog(tmp)
      .filter((r) => r.kind === 'finding')
      .map((r) => r.findingId);
    expect(findingIds.some((id) => String(id).startsWith('security-1'))).toBe(false);
  });
});

describe('report names the unproven security suggestions as left out of the measure', () => {
  it('prints the count with why it is left out', () => {
    setFindings({
      security: [suggestion('security-1', 'Unproven: SSRF'), proven],
    });
    record();
    const r = runReviewAttributionReport({ cwd: tmp, git: git() });
    expect(r.lines[0]).toBe('Review attribution: 1 review, 1 blocking finding');
    expect(r.lines).toContain(LINE);
    expect(r.summary.unprovenSecurity).toBe(1);
  });
  it('prints no such line when there were none', () => {
    setFindings({ security: [proven] });
    record();
    const r = runReviewAttributionReport({ cwd: tmp, git: git() });
    expect(r.lines.some((l) => l.includes('unproven security'))).toBe(false);
    expect(r.summary.unprovenSecurity).toBe(0);
  });
  it('a review recorded twice at the same head counts them once, not twice', () => {
    setFindings({ security: [suggestion('security-1', 'Unproven: SSRF')] });
    record();
    record();
    const r = runReviewAttributionReport({ cwd: tmp, git: git() });
    expect(r.summary.unprovenSecurity).toBe(1);
    expect(r.lines).toContain(LINE);
  });
});
