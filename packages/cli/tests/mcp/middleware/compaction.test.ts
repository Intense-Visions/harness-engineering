import { describe, it, expect, afterEach } from 'vitest';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSpill, searchSpill, SPILL_LOCATOR_SCHEME } from '@harness-engineering/core';
import { wrapWithCompaction, applyCompaction } from '../../../src/mcp/middleware/compaction';

type ToolResult = { content: Array<{ type: string; text: string }>; isError?: boolean };

/** Handler returning a large JSON payload (> 4000 token budget = 16 000 chars) */
const largeJsonHandler = async (): Promise<ToolResult> => {
  const payload = {
    items: Array.from({ length: 2000 }, (_, i) => ({
      id: i,
      value: `item-${i}`,
      path: `/src/module-${i}.ts`,
      status: 'ok',
    })),
  };
  return { content: [{ type: 'text', text: JSON.stringify(payload) }] };
};

/** Handler returning short text (under budget — no truncation expected) */
const shortHandler = async (): Promise<ToolResult> => ({
  content: [{ type: 'text', text: JSON.stringify({ name: 'harness', version: '1.0' }) }],
});

/** Handler returning an error result */
const errorHandler = async (): Promise<ToolResult> => ({
  content: [{ type: 'text', text: JSON.stringify({ error: 'not found', path: '/src/foo.ts' }) }],
  isError: true,
});

/** Handler returning non-JSON (plain text — structural pass is no-op) */
const plainTextHandler = async (): Promise<ToolResult> => ({
  content: [{ type: 'text', text: 'Line one\nLine two\n   extra   spaces   ' }],
});

/** Handler for compact: false bypass test */
const verboseHandler = async (): Promise<ToolResult> => ({
  content: [{ type: 'text', text: JSON.stringify({ a: null, b: '', c: [], d: { e: '' } }) }],
});

