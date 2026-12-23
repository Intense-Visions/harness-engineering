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
const SYNC_SPAWN_NAMES = ['spawnSync', 'execFileSync', 'execSync'] as const;
const SYNC_SPAWN_SET: ReadonlySet<string> = new Set(SYNC_SPAWN_NAMES);
// `import { a as b } from` and `const { a: b } = require` / `= await import`.
const DESTRUCTURE_BINDING =
  /(?:import\s*(?:type\s*)?\{([^}]*)\}\s*from|(?:const|let|var)\s*\{([^}]*)\}\s*=\s*(?:await\s+import|require))/g;
const CHILD_PROCESS_SPECIFIER = /^\s*\(?\s*['"](?:node:)?child_process['"]/;
const ALIAS_ENTRY = /^(\w+)\s*(?:as|:)\s*(\w+)$/;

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

// A `/` starts a regex literal (not division) after these, or at the start of input.
const REGEX_AFTER_PUNCT = new Set('(,=:[!&|?{};+-*%^<>~'.split(''));
const REGEX_AFTER_KEYWORD =
  /\b(?:return|typeof|instanceof|in|of|new|delete|void|case|do|else|yield|await)$/;

/** Whether a `/` at `i` begins a regex literal, judged from the code before it (`code` is masked so far). */
function startsRegex(code: string[], i: number): boolean {
  let k = i - 1;
  while (k >= 0 && /\s/.test(code[k]!)) k--;
  if (k < 0) return true;
  if (REGEX_AFTER_PUNCT.has(code[k]!)) return true;
  return REGEX_AFTER_KEYWORD.test(code.slice(Math.max(0, k - 11), k + 1).join(''));
}

/**
 * End (exclusive) of the regex literal starting at `i`, or -1 if none starts
 * there. A backtick or quote inside a regex (`/`/`) is not a literal delimiter,
 * so the regex must be masked before it can open a bogus template or string.
 */
function regexEnd(src: string, i: number, code: string[]): number {
  if (src[i] !== '/' || '/*'.includes(src[i + 1] ?? '') || !startsRegex(code, i)) return -1;
  const close = regexBodyEnd(src, i + 1);
  if (src[close] !== '/') return -1; // not terminated on this line: treat `/` as division
  let j = close + 1;
  while (j < src.length && /[a-z]/i.test(src[j]!)) j++;
  return j;
}

/** Index of the `/` closing a regex body that starts at `j` (or of the line end if none). */
function regexBodyEnd(src: string, j: number): number {
  let inClass = false;
  for (; j < src.length && src[j] !== '\n'; j++) {
    const c = src[j];
    if (c === '\\') j++;
    else if (c === '[' || c === ']') inClass = c === '[';
    else if (c === '/' && !inClass) return j;
  }
  return j;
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
 * Blank out string, template and regex literals and comments (keeping newlines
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
    const end = Math.max(
      templateEnd(src, i, tpl),
      commentEnd(src, i),
      quotedEnd(src, i),
      regexEnd(src, i, out)
    );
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

/**
 * Local names the file binds to the synchronous spawns, beyond the canonical
 * ones: `import { execSync as run } from 'node:child_process'` and
 * `const { execSync: run } = require('child_process')` both bind `run`.
 */
function spawnAliases(code: string, src: string): string[] {
  const aliases: string[] = [];
  for (const m of code.matchAll(DESTRUCTURE_BINDING)) {
    // The module specifier is a string, so it is masked in `code`; read it from `src`.
    const after = src.slice(m.index + m[0].length, m.index + m[0].length + 30);
    if (CHILD_PROCESS_SPECIFIER.test(after)) aliases.push(...aliasesIn(m[1] ?? m[2] ?? ''));
  }
  return aliases;
}

/** `execSync as run` / `execSync: run` entries in a binding list, as their local names. */
function aliasesIn(bindingList: string): string[] {
  return bindingList
    .split(',')
    .map((part) => ALIAS_ENTRY.exec(part.trim()))
    .filter((m): m is RegExpExecArray => m !== null && SYNC_SPAWN_SET.has(m[1]!))
    .map((m) => m[2]!);
}

/** Split a call's argument text (inside the parens) into top-level arguments. */
function splitArgs(inner: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let start = 0;
  for (let k = 0; k < inner.length; k++) {
    const c = inner[k]!;
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth--;
    else if (c === ',' && depth === 0) {
      args.push(inner.slice(start, k).trim());
      start = k + 1;
    }
  }
  args.push(inner.slice(start).trim());
  // A masked string argument is blank but still an argument; only `()` has none.
  return args.length === 1 && args[0] === '' ? [] : args;
}

/** A `timeout` value that bounds nothing: zero, negative, `undefined`, `null`, `NaN`, `Infinity`. */
function isVoidTimeout(value: string): boolean {
  const v = value.trim();
  if (/^(?:undefined|null|NaN|Infinity|void\b.*|-.*)$/.test(v)) return true;
  if (/^[\d_.xXa-fA-F]+$/.test(v) && /^\d/.test(v)) return Number(v.replace(/_/g, '')) <= 0;
  return false;
}

/**
 * `bounded` when the options text sets a real timeout (or spreads SPAWN_BOUND)
 * and no `timeout` in it is void; `void` when any `timeout` is void (a later
 * `timeout: 0` overrides a spread bound); `none` otherwise.
 */
function timeoutIn(text: string): 'bounded' | 'void' | 'none' {
  const values = [...text.matchAll(/\btimeout\s*:\s*([^,}\n]+)/g)].map((m) => m[1]!);
  if (values.some(isVoidTimeout)) return 'void';
  if (values.length > 0 || /\btimeout\s*[,}]/.test(text) || /\bSPAWN_BOUND\b/.test(text)) {
    return 'bounded';
  }
  return 'none';
}

/** The object literal assigned to `name` in this file (`const name = { ... }`), or null. */
function resolveObjectLiteral(code: string, name: string): string | null {
  const decl = new RegExp(`\\b(?:const|let|var)\\s+${name}\\b[^=;]*=\\s*\\{`).exec(code);
  if (!decl) return null;
  const open = decl.index + decl[0].length - 1;
  let depth = 0;
  for (let k = open; k < code.length; k++) {
    if (code[k] === '{') depth++;
    else if (code[k] === '}' && --depth === 0) return code.slice(open, k + 1);
  }
  return null;
}

/**
 * Whether a spawn call is bounded. The options are the last argument; an
 * identifier there is resolved to its object literal in the same file. An
 * identifier in the options position that does not resolve (a parameter, an
 * import) is allowed, since its value is not visible to a text scan.
 */
function isBoundedCall(code: string, name: string, inner: string): boolean {
  const args = splitArgs(inner);
  const whole = timeoutIn(inner);
  if (whole !== 'none') return whole === 'bounded';
  const optionsIndex = name === 'execSync' ? 1 : 2;
  const last = args[args.length - 1] ?? '';
  if (args.length < 2 || !/^[A-Za-z_$][\w$]*$/.test(last)) return false;
  const literal = resolveObjectLiteral(code, last);
  if (literal) return timeoutIn(literal) === 'bounded';
  return args.length - 1 === optionsIndex;
}

/** Find real synchronous spawns in `src` that are not bounded by a real `timeout`. */
function findUnboundedSpawns(src: string, label: string): Unbounded[] {
  const code = maskNonCode(src);
  const lines = src.split('\n');
  const aliases = spawnAliases(code, src);
  const callee = new RegExp(
    `\\b(${SYNC_SPAWN_NAMES.join('|')})\\s*\\(` +
      (aliases.length ? `|(?<![.\\w$])(${aliases.join('|')})\\s*\\(` : ''),
    'g'
  );
  const found: Unbounded[] = [];
  for (const m of code.matchAll(callee)) {
    // Skip declarations and imports: `function execSync(`, `import { execSync }`.
    if (/(function|import\s*\{[^}]*)\s*$/.test(code.slice(Math.max(0, m.index - 30), m.index))) {
      continue;
    }
    const name = m[1] ?? 'execFileSync'; // an alias: options sit where execFileSync's do
    const open = m.index + m[0].length;
    const close = callEnd(code, open);
    const lineNo = code.slice(0, m.index).split('\n').length;
    if (optedOut(lines, lineNo) || isBoundedCall(code, name, code.slice(open, close - 1))) {
      continue;
    }
    const call = code.slice(m.index, close);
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

  // Evasions review found passing the first version of this guard.
  it.each([
    ['timeout: 0', "execFileSync('git', ['status'], { cwd, timeout: 0 });"],
    ['timeout: undefined', "execFileSync('git', ['status'], { cwd, timeout: undefined });"],
    ['a void timeout after the shared bound', "execSync('ls', { ...SPAWN_BOUND, timeout: 0 });"],
    [
      'an aliased import',
      "import { execSync as run } from 'node:child_process';\nrun('ls', { cwd });",
    ],
    [
      'an aliased require',
      "const { spawnSync: sp } = require('child_process');\nsp('ls', ['-l'], { cwd });",
    ],
    [
      'a regex literal containing a backtick before the call',
      "const re = /`/;\nexecFileSync('git', ['status'], { cwd });",
    ],
    [
      'an options variable declared without a timeout',
      "const opts = { cwd };\nexecFileSync('git', ['status'], opts);",
    ],
    ['an args variable with no options', "execFileSync('git', args);"],
  ])('flags %s', (_case, src) => {
    expect(findUnboundedSpawns(src, 'f')).toHaveLength(1);
  });

  it.each([
    [
      'an options variable that sets a timeout',
      "const opts = { cwd, timeout: 5_000 };\nexecFileSync('git', a, opts);",
    ],
    ['an unresolvable options parameter', "execFileSync('git', a, opts);"],
    ['a timeout from a named constant', "execFileSync('git', a, { timeout: TIMEOUT_MS });"],
    ['a shorthand timeout', "spawnSync('ls', [], { cwd, timeout });"],
    ['division before the call', "const x = a / b;\nexecSync('ls', { timeout: 1000 });"],
    [
      'a method that shares an alias name',
      "import { execSync as run } from 'node:child_process';\nrunner.run('x');",
    ],
  ])('does not flag %s', (_case, src) => {
    expect(findUnboundedSpawns(src, 'f')).toEqual([]);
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
