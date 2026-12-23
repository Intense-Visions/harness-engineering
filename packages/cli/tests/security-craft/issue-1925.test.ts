/**
 * Issue #1925 — security-craft signal extraction failed open: a file the
 * parser could not read, or a file that could not be read at all, came back
 * as an empty signal set and was counted as "no security signal", which is
 * exactly how a clean file is reported. "Could not look" must surface as an
 * error or an abstention, never as "nothing found".
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import {
  runSecurityCraft,
  collectSecurityCraftPrompts,
  finalizeSecurityCraft,
} from '../../src/security-craft';
import { detectSignals } from '../../src/security-craft/extract/signals';
import { CraftSourceParseError } from '../../src/shared/craft/extract/parse-ts';
import { MockLlmProvider } from '../../src/shared/craft/llm/provider';

/** Deep enough to overflow the TS parser's recursion on every platform. */
const UNPARSEABLE = `export const x = ${'('.repeat(50_000)}1${')'.repeat(50_000)};\n`;

const SPAWN = `import { spawnSync } from 'node:child_process';
export function run(cmd: string): void {
  spawnSync(cmd, { shell: true });
}
`;

const CLEAN = `export function add(a: number, b: number): number {
  return a + b;
}
`;

describe('#1925 detectSignals: an unparseable file is an error, not a clean file', () => {
  it('throws a CraftSourceParseError naming the file instead of returning []', () => {
    expect(() => detectSignals(UNPARSEABLE, '/tmp/generated.ts')).toThrow(CraftSourceParseError);
    expect(() => detectSignals(UNPARSEABLE, '/tmp/generated.ts')).toThrow(/generated\.ts/);
  });

  it('still returns [] for a parseable file that genuinely has no signal', () => {
    expect(detectSignals(CLEAN, '/tmp/clean.ts')).toEqual([]);
  });
});

describe('#1925 security-craft runs report unanalyzable files', () => {
  let tmpDir: string;
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'security-1925-'));
  });
  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
  function writeFile(rel: string, content: string): string {
    const full = path.join(tmpDir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
    return full;
  }

  it('runSecurityCraft never counts an unparseable file as "no signal"', async () => {
    writeFile('src/run.ts', SPAWN);
    writeFile('src/clean.ts', CLEAN);
    const bad = writeFile('src/generated.ts', UNPARSEABLE);
    const out = await runSecurityCraft({ path: tmpDir, __testProvider: new MockLlmProvider() });
    expect(out.summary.counts.filesScanned).toBe(1);
    expect(out.summary.counts.filesSkippedNoSignal).toBe(1);
    expect(out.summary.counts.filesUnanalyzable).toBe(1);
    expect(out.summary.unanalyzable).toEqual([
      { file: bad, reason: expect.stringMatching(/could not parse/) },
    ]);
    expect(out.summary.abstention).toBeUndefined();
  });

  it('runSecurityCraft reports a scoped file that cannot be read', async () => {
    const out = await runSecurityCraft({
      path: tmpDir,
      files: ['src/missing.ts'],
      __testProvider: new MockLlmProvider(),
    });
    expect(out.summary.counts.filesSkippedNoSignal).toBe(0);
    expect(out.summary.counts.filesUnanalyzable).toBe(1);
    expect(out.summary.unanalyzable?.[0]?.file).toBe(path.join(tmpDir, 'src', 'missing.ts'));
  });

  it('abstains when no candidate file could be analyzed', async () => {
    writeFile('src/generated.ts', UNPARSEABLE);
    const out = await runSecurityCraft({ path: tmpDir, __testProvider: new MockLlmProvider() });
    expect(out.findings).toEqual([]);
    expect(out.summary.abstention?.reason).toBe('no-analyzable-files');
  });

  it('the collect/finalize flow carries the unanalyzable files through to the summary', async () => {
    writeFile('src/run.ts', SPAWN);
    const bad = writeFile('src/generated.ts', UNPARSEABLE);
    const collected = await collectSecurityCraftPrompts({ path: tmpDir });
    expect(collected.status).toBe('collected');
    expect(collected.unanalyzable).toEqual([
      { file: bad, reason: expect.stringMatching(/could not parse/) },
    ]);
    const out = await finalizeSecurityCraft({
      path: tmpDir,
      runId: collected.runId,
      responses: [],
    });
    expect(out.summary.counts.filesUnanalyzable).toBe(1);
    expect(out.summary.unanalyzable?.map((u) => u.file)).toEqual([bad]);
  });
});