describe('wrapWithCompaction', () => {
  describe('CT01: applies structural pass to short JSON (no truncation needed)', () => {
    it('removes null/empty fields and returns compact JSON with packed header', async () => {
      const handler = async (): Promise<ToolResult> => ({
        content: [
          {
            type: 'text',
            text: JSON.stringify({ name: 'test', empty: null, arr: [], nested: { a: '' } }),
          },
        ],
      });
      const wrapped = wrapWithCompaction('test_tool', handler);
      const result = await wrapped({});

      expect(result.content).toHaveLength(1);
      expect(result.content[0].text).toMatch(/<!-- packed: structural\+truncate/);
      // null/empty fields stripped
      expect(result.content[0].text).not.toContain('"empty"');
      expect(result.content[0].text).not.toContain('"arr"');
      // real data preserved
      expect(result.content[0].text).toContain('"name"');
      expect(result.content[0].text).toContain('"test"');
    });
  });

  describe('CT02: applies truncation when content exceeds 4000-token budget', () => {
    it('reduces large payload and includes reduction metadata in header', async () => {
      const wrapped = wrapWithCompaction('large_tool', largeJsonHandler);
      const result = await wrapped({});

      const text = result.content[0].text;
      expect(text).toMatch(/<!-- packed: structural\+truncate \| \d+→\d+ tokens \(-\d+%\) -->/);

      // Verify actual reduction occurred
      const match = text.match(/(\d+)→(\d+) tokens/);
      expect(match).not.toBeNull();
      const original = parseInt(match![1], 10);
      const compacted = parseInt(match![2], 10);
      expect(compacted).toBeLessThan(original);
      // Allow small overhead for the packed header line (~20 tokens)
      expect(compacted).toBeLessThanOrEqual(4020);
    });
  });

  describe('CT03: compact: false bypasses middleware entirely', () => {
    it('returns byte-identical output when compact: false is present', async () => {
      const rawResult = await verboseHandler();
      const wrapped = wrapWithCompaction('bypass_tool', verboseHandler);
      const bypassResult = await wrapped({ compact: false });

      // Must be identical to raw handler output — no header, no transformation
      expect(bypassResult.content[0].text).toBe(rawResult.content[0].text);
      expect(bypassResult.content[0].text).not.toContain('<!-- packed:');
    });
  });

  describe('CT04: isError: true responses are still compacted', () => {
    it('compacts error responses and preserves isError flag', async () => {
      const wrapped = wrapWithCompaction('error_tool', errorHandler);
      const result = await wrapped({});

      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/<!-- packed:/);
      // Preserve error-critical fields
      expect(result.content[0].text).toContain('error');
      expect(result.content[0].text).toContain('/src/foo.ts');
    });
  });

  describe('CT05: non-JSON plain text passes through structural (no-op) and is handled', () => {
    it('returns plain text with packed header prepended', async () => {
      const wrapped = wrapWithCompaction('plain_tool', plainTextHandler);
      const result = await wrapped({});

      expect(result.content[0].text).toMatch(/<!-- packed:/);
      expect(result.content[0].text).toContain('Line one');
    });
  });

  describe('CT06: applyCompaction wraps all handlers in the map', () => {
    it('returns a new handlers map with all keys wrapped', async () => {
      const handlers = {
        tool_a: shortHandler,
        tool_b: shortHandler,
      };
      const wrapped = applyCompaction(handlers);

      expect(Object.keys(wrapped)).toEqual(['tool_a', 'tool_b']);

      // Each wrapped handler should produce a packed header
      const resultA = await wrapped.tool_a({});
      expect(resultA.content[0].text).toMatch(/<!-- packed:/);
    });
  });

  describe('CT07: fail-open — handler error propagates unchanged', () => {
    it('propagates handler throw as-is (not swallowed by middleware)', async () => {
      const throwingHandler = async (): Promise<ToolResult> => {
        throw new Error('handler exploded');
      };
      const wrapped = wrapWithCompaction('throw_tool', throwingHandler);
      await expect(wrapped({})).rejects.toThrow('handler exploded');
    });
  });

  describe('CT-failopen: fail-open — middleware compaction error returns raw result', () => {
    it('returns raw handler output when compaction step throws', async () => {
      // Handler that returns content items where .text getter throws,
      // causing the compaction step to fail while handler itself is healthy
      const poisonedHandler = async (): Promise<ToolResult> => ({
        content: [
          {
            get type(): string {
              return 'text';
            },
            get text(): string {
              throw new Error('compaction boom');
            },
          },
        ],
      });
      const wrappedPoison = wrapWithCompaction('poison_tool', poisonedHandler);
      const result = await wrappedPoison({});
      // Fail-open: should return the raw result (with poisoned content), not throw
      expect(result.content).toHaveLength(1);
      expect(result.isError).toBeUndefined();
    });
  });

  describe('CT09: multi-item text response gets exactly one header', () => {
    it('prepends header to first text item only', async () => {
      const multiHandler = async (): Promise<ToolResult> => ({
        content: [
          { type: 'text', text: JSON.stringify({ a: 1, b: null }) },
          { type: 'text', text: JSON.stringify({ c: 2, d: null }) },
          { type: 'text', text: JSON.stringify({ e: 3 }) },
        ],
      });
      const wrapped = wrapWithCompaction('multi_tool', multiHandler);
      const result = await wrapped({});

      // Count headers across all items
      const headerCount = result.content.filter(
        (item) => item.type === 'text' && item.text.includes('<!-- packed:')
      ).length;
      expect(headerCount).toBe(1);

      // First item has the header
      expect(result.content[0].text).toMatch(/^<!-- packed:/);
      // Subsequent items do NOT have the header
      expect(result.content[1].text).not.toContain('<!-- packed:');
      expect(result.content[2].text).not.toContain('<!-- packed:');
    });
  });

  describe('CT10: compact: "false" (string) bypasses middleware', () => {
    it('returns byte-identical output when compact is string "false"', async () => {
      const rawResult = await verboseHandler();
      const wrapped = wrapWithCompaction('string_bypass_tool', verboseHandler);
      const bypassResult = await wrapped({ compact: 'false' });

      expect(bypassResult.content[0].text).toBe(rawResult.content[0].text);
      expect(bypassResult.content[0].text).not.toContain('<!-- packed:');
    });
  });
});

