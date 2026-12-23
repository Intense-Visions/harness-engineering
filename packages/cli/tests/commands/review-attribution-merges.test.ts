import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { runReviewAttributionRecord } from '../../src/review-receipts/attribution';
import { FULL_IDS, stampAt } from './round4-attribution-helpers';
import { SPAWN_BOUND } from '../e2e/support/spawn-bound';

/**
 * Part E, unit 5, `adversarial-done-commits-starve-measure`, with real git. The PR body's stamp
 * names the commit its final review passed at. Commits after it that only merge the base branch
 * in (GitHub's "Update branch") bring no change of the PR's own, so a full standalone review of
 * the new PR head still measures a stamped PR. Partition of the commits between the final row's
 * head and the PR head: {none, one merge of the base, two merges of the base, a commit of the
 * PR's own, a merge of a branch that is not the base, a merge of the base not yet in the clone's
 * remote-tracking ref, a merge of the base that resolved a conflict by hand, a merge of the base
 * that also carries a change of the PR's own}. Only a merge whose tree is the automatic,
 * conflict-free merge of its parents (`git merge-tree --write-tree`) keeps `stamped`.
 */
let tmp: string;
let root: string;
beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cli-attr-merges-')));
  root = path.join(tmp, 'repo');
  fs.mkdirSync(root);
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const g = (...args: string[]) =>
  execFileSync(
    'git',
    ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args],
    { ...SPAWN_BOUND, cwd: root, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] }
  ).trim();
const commit = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
  g('add', file);
  g('commit', '-q', '--no-verify', '-m', file);
  return g('rev-parse', 'HEAD');
};
const mergeIn = (ref: string) => {
  g('merge', '-q', '--no-ff', '--no-edit', ref);
  return g('rev-parse', 'HEAD');
};

/** main with one commit, and `feat` with the PR's own change, reviewed at `final`. */
function setup(): { final: string } {
  g('init', '-q', '-b', 'main');
  commit('.gitignore', '.harness/\n');
  g('update-ref', 'refs/remotes/origin/main', 'main');
  g('checkout', '-q', '-b', 'feat');
  return { final: commit('src/a.ts', 'export const a = 1;\n') };
}
/** Advance main by one commit and move the remote-tracking ref with it (`track`). */
function advanceMain(file: string, track = true): void {
  g('checkout', '-q', 'main');
  commit(file, `${file}\n`);
  if (track) g('update-ref', 'refs/remotes/origin/main', 'main');
  g('checkout', '-q', 'feat');
}

/** A full standalone review of HEAD with no findings, over the PR's own change. */
function reviewHead(): string {
  const head = g('rev-parse', 'HEAD');
  const base = g('merge-base', 'main', head);
  const dir = path.join(root, '.harness', 'reviews', `feat-${head}`);
  fs.mkdirSync(dir, { recursive: true });
  for (const id of FULL_IDS) {
    const findings = { schemaVersion: 1, reviewerId: id, base, head, examinedFiles: ['src/a.ts'] };
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ ...findings, findings: [] }));
  }
  const receipt = {
    schemaVersion: 1,
    moment: 'standalone',
    tier: 'full',
    backend: 'agent',
    diff: { base, head },
    coldContext: true,
    priorFindingsSupplied: false,
    reviewers: FULL_IDS.map((id) => ({
      id,
      required: true,
      ran: true,
      findingsPath: `${id}.json`,
    })),
    blocking: 0,
    advisory: 0,
  };
  fs.writeFileSync(path.join(dir, 'receipt.json'), JSON.stringify(receipt));
  return dir;
}

const record = (final: string) => {
  const head = g('rev-parse', 'HEAD');
  return runReviewAttributionRecord({
    receiptPath: reviewHead(),
    cwd: root,
    readPr: () => ({ number: 7, body: stampAt(final), headSha: head }),
  });
};

/** The whole outcome in the failure message: a refusal's `message` says why it refused. */
const expectOutcome = (out: ReturnType<typeof record>) => expect(out, JSON.stringify(out));

describe('commits after the final review that only merge the base branch in', () => {
  it('none: stamped', () => {
    const { final } = setup();
    expectOutcome(record(final)).toMatchObject({ ok: true, stamp: 'stamped', ref: 'pr:7' });
  });
  it('one merge of the base (GitHub "Update branch"): stamped', () => {
    const { final } = setup();
    advanceMain('b.txt');
    mergeIn('main');
    expectOutcome(record(final)).toMatchObject({ ok: true, stamp: 'stamped' });
  });
  it('two merges of the base: stamped', () => {
    const { final } = setup();
    advanceMain('b.txt');
    mergeIn('main');
    advanceMain('c.txt');
    mergeIn('main');
    expectOutcome(record(final)).toMatchObject({ ok: true, stamp: 'stamped' });
  });
  it("a commit of the PR's own (a DONE step committed after the stamp): stamp-stale", () => {
    const { final } = setup();
    commit('docs/learnings.md', 'learned\n');
    expectOutcome(record(final)).toMatchObject({ ok: true, stamp: 'stamp-stale' });
  });
  it('a merge of the base and then a commit of its own: stamp-stale', () => {
    const { final } = setup();
    advanceMain('b.txt');
    mergeIn('main');
    commit('src/b.ts', 'export const b = 1;\n');
    expectOutcome(record(final)).toMatchObject({ ok: true, stamp: 'stamp-stale' });
  });
  it('a merge of a branch that is not the base: stamp-stale', () => {
    const { final } = setup();
    g('checkout', '-q', '-b', 'other', 'main');
    commit('src/other.ts', 'export const o = 1;\n');
    g('checkout', '-q', 'feat');
    mergeIn('other');
    expectOutcome(record(final)).toMatchObject({ ok: true, stamp: 'stamp-stale' });
  });
  it('a merge of the base that resolved a conflict by hand: stamp-stale', () => {
    const { final } = setup();
    advanceMain('src/a.ts');
    try {
      g('merge', '-q', '--no-ff', '--no-edit', 'main');
    } catch {
      // The conflict is the point: resolve it by hand and commit the merge.
    }
    fs.writeFileSync(path.join(root, 'src/a.ts'), 'export const a = 2;\n');
    g('add', 'src/a.ts');
    g('commit', '-q', '--no-verify', '--no-edit');
    expect(g('rev-list', '--parents', '-n', '1', 'HEAD').split(' ')).toHaveLength(3);
    expectOutcome(record(final)).toMatchObject({ ok: true, stamp: 'stamp-stale' });
  });
  it("a clean merge of the base that also carries a change of the PR's own: stamp-stale", () => {
    const { final } = setup();
    advanceMain('b.txt');
    g('merge', '-q', '--no-ff', '--no-commit', 'main');
    fs.writeFileSync(path.join(root, 'src/a.ts'), 'export const a = 3;\n');
    g('add', 'src/a.ts');
    g('commit', '-q', '--no-verify', '--no-edit');
    expectOutcome(record(final)).toMatchObject({ ok: true, stamp: 'stamp-stale' });
  });
  it("a merge of base commits the clone's remote-tracking ref does not hold: stamp-stale", () => {
    const { final } = setup();
    advanceMain('b.txt', false);
    mergeIn('main');
    expectOutcome(record(final)).toMatchObject({ ok: true, stamp: 'stamp-stale' });
  });
});
