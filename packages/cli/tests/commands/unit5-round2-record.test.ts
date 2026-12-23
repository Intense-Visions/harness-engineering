import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  runReviewAttributionRecord,
  runReviewAttributionReport,
} from '../../src/review-receipts/attribution';
import { FULL_IDS, HEAD, fakeGit, stampAt, writeReview } from './round4-attribution-helpers';
import { SPAWN_BOUND } from '../e2e/support/spawn-bound';

/**
 * Unit 5 fix round 2, with real git where git decides: the clean-merge check is the same in
 * every clone (adversarial-1: a `merge=ours` driver the clone configures, `merge.renames=false`);
 * a stacked PR's merges from its `diff.target` keep it stamped (adversarial-8); a chain of more
 * than 200 merges is stale (security-4); a committed log is refused (security-1); a branch name
 * cut to 255 code points keeps a hash of the whole name (security-6).
 */
let tmp: string;
let root: string;
beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cli-attr-r2-')));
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
const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};
const commit = (file: string, text: string) => {
  write(file, text);
  g('add', file);
  g('commit', '-q', '--no-verify', '-m', file);
  return g('rev-parse', 'HEAD');
};
const lines = (n: number, last = `${n}`) =>
  Array.from({ length: n }, (_, i) => (i === n - 1 ? last : `${i + 1}`)).join('\n') + '\n';

/** main, then `feat` with the PR's own change at `final`; origin/main tracks main. */
function setup(files: Record<string, string> = {}): { final: string } {
  g('init', '-q', '-b', 'main');
  commit('.gitignore', '.harness/\n');
  for (const [file, text] of Object.entries(files)) commit(file, text);
  g('update-ref', 'refs/remotes/origin/main', 'main');
  g('checkout', '-q', '-b', 'feat');
  return { final: commit('src/a.ts', 'export const a = 1;\n') };
}
function onMain(edit: () => void, ref = 'refs/remotes/origin/main', branch = 'main'): string {
  g('checkout', '-q', branch);
  edit();
  const head = g('rev-parse', 'HEAD');
  g('update-ref', ref, branch);
  g('checkout', '-q', 'feat');
  return head;
}
const mergeIn = (ref: string) => g('merge', '-q', '--no-ff', '--no-edit', ref);

