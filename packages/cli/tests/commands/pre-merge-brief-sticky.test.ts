import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * The sticky brief against replies shaped like the ones `gh` really returns (#2693 review).
 * `gh pr view --json comments` gives GraphQL node ids (strings such as `IC_kw…`), which the
 * REST PATCH cannot use; `gh api repos/{owner}/{repo}/issues/<n>/comments` gives the numeric
 * ids it can. A poster that read the first found no comment it could update and posted a new
 * brief on every run.
 */

const MARKED = '<!-- harness:pre-merge-brief -->\nold brief';
const NODE_ID = 'IC_kwDORosU288AAAABPF3U7w';
const REST_ID = 5307749615;

/** `gh pr view --json …` as gh 2.x prints it: comment ids are GraphQL node ids. */
const viewReply = (fields: string) => {
  const all: Record<string, unknown> = {
    number: 31,
    body: 'the PR body',
    comments: [
      {
        id: NODE_ID,
        author: { login: 'github-actions' },
        body: MARKED,
        url: `https://github.com/o/r/pull/31#issuecomment-${REST_ID}`,
      },
    ],
  };
  return JSON.stringify(Object.fromEntries(fields.split(',').map((f) => [f, all[f]])));
};

/** `gh api --paginate --slurp repos/{owner}/{repo}/issues/31/comments`: pages of REST comments. */
const restReply = JSON.stringify([
  [
    { id: 11, node_id: 'IC_other', body: 'a human comment' },
    { id: REST_ID, node_id: NODE_ID, body: MARKED },
  ],
]);

const gh = vi.fn((_cmd: string, args: string[] = []): string => {
  if (args[0] === 'pr' && args[1] === 'view') return viewReply(args[args.indexOf('--json') + 1]!);
  if (args[0] === 'api' && !args.includes('PATCH')) return restReply;
  return '';
});
vi.mock('node:child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:child_process')>()),
  execFileSync: (...a: unknown[]) => gh(...(a as [string, string[]])),
}));

import { BRIEF_MARKER, defaultPostBrief } from '../../src/commands/pre-merge-brief';

beforeEach(() => gh.mockClear());
const calls = () => gh.mock.calls.map((c) => c[1]);

describe('defaultPostBrief against real-shaped gh replies', () => {
  it('the fixture comment carries the brief marker', () => {
    expect(MARKED.startsWith(BRIEF_MARKER)).toBe(true);
  });
  it.each([
    ['the PR is named', 31 as number | undefined],
    ['the PR is the branch one', undefined],
  ])('PATCHes the marked comment by its numeric id when %s, and posts nothing', (_n, pr) => {
    defaultPostBrief('new brief', pr);
    expect(calls().some((a) => a[0] === 'pr' && a[1] === 'comment')).toBe(false);
    const patch = calls().find((a) => a.includes('PATCH'));
    expect(patch).toContain(`/repos/{owner}/{repo}/issues/comments/${REST_ID}`);
  });
});
