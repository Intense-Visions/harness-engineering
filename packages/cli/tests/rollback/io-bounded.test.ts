import { describe, it, expect, vi, beforeEach } from 'vitest';

const execFileSync = vi.fn();
vi.mock('node:child_process', async (importOriginal) => ({
  // Core, loaded for the real classifier, imports other names from this module.
  ...(await importOriginal<typeof import('node:child_process')>()),
  // spawn-bound: forwards to the vi.fn above; no process is spawned.
  execFileSync: (...a: unknown[]) => execFileSync(...a),
}));

import { classifyRevert } from '@harness-engineering/core';
import { createNodeRollbackIO } from '../../src/rollback/io';

/** One merged pull request as the fake platform holds it. */
interface FakePr {
  number: number;
  mergedAt: string;
  updatedAt?: string;
  files: string[];
  /** The platform's own count, when it differs from the files it will list. */
  changedFiles?: number;
}

const TARGET = 1;
const MERGED = '2026-05-01T00:00:00Z';
const HOST = 'github.example.com';

/** A time `n` minutes after the target merged (before it when negative). */
const at = (n: number): string =>
  new Date(Date.parse(MERGED) + n * 60_000).toISOString().replace('.000Z', 'Z');

const paths = (n: number, prefix = 'src/f'): string[] =>
  Array.from({ length: n }, (_, i) => `${prefix}${i}.ts`);

/** `n` unrelated pull requests merged after the target, the newest number merged last. */
const unrelated = (n: number): FakePr[] =>
  Array.from({ length: n }, (_, i) => ({
    number: 1000 + i,
    mergedAt: at(i + 1),
    files: [`docs/${i}.md`],
  }));

/** Every argv `gh` was called with. */
const calls = (): string[][] => execFileSync.mock.calls.map((c) => c[1] as string[]);
const isWalk = (args: string[]): boolean => args[0] === 'api' && args[1] === 'graphql';

const countOf = (pr: FakePr): number => pr.changedFiles ?? pr.files.length;
const updatedOf = (pr: FakePr): string => pr.updatedAt ?? pr.mergedAt;
const inline = (pr: FakePr) => pr.files.slice(0, 100).map((path) => ({ path }));

/** `gh pr view`: the files it returns stop at 100. */
function viewReply(pr: FakePr): string {
  return JSON.stringify({
    mergeCommit: { oid: 'sha1' },
    title: 'Target',
    mergedAt: pr.mergedAt,
    url: `https://${HOST}/acme/widgets/pull/${pr.number}`,
    changedFiles: countOf(pr),
    files: inline(pr),
  });
}

/** One walk page: 100 pull requests, last updated first, 100 inline files each. */
function walkReply(prs: FakePr[], args: string[]): string {
  const cursor = args.find((a) => a.startsWith('cursor='))?.slice('cursor='.length);
  const from = Number(cursor ?? 0);
  const sorted = [...prs].sort((a, b) => updatedOf(b).localeCompare(updatedOf(a)));
  const nodes = sorted.slice(from, from + 100).map((pr) => ({
    number: pr.number,
    mergedAt: pr.mergedAt,
    updatedAt: updatedOf(pr),
    changedFiles: countOf(pr),
    files: { nodes: inline(pr) },
  }));
  const pageInfo = { hasNextPage: from + 100 < sorted.length, endCursor: String(from + 100) };
  return JSON.stringify({ data: { repository: { pullRequests: { pageInfo, nodes } } } });
}

/** The PR number of a REST file listing, or throws on a call this fake does not know. */
function listedPr(args: string[]): number {
  const path = args.find((a) => a.startsWith('repos/')) ?? '';
  const pr = /^repos\/acme\/widgets\/pulls\/(\d+)\/files/.exec(path)?.[1];
  if (pr === undefined) throw new Error(`unexpected gh ${args.join(' ')}`);
  return Number(pr);
}

/**
 * A fake `gh` over `prs`, with the platform's limits. `onPage` runs before walk page `n` (from 1)
 * is served, to change `prs` mid-walk.
 */
function platform(prs: FakePr[], onPage?: (n: number) => void): void {
  let walked = 0;
  const find = (n: number): FakePr => prs.find((pr) => pr.number === n)!;
  execFileSync.mockImplementation((_bin: string, args: string[]) => {
    if (args[1] === 'view') return viewReply(find(Number(args[2])));
    if (isWalk(args)) {
      onPage?.(++walked);
      return walkReply(prs, args);
    }
    return find(listedPr(args))
      .files.map((f) => `${JSON.stringify(f)}\n`)
      .join('');
  });
}

const target = (files = ['src/a.ts'], changedFiles?: number): FakePr => ({
  number: TARGET,
  mergedAt: MERGED,
  files,
  ...(changedFiles !== undefined ? { changedFiles } : {}),
});

