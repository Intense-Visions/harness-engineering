import { describe, it, expect, vi, beforeEach } from 'vitest';

const execFileSync = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:child_process')>()),
  // spawn-bound: forwards to the vi.fn above; no process is spawned.
  execFileSync,
}));

import { createGhSeam } from '../../src/commands/rollback';

/** `n` open revert PRs of other targets, none of them for PR 42. */
const others = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    number: 5000 + i,
    url: `https://gh/pr/${5000 + i}`,
    title: 'revert: something else',
    body: `Target PR: #${420 + i}`,
  }));

const revertOf42 = {
  number: 99,
  url: 'https://gh/pr/99',
  title: 'revert: Add A',
  body: '**Target PR:** #42 — Add A',
};

beforeEach(() => {
  execFileSync.mockReset();
});

describe('the open-revert lookup', () => {
  it('asks gh for an explicit limit, not its default of 30', async () => {
    execFileSync.mockReturnValue('[]');
    await expect(createGhSeam().findOpenRevertPrs(42, 'label')).resolves.toEqual({
      complete: true,
      items: [],
    });
    const args = execFileSync.mock.calls[0]![1] as string[];
    expect(args[args.indexOf('--limit') + 1]).toBe('1000');
  });

  it('finds a match past the thirtieth row', async () => {
    execFileSync.mockReturnValue(JSON.stringify([...others(40), revertOf42]));
    await expect(createGhSeam().findOpenRevertPrs(42, 'label')).resolves.toEqual({
      complete: true,
      items: [{ number: 99, url: 'https://gh/pr/99' }],
    });
  });

  it('is incomplete when the limit fills', async () => {
    execFileSync.mockReturnValue(JSON.stringify(others(1000)));
    await expect(createGhSeam().findOpenRevertPrs(42, 'label')).resolves.toMatchObject({
      complete: false,
      items: [],
      reason: expect.stringContaining('limit of 1000'),
    });
  });

  it('throws when gh fails: a failed lookup is not "no existing PR"', async () => {
    execFileSync.mockImplementation(() => {
      throw new Error('HTTP 502');
    });
    await expect(createGhSeam().findOpenRevertPrs(42, 'label')).rejects.toThrow('HTTP 502');
  });
});
