import { describe, it, expect, vi, beforeEach } from 'vitest';

const gh = vi.fn();
vi.mock('node:child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:child_process')>()),
  execFileSync: (...args: unknown[]) => gh(...args),
}));

import { commentsOf, defaultPrReader, listPrComments } from '../../src/github/pr';

beforeEach(() => {
  gh.mockReset();
});
const argsOf = (call: unknown[]) => call[1] as string[];

describe('defaultPrReader, against a stub gh', () => {
  it('asks gh for the PR of the checked-out branch when no number is given', () => {
    gh.mockReturnValue('{"number":4,"body":"hello","headRefOid":"abc"}');
    expect(defaultPrReader('/repo')).toEqual({ number: 4, body: 'hello', headSha: 'abc' });
    expect(argsOf(gh.mock.calls[0]!)).toEqual(['pr', 'view', '--json', 'number,body,headRefOid']);
    expect(gh.mock.calls[0]![2]).toMatchObject({ cwd: '/repo' });
  });
  it('names the PR when a number is given, as a detached merge ref needs', () => {
    gh.mockReturnValue('{"number":31,"body":""}');
    expect(defaultPrReader('/repo', 31)).toEqual({ number: 31, body: '' });
    expect(argsOf(gh.mock.calls[0]!)).toEqual([
      'pr',
      'view',
      '31',
      '--json',
      'number,body,headRefOid',
    ]);
  });
  it.each([
    ['not an object', '7'],
    ['null', 'null'],
    ['an array', '[{"number":4,"body":"x"}]'],
    ['no number', '{"body":"x"}'],
    ['a number that is a string', '{"number":"4","body":"x"}'],
    ['a number that is not a positive integer', '{"number":1.5,"body":"x"}'],
    ['a body that is null', '{"number":4,"body":null}'],
    ['a body that is not a string', '{"number":4,"body":7}'],
    ['no body', '{"number":4}'],
    ['not JSON', 'Welcome to GitHub CLI'],
  ])('throws on output that is %s: an unreadable reply is unknown, never "no PR"', (_name, out) => {
    gh.mockReturnValue(out);
    expect(() => defaultPrReader('/repo')).toThrow();
  });
  it('a head that is not a string is left out, not passed on', () => {
    gh.mockReturnValue('{"number":4,"body":"","headRefOid":7}');
    expect(defaultPrReader('/repo')).toEqual({ number: 4, body: '' });
  });
  it('a branch with no PR is "no PR", not a failure', () => {
    gh.mockImplementation(() => {
      throw Object.assign(new Error('exit 1'), {
        stderr: 'no pull requests found for branch "x"',
      });
    });
    expect(defaultPrReader('/repo')).toBeUndefined();
  });
  it.each([
    ['gh is not installed', { code: 'ENOENT' }],
    ['gh is not authenticated', { stderr: 'To get started with GitHub CLI, run: gh auth login' }],
    ['the API fails', { stderr: 'HTTP 502: Bad Gateway' }],
    ['a detached checkout', { stderr: 'could not determine current branch: not on any branch' }],
  ])('throws when %s: that is unknown, not "no PR"', (_name, props) => {
    gh.mockImplementation(() => {
      throw Object.assign(new Error('gh failed'), props);
    });
    expect(() => defaultPrReader('/repo')).toThrow('gh failed');
  });
});

/**
 * #2693 review: the poster reads comments through REST, because `gh pr view --json comments`
 * gives GraphQL node ids (`IC_kw…`) that the REST PATCH cannot take. The reader no longer asks
 * for comments, and a reply that carries them anyway does not pass them on.
 */
describe('listPrComments: numeric REST ids, every page', () => {
  it("asks the REST API for every page of the named PR's comments", () => {
    gh.mockReturnValue('[[]]');
    listPrComments(31, '/repo');
    expect(argsOf(gh.mock.calls[0]!)).toEqual([
      'api',
      '--paginate',
      '--slurp',
      'repos/{owner}/{repo}/issues/31/comments?per_page=100',
    ]);
    expect(gh.mock.calls[0]![2]).toMatchObject({ cwd: '/repo' });
  });
  it('flattens the pages and keeps the comments with a numeric id and a string body', () => {
    gh.mockReturnValue(
      JSON.stringify([
        [
          { id: 1, node_id: 'IC_a', body: 'one' },
          { id: 'IC_x', body: 'two' },
        ],
        [{ id: 3 }, null, { id: 4, body: 'four' }],
      ])
    );
    expect(listPrComments(31)).toEqual([
      { id: 1, body: 'one' },
      { id: 4, body: 'four' },
    ]);
  });
  it.each([
    ['not JSON', 'oops'],
    ['an object', '{"message":"Not Found"}'],
    ['a list that is not of pages', '[{"id":1,"body":"x"}]'],
  ])('throws on a reply that is %s: unknown comments are not "no comments"', (_n, out) => {
    gh.mockReturnValue(out);
    expect(() => listPrComments(31)).toThrow();
  });
  it('a gh pr view reply that carries comments does not pass them on', () => {
    gh.mockReturnValue(
      JSON.stringify({ number: 4, body: 'b', comments: [{ id: 'IC_x', body: 'two' }] })
    );
    expect(defaultPrReader('/repo')).toEqual({ number: 4, body: 'b' });
  });
  it('commentsOf keeps only entries the upsert can use', () => {
    expect(
      commentsOf([{ id: 2, body: 'x', url: 'u' }, { id: 2.5 }, { id: 'IC_y', body: 'y' }, []])
    ).toEqual([{ id: 2, body: 'x' }]);
  });
});
