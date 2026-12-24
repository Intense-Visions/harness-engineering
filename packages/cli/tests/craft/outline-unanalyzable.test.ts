/**
 * #2814 made code-craft list an unparseable TS/JS file in `summary.unanalyzable`
 * instead of skipping it. The Python/Go/Rust/Java path goes through the
 * tree-sitter outline, and it turned an outline failure into `[]`: the file was
 * counted as examined with no units, and a run whose only file failed read as
 * a clean pass.
 *
 * Tree-sitter itself rarely fails on bad syntax (it builds an error-tolerant
 * tree); the outline fails when the grammar cannot load or the parse throws.
 * The test stands in for that by making the outline report `[parse-failed]`
 * for files named `broken.*`, exactly what core's `buildFailedResult` returns.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

vi.mock('@harness-engineering/core', async (importOriginal) => {
  const real = await importOriginal<typeof import('@harness-engineering/core')>();
  return {
    ...real,
    getOutlineFromSource: async (source: string, filePath: string) =>
      path.basename(filePath).startsWith('broken.')
        ? {
            file: filePath,
            language: 'python',
            totalLines: 0,
            symbols: [],
            error: '[parse-failed]',
          }
        : real.getOutlineFromSource(source, filePath),
  };
});

import { extractOutlineUnits } from '../../src/shared/craft/extract/outline-units';
import { CraftSourceParseError } from '../../src/shared/craft/extract/parse-ts';
import { runCodeCraft } from '../../src/code-craft';
import { MockLlmProvider } from '../../src/shared/craft/llm/provider';

const PY_FN = [
  'def classify(value):',
  '    if not value:',
  "        return 'empty'",
  "    parts = value.split(',')",
  '    if len(parts) > 3:',
  "        return 'many'",
  "    return '|'.join(p.strip() for p in parts)",
  '',
].join('\n');

describe('code-craft: an outline failure is unanalyzable, not empty', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'outline-unanalyzable-'));
    fs.writeFileSync(path.join(tmpDir, 'good.py'), PY_FN);
    fs.writeFileSync(path.join(tmpDir, 'broken.py'), PY_FN);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('extractOutlineUnits throws CraftSourceParseError when the outline failed', async () => {
    await expect(extractOutlineUnits(PY_FN, 'broken.py')).rejects.toBeInstanceOf(
      CraftSourceParseError
    );
  });

  it('extractOutlineUnits still returns the units of a file it could outline (positive control)', async () => {
    const units = await extractOutlineUnits(PY_FN, 'good.py');
    expect(units.map((u) => u.name)).toEqual(['classify']);
  });

  it('critiques the good file and lists the broken one, rather than reading it as clean', async () => {
    const good = path.join(tmpDir, 'good.py');
    const broken = path.join(tmpDir, 'broken.py');
    const out = await runCodeCraft({
      path: tmpDir,
      files: [good, broken],
      __testProvider: new MockLlmProvider(),
    });
    expect(out.findings.length).toBeGreaterThan(0);
    expect(out.findings.every((f) => path.resolve(f.target.file ?? '') === good)).toBe(true);
    const listed = (out.summary.unanalyzable ?? []).map((u) => path.resolve(u.file));
    expect(listed).toEqual([broken]);
    expect(out.summary.unanalyzable?.[0]?.reason).toMatch(/could not parse/);
    expect(out.summary.abstention).toBeUndefined();
  });

  it('abstains when the only file could not be outlined', async () => {
    const broken = path.join(tmpDir, 'broken.py');
    const out = await runCodeCraft({
      path: tmpDir,
      files: [broken],
      __testProvider: new MockLlmProvider(),
    });
    expect(out.findings).toEqual([]);
    expect(out.summary.abstention?.reason).toBe('no-analyzable-files');
  });
});
