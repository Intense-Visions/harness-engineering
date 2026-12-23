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
// A keyword, not a property that shares its name (`o.in / 2` is division).
const REGEX_AFTER_KEYWORD =
  /(?<![.$\w])(?:return|typeof|instanceof|in|of|new|delete|void|case|do|else|yield|await)$/;

/** Whether a `/` at `i` begins a regex literal, judged from the code before it (`code` is masked so far). */
function startsRegex(code: string[], i: number): boolean {
  let k = i - 1;
  while (k >= 0 && /\s/.test(code[k]!)) k--;
  if (k < 0) return true;
  // `n++ / 2`, `n-- / 2`: a postfix operator ends an operand, so this is division.
  if ((code[k] === '+' || code[k] === '-') && code[k - 1] === code[k]) return false;
  if (REGEX_AFTER_PUNCT.has(code[k]!)) return true;
  return REGEX_AFTER_KEYWORD.test(code.slice(Math.max(0, k - 12), k + 1).join(''));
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
function spawnAliases(code: string, src: string): Map<string, string> {
  const aliases = new Map<string, string>();
  for (const m of code.matchAll(DESTRUCTURE_BINDING)) {
    // The module specifier is a string, so it is masked in `code`; read it from `src`.
    const after = src.slice(m.index + m[0].length, m.index + m[0].length + 30);
    if (!CHILD_PROCESS_SPECIFIER.test(after)) continue;
    for (const [local, canonical] of aliasesIn(m[1] ?? m[2] ?? '')) aliases.set(local, canonical);
  }
  return aliases;
}

/** `execSync as run` / `execSync: run` entries in a binding list, as `[local, canonical]` pairs. */
function aliasesIn(bindingList: string): [string, string][] {
  return bindingList
    .split(',')
    .map((part) => ALIAS_ENTRY.exec(part.trim()))
    .filter((m): m is RegExpExecArray => m !== null && SYNC_SPAWN_SET.has(m[1]!))
    .map((m) => [m[2]!, m[1]!]);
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

/** `value` without the wrappers that do not change it: parentheses, `as T`, `satisfies T`, `!`. */
function unwrap(value: string): string {
  let v = value.trim();
  for (;;) {
    const next = v
      .replace(/\s+(?:as|satisfies)\s+[\w$.<>[\]|&\s]+$/, '')
      .replace(/!$/, '')
      .replace(/^\((.*)\)$/s, '$1')
      .trim();
    if (next === v) return v;
    v = next;
  }
}

/** A `timeout` value that bounds nothing: zero, negative, `undefined`, `null`, `NaN`, `Infinity`. */
function isVoidTimeout(value: string): boolean {
  const v = unwrap(value);
  if (/^(?:undefined|null|NaN|Infinity|Number\.(?:NaN|POSITIVE_INFINITY)|void\b.*|-.*)$/.test(v)) {
    return true;
  }
  if (/^[\d_.xXa-fA-F]+$/.test(v) && /^\d/.test(v)) return Number(v.replace(/_/g, '')) <= 0;
  return false;
}

/** Whether `options` sets a real timeout. */
type Bound = 'bounded' | 'void' | 'none';

/**
 * Whether an options expression is bounded. An object literal is read entry by
 * entry, in order, at its top level only (a `timeout` nested in `env` bounds
 * nothing): a later `timeout: 0` voids an earlier spread bound and a later
 * `...SPAWN_BOUND` restores one. An identifier is resolved through every
 * assignment to it in the file. Anything else (a call, `Object.assign(...)`)
 * is not visible to a text scan and fails closed.
 */
function boundOf(code: string, expr: string, seen: ReadonlySet<string>): Bound {
  const v = unwrap(expr);
  if (v.startsWith('{') && v.endsWith('}')) return boundOfLiteral(code, v.slice(1, -1), seen);
  if (v === 'SPAWN_BOUND') return 'bounded';
  if (/^[A-Za-z_$][\w$]*$/.test(v)) return boundOfIdentifier(code, v, seen);
  return 'none';
}

function boundOfLiteral(code: string, body: string, seen: ReadonlySet<string>): Bound {
  return splitArgs(body).reduce<Bound>((state, entry) => {
    const spread = /^\.\.\.(.*)$/s.exec(entry);
    return spread
      ? afterSpread(code, unwrap(spread[1]!), state, seen)
      : afterProperty(entry, state);
  }, 'none');
}

/** The bound after `...inner`: one that sets no timeout leaves `state`; one that may hide a void one fails closed. */
function afterSpread(code: string, inner: string, state: Bound, seen: ReadonlySet<string>): Bound {
  const b = boundOf(code, inner, seen);
  if (b !== 'none') return b;
  return inner.startsWith('{') ? state : 'void';
}

/** The bound after a `key: value` (or shorthand) property. */
function afterProperty(entry: string, state: Bound): Bound {
  if (entry === 'timeout') return 'bounded';
  const keyed = /^(timeout)?\s*:\s*(.*)$/s.exec(entry);
  if (!keyed) return state;
  const isVoid = isVoidTimeout(keyed[2]!);
  if (keyed[1]) return isVoid ? 'void' : 'bounded';
  // A quoted key is masked blank; it may be `'timeout'`, so a void value voids the bound.
  return isVoid ? 'void' : state;
}

/** Start of the right-hand side of each assignment to `name` (declaration or plain). */
function assignmentsTo(code: string, ident: string): string[] {
  const name = ident.replace(/\$/g, '\\$');
  const rhs: string[] = [];
  const re = new RegExp(
    `(?:\\b(?:const|let|var)\\s+${name}\\b[^=;]*|(?<![.\\w$])${name}\\s*)=(?![=>])`,
    'g'
  );
  for (const m of code.matchAll(re)) rhs.push(expressionAt(code, m.index + m[0].length));
  return rhs;
}

/** The expression starting at `i`, up to a top-level `;`, `,`, `)` or line end. */
function expressionAt(code: string, i: number): string {
  let depth = 0;
  let k = i;
  for (; k < code.length; k++) {
    const c = code[k]!;
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) {
      if (depth === 0) break;
      depth--;
    } else if (depth === 0 && (c === ';' || c === ',' || c === '\n') && code.slice(i, k).trim()) {
      break;
    }
  }
  return code.slice(i, k).trim();
}

/**
 * Resolve `name` through every assignment in the file, since a text scan cannot
 * tell which scope a call sees: every one must be bounded, and no write may
 * remove or void its `timeout` (`name.timeout = 0`, `delete name.timeout`,
 * `name[key] = ...`, `Object.assign(name, ...)`). A name with no assignment (a
 * parameter, an import) is not visible and fails closed.
 */
function boundOfIdentifier(code: string, name: string, seen: ReadonlySet<string>): Bound {
  const rhs = seen.has(name) ? [] : assignmentsTo(code, name);
  if (rhs.length === 0) return 'none';
  if (voidingWrite(code, name)) return 'void';
  const next = new Set(seen).add(name);
  const bounds = rhs.map((r) => boundOf(code, r, next));
  if (bounds.every((b) => b === 'bounded')) return 'bounded';
  return bounds.includes('void') ? 'void' : 'none';
}

/** Whether a write to `name` may remove or void its `timeout` after it is assigned. */
function voidingWrite(code: string, ident: string): boolean {
  const name = ident.replace(/\$/g, '\\$');
  const writes = new RegExp(
    `(?<![.\\w$])${name}\\s*(?:\\.\\s*timeout\\s*=(?![=>])\\s*([^;\\n]*)|\\[[^\\]]*\\]\\s*=(?![=>]))|` +
      `\\bdelete\\s+${name}\\b|\\bObject\\.assign\\s*\\(\\s*${name}\\b`,
    'g'
  );
  return [...code.matchAll(writes)].some((w) => w[1] === undefined || isVoidTimeout(w[1]));
}

/** The options argument of a spawn call, or null when it passes none. */
function optionsArg(name: string, args: string[]): string | null {
  const optionsIndex = name === 'execSync' ? 1 : 2;
  if (args.length - 1 === optionsIndex) return args[optionsIndex]!;
  // `execFileSync(file, options)` / `spawnSync(cmd, options)`: args omitted.
  if (name !== 'execSync' && args.length === 2 && unwrap(args[1]!).startsWith('{')) return args[1]!;
  return null;
}

/**
 * Whether a spawn call is bounded: its options argument (only that argument,
 * and only its top level) sets a real `timeout` or spreads `SPAWN_BOUND`.
 */
function isBoundedCall(code: string, name: string, inner: string): boolean {
  const options = optionsArg(name, splitArgs(inner));
  return options !== null && boundOf(code, options, new Set()) === 'bounded';
}

/** Find real synchronous spawns in `src` that are not bounded by a real `timeout`. */
function findUnboundedSpawns(src: string, label: string): Unbounded[] {
  const code = maskNonCode(src);
  const lines = src.split('\n');
  const aliases = spawnAliases(code, src);
  const callee = new RegExp(
    `\\b(${SYNC_SPAWN_NAMES.join('|')})\\s*\\(` +
      (aliases.size ? `|(?<![.\\w$])(${[...aliases.keys()].join('|')})\\s*\\(` : ''),
    'g'
  );
  const found: Unbounded[] = [];
  for (const m of code.matchAll(callee)) {
    // Skip declarations and imports: `function execSync(`, `import { execSync }`.
    if (/(function|import\s*\{[^}]*)\s*$/.test(code.slice(Math.max(0, m.index - 30), m.index))) {
      continue;
    }
    const name = m[1] ?? aliases.get(m[2]!)!; // an alias: read it as the spawn it binds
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
    // Second review round (#2764 follow-up): each of these passed the guard above.
    [
      'an options variable reassigned without a timeout',
      "let opts = { cwd, timeout: 1000 };\nopts = { cwd };\nexecFileSync('git', a, opts);",
    ],
    [
      'an options variable whose timeout is zeroed after declaration',
      "const opts = { cwd, timeout: 1000 };\nopts.timeout = 0;\nexecFileSync('git', a, opts);",
    ],
    [
      'an options variable whose timeout is deleted',
      "const opts = { cwd, timeout: 1000 };\ndelete opts.timeout;\nexecFileSync('git', a, opts);",
    ],
    [
      'an options variable built by a call',
      "const opts = makeOpts();\nexecFileSync('git', a, opts);",
    ],
    [
      'an options variable built by Object.assign',
      "const opts = Object.assign({}, base);\nexecFileSync('git', a, opts);",
    ],
    ['an unresolvable options parameter', "execFileSync('git', a, opts);"],
    ['timeout: 0 as number', "execFileSync('git', a, { cwd, timeout: 0 as number });"],
    ['timeout: (0)', "execFileSync('git', a, { cwd, timeout: (0) });"],
    [
      'a timeout nested inside another option',
      "execFileSync('git', a, { cwd, env: { timeout: 5 } });",
    ],
    ['a timeout in a non-options argument', "execFileSync('git', build({ timeout: 5 }), { cwd });"],
    ['a timeout in the args of execSync', 'execSync(cmd({ timeout: 5 }));'],
    [
      'a postfix decrement division before the call on the same line',
      "const h = n-- / 2; execSync('ls', { cwd }); const q = h / 2;",
    ],
    [
      'a division by a keyword-named property before the call on the same line',
      "const h = o.in / 2; execSync('ls', { cwd }); const q = h / 2;",
    ],
  ])('flags %s', (_case, src) => {
    expect(findUnboundedSpawns(src, 'f')).toHaveLength(1);
  });

  // A text scan cannot see scope, so a name is resolved through EVERY assignment
  // to it in the file. The bounded twin is flagged too: rename one or bound both.
  it('flags an options variable shadowed in a later block without a timeout', () => {
    const src = [
      "it('a', () => {",
      '  const opts = { cwd, timeout: 1000 };',
      "  execFileSync('git', a, opts);",
      '});',
      "it('b', () => {",
      '  const opts = { cwd };',
      "  execFileSync('git', a, opts);",
      '});',
    ].join('\n');
    expect(findUnboundedSpawns(src, 'f').map((u) => u.site)).toContain('f:7');
  });

  it.each([
    [
      'an options variable that sets a timeout',
      "const opts = { cwd, timeout: 5_000 };\nexecFileSync('git', a, opts);",
    ],
    [
      'an unresolvable options parameter with an opt-out',
      "// spawn-bound: every caller passes SPAWN_BOUND\nexecFileSync('git', a, opts);",
    ],
    [
      'an options variable bounded in every declaration and reassignment',
      "it('a', () => {\n  const opts = { cwd, timeout: 1000 };\n  execFileSync('git', a, opts);\n});\n" +
        "let opts = { ...SPAWN_BOUND };\nopts = { ...SPAWN_BOUND, cwd };\nopts.timeout = 5_000;\nexecFileSync('git', a, opts);",
    ],
    [
      'an options variable whose name contains $',
      "const $opts = { ...SPAWN_BOUND };\nexecFileSync('git', a, $opts);",
    ],
    ['a timeout cast to number', "execFileSync('git', a, { cwd, timeout: 1000 as number });"],
    ['execFileSync with options and no args', "execFileSync('git', { ...SPAWN_BOUND, cwd });"],
    [
      'a void timeout overridden by a later shared bound',
      "execSync('ls', { timeout: 0, ...SPAWN_BOUND });",
    ],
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
