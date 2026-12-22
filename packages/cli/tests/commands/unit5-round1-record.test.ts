import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Command } from 'commander';
import {
  formatRecordOutcome,
  runReviewAttributionRecord,
} from '../../src/review-receipts/attribution';
import { createReviewAttributionCommand } from '../../src/commands/review-attribution';
import {
  HEAD,
  blockingFinding,
  fakeGit,
  readLog,
  stampAt,
  writeReview,
} from './round4-attribution-helpers';

/**
 * Unit 5 review round 1, `record`: `--pr` for a review of a PR by number (a detached worktree);
 * a detached HEAD without it is `unknown`, never `unstamped`, and its branch is a placeholder
 * naming the head, never `HEAD`; a branch the log's alphabet cannot hold is normalised, not
 * refused; a standalone directory name the skill's rule produces is always a label; human
 * output is printed inert.
 */
let tmp: string;
beforeEach(() => {
  tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cli-u5r1-')));
});
afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exitCode = undefined;
  vi.restoreAllMocks();
});

/** fakeGit, with the branch `rev-parse --abbrev-ref HEAD` prints (undefined: git fails). */
const gitOn = (branch: string | undefined) => {
  const base = fakeGit(() => tmp);
  return (args: string[], cwd: string) => {
    if (args[0] === 'rev-parse' && args.includes('--abbrev-ref')) {
      if (branch === undefined) throw new Error('git failed');
      return branch;
    }
    return base(args, cwd);
  };
};
const standaloneDir = (name: string) => path.join(tmp, '.harness', 'reviews', name);
const stamped = (number: number) => ({ number, body: stampAt(HEAD), headSha: HEAD });

describe('--pr and a detached HEAD', () => {
  /**
   * Partition: {on a branch, detached HEAD, git cannot say} x {no --pr, --pr N}. With --pr the
   * PR is read by number; without it, a detached HEAD (or no branch) is unknown and gh is never
   * asked.
   */
  it.each([
    ['a branch, no --pr', 'feat/x', undefined, 'stamped', 'pr:42', 'feat/x', [undefined]],
    ['a branch, --pr 7', 'feat/x', '7', 'stamped', 'pr:7', 'feat/x', [7]],
    [
      'detached, no --pr',
      'HEAD',
      undefined,
      'unknown',
      `branch:(detached:${HEAD})`,
      `(detached:${HEAD})`,
      [],
    ],
    ['detached, --pr 7', 'HEAD', '7', 'stamped', 'pr:7', `(detached:${HEAD})`, [7]],
    [
      'git cannot say, no --pr',
      undefined,
      undefined,
      'unknown',
      `branch:(detached:${HEAD})`,
      `(detached:${HEAD})`,
      [],
    ],
  ] as const)('%s', (_n, branch, pr, stamp, ref, branchField, asked) => {
    writeReview(standaloneDir(`feat-x-${HEAD}`), { moment: 'standalone' });
    const calls: Array<number | undefined> = [];
    const out = runReviewAttributionRecord({
      receiptPath: standaloneDir(`feat-x-${HEAD}`),
      cwd: tmp,
      git: gitOn(branch),
      readPr: (_cwd, n) => {
        calls.push(n);
        return stamped(n ?? 42);
      },
      ...(pr !== undefined && { pr }),
    });
    expect(out).toMatchObject({ ok: true, stamp, ref });
    expect(calls).toEqual(asked);
    expect(readLog(tmp)[0]).toMatchObject({ branch: branchField, ref });
  });
  it.each([['0'], ['07'], ['-3'], ['1.5'], ['abc'], ['9007199254740993']])(
    '--pr %s: refused before anything is read or appended',
    (pr) => {
      writeReview(standaloneDir(`feat-x-${HEAD}`), { moment: 'standalone' });
      const readPr = vi.fn();
      const out = runReviewAttributionRecord({
        receiptPath: standaloneDir(`feat-x-${HEAD}`),
        cwd: tmp,
        git: gitOn('feat/x'),
        readPr,
        pr,
      });
      expect(out.ok).toBe(false);
      expect(!out.ok && out.message).toMatch(/--pr must be a pull request number/);
      expect(readPr).not.toHaveBeenCalled();
      expect(readLog(tmp)).toEqual([]);
    }
  );
  it('the command passes --pr through, and a bad one exits 1', async () => {
    writeReview(standaloneDir(`feat-x-${HEAD}`), { moment: 'standalone' });
    const calls: Array<number | undefined> = [];
    const program = new Command().option('--json');
    program.addCommand(
      createReviewAttributionCommand({
        cwd: () => tmp,
        git: gitOn('HEAD'),
        readPr: (_c, n) => {
          calls.push(n);
          return stamped(n ?? 1);
        },
      })
    );
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const receipt = standaloneDir(`feat-x-${HEAD}`);
    await program.parseAsync([
      'node',
      'h',
      'review-attribution',
      'record',
      '--receipt',
      receipt,
      '--pr',
      '11',
    ]);
    expect(calls).toEqual([11]);
    expect(readLog(tmp)[0]).toMatchObject({ ref: 'pr:11', stamp: 'stamped' });
    await program.parseAsync([
      'node',
      'h',
      'review-attribution',
      'record',
      '--receipt',
      receipt,
      '--pr',
      'x',
    ]);
    expect(process.exitCode).toBe(1);
  });
});

