import * as fs from 'node:fs';
import * as path from 'node:path';
import { buildProvenanceRow, renderProvenanceBlock } from '@harness-engineering/core';

/**
 * The review commands' git seam (src/review-receipts/io.ts `CwdGit`), restated so this helper
 * imports nothing relative: a test helper outside `*.test.ts` counts toward the dependency-depth
 * budget, and one with no relative import adds nothing to it.
 */
type CwdGit = (args: string[], cwd: string) => string;

/** Shared fixtures for the round 4 attribution tests: real receipt and findings shapes on disk. */
export const HEAD = 'b'.repeat(40);
export const BASE = 'a'.repeat(40);
export const FULL_IDS = ['bug', 'compliance', 'security', 'architecture'];

export const blockingFinding = (id: string, line = 1, findingClass = 'stale-claim') => ({
  id,
  file: 'a.ts',
  lineRange: [line, line],
  severity: 'critical',
  title: id,
  findingClass,
  escapedFrom: 'plan',
});

/** Write a review directory: receipt.json plus one findings file per reviewer (findings in bug.json). */
export function writeReview(
  dir: string,
  opts: {
    moment: string;
    findings?: unknown[];
    tier?: 'full' | 'light';
    head?: string;
    round?: number;
  }
): void {
  const head = opts.head ?? HEAD;
  const full = (opts.tier ?? 'full') === 'full';
  const ids = full ? FULL_IDS : ['compliance-bug'];
  const findings = opts.findings ?? [];
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  for (const id of ids) {
    const mine = id === ids[0] ? findings : [];
    const file = {
      schemaVersion: 1,
      reviewerId: id,
      base: BASE,
      head,
      examinedFiles: ['a.ts'],
      findings: mine,
    };
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(file));
  }
  const receipt = {
    schemaVersion: 1,
    moment: opts.moment,
    tier: full ? 'full' : 'light',
    backend: 'agent',
    diff: { base: BASE, head },
    coldContext: true,
    priorFindingsSupplied: false,
    reviewers: ids.map((id) => ({ id, required: true, ran: true, findingsPath: `${id}.json` })),
    blocking: findings.length,
    advisory: 0,
    ...(opts.round !== undefined && { round: opts.round }),
  };
  fs.writeFileSync(path.join(dir, 'receipt.json'), JSON.stringify(receipt));
  // A session review's base is the session's starting commit: write a state that names it.
  const session = /[\\/]sessions[\\/][^\\/]+[\\/]reviews[\\/]/.test(dir)
    ? path.dirname(path.dirname(dir))
    : undefined;
  const state = session === undefined ? undefined : path.join(session, 'autopilot-state.json');
  if (state !== undefined && !fs.existsSync(state)) {
    fs.writeFileSync(state, JSON.stringify({ startingCommit: BASE, phases: [{ name: 'P' }] }));
  }
}

/** A git rooted at `root` whose HEAD is `head()` and whose diff is the one file reviewers read. */
export const fakeGit =
  (root: () => string, head: () => string = () => HEAD): CwdGit =>
  (args) => {
    if (args.includes('--show-toplevel')) return root();
    if (args.includes('--absolute-git-dir')) return path.join(root(), '.git');
    if (args.includes('--git-common-dir')) return '.git';
    if (args[0] === 'rev-parse') return args.includes('--abbrev-ref') ? 'feat/x' : head();
    if (args[0] === 'merge-base') return args.includes('--is-ancestor') ? '' : BASE;
    if (args[0] === 'symbolic-ref') return 'origin/main';
    if (args[0] === 'diff') return 'a.ts\0';
    if (args[0] === 'status') return '';
    throw new Error(`unexpected git ${args.join(' ')}`);
  };

/** A stamp with one final-all row: passing (or failing) at `head`. */
export function stampAt(head: string, pass = true, review = 'final-all'): string {
  const receipt = {
    schemaVersion: 1 as const,
    moment: (review === 'final-all' ? 'final' : 'phase') as 'final' | 'phase',
    tier: 'full' as const,
    backend: 'agent' as const,
    diff: { base: BASE, head },
    coldContext: true,
    priorFindingsSupplied: false,
    reviewers: [],
    blocking: 0,
    advisory: 0,
  };
  const failures = pass ? [] : [{ code: 'HEAD_MISMATCH' as const, message: 'm' }];
  return renderProvenanceBlock([
    buildProvenanceRow({
      review,
      result: {
        checked: true,
        pass,
        failures,
        reviewersRun: 4,
        reviewersRequired: 4,
        receipt,
        tally: { blocking: [], advisory: 0 },
        loaded: [],
        notLoaded: [],
        round: 1,
      },
      decisions: [],
      decisionsReadable: true,
    }),
  ]);
}

export const readLog = (root: string) => {
  const file = path.join(root, '.harness', 'metrics', 'review-attribution.jsonl');
  if (!fs.existsSync(file)) return [];
  return fs
    .readFileSync(file, 'utf-8')
    .trimEnd()
    .split('\n')
    .map((l) => JSON.parse(l) as Record<string, unknown>);
};

/** A stamp row for a review that has no directory: the MISSING row. */
export const missingRow = (review: string) => ({
  review,
  unread: { status: 'absent' as const },
  decisions: [],
  decisionsReadable: true,
});