/** A full standalone review of HEAD with no findings; `target` is written as `diff.target`. */
function reviewHead(target?: string): string {
  const head = g('rev-parse', 'HEAD');
  const base = g('merge-base', 'main', head);
  const dir = path.join(root, '.harness', 'reviews', `feat-${head}`);
  fs.mkdirSync(dir, { recursive: true });
  for (const id of FULL_IDS) {
    const file = { schemaVersion: 1, reviewerId: id, base, head, examinedFiles: ['src/a.ts'] };
    fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ ...file, findings: [] }));
  }
  const receipt = {
    schemaVersion: 1,
    moment: 'standalone',
    tier: 'full',
    backend: 'agent',
    diff: { base, head, ...(target !== undefined && { target }) },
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
const record = (final: string, target?: string) => {
  const head = g('rev-parse', 'HEAD');
  return runReviewAttributionRecord({
    receiptPath: reviewHead(target),
    cwd: root,
    readPr: () => ({ number: 7, body: stampAt(final), headSha: head }),
  });
};

describe('the clean-merge check does not depend on the clone (adversarial-1)', () => {
  it('a merge=ours attribute with the clone driver configured: the plain base merge stays stamped', () => {
    setup({ '.gitattributes': 'docs/roadmap.md merge=ours\n', 'docs/roadmap.md': lines(20) });
    // Both sides change the file, so a merge driver would be asked to merge it.
    const final = commit('docs/roadmap.md', lines(20).replace(/^2$/m, 'PR2'));
    onMain(() => commit('docs/roadmap.md', lines(20, 'MAIN20')));
    mergeIn('main');
    expect(record(final)).toMatchObject({ ok: true, stamp: 'stamped' });
    // The clone now runs the driver (`git config merge.ours.driver true`, as harness asks): the
    // merge GitHub made, and this clone's merge-tree with the driver, differ. Still stamped.
    g('config', 'merge.ours.driver', 'true');
    expect(record(final)).toMatchObject({ ok: true, stamp: 'stamped' });
  });
  it('merge.renames=false in the clone gives the same answer as the default', () => {
    const { final } = setup({ 'src/util.ts': lines(20) });
    g('mv', 'src/util.ts', 'src/helpers.ts');
    g('commit', '-q', '--no-verify', '-m', 'rename');
    const renamed = g('rev-parse', 'HEAD');
    onMain(() => commit('src/util.ts', lines(20, 'MAIN20')));
    mergeIn('main');
    expect(record(renamed)).toMatchObject({ ok: true, stamp: 'stamped' });
    g('config', 'merge.renames', 'false');
    g('config', 'diff.renames', 'false');
    expect(record(renamed)).toMatchObject({ ok: true, stamp: 'stamped' });
    expect(final).not.toBe(renamed);
  });
});

describe("a stacked PR's merges of its parent (adversarial-8)", () => {
  /** feat is stacked on `parent`; the parent advances and feat merges it in. */
  function stacked(): { final: string } {
    g('init', '-q', '-b', 'main');
    commit('.gitignore', '.harness/\n');
    g('update-ref', 'refs/remotes/origin/main', 'main');
    g('checkout', '-q', '-b', 'parent');
    commit('src/p.ts', 'export const p = 1;\n');
    g('update-ref', 'refs/remotes/origin/parent', 'parent');
    g('checkout', '-q', '-b', 'feat');
    const final = commit('src/a.ts', 'export const a = 1;\n');
    onMain(
      () => commit('src/p2.ts', 'export const p2 = 1;\n'),
      'refs/remotes/origin/parent',
      'parent'
    );
    mergeIn('parent');
    return { final };
  }
  it('with the receipt naming the parent as diff.target: stamped', () => {
    const { final } = stacked();
    expect(record(final, 'refs/remotes/origin/parent')).toMatchObject({
      ok: true,
      stamp: 'stamped',
    });
  });
  it('without it (only the default branch is a base): stamp-stale', () => {
    const { final } = stacked();
    expect(record(final)).toMatchObject({ ok: true, stamp: 'stamp-stale' });
  });
});

describe('the chain of merges after the final row is bounded (security-4)', () => {
  /** `n` clean merges of main into feat after the final row. */
  function merges(n: number): { final: string } {
    const { final } = setup();
    const merged = onMain(() => commit('b.txt', 'b\n'));
    mergeIn('main');
    const tree = g('rev-parse', 'HEAD^{tree}');
    let head = g('rev-parse', 'HEAD');
    for (let i = 1; i < n; i++) {
      head = g('commit-tree', tree, '-p', head, '-p', merged, '-m', `merge ${i}`);
    }
    g('update-ref', 'refs/heads/feat', head);
    g('reset', '-q', '--hard', 'feat');
    return { final };
  }
  it('200 clean merges: stamped', () => {
    const { final } = merges(200);
    expect(record(final)).toMatchObject({ ok: true, stamp: 'stamped' });
  }, 180_000);
  it('201 clean merges: stamp-stale', () => {
    const { final } = merges(201);
    expect(record(final)).toMatchObject({ ok: true, stamp: 'stamp-stale' });
  }, 180_000);
});

describe('a log git tracks is refused (security-1)', () => {
  /** A repository that commits the log (as a repository a review checks out may), on `feat`. */
  const tracked = () => {
    setup();
    write('.harness/metrics/review-attribution.jsonl', '');
    g('add', '-f', '.harness/metrics/review-attribution.jsonl');
    g('commit', '-q', '--no-verify', '-m', 'committed log');
    return path.join(root, '.harness', 'metrics', 'review-attribution.jsonl');
  };
  it('record: a warning, nothing appended, the committed file unchanged', () => {
    const log = tracked();
    const out = runReviewAttributionRecord({
      receiptPath: reviewHead(),
      cwd: root,
      readPr: () => undefined,
    });
    expect(out).toMatchObject({ ok: true, appended: 0 });
    if (!out.ok) throw new Error('refused');
    expect(out.warning).toMatch(/tracked by git/);
    expect(fs.readFileSync(log, 'utf-8')).toBe('');
  });
  it('report: an error saying why', () => {
    tracked();
    const report = runReviewAttributionReport({ cwd: root });
    expect(report.error).toMatch(/tracked by git/);
    expect(report.lines.join('\n')).toMatch(/could not be read \(the log is tracked by git/);
  });
  it('an untracked log in the same repository is read', () => {
    setup();
    write('.harness/metrics/review-attribution.jsonl', '');
    expect(runReviewAttributionReport({ cwd: root }).error).toBeUndefined();
  });
});

describe('a branch name cut to 255 code points keeps a hash of the whole name (security-6)', () => {
  const branchOn = (name: string) => {
    const base = fakeGit(() => tmp);
    return (args: string[], cwd: string) =>
      args[0] === 'rev-parse' && args.includes('--abbrev-ref') ? name : base(args, cwd);
  };
  const recordAs = (name: string) => {
    writeReview(path.join(tmp, '.harness', 'reviews', `feat-x-${HEAD}`), { moment: 'standalone' });
    const out = runReviewAttributionRecord({
      receiptPath: path.join(tmp, '.harness', 'reviews', `feat-x-${HEAD}`),
      cwd: tmp,
      git: branchOn(name),
      readPr: () => undefined,
    });
    if (!out.ok) throw new Error(out.message);
    return out.ref.replace(/^branch:/, '');
  };
  it('two names that differ only after the cut stay apart, each at most 255 code points', () => {
    const stem = 'b'.repeat(260);
    const one = recordAs(`${stem}-one`);
    const two = recordAs(`${stem}-two`);
    expect(one).not.toBe(two);
    expect(Array.from(one)).toHaveLength(255);
    expect(one).toMatch(/^b{246}-[0-9a-f]{8}$/);
  });
  it('a name of exactly 255 code points is kept as it is', () => {
    const name = 'c'.repeat(255);
    expect(recordAs(name)).toBe(name);
  });
});
