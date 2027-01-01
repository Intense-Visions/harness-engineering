import { describe, it, expect } from 'vitest';
import { classifyRevert } from './classify';
import type { RollbackIO } from './io';
import type { BoundedList, ClassifyInput } from './types';

/** The whole list. */
const all = <T>(...items: T[]): BoundedList<T> => ({ complete: true, items });

function fakeIo(clean: boolean, conflictPaths: string[] = []): Pick<RollbackIO, 'revertDryRun'> {
  return { revertDryRun: async () => ({ clean, conflictPaths }) };
}

const base: ClassifyInput = {
  targetPr: 100,
  trigger: 'signal',
  mergeSha: 'abc123',
  changedFiles: all('src/foo.ts'),
  laterMerges: all(),
};

describe('classifyRevert', () => {
  it('clean revert with no dependents is revert-ready and proposed', async () => {
    const d = await classifyRevert(base, fakeIo(true));
    expect(d.cleanRevert).toBe(true);
    expect(d.revertReady).toBe(true);
    expect(d.action).toBe('proposed');
    expect(d.dependentMerges).toEqual([]);
    expect(d.migrationWarnings).toEqual([]);
  });

  it('conflicting revert is not ready and skipped', async () => {
    const d = await classifyRevert(base, fakeIo(false, ['src/foo.ts']));
    expect(d.cleanRevert).toBe(false);
    expect(d.revertReady).toBe(false);
    expect(d.action).toBe('skipped');
    expect(d.reasons.join(' ')).toMatch(/conflict/i);
  });

  it('dependent later merge blocks a clean revert', async () => {
    const input: ClassifyInput = {
      ...base,
      laterMerges: all({ pr: 101, changedFiles: ['src/foo.ts', 'src/bar.ts'] }),
    };
    const d = await classifyRevert(input, fakeIo(true));
    expect(d.cleanRevert).toBe(true);
    expect(d.dependentMerges).toEqual([101]);
    expect(d.revertReady).toBe(false);
    expect(d.action).toBe('blocked');
  });

  it('non-intersecting later merge does not block', async () => {
    const input: ClassifyInput = {
      ...base,
      laterMerges: all({ pr: 102, changedFiles: ['src/unrelated.ts'] }),
    };
    const d = await classifyRevert(input, fakeIo(true));
    expect(d.dependentMerges).toEqual([]);
    expect(d.revertReady).toBe(true);
  });

  it('migration paths emit warnings as context without gating', async () => {
    const input: ClassifyInput = {
      ...base,
      changedFiles: all(
        'db/migrations/0007_add_users.ts',
        'schema/orders.sql',
        'prisma/schema.prisma',
        'src/foo.ts'
      ),
    };
    const d = await classifyRevert(input, fakeIo(true));
    expect(d.migrationWarnings.length).toBeGreaterThan(0);
    // context only — clean + no dependents stays revert-ready
    expect(d.revertReady).toBe(true);
    expect(d.action).toBe('proposed');
  });

  it('blastRadius is passed through as context only', async () => {
    const d = await classifyRevert({ ...base, blastRadius: 42 }, fakeIo(true));
    expect(d.blastRadius).toBe(42);
    expect(d.revertReady).toBe(true);
  });

  it('classifies an empty changedFiles set as skipped, not proposed (#2)', async () => {
    const io = { revertDryRun: async () => ({ clean: true, conflictPaths: [] }) };
    const decision = await classifyRevert(
      { targetPr: 10, trigger: 'signal', mergeSha: 'abc', changedFiles: all(), laterMerges: all() },
      io
    );
    expect(decision.action).toBe('skipped');
    expect(decision.revertReady).toBe(false);
    expect(decision.reasons.join(' ')).toMatch(/no changed files/i);
  });

  it('classifies an unmerged PR (empty mergeSha) as skipped, not proposed (#3a)', async () => {
    // An open/unmerged PR resolves to mergeSha '' (mergeCommit is null). There is
    // no merge commit to revert, so classify must skip with a clear reason rather
    // than let the adapter throw on `rev-parse '^1'`.
    const io = {
      revertDryRun: async () => {
        throw new Error('revertDryRun must not be called for an unmerged PR');
      },
    };
    const decision = await classifyRevert(
      {
        targetPr: 55,
        trigger: 'signal',
        mergeSha: '',
        changedFiles: all('src/a.ts'),
        laterMerges: all(),
      },
      io
    );
    expect(decision.action).toBe('skipped');
    expect(decision.revertReady).toBe(false);
    expect(decision.cleanRevert).toBe(false);
    expect(decision.reasons.join(' ')).toMatch(/not merged|no merge commit/i);
  });

  it('excludes the target PR itself from dependent-merge detection (#3)', async () => {
    const io = { revertDryRun: async () => ({ clean: true, conflictPaths: [] }) };
    const decision = await classifyRevert(
      {
        targetPr: 42,
        trigger: 'signal',
        mergeSha: 'abc',
        changedFiles: all('src/a.ts'),
        laterMerges: all({ pr: 42, changedFiles: ['src/a.ts'] }),
      },
      io
    );
    expect(decision.dependentMerges).toEqual([]);
    expect(decision.action).toBe('proposed');
  });

  it('emits the exact migration-warning count for multiple migration files (#6)', async () => {
    const io = { revertDryRun: async () => ({ clean: true, conflictPaths: [] }) };
    const decision = await classifyRevert(
      {
        targetPr: 7,
        trigger: 'signal',
        mergeSha: 'abc',
        changedFiles: all('db/migrations/001.SQL', 'prisma/schema.prisma', 'src/x.ts'),
        laterMerges: all(),
      },
      io
    );
    expect(decision.migrationWarnings).toHaveLength(2); // .SQL (case-insensitive) + schema.prisma
  });

  it('uses "unknown" conflict fallback when conflictPaths is empty (#6/#4)', async () => {
    const io = { revertDryRun: async () => ({ clean: false, conflictPaths: [] }) };
    const decision = await classifyRevert(
      {
        targetPr: 9,
        trigger: 'signal',
        mergeSha: 'abc',
        changedFiles: all('src/a.ts'),
        laterMerges: all(),
      },
      io
    );
    expect(decision.action).toBe('skipped');
    expect(decision.reasons.join(' ')).toMatch(/conflicting paths unavailable|unknown/i);
  });

  it('matches migration paths case-insensitively (#1)', async () => {
    const io = { revertDryRun: async () => ({ clean: true, conflictPaths: [] }) };
    const d = await classifyRevert(
      {
        targetPr: 1,
        trigger: 'signal',
        mergeSha: 'a',
        changedFiles: all('DB/Migrations/x.Sql'),
        laterMerges: all(),
      },
      io
    );
    expect(d.migrationWarnings).toHaveLength(1);
    expect(d.migrationWarnings[0]).toContain('DB/Migrations/x.Sql'); // original casing preserved
  });

  it('emits no migration warnings for non-migration changes', async () => {
    const io = { revertDryRun: async () => ({ clean: true, conflictPaths: [] }) };
    const d = await classifyRevert(
      {
        targetPr: 1,
        trigger: 'signal',
        mergeSha: 'a',
        changedFiles: all('src/app.ts', 'README.md'),
        laterMerges: all(),
      },
      io
    );
    expect(d.migrationWarnings).toEqual([]);
  });

  describe('an incomplete read', () => {
    const cut = <T>(reason: string, ...items: T[]): BoundedList<T> => ({
      complete: false,
      items,
      reason,
    });

    it('blocks when the later merges were not all read, with the reason', async () => {
      const d = await classifyRevert(
        { ...base, laterMerges: cut('stopped after 2000 pull requests') },
        fakeIo(true)
      );
      expect(d).toMatchObject({ action: 'blocked', revertReady: false, cleanRevert: true });
      expect(d.reasons).toEqual([
        'could not read every later merge: stopped after 2000 pull requests',
      ]);
    });

    it('blocks when the files of the target were not all read', async () => {
      const d = await classifyRevert(
        { ...base, changedFiles: cut('3000 of 3100 files', 'src/foo.ts') },
        fakeIo(true)
      );
      expect(d.action).toBe('blocked');
      expect(d.reasons).toEqual([
        'could not read every changed file of the target PR: 3000 of 3100 files',
      ]);
    });

    it('reports a dependent found in a partial list as well', async () => {
      const d = await classifyRevert(
        {
          ...base,
          laterMerges: cut('cut off', { pr: 101, changedFiles: ['src/foo.ts'] }),
        },
        fakeIo(true)
      );
      expect(d.action).toBe('blocked');
      expect(d.dependentMerges).toEqual([101]);
      expect(d.reasons).toHaveLength(2);
    });

    it('says the files were not read when none of them could be listed', async () => {
      const d = await classifyRevert({ ...base, changedFiles: cut('0 of 40 files') }, fakeIo(true));
      expect(d).toMatchObject({ action: 'blocked', revertReady: false });
      expect(d.reasons).toEqual([
        'could not read every changed file of the target PR: 0 of 40 files',
      ]);
    });

    it('a conflicting revert still wins as skipped', async () => {
      const d = await classifyRevert({ ...base, laterMerges: cut('cut off') }, fakeIo(false));
      expect(d.action).toBe('skipped');
    });
  });
});