describe('CT11: compact tool is not double-compacted', () => {
  it('returns raw handler output unchanged when toolName is "compact"', async () => {
    const compactHandler = async (): Promise<ToolResult> => ({
      content: [
        {
          type: 'text',
          text: '<!-- packed: structural+truncate | 800→400 tokens (-50%) -->\n### [source]\ncompacted content',
        },
      ],
    });

    const rawResult = await compactHandler();
    const wrapped = wrapWithCompaction('compact', compactHandler);
    const result = await wrapped({});

    // Must be byte-identical — no additional packed header or transformation
    expect(result.content[0].text).toBe(rawResult.content[0].text);
    // Should NOT have a second packed header prepended
    const headerCount = (result.content[0].text.match(/<!-- packed:/g) || []).length;
    expect(headerCount).toBe(1);
  });
});

describe('CT08: reduction metrics — real handler simulation', () => {
  it('achieves >= 20% reduction on a synthetic 200-item JSON response', async () => {
    // Simulate a tool returning a large JSON object similar to gather_context output
    const syntheticHandler = async (): Promise<ToolResult> => {
      const output = {
        results: Array.from({ length: 200 }, (_, i) => ({
          id: `node-${i}`,
          type: 'file',
          path: `/src/modules/module-${i}/index.ts`,
          status: 'ok',
          empty_field: null,
          empty_arr: [],
          nested: { empty: '' },
          description: `Module ${i} provides utility functions for domain area ${i}. It exports several helper methods.`,
        })),
      };
      return { content: [{ type: 'text', text: JSON.stringify(output) }] };
    };

    const rawResult = await syntheticHandler();
    const originalLen = rawResult.content[0].text.length;

    const wrapped = wrapWithCompaction('gather_context', syntheticHandler);
    const compactedResult = await wrapped({});
    const compactedText = compactedResult.content[0].text;

    // Extract token counts from header
    const match = compactedText.match(/(\d+)→(\d+) tokens \(-(\d+)%\)/);
    expect(match).not.toBeNull();
    const reductionPct = parseInt(match![3], 10);

    // Spec success criterion: >= 20% reduction on average
    expect(reductionPct).toBeGreaterThanOrEqual(20);

    // Sanity: compacted text is shorter than original
    expect(compactedText.length).toBeLessThan(originalLen);
  });

  it('compact: false returns byte-identical result matching raw handler', async () => {
    const handler = async (): Promise<ToolResult> => ({
      content: [{ type: 'text', text: JSON.stringify({ a: 1, b: null, c: [], d: 'value' }) }],
    });

    const rawResult = await handler();
    const wrapped = wrapWithCompaction('any_tool', handler);
    const bypassResult = await wrapped({ compact: false, path: '/tmp' });

    expect(bypassResult.content[0].text).toBe(rawResult.content[0].text);
  });
});

