// Guard: every synchronous child-process spawn in the cli test suite is bounded.
//
// `spawnSync` / `execFileSync` / `execSync` block the vitest worker's event loop,
// so the package `testTimeout` cannot fire while the child runs. A spawn with no
// `timeout` can therefore only end when the child (and anything holding its
// pipes) exits — one hung `validate --json` stalled the pre-push gate for 15
// minutes that way (#2555). This test scans the suite's source and fails on any
// real synchronous spawn whose call does not pass a `timeout`.
//
// A call that is not a real spawn (a `vi.fn()` stand-in that happens to share
// the name) opts out with a `spawn-bound: <reason>` comment on the line before
// the call or on the call's first line.
import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

const TESTS_ROOT = path.resolve(__dirname, '..', '..');
const SYNC_SPAWNS = /\b(spawnSync|execFileSync|execSync)\s*\(/g;

/** Every .ts file under `dir`, recursively. */
function listTs(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'fixtures') continue;
      out.push(...listTs(full));
    } else if (/\.(ts|mts|cts)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/** End (exclusive) of the comment starting at `i`, or -1 if none starts there. */
function commentEnd(src: string, i: number): number {
  if (src[i] !== '/') return -1;
  if (src[i + 1] === '/') {
    const end = src.indexOf('\n', i);
    return end === -1 ? src.length : end;
  }
  if (src[i + 1] !== '*') return -1;
  const end = src.indexOf('*/', i + 2);
  return end === -1 ? src.length : end + 2;
}

/** End (exclusive) of the '...' or "..." string starting at `i`, or -1 if none starts there. */
function quotedEnd(src: string, i: number): number {
  const q = src[i];
  if (q !== '"' && q !== "'") return -1;
  let j = i + 1;
  while (j < src.length && src[j] !== q && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
  return j + 1;
}

/**
 * Scan template-literal text from `i` (just past a backtick or an interpolation's
 * closing brace). Returns the end of the text plus its delimiter, and whether
 * it stopped at a `${` (so code resumes) rather than the closing backtick.
 */
function templateChunkEnd(src: string, i: number): { end: number; interpolation: boolean } {
  let j = i;
  while (j < src.length && src[j] !== '`' && !(src[j] === '$' && src[j + 1] === '{')) {
    j += src[j] === '\\' ? 2 : 1;
  }
  return src[j] === '$'
    ? { end: j + 2, interpolation: true }
    : { end: j + 1, interpolation: false };
}

/** Brace depth, and the depth at which each open template literal resumes. */
interface TemplateState {
  resumeAt: number[];
  depth: number;
}

/**
 * End of the template text starting at `i` (a backtick, or the `}` that closes
 * an interpolation), or -1 when `i` does not start template text.
 */
function templateEnd(src: string, i: number, tpl: TemplateState): number {
  const resumes = src[i] === '}' && tpl.resumeAt.at(-1) === tpl.depth;
  if (src[i] !== '`' && !resumes) return -1;
  if (resumes) tpl.resumeAt.pop();
  const chunk = templateChunkEnd(src, i + 1);
  if (chunk.interpolation) tpl.resumeAt.push(tpl.depth);
  return chunk.end;
}

/**
 * Blank out string literals, template literals and comments (keeping newlines
 * and offsets), so spawn calls quoted inside fixture source are not scanned.
 * Template `${...}` interpolations are kept, since they are code.
 */
function maskNonCode(src: string): string {
  const out = src.split('');
  const blank = (from: number, to: number): void => {
    for (let k = from; k < to; k++) if (out[k] !== '\n') out[k] = ' ';
  };
  const tpl: TemplateState = { resumeAt: [], depth: 0 };
  let i = 0;
  while (i < src.length) {
    const end = Math.max(templateEnd(src, i, tpl), commentEnd(src, i), quotedEnd(src, i));
    if (end !== -1) {
      blank(i, end);
      i = end;
      continue;
    }
    tpl.depth += src[i] === '{' ? 1 : src[i] === '}' ? -1 : 0;
    i++;
  }
  return out.join('');
}

/** Index just past the `)` that closes the call whose `(` ends at `open`. */
function callEnd(code: string, open: number): number {
  let k = open;
  let parens = 1;
  while (k < code.length && parens > 0) {
    if (code[k] === '(') parens++;
    else if (code[k] === ')') parens--;
    k++;
  }
  return k;
}

interface Unbounded {
  site: string;
  call: string;
}

/** Whether the call on line `lineNo` carries a `spawn-bound:` opt-out (that line or the one before). */
function optedOut(lines: string[], lineNo: number): boolean {
  return (
    /spawn-bound:/.test(lines[lineNo - 1] ?? '') || /spawn-bound:/.test(lines[lineNo - 2] ?? '')
  );
}

/** Find real synchronous spawns in `src` whose argument list names no `timeout`. */
function findUnboundedSpawns(src: string, label: string): Unbounded[] {
  const code = maskNonCode(src);
  const lines = src.split('\n');
  const found: Unbounded[] = [];
  for (const m of code.matchAll(SYNC_SPAWNS)) {
    // Skip declarations and imports: `function execSync(`, `import { execSync }`.
    if (/(function|import\s*\{[^}]*)\s*$/.test(code.slice(Math.max(0, m.index - 30), m.index))) {
      continue;
    }
    const call = code.slice(m.index, callEnd(code, m.index + m[0].length));
    const lineNo = code.slice(0, m.index).split('\n').length;
    // `timeout` in the call, or a spread of the shared SPAWN_BOUND.
    if (optedOut(lines, lineNo) || /\btimeout\b|SPAWN_BOUND/.test(call)) continue;
    found.push({ site: `${label}:${lineNo}`, call: call.replace(/\s+/g, ' ').slice(0, 120) });
  }
  return found;
}

describe('synchronous spawns in the cli test suite are bounded (#2555)', () => {
  it('the scanner flags an unbounded spawn and ignores bounded, quoted and opted-out ones', () => {
    const src = [
      "import { execFileSync, spawnSync } from 'node:child_process';",
      "execFileSync('git', ['status'], { cwd });", // flagged
      'spawnSync(process.execPath, [bin], { cwd, timeout: 1000 });', // bounded
      "execFileSync('git', ['log'], { ...SPAWN_BOUND, cwd });", // bounded via shared constant
      'const fixture = `spawnSync(cmd, { shell: true })`;', // quoted fixture
      "// spawnSync('x') in a comment",
      '// spawn-bound: vi.fn stand-in, spawns nothing',
      'execFileSync(...a);',
    ].join('\n');
    expect(findUnboundedSpawns(src, 'f').map((u) => u.site)).toEqual(['f:2']);
  });

  it('every real spawnSync / execFileSync / execSync passes a timeout', () => {
    const offenders = listTs(TESTS_ROOT)
      .filter((f) => !f.endsWith(`${path.sep}spawn-bounds.test.ts`))
      .flatMap((f) =>
        findUnboundedSpawns(
          fs.readFileSync(f, 'utf8'),
          path.relative(TESTS_ROOT, f).split(path.sep).join('/')
        )
      );
    expect(offenders.map((o) => `${o.site}  ${o.call}`)).toEqual([]);
  });
});
