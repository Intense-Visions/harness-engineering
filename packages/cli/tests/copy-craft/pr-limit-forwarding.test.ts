/**
 * What `prLimit` reaches `gh pr list` as.
 *
 * The MCP integer guard (`craftIntegerInputError`) treats `prLimit: null` as an
 * absent input ("use the default"), but the engine forwarded anything that was
 * not `undefined`, so `null` reached `gh` as `--limit=null` and the PR surface
 * was skipped with a gh usage error. `prLimit: 0` is the documented way to skip
 * the PR surface, yet it only "worked" because `gh` rejects `--limit=0`.
 *
 * `spawnSync` is stubbed so the test needs no `gh` and no network.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const spawnSyncMock = vi.fn();
vi.mock('node:child_process', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  spawnSync: (...args: unknown[]) => spawnSyncMock(...args),
}));

const { handleCopyCraft } = await import('../../src/mcp/tools/copy-craft.js');
const { extractPRDescriptions } = await import('../../src/copy-craft/extract/pr-descriptions.js');

/** A gh that is installed, authed, and lists no PRs. */
function fakeGh(file: string, args: readonly string[]) {
  if (file === 'gh' && args[0] === 'pr') return { status: 0, stdout: '[]' };
  if (file === 'gh') return { status: 0, stdout: '' };
  return { status: 1, stdout: '' };
}

function ghPrListLimits(): string[] {
  return spawnSyncMock.mock.calls
    .filter(([file, args]) => file === 'gh' && (args as string[])[0] === 'pr')
    .map(([, args]) => (args as string[]).find((a) => a.startsWith('--limit='))!);
}

beforeEach(() => {
  spawnSyncMock.mockReset();
  spawnSyncMock.mockImplementation(fakeGh);
});

describe('copy_craft prLimit forwarding', () => {
  it('prLimit: null takes the default limit instead of sending --limit=null', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'copy-pr-limit-'));
    try {
      const res = await handleCopyCraft({
        path: dir,
        surfaces: ['pr-description'],
        mode: 'in-session',
        prLimit: null as unknown as number,
      });
      expect(res.isError).not.toBe(true);
      expect(ghPrListLimits()).toEqual(['--limit=20']);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('an explicit prLimit is still forwarded', () => {
    extractPRDescriptions({ projectRoot: os.tmpdir(), limit: 7 });
    expect(ghPrListLimits()).toEqual(['--limit=7']);
  });

  it('prLimit: 0 skips the PR surface without calling gh', () => {
    const result = extractPRDescriptions({ projectRoot: os.tmpdir(), limit: 0 });
    expect(result).toEqual({ items: [], skipReason: 'PR limit is 0' });
    expect(spawnSyncMock).not.toHaveBeenCalled();
  });
});
