import { describe, it, expect, vi, beforeEach } from 'vitest';

const gh = vi.fn();
vi.mock('node:child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:child_process')>()),
  execFileSync: (...args: unknown[]) => gh(...args),
}));

import * as path from 'node:path';
import { mainWorktreeOf, sessionDirFrom, type CwdGit } from '../../src/review-receipts/io';

// A block body: a hook that returns a function registers it as a teardown, and mockReset returns the mock.
beforeEach(() => {
  gh.mockReset();
});
const argsOf = (call: unknown[]) => call[1] as string[];

/**
 * Input partition for where the attribution log lives: outside a repository, the main worktree
 * (root, subdirectory), a separate git dir, a submodule, a linked worktree, and a linked worktree
 * whose first listed worktree is bare, not a worktree, of another repository, or absent.
 */
describe('mainWorktreeOf', () => {
  type Answers = {
    top?: string;
    gitDir?: string;
    common?: string;
    list?: string;
    listedTop?: string;
    listedCommon?: string;
  };
  const git =
    (a: Answers): CwdGit =>
    (args, cwd) => {
      const listed = cwd === '/primary';
      const answer = args.includes('--show-toplevel')
        ? listed
          ? a.listedTop
          : a.top
        : args.includes('--absolute-git-dir')
          ? a.gitDir
          : args.includes('--git-common-dir')
            ? listed
              ? a.listedCommon
              : a.common
            : args[0] === 'worktree'
              ? a.list
              : undefined;
      if (answer === undefined) throw new Error(`no answer for git ${args.join(' ')}`);
      return answer;
    };
  const linked = { top: '/wt/x', gitDir: '/primary/.git/worktrees/x', common: '/primary/.git' };
  it.each<[string, Answers, string, string | undefined]>([
    ['outside a repository', {}, '/x', undefined],
    ['the main worktree', { top: '/main', gitDir: '/main/.git', common: '.git' }, '/main', '/main'],
    [
      'a subdirectory of the main worktree',
      { top: '/main', gitDir: '/main/.git', common: '../.git' },
      '/main/sub',
      '/main',
    ],
    [
      'a repository with a separate git dir',
      { top: '/work', gitDir: '/elsewhere/.git', common: '/elsewhere/.git' },
      '/work',
      '/work',
    ],
    [
      'a submodule',
      { top: '/super/m', gitDir: '/super/.git/modules/m', common: '/super/.git/modules/m' },
      '/super/m',
      '/super/m',
    ],
    [
      'a linked worktree',
      {
        ...linked,
        list: 'worktree /primary\nHEAD abc\n\nworktree /wt/x\n',
        listedTop: '/primary',
        listedCommon: '/primary/.git',
      },
      '/wt/x',
      '/primary',
    ],
    [
      'a worktree of a bare repository',
      { ...linked, list: 'worktree /primary\nbare\n\nworktree /wt/x\n' },
      '/wt/x',
      undefined,
    ],
    [
      'a first listed worktree that is not a worktree',
      { ...linked, list: 'worktree /primary\nHEAD abc\n' },
      '/wt/x',
      undefined,
    ],
    [
      'a first listed worktree of another repository',
      {
        ...linked,
        list: 'worktree /primary\nHEAD abc\n',
        listedTop: '/primary',
        listedCommon: '/other/.git',
      },
      '/wt/x',
      undefined,
    ],
    ['a linked worktree git lists nothing for', { ...linked, list: '' }, '/wt/x', undefined],
  ])('%s', (_name, answers, cwd, expected) => {
    expect(mainWorktreeOf(git(answers), cwd)).toEqual(expected);
  });
});

/**
 * Input partition for the session directory. Where: {repository root, subdirectory, linked
 * worktree, outside a repository}. Slug: {plain, one core accepts and the old private pattern
 * refused, one the old pattern accepted and core refuses, empty, a path, dot-only, padded}.
 * The rule is core's resolveSessionDir, so the review commands read every session manage_state can create.
 */
describe('sessionDirFrom', () => {
  const at =
    (top: string | undefined): CwdGit =>
    (args) => {
      if (args.includes('--show-toplevel') && top !== undefined) return top;
      throw new Error('not a git repository');
    };
  const sessions = (root: string, slug: string) => path.join(root, '.harness', 'sessions', slug);
  it.each([
    ['the repository root', '/repo', '/repo', '/repo'],
    ['a subdirectory', '/repo/src/sub', '/repo', '/repo'],
    ['a linked worktree', '/wt/feature/pkg', '/wt/feature', '/wt/feature'],
    ['outside a repository', '/elsewhere', undefined, '/elsewhere'],
  ])('from %s the session is under the top level', (_name, cwd, top, root) => {
    expect(sessionDirFrom(at(top), cwd, 's1')).toEqual({ ok: true, value: sessions(root, 's1') });
  });
  it.each(['s1', 'changes--x--proposal', 'my session', '_lead', 'a+b (2)', '.harness'])(
    'accepts the slug %j, as core does',
    (slug) => {
      expect(sessionDirFrom(at('/repo'), '/repo', slug).ok).toBe(true);
    }
  );
  it.each(['', '   ', 'a..b', '..', '.', 'a/b', 'a\\b', 'C:x', ' padded', 'padded ', 'NUL'])(
    'refuses the slug %j, as core does',
    (slug) => {
      expect(sessionDirFrom(at('/repo'), '/repo', slug).ok).toBe(false);
    }
  );
});