describe('a branch the log cannot hold as it is', () => {
  it.each([
    ['longer than 255 characters', `feat/${'n'.repeat(300)}`, (b: string) => b.length === 255],
    ['holding a format character', 'feat/a​b', (b: string) => b === 'feat/a-b'],
  ])('%s: normalised and recorded, never refused', (_n, branch, ok) => {
    writeReview(standaloneDir(`feat-x-${HEAD}`), { moment: 'standalone' });
    const out = runReviewAttributionRecord({
      receiptPath: standaloneDir(`feat-x-${HEAD}`),
      cwd: tmp,
      git: gitOn(branch),
      readPr: () => stamped(42),
    });
    expect(out).toMatchObject({ ok: true, appended: 1 });
    expect(out.ok && out.warning).toBeFalsy();
    const recorded = readLog(tmp)[0]?.branch;
    expect(typeof recorded === 'string' && ok(recorded)).toBe(true);
  });
});

describe('standalone directory names the skill rule produces are labels', () => {
  /**
   * The rule (harness-code-review): replace runs outside [A-Za-z0-9._-] with `-`, cut to fit,
   * then strip leading and trailing `-` and `.`; an empty slug is `branch`. A cut that leaves a
   * trailing `-` before the head's own `-` (`feat--<sha>`) is a label too.
   */
  it.each([[`feat--${HEAD}`], [`feat.-${HEAD}`], [`branch-${HEAD}`], [`_x-${HEAD}`]])(
    '%s: recorded under its own name',
    (name) => {
      writeReview(standaloneDir(name), { moment: 'standalone', findings: [blockingFinding('f1')] });
      const out = runReviewAttributionRecord({
        receiptPath: standaloneDir(name),
        cwd: tmp,
        git: gitOn('feat/x'),
        readPr: () => stamped(42),
      });
      expect(out).toMatchObject({ ok: true, appended: 2 });
      expect(readLog(tmp)[0]).toMatchObject({ review: name });
    }
  );
  it('a name no rule produces (-<sha>) after a passing gate: recorded as not measured, never nothing', () => {
    writeReview(standaloneDir(`-${HEAD}`), { moment: 'standalone' });
    const out = runReviewAttributionRecord({
      receiptPath: standaloneDir(`-${HEAD}`),
      cwd: tmp,
      git: gitOn('feat/x'),
      readPr: () => stamped(42),
    });
    expect(out.ok).toBe(false);
    expect(readLog(tmp)).toEqual([
      expect.objectContaining({ kind: 'not-measured', review: `unlabelled-${HEAD}`, codes: [] }),
    ]);
  });
});

describe('human output is printed inert', () => {
  it('a control or bidi character in a refusal is escaped', () => {
    const lines = formatRecordOutcome({
      ok: false,
      message: 'bad \u001b[32mPASS\u001b[0m ‮',
      failures: [],
    });
    expect(lines[0]?.text).not.toMatch(/[\u001b‮]/);
    expect(lines[0]?.text).toMatch(/\\u\{001B\}/);
  });
});