describe('CT-spill: large tool output spills to disk with a followup-readable locator', () => {
  const tmpRoots: string[] = [];

  afterEach(() => {
    for (const root of tmpRoots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  function makeTmpRoot(): string {
    const root = mkdtempSync(join(tmpdir(), 'harness-spill-mw-'));
    tmpRoots.push(root);
    return root;
  }

  // A long test-log-style payload that both exceeds the truncation budget and,
  // for spill purposes, exceeds a small explicit spill threshold.
  const bigLog = Array.from(
    { length: 4000 },
    (_, i) => `2026-08-18T00:00:${String(i % 60).padStart(2, '0')} INFO line ${i} value-${i}`
  ).join('\n');
  const marker = 'SENTINEL_NEEDLE_9f2ab';
  const bigLogWithMarker = `${bigLog}\n${marker}\ntail-after-marker`;

  const bigLogHandler = async (): Promise<ToolResult> => ({
    content: [{ type: 'text', text: bigLogWithMarker }],
  });

  it('spills over-threshold output and the locator reads back the original content', async () => {
    const projectRoot = makeTmpRoot();
    const wrapped = wrapWithCompaction('run_ci_checks', bigLogHandler, {
      projectRoot,
      spillThresholdBytes: 1000,
    });

    const result = await wrapped({});
    const text = result.content[0].text;

    // Compaction still applied (truncated preview + packed header).
    expect(text).toMatch(/<!-- packed:/);
    // Locator substituted into the result so a later turn can recover the tail.
    expect(text).toContain(SPILL_LOCATOR_SCHEME);
    const locator = text.match(/harness-spill:[^\s]+/)?.[0];
    expect(locator).toBeTruthy();

    // The locator reads back the FULL original payload byte-for-byte —
    // including the marker/tail that truncation dropped from the inline result.
    const readBack = await readSpill(projectRoot, locator!);
    expect(readBack.ok).toBe(true);
    if (readBack.ok) {
      expect(readBack.value).toBe(bigLogWithMarker);
      expect(readBack.value).toContain(marker);
    }

    // Truncation actually happened: the inline result is far shorter than the
    // full payload now safely recoverable on disk.
    expect(text.length).toBeLessThan(bigLogWithMarker.length);

    // And the spilled payload is searchable by a later turn without pulling it inline.
    const search = await searchSpill(projectRoot, locator!, marker);
    expect(search.ok).toBe(true);
    if (search.ok) {
      expect(search.value.matches.length).toBe(1);
    }
  });

  it('saves a result that was cut even when it is below the default spill size', async () => {
    const projectRoot = makeTmpRoot();
    const original = Array.from({ length: 500 }, (_, i) => `line ${i} ${'v'.repeat(34)}`).join(
      '\n'
    );
    // Over the 16,000-character truncation budget, under the 30 KB spill default.
    expect(original.length).toBeGreaterThan(16_000);
    expect(original.length).toBeLessThan(30_000);

    const wrapped = wrapWithCompaction(
      'run_ci_checks',
      async (): Promise<ToolResult> => ({ content: [{ type: 'text', text: original }] }),
      { projectRoot }
    );
    const text = (await wrapped({})).content[0].text;

    expect(text).toMatch(/kept \d+ of 500 lines/);
    const locator = text.match(/harness-spill:[^\s]+/)?.[0];
    expect(locator).toBeTruthy();
    const readBack = await readSpill(projectRoot, locator!);
    expect(readBack.ok && readBack.value).toBe(original);
  });

  it('passes under-threshold output through unchanged — no spill file, no locator', async () => {
    const projectRoot = makeTmpRoot();
    const shortText = JSON.stringify({ name: 'harness', ok: true, path: '/src/a.ts' });
    const handler = async (): Promise<ToolResult> => ({
      content: [{ type: 'text', text: shortText }],
    });

    const wrapped = wrapWithCompaction('gather_context', handler, {
      projectRoot,
      spillThresholdBytes: 1000,
    });
    const result = await wrapped({});
    const text = result.content[0].text;

    // Normal compaction (header) but NO spill locator appended.
    expect(text).toMatch(/<!-- packed:/);
    expect(text).not.toContain(SPILL_LOCATOR_SCHEME);
    // No spill directory created for under-threshold output.
    expect(existsSync(join(projectRoot, '.harness'))).toBe(false);
  });

  it('does not spill when no projectRoot is supplied (backward-compatible)', async () => {
    const wrapped = wrapWithCompaction('run_ci_checks', bigLogHandler);
    const result = await wrapped({});
    expect(result.content[0].text).not.toContain(SPILL_LOCATOR_SCHEME);
  });

  it('applyCompaction threads projectRoot to every wrapped handler', async () => {
    const projectRoot = makeTmpRoot();
    const wrapped = applyCompaction(
      { run_ci_checks: bigLogHandler },
      { projectRoot, spillThresholdBytes: 1000 }
    );
    const result = await wrapped.run_ci_checks({});
    expect(result.content[0].text).toContain(SPILL_LOCATOR_SCHEME);
  });
});

describe('packed header savings sign', () => {
  it('reports growth as +N% (never a doubled minus) when the header outweighs the saving', async () => {
    // A tiny, already-compact payload: the header's own tokens push the packed
    // size above the original, so the "saving" is negative.
    const handler = async (): Promise<ToolResult> => ({
      content: [{ type: 'text', text: JSON.stringify({ a: 1 }) }],
    });
    const result = await wrapWithCompaction('tiny_tool', handler)({});
    const header = result.content[0].text.split('\n')[0];
    expect(header).not.toContain('(--');
    expect(header).toMatch(/tokens \(\+\d+%\) -->$/);
  });

  it('still reports a real saving as -N%', async () => {
    const result = await wrapWithCompaction('big_tool', largeJsonHandler)({});
    expect(result.content[0].text.split('\n')[0]).toMatch(/tokens \(-\d+%\) -->$/);
  });
});
