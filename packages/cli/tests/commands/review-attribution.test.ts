import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Command } from 'commander';
import { buildProvenanceRow, renderProvenanceBlock } from '@harness-engineering/core';
import { createReviewAttributionCommand } from '../../src/commands/review-attribution';
import {
  formatRecordOutcome,
  runReviewAttributionRecord,
  runReviewAttributionReport,
} from '../../src/review-receipts/attribution';
import type { CwdGit } from '../../src/review-receipts/io';
import type { PrReader } from '../../src/github/pr';
import { SPAWN_BOUND } from '../e2e/support/spawn-bound';

let tmp: string;
const logFile = () => path.join(tmp, '.harness', 'metrics', 'review-attribution.jsonl');
/** Lines as `record` writes them: a full sha, a label, a run id. */
const common = {
  schemaVersion: 1,
  ts: '2026-11-20T10:00:00.000Z',
  branch: 'feat/x',
  head: 'c'.repeat(40),
  review: 'feat-x-cccc',
  run: 1795453422205,
};
const lines = [
  {
    ...common,
    kind: 'review',
    ref: 'pr:7',
    moment: 'standalone',
    stamp: 'stamped',
    tier: 'full',
    blocking: 1,
  },
  {
    ...common,
    kind: 'finding',
    ref: 'pr:7',
    moment: 'standalone',
    stamp: 'stamped',
    findingId: 'f1',
    file: 'a.ts',
    findingClass: 'edge-case',
    escapedFrom: 'plan',
  },
];

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-attribution-'));
});
afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
  fs.rmSync(tmp, { recursive: true, force: true });
});

/** A git that only knows where the repository is: `tmp` is its main worktree. */
const repoGit: CwdGit = (args) => {
  if (args.includes('--show-toplevel')) return tmp;
  if (args.includes('--absolute-git-dir')) return path.join(tmp, '.git');
  if (args.includes('--git-common-dir')) return '.git';
  throw new Error(`unexpected git ${args.join(' ')}`);
};

describe('harness review-attribution report', () => {
  const seed = (extra = '') => {
    fs.mkdirSync(path.dirname(logFile()), { recursive: true });
    fs.writeFileSync(logFile(), lines.map((l) => JSON.stringify(l)).join('\n') + '\n' + extra);
  };
  it('SC8: prints blocking findings per PR for standalone reviews of stamped PRs', () => {
    seed();
    const r = runReviewAttributionReport({ cwd: tmp, git: repoGit });
    expect(r.lines).toEqual([
      'Review attribution: 1 review, 1 blocking finding',
      '  escaped from: plan 1',
      '  by class: edge-case 1',
      '  standalone reviews of stamped PRs: 1 PR, 1 blocking finding',
      '    pr:7: 1 blocking across 1 review',
    ]);
    expect(r.summary.standaloneStamped).toEqual([{ ref: 'pr:7', reviews: 1, blocking: 1 }]);
  });
  it('reports unreadable lines and an absent log honestly', () => {
    seed('{tampered\n');
    expect(runReviewAttributionReport({ cwd: tmp, git: repoGit }).lines.at(-1)).toMatch(
      /WARNING: 1 unreadable line/
    );
    fs.rmSync(logFile());
    expect(runReviewAttributionReport({ cwd: tmp, git: repoGit }).lines[0]).toMatch(
      /no log file at/
    );
  });
  it('prints the report through the command and one JSON document under --json', async () => {
    seed();
    const program = new Command().option('--json');
    program.addCommand(createReviewAttributionCommand({ cwd: () => tmp, git: repoGit }));
    const out: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...a) => void out.push(a.join(' ')));
    await program.parseAsync(['node', 'harness', '--json', 'review-attribution', 'report']);
    const doc = JSON.parse(out.join('\n'));
    expect(doc.summary.findings).toBe(1);
    expect(doc.present).toBe(true);
  });
});