/** The decision `harness rollback evaluate` would reach, on a revert that applies cleanly. */
async function decide() {
  const io = createNodeRollbackIO();
  const resolved = await io.resolveTarget(TARGET);
  return classifyRevert(
    {
      targetPr: TARGET,
      trigger: 'signal',
      mergeSha: resolved.mergeSha,
      changedFiles: resolved.changedFiles,
      laterMerges: await io.listLaterMerges(TARGET),
    },
    { revertDryRun: async () => ({ clean: true, conflictPaths: [] }) }
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('listLaterMerges', () => {
  it('finds a dependent merge past the first page, and the decision blocks on it', async () => {
    // Merged first after the target, so last in update order: page 3 of 250.
    platform([target(), { number: 50, mergedAt: at(0.5), files: ['src/a.ts'] }, ...unrelated(250)]);
    const later = await createNodeRollbackIO().listLaterMerges(TARGET);
    expect(later.complete).toBe(true);
    expect(later.items).toHaveLength(251);
    expect(later.items).toContainEqual({ pr: 50, changedFiles: ['src/a.ts'] });

    const d = await decide();
    expect(d).toMatchObject({ action: 'blocked', dependentMerges: [50] });
  });

  it('goes by merge time, whatever the pull request number', async () => {
    platform([
      target(),
      // Opened before the target and merged after it.
      { number: 0, mergedAt: at(5), files: ['old-but-later.ts'] },
      // Merged before the target, and commented on since: not later, and not the end of the walk.
      { number: 2, mergedAt: at(-60), updatedAt: at(500), files: ['src/a.ts'] },
      ...unrelated(120),
    ]);
    const later = await createNodeRollbackIO().listLaterMerges(TARGET);
    const numbers = later.items.map((m) => m.pr);
    expect(numbers).toContain(0);
    expect(numbers).not.toContain(2);
    expect(numbers).not.toContain(TARGET);
    expect(numbers).toHaveLength(121);
  });

  it('stops at the first pull request last updated before the target merged', async () => {
    const older = Array.from({ length: 500 }, (_, i) => ({
      number: 5000 + i,
      mergedAt: at(-i - 1),
      files: ['src/a.ts'],
    }));
    platform([target(), ...unrelated(3), ...older]);
    const later = await createNodeRollbackIO().listLaterMerges(TARGET);
    expect(later.complete).toBe(true);
    expect(later.items).toHaveLength(3);
    expect(calls().filter(isWalk)).toHaveLength(1);
  });

  it('refuses at the page cap, and the reason names it', async () => {
    platform([target(), ...unrelated(2100)]);
    const d = await decide();
    expect(d).toMatchObject({ action: 'blocked', revertReady: false, dependentMerges: [] });
    expect(d.reasons.join(' ')).toContain('cap of 2000 merged pull requests');
  });

  it('reads the first page again when a pull request moved to the front mid-walk', async () => {
    const prs = [
      target(),
      { number: 50, mergedAt: at(0.5), files: ['src/a.ts'] } as FakePr,
      ...unrelated(150),
    ];
    platform(prs, (n) => {
      // Updated after page 1 was read and before page 2: on neither of them.
      if (n === 2) prs[1]!.updatedAt = at(9999);
    });
    const later = await createNodeRollbackIO().listLaterMerges(TARGET);
    expect(later.items.map((m) => m.pr)).toContain(50);
    expect(new Set(later.items.map((m) => m.pr)).size).toBe(later.items.length);
  });

  it('reads on past the first page when many pull requests moved to the front mid-walk', async () => {
    const prs: FakePr[] = [
      target(),
      { number: 50, mergedAt: at(0.5), files: ['src/a.ts'] },
      ...unrelated(250),
    ];
    platform(prs, (n) => {
      // Moves ahead of page 2; before the front is read again, 150 others push it off page 1.
      if (n === 2) prs[1]!.updatedAt = at(9000);
      if (n === 4) for (const pr of prs.slice(2, 152)) pr.updatedAt = at(9999);
    });
    expect((await decide()).dependentMerges).toEqual([50]);
  });

  it('counts a pull request merged in the same second as the target', async () => {
    platform([target(), { number: 50, mergedAt: MERGED, files: ['src/a.ts'] }]);
    expect((await decide()).dependentMerges).toEqual([50]);
  });

  it('pages the files of a later merge with more than 100', async () => {
    platform([
      target(['src/f222.ts']),
      { number: 50, mergedAt: at(1), files: paths(223) },
      ...unrelated(1),
    ]);
    expect((await decide()).dependentMerges).toEqual([50]);
    const rest = calls().filter((a) => a.includes('--paginate'));
    // Only the one that needed it, and on the host the PR lives on.
    expect(rest).toHaveLength(1);
    expect(rest[0]).toEqual(expect.arrayContaining(['--hostname', HOST]));
  });

  it('blocks, naming the pull request, when its file list stays short', async () => {
    platform([target(), { number: 50, mergedAt: at(1), files: paths(3000), changedFiles: 3100 }]);
    const d = await decide();
    expect(d.action).toBe('blocked');
    expect(d.reasons.join(' ')).toMatch(/PR #50 changed 3100 files and only 3000/);
  });

  it('reads nothing for a target that is not merged', async () => {
    platform([{ ...target(), mergedAt: null as unknown as string }]);
    const later = await createNodeRollbackIO().listLaterMerges(TARGET);
    expect(later).toEqual({ complete: true, items: [] });
    expect(calls().filter(isWalk)).toHaveLength(0);
  });

  it('throws when gh fails: a failure is not an empty list', async () => {
    platform([target()], () => {
      throw new Error('HTTP 502');
    });
    await expect(createNodeRollbackIO().listLaterMerges(TARGET)).rejects.toThrow('HTTP 502');
  });
});

describe('resolveTarget', () => {
  it('pages the files of a target with more than 100', async () => {
    platform([target(paths(223)), { number: 50, mergedAt: at(1), files: ['src/f222.ts'] }]);
    const { changedFiles } = await createNodeRollbackIO().resolveTarget(TARGET);
    expect(changedFiles).toEqual({ complete: true, items: paths(223) });
    expect((await decide()).dependentMerges).toEqual([50]);
  });

  it('is incomplete when the list stays shorter than the count', async () => {
    platform([target(paths(3000), 3001)]);
    const d = await decide();
    expect(d.action).toBe('blocked');
    expect(d.reasons.join(' ')).toContain('PR #1 changed 3001 files');
  });
});
