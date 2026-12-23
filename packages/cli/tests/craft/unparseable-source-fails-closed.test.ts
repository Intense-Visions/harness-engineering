/**
 * #1925 sweep — every TS/JS craft extractor wrapped the TS parse in a bare
 * `catch { return []; }`, so a file the parser could not build a tree for was
 * extracted as "nothing here" and reported like a clean file. Each extractor
 * must now surface the failure instead of returning an empty extraction.
 */
import { describe, it, expect } from 'vitest';
import { detectSignals } from '../../src/security-craft/extract/signals';
import { extractUnits } from '../../src/code-craft/extract/units';
import { extractFromSource } from '../../src/copy-craft/extract/source';
import { extractIdentifiers } from '../../src/naming-craft/extract/identifiers';
import { extractTests } from '../../src/test-craft/extract/tests';
import { CraftSourceParseError } from '../../src/shared/craft/extract/parse-ts';

/** Deep enough to overflow the TS parser's recursion on every platform. */
const UNPARSEABLE = `export const x = ${'('.repeat(50_000)}1${')'.repeat(50_000)};\n`;

const EXTRACTORS: ReadonlyArray<[string, () => unknown]> = [
  ['security-craft detectSignals', () => detectSignals(UNPARSEABLE, '/tmp/a.ts')],
  ['code-craft extractUnits', () => extractUnits(UNPARSEABLE, '/tmp/a.ts')],
  [
    'copy-craft extractFromSource',
    () => extractFromSource({ file: '/tmp/a.ts', source: UNPARSEABLE, surfaces: ['error'] }),
  ],
  ['naming-craft extractIdentifiers', () => extractIdentifiers('/tmp/a.ts', UNPARSEABLE)],
  [
    'test-craft extractTests',
    () => extractTests({ file: '/tmp/a.test.ts', source: UNPARSEABLE, framework: 'vitest' }),
  ],
];

describe('#1925: craft extractors fail closed on an unparseable file', () => {
  it.each(EXTRACTORS)('%s throws CraftSourceParseError rather than returning []', (_, run) => {
    expect(run).toThrow(CraftSourceParseError);
  });
});