describe('harness review-attribution record', () => {
  const HEAD = 'b'.repeat(40);
  /** The stamp as the renderer writes it: one reviewed final row. */
  const STAMP = renderProvenanceBlock([
    buildProvenanceRow({
      review: 'final-all',
      result: {
        checked: true,
        pass: true,
        failures: [],
        reviewersRun: 4,
        reviewersRequired: 4,
        receipt: {
          schemaVersion: 1,
          moment: 'final',
          tier: 'full',
          backend: 'agent',
          diff: { base: 'a'.repeat(40), head: HEAD },
          coldContext: true,
          priorFindingsSupplied: false,
          reviewers: [],
          blocking: 0,
          advisory: 0,
        },
        tally: { blocking: [], advisory: 0 },
        loaded: [],
        notLoaded: [],
        round: 1,
      },
      decisions: [],
      decisionsReadable: true,
    }),
  ]);
  let dir: string;
  /**
   * A review on disk. A standalone review is full (four reviewers, each with its own file, the
   * findings in `bug.json`) unless `tier` says light; a phase review is the one light reviewer.
   */
  const rosterOf = (moment: string, tier: 'light' | 'full' | undefined) => {
    const standalone = moment === 'standalone';
    const full = (tier ?? (standalone ? 'full' : 'light')) === 'full';
    return {
      full,
      ids: full ? ['bug', 'compliance', 'security', 'architecture'] : ['compliance-bug'],
      at: standalone
        ? path.join(tmp, '.harness', 'reviews', `feat-x-${HEAD}`)
        : path.join(tmp, '.harness', 'sessions', 's1', 'reviews', 'phase-0'),
    };
  };
  const standalone = (moment: string) => moment === 'standalone';
  function review(moment: string, findings: unknown[], tier?: 'light' | 'full') {
    const { full, ids, at } = rosterOf(moment, tier);
    dir = at;
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const fileOf = (id: string) => (id === ids[0] ? 'bug.json' : `${id}.json`);
    for (const id of ids) {
      fs.writeFileSync(
        path.join(dir, fileOf(id)),
        JSON.stringify({
          schemaVersion: 1,
          reviewerId: id,
          base: 'a'.repeat(40),
          head: HEAD,
          examinedFiles: ['a.ts'],
          findings: id === ids[0] ? findings : [],
        })
      );
    }
    fs.writeFileSync(
      path.join(dir, 'receipt.json'),
      JSON.stringify({
        schemaVersion: 1,
        moment,
        tier: full ? 'full' : 'light',
        // A light standalone review is allowed only as a demotion of the full tier it computes.
        ...(!full && standalone(moment) && { computedTier: 'full', demotion: 'no-subagent-tool' }),
        backend: 'agent',
        diff: { base: 'a'.repeat(40), head: HEAD },
        coldContext: true,
        priorFindingsSupplied: false,
        reviewers: ids.map((id) => ({ id, required: true, ran: true, findingsPath: fileOf(id) })),
        blocking: findings.length,
        advisory: 0,
      })
    );
    if (moment !== 'standalone') {
      // A phase receipt's base is the session's starting commit.
      fs.writeFileSync(
        path.join(dir, '..', '..', 'autopilot-state.json'),
        JSON.stringify({ startingCommit: 'a'.repeat(40), phases: [{ name: 'P' }] })
      );
    }
  }
  const blocking = {
    id: 'b1',
    file: 'a.ts',
    lineRange: [1, 1],
    severity: 'critical',
    title: 't',
    findingClass: 'stale-claim',
    escapedFrom: 'plan',
  };
  /** A git at the reviewed head whose diff is the one file the reviewer examined. */
  let gitHead = HEAD;
  const git: CwdGit = (args) => {
    if (args.includes('--show-toplevel')) return tmp;
    if (args.includes('--absolute-git-dir')) return path.join(tmp, '.git');
    if (args.includes('--git-common-dir')) return '.git';
    if (args[0] === 'rev-parse') return args.includes('--abbrev-ref') ? 'feat/x' : gitHead;
    if (args[0] === 'merge-base') return '';
    if (args[0] === 'diff') return args.includes('-z') ? 'a.ts\0' : 'a.ts';
    if (args[0] === 'status') return '';
    throw new Error(`unexpected git ${args.join(' ')}`);
  };
  beforeEach(() => {
    gitHead = HEAD;
  });
  const record = (readPr: PrReader) =>
    runReviewAttributionRecord({
      receiptPath: dir,
      cwd: tmp,
      git,
      readPr,
      now: () => new Date('2026-11-20T00:00:00.000Z'),
    });
  const logged = () =>
    fs
      .readFileSync(logFile(), 'utf-8')
      .trimEnd()
      .split('\n')
      .map((l) => JSON.parse(l));

  it('SC7 + SC8: a standalone review of a stamped PR is recorded against the PR as stamped', () => {
    review('standalone', [blocking]);
    const out = record(() => ({ number: 12, body: `Summary\n\n${STAMP}`, headSha: HEAD }));
    expect(out).toMatchObject({
      ok: true,
      ref: 'pr:12',
      stamp: 'stamped',
      appended: 2,
      blocking: 1,
    });
    expect(logged()).toEqual([
      expect.objectContaining({ kind: 'review', ref: 'pr:12', stamp: 'stamped', blocking: 1 }),
      expect.objectContaining({
        kind: 'finding',
        findingId: 'b1',
        findingClass: 'stale-claim',
        escapedFrom: 'plan',
      }),
    ]);
  });
  it('records a PR with no stamp, and a branch with no PR, as unstamped', () => {
    review('standalone', []);
    expect(record(() => ({ number: 12, body: 'no stamp' }))).toMatchObject({
      ref: 'pr:12',
      stamp: 'unstamped',
    });
    fs.rmSync(logFile());
    expect(record(() => undefined)).toMatchObject({ ref: 'branch:feat/x', stamp: 'unstamped' });
  });
  it('a stamp of MISSING rows only is not a stamped PR', () => {
    review('standalone', []);
    const body = renderProvenanceBlock(
      ['phase-0', 'final-all'].map((review) => ({
        review,
        unread: { status: 'absent' as const },
        decisions: [],
        decisionsReadable: true,
      }))
    );
    // Round 4, fix 6: a stamp whose final row did not pass is an incomplete stamp, not "stamped".
    expect(record(() => ({ number: 12, body, headSha: HEAD }))).toMatchObject({
      stamp: 'stamp-incomplete',
    });
  });
  it('fix 16: a gh that fails records unknown, never unstamped', () => {
    review('standalone', [blocking]);
    const out = record(() => {
      throw new Error('gh: not found');
    });
    expect(out).toMatchObject({ ok: true, ref: 'branch:feat/x', stamp: 'unknown' });
    expect(logged().map((r) => r.stamp)).toEqual(['unknown', 'unknown']);
    const lines = runReviewAttributionReport({ cwd: tmp, git: repoGit }).lines;
    expect(lines.join('\n')).toMatch(/standalone reviews with unknown stamp state: 1/);
    expect(lines.join('\n')).toMatch(/stamped PRs: none recorded/);
    expect(lines.join('\n')).not.toMatch(/recorded as unstamped/);
  });
  it('fix 16: a later record at the same head that reads the PR upgrades unknown and the ref', () => {
    review('standalone', [blocking]);
    record(() => {
      throw new Error('gh: not authenticated');
    });
    const again = record(() => ({ number: 12, body: STAMP, headSha: HEAD }));
    expect(again).toMatchObject({ ok: true, ref: 'pr:12', stamp: 'stamped', appended: 2 });
    const report = runReviewAttributionReport({ cwd: tmp, git: repoGit });
    expect(report.summary).toMatchObject({ reviews: 1, findings: 1, standaloneUnknown: 0 });
    expect(report.summary.standaloneStamped).toEqual([{ ref: 'pr:12', reviews: 1, blocking: 1 }]);
    expect(again).toMatchObject({ mergedRuns: 1 });
  });
  it('does not ask for the PR on a pipeline review, and marks the stamp not-applicable', () => {
    review('phase', [blocking]);
    let asked = 0;
    const out = record(() => {
      asked++;
      return undefined;
    });
    expect(asked).toBe(0);
    expect(out).toMatchObject({ ok: true, ref: 'branch:feat/x', stamp: 'not-applicable' });
  });
  it('recording the same review twice appends a second run, merged with the first', () => {
    review('standalone', [blocking]);
    expect(record(() => undefined)).toMatchObject({ appended: 2, mergedRuns: 0 });
    expect(record(() => undefined)).toMatchObject({ appended: 2, mergedRuns: 1 });
    const report = runReviewAttributionReport({ cwd: tmp, git: repoGit });
    expect(report.summary).toMatchObject({ reviews: 1, findings: 1, mergedRuns: 1 });
  });
  /**
   * Round 3, fix 13 at the command. Input partition for two records of one review at one head:
   * what the first read of the PR gave {gh failed, no PR, a stamped PR} x what the second gave,
   * with the findings files rewritten between them {same, fewer, other ids}.
   */
  const NO_GH: PrReader = () => {
    throw new Error('gh: not found');
  };
  const NO_PR: PrReader = () => undefined;
  const PR: PrReader = () => ({ number: 42, body: STAMP, headSha: HEAD });
  const second = { ...blocking, id: 'b2', lineRange: [2, 2] };
  it.each<[string, PrReader, PrReader, unknown[], Record<string, unknown>]>([
    [
      // Round 4, fix 5: a later cleaner run never lowers the count.
      'gh failed, then stamped with no findings: the union keeps the finding',
      NO_GH,
      PR,
      [],
      { findings: 1, per: [{ ref: 'pr:42', reviews: 1, blocking: 1 }] },
    ],
    [
      "no PR yet, then the stamped PR (the adversarial reviewer's reproduction)",
      NO_PR,
      PR,
      [blocking],
      { findings: 1, per: [{ ref: 'pr:42', reviews: 1, blocking: 1 }] },
    ],
    [
      'same head, another finding at another line: the union holds both',
      PR,
      PR,
      [second],
      { findings: 2, per: [{ ref: 'pr:42', reviews: 1, blocking: 2 }] },
    ],
    [
      'stamped, then gh failed: the measure keeps the PR, with the later findings',
      PR,
      NO_GH,
      [blocking, second],
      { findings: 2, per: [{ ref: 'pr:42', reviews: 1, blocking: 2 }] },
    ],
    [
      'stamped, then no PR found: stays stamped',
      PR,
      NO_PR,
      [blocking],
      { findings: 1, per: [{ ref: 'pr:42', reviews: 1, blocking: 1 }] },
    ],
    ['gh failed twice: stays unknown, one run', NO_GH, NO_GH, [blocking], { findings: 1, per: [] }],
  ])('%s', (_name, first, then, later, expected) => {
    review('standalone', [blocking]);
    expect(record(first).ok).toBe(true);
    review('standalone', later);
    expect(record(then)).toMatchObject({ ok: true, mergedRuns: 1 });
    const report = runReviewAttributionReport({ cwd: tmp, git: repoGit });
    expect(report.summary).toMatchObject({
      reviews: 1,
      findings: expected.findings,
      mergedRuns: 1,
    });
    expect(report.summary.standaloneStamped).toEqual(expected.per);
    expect(report.lines.join('\n')).toMatch(/merged runs: 1 /);
  });
  it('says so when another measured run of the review is on file', () => {
    review('standalone', [blocking]);
    record(NO_PR);
    expect(formatRecordOutcome(record(PR))[0]?.text).toBe(
      'Recorded review for pr:42 (stamped): 1 blocking, 2 record(s) appended; merged with 1 other ' +
        'measured run(s) of this review at this head (their blocking findings are counted once each, as a union).'
    );
  });
  it('a failed append is reported as a warning and the outcome is still ok', () => {
    review('standalone', [blocking]);
    fs.writeFileSync(path.join(tmp, '.harness', 'metrics'), 'a file where a directory belongs');
    const out = record(() => undefined);
    expect(out.ok).toBe(true);
    expect(out.ok && out.warning).toMatch(/was not recorded/);
  });
  it('N9: a failed append says nothing was recorded, never "Recorded", and still exits 0', async () => {
    review('standalone', [blocking]);
    fs.writeFileSync(path.join(tmp, '.harness', 'metrics'), 'a file where a directory belongs');
    const out = record(() => undefined);
    const lines = formatRecordOutcome(out);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.level).toBe('warn');
    expect(lines[0]?.text).toMatch(/the append failed/);
    expect(lines[0]?.text).toMatch(/nothing was recorded/i);
    expect(lines.map((l) => l.text).join('\n')).not.toMatch(/Recorded review/);

    const program = new Command().option('--json');
    program.addCommand(
      createReviewAttributionCommand({ cwd: () => tmp, git, readPr: () => undefined })
    );
    const printed: string[] = [];
    for (const m of ['log', 'warn', 'error', 'info'] as const) {
      vi.spyOn(console, m).mockImplementation((...a) => void printed.push(a.join(' ')));
    }
    await program.parseAsync(['node', 'harness', 'review-attribution', 'record', '--receipt', dir]);
    expect(process.exitCode ?? 0).toBe(0);
    expect(printed.join('\n')).toMatch(/the append failed/);
    expect(printed.join('\n')).not.toMatch(/Recorded review/);
  });
  it('a successful record says what was recorded', () => {
    review('standalone', [blocking]);
    const lines = formatRecordOutcome(record(() => undefined));
    expect(lines).toEqual([
      {
        level: 'info',
        text: 'Recorded review for branch:feat/x (unstamped): 1 blocking, 2 record(s) appended.',
      },
    ]);
  });
  /**
   * Round 3, fix 15. Input partition for a receipt that fails its gate: where it sits {a
   * standalone directory, a session directory} x what the receipt says its moment is {the same,
   * another} x whether the append works. The directory decides whether it is a standalone
   * review, and the message never claims a record that was not written.
   */
  it("a receipt under .harness/reviews that calls itself a phase review is still recorded as not measured (the reviewers' reproduction)", () => {
    review('standalone', [blocking]);
    const receiptFile = path.join(dir, 'receipt.json');
    const receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf-8'));
    fs.writeFileSync(receiptFile, JSON.stringify({ ...receipt, moment: 'phase' }));
    const out = record(() => ({ number: 90, body: STAMP, headSha: HEAD }));
    expect(!out.ok && out.message).toMatch(/recorded as not measured.*MOMENT_MISMATCH/);
    expect(logged()).toEqual([
      expect.objectContaining({ kind: 'not-measured', moment: 'standalone', ref: 'pr:90' }),
    ]);
  });
  it('a session receipt that fails its gate records nothing, and says so', () => {
    review('phase', [blocking]);
    fs.rmSync(path.join(dir, 'bug.json'));
    const out = record(() => undefined);
    expect(!out.ok && out.message).toMatch(/did not pass the gate; nothing was recorded: /);
    expect(fs.existsSync(logFile())).toBe(false);
  });
  it("never says 'recorded as not measured' when the append failed (the reviewers' reproduction)", () => {
    review('standalone', [blocking]);
    fs.rmSync(path.join(dir, 'bug.json'));
    fs.mkdirSync(logFile(), { recursive: true });
    const out = record(() => undefined);
    expect(out.ok).toBe(false);
    expect(!out.ok && out.message).not.toMatch(/recorded as not measured/);
    expect(!out.ok && out.message).toMatch(/nothing was recorded \(the append failed: /);
  });
  it('a review label that is not a path-safe segment is not written, and the outcome says so', () => {
    review('standalone', [blocking]);
    const out = runReviewAttributionRecord({
      receiptPath: dir,
      cwd: tmp,
      git,
      readPr: () => undefined,
      review: 'not a label\u001b[2K',
    });
    // Round 4, fix 4: an invalid label is an error (exit 1), not a warning.
    expect(out.ok).toBe(false);
    expect(!out.ok && out.message).toMatch(/--review .* is not the receipt directory's label/);
    expect(fs.existsSync(logFile())).toBe(false);
  });
  it('a light standalone review of a stamped PR is listed, and is not the per-PR measure', () => {
    review('standalone', [], 'light');
    expect(record(() => ({ number: 42, body: STAMP, headSha: HEAD }))).toMatchObject({
      ok: true,
      stamp: 'stamped',
    });
    const report = runReviewAttributionReport({ cwd: tmp, git: repoGit });
    expect(report.summary.standaloneStamped).toEqual([]);
    expect(report.lines).toContain('    pr:42: light review; not a full measurement');
    expect(report.lines.join('\n')).not.toMatch(/pr:42: 0 blocking/);
  });
  it('fails for a missing or invalid receipt', () => {
    dir = path.join(tmp, 'nowhere');
    expect(record(() => undefined)).toMatchObject({ ok: false });
  });
  it('fix 17: a standalone receipt that fails the gate appends no finding, and is not silently absent', () => {
    review('standalone', [blocking]);
    fs.rmSync(path.join(dir, 'bug.json'));
    const out = record(() => ({ number: 90, body: STAMP, headSha: HEAD }));
    expect(out.ok).toBe(false);
    expect(!out.ok && out.message).toMatch(/did not pass the gate/);
    expect(!out.ok && out.message).toMatch(/recorded as not measured/);
    expect(!out.ok && out.message).toContain('FINDINGS_FILE_MISSING');
    expect(!out.ok && out.failures?.map((f) => f.code)).toEqual(['FINDINGS_FILE_MISSING']);
    expect(logged()).toEqual([
      expect.objectContaining({
        kind: 'not-measured',
        ref: 'pr:90',
        head: HEAD,
        stamp: 'stamped',
        codes: ['FINDINGS_FILE_MISSING'],
      }),
    ]);
    const lines = runReviewAttributionReport({ cwd: tmp, git: repoGit }).lines.join('\n');
    expect(lines).toMatch(/Review attribution: 0 reviews, 0 blocking findings/);
    expect(lines).toMatch(/standalone reviews not measured: 1/);
  });
  it('fix 17: a pipeline review that fails its gate records nothing at all', () => {
    review('phase', [blocking]);
    fs.rmSync(path.join(dir, 'bug.json'));
    const out = record(() => undefined);
    expect(!out.ok && out.message).toMatch(/nothing was recorded/);
    expect(fs.existsSync(logFile())).toBe(false);
  });
  it('B2: refuses a receipt whose head is no longer HEAD', () => {
    review('standalone', []);
    gitHead = 'c'.repeat(40);
    const out = record(() => undefined);
    expect(!out.ok && out.failures?.map((f) => f.code)).toEqual(['HEAD_MISMATCH']);
    expect(logged().map((r) => r.kind)).toEqual(['not-measured']);
  });
  it('B2: a refused record leaves no zero behind, so the later record and the report agree', () => {
    const second = { ...blocking, id: 'b2', lineRange: [9, 9] };
    review('standalone', [blocking, second]);
    const saved = fs.readFileSync(path.join(dir, 'bug.json'), 'utf-8');
    fs.rmSync(path.join(dir, 'bug.json'));
    const pr: PrReader = () => ({ number: 90, body: STAMP, headSha: HEAD });
    expect(record(pr).ok).toBe(false);
    fs.writeFileSync(path.join(dir, 'bug.json'), saved);
    expect(record(pr)).toMatchObject({ ok: true, blocking: 2, mergedRuns: 0, appended: 3 });
    const lines = runReviewAttributionReport({ cwd: tmp, git: repoGit }).lines;
    expect(lines[0]).toBe('Review attribution: 1 review, 2 blocking findings');
    expect(lines).toContain('  standalone reviews of stamped PRs: 1 PR, 2 blocking findings');
    expect(lines).toContain('    pr:90: 2 blocking across 1 review');
    // Round 4, fix 5: the refused run is reported for what it is, and is not a review.
    expect(lines.join('\n')).not.toMatch(/standalone reviews not measured/);
    expect(lines).toContain(
      '  earlier runs not measured: 1 (a later run of the same review at the same head was measured, and counts)'
    );
  });
  it('fix 5: two blocking findings at one file and start line are both recorded', () => {
    review('standalone', [blocking, { ...blocking, id: 'b2', findingClass: 'weak-test' }]);
    expect(record(() => undefined)).toMatchObject({ ok: true, blocking: 2, appended: 3 });
    expect(logged().map((r) => r.findingId)).toEqual([undefined, 'b1', 'b2']);
  });
  it('N3: the command exits 1 when there is no receipt at the path', async () => {
    const program = new Command().option('--json');
    program.addCommand(
      createReviewAttributionCommand({ cwd: () => tmp, git, readPr: () => undefined })
    );
    const printed: string[] = [];
    for (const m of ['log', 'warn', 'error', 'info'] as const) {
      vi.spyOn(console, m).mockImplementation((...a) => void printed.push(a.join(' ')));
    }
    await program.parseAsync([
      'node',
      'harness',
      'review-attribution',
      'record',
      '--receipt',
      path.join(tmp, 'nowhere'),
    ]);
    expect(process.exitCode).toBe(1);
    expect(printed.join('\n')).toContain('RECEIPT_MISSING');
    expect(fs.existsSync(logFile())).toBe(false);
  });
  it('B2: the command exits 1 on a gate-failed receipt and names the failure', async () => {
    review('standalone', [blocking]);
    fs.rmSync(path.join(dir, 'bug.json'));
    const program = new Command().option('--json');
    program.addCommand(
      createReviewAttributionCommand({ cwd: () => tmp, git, readPr: () => undefined })
    );
    const out: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...a) => void out.push(a.join(' ')));
    await program.parseAsync([
      'node',
      'harness',
      '--json',
      'review-attribution',
      'record',
      '--receipt',
      dir,
    ]);
    expect(process.exitCode).toBe(1);
    const doc = JSON.parse(out.join('\n'));
    expect(doc.ok).toBe(false);
    expect(doc.failures[0].code).toBe('FINDINGS_FILE_MISSING');
    expect(logged().map((r) => r.kind)).toEqual(['not-measured']);
  });
});

describe('fix 15: the log is anchored to the clone, not the working directory (real git)', () => {
  const g = (cwd: string, ...args: string[]) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@example.com',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { ...SPAWN_BOUND, cwd, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }
    ).trim();
  /** A repository at `tmp/repo` with one reviewed commit, and a passing light phase receipt in `root`. */
  function repo(): { root: string; head: string } {
    const root = path.join(fs.realpathSync(tmp), 'repo');
    fs.mkdirSync(path.join(root, 'sub'), { recursive: true });
    g(root, 'init', '-q', '-b', 'main');
    fs.writeFileSync(path.join(root, '.gitignore'), '.harness/\n');
    g(root, 'add', '.gitignore');
    g(root, 'commit', '-q', '--no-verify', '-m', 'seed');
    fs.writeFileSync(path.join(root, 'sub', 'a.ts'), 'export {};\n');
    g(root, 'add', 'sub/a.ts');
    g(root, 'commit', '-q', '--no-verify', '-m', 'work');
    return { root, head: g(root, 'rev-parse', 'HEAD') };
  }
  function receiptIn(checkout: string, head: string): string {
    const dir = path.join(checkout, '.harness', 'sessions', 's1', 'reviews', 'phase-0');
    const id = 'compliance-bug';
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, `${id}.json`),
      JSON.stringify({
        schemaVersion: 1,
        reviewerId: id,
        base: g(checkout, 'rev-parse', `${head}~1`),
        head,
        examinedFiles: ['sub/a.ts'],
        findings: [],
      })
    );
    fs.writeFileSync(
      path.join(dir, 'receipt.json'),
      JSON.stringify({
        schemaVersion: 1,
        moment: 'phase',
        tier: 'light',
        backend: 'agent',
        diff: { base: g(checkout, 'rev-parse', `${head}~1`), head },
        coldContext: true,
        priorFindingsSupplied: false,
        reviewers: [{ id, required: true, ran: true, findingsPath: `${id}.json` }],
        blocking: 0,
        advisory: 0,
      })
    );
    // The first phase's base is the session's starting commit.
    fs.writeFileSync(
      path.join(dir, '..', '..', 'autopilot-state.json'),
      JSON.stringify({
        startingCommit: g(checkout, 'rev-parse', `${head}~1`),
        phases: [{ name: 'P' }],
      })
    );
    return dir;
  }
  const mainLog = (root: string) =>
    path.join(root, '.harness', 'metrics', 'review-attribution.jsonl');

  /**
   * Round 3, fix 15. Input partition for the repository layout the log is resolved in: a plain
   * clone (root, subdirectory, linked worktree: covered below), a repository made with
   * --separate-git-dir, and a bare repository with two worktrees. One stable place inside the
   * main worktree, or a clear refusal: never a path outside every worktree.
   */
  it("with --separate-git-dir the log is inside the worktree, not beside the git dir (the reviewers' reproduction)", () => {
    const base = fs.realpathSync(tmp);
    const work = path.join(base, 'sep');
    const gitDir = path.join(base, 'sepgit', '.git');
    fs.mkdirSync(path.join(work, 'sub'), { recursive: true });
    fs.mkdirSync(path.dirname(gitDir), { recursive: true });
    g(work, 'init', '-q', '-b', 'main', `--separate-git-dir=${gitDir}`);
    fs.writeFileSync(path.join(work, 'a.txt'), 'a\n');
    g(work, 'add', 'a.txt');
    g(work, 'commit', '-q', '--no-verify', '-m', 'seed');
    for (const cwd of [work, path.join(work, 'sub')]) {
      const report = runReviewAttributionReport({ cwd });
      expect(report.error).toBeUndefined();
      // Native realpaths: only they expand win32 8.3 short names, which git prints long.
      const logHome = path.dirname(path.dirname(path.dirname(report.file)));
      expect(fs.realpathSync.native(logHome)).toBe(fs.realpathSync.native(work));
    }
  });
  it('worktrees of a bare repository have no main worktree: record and report refuse, and write nothing', () => {
    const base = fs.realpathSync(tmp);
    const { root, head } = repo();
    const bare = path.join(base, 'bare.git');
    g(base, 'clone', '-q', '--bare', root, bare);
    const wt1 = path.join(base, 'wt1');
    const wt2 = path.join(base, 'wt2');
    g(bare, 'worktree', 'add', '-q', '-b', 'one', wt1, head);
    g(bare, 'worktree', 'add', '-q', '-b', 'two', wt2, head);
    for (const wt of [wt1, wt2]) {
      const report = runReviewAttributionReport({ cwd: wt });
      expect(report.error).toMatch(/no main worktree/);
      const out = runReviewAttributionRecord({ receiptPath: receiptIn(wt, head), cwd: wt });
      expect(out).toMatchObject({ ok: false });
      expect(!out.ok && out.message).toMatch(/no main worktree/);
      expect(fs.existsSync(path.join(wt, '.harness', 'metrics'))).toBe(false);
    }
    expect(fs.existsSync(path.join(bare, '.harness'))).toBe(false);
    expect(fs.existsSync(path.join(base, '.harness'))).toBe(false);
  });
  it('record from a subdirectory and report from the root see the same file', () => {
    const { root, head } = repo();
    const dir = receiptIn(root, head);
    const sub = path.join(root, 'sub');
    const out = runReviewAttributionRecord({ receiptPath: dir, cwd: sub });
    expect(out).toMatchObject({ ok: true, appended: 1 });
    expect(fs.existsSync(mainLog(root))).toBe(true);
    expect(fs.existsSync(path.join(sub, '.harness'))).toBe(false);
    const fromRoot = runReviewAttributionReport({ cwd: root });
    const fromSub = runReviewAttributionReport({ cwd: sub });
    expect(fromRoot.lines[0]).toBe('Review attribution: 1 review, 0 blocking findings');
    expect(fromSub.lines).toEqual(fromRoot.lines);
    // Compared as real paths: git and node may spell one directory differently (win32 short names).
    expect(fs.realpathSync.native(fromSub.file)).toBe(fs.realpathSync.native(mainLog(root)));
  });
  it('record from a linked worktree writes the main worktree log', () => {
    const { root, head } = repo();
    const linked = path.join(path.dirname(root), 'linked');
    g(root, 'worktree', 'add', '-q', linked, '-b', 'other');
    const dir = receiptIn(linked, head);
    const out = runReviewAttributionRecord({ receiptPath: dir, cwd: linked });
    expect(out).toMatchObject({ ok: true, appended: 1 });
    expect(fs.existsSync(path.join(linked, '.harness', 'metrics'))).toBe(false);
    expect(runReviewAttributionReport({ cwd: root }).summary.reviews).toBe(1);
    expect(runReviewAttributionReport({ cwd: linked }).summary.reviews).toBe(1);
  });
  it('outside a git repository, record and report fail with a clear message', async () => {
    const out = runReviewAttributionRecord({ receiptPath: 'x', cwd: tmp });
    expect(out).toMatchObject({ ok: false });
    expect(!out.ok && out.message).toMatch(/not inside a git repository/);
    const report = runReviewAttributionReport({ cwd: tmp });
    expect(report.error).toMatch(/not inside a git repository/);
    const program = new Command().option('--json');
    program.addCommand(createReviewAttributionCommand({ cwd: () => tmp }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await program.parseAsync(['node', 'harness', 'review-attribution', 'report']);
    expect(process.exitCode).toBe(1);
  });
  it.skipIf(process.platform === 'win32')(
    'fix 18: a log that cannot be read is an error and exit 1, not "no log file"',
    async () => {
      const { root } = repo();
      fs.mkdirSync(mainLog(root), { recursive: true });
      const report = runReviewAttributionReport({ cwd: root });
      expect(report.error).toMatch(/not a regular file/);
      expect(report.lines[0]).toMatch(/could not be read \(.*not a regular file\)/);
      expect(report.lines.join('\n')).not.toMatch(/no log file/);
    }
  );
});
