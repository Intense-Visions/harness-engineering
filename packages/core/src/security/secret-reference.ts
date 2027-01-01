/**
 * A "hardcoded secret" finding is only genuine when the matched value is a
 * literal. Both the deterministic secret rules (SEC-SEC-*) and the heuristic
 * review-tier secret detector match assignment shapes like `TOKEN="..."`, and
 * both mis-fire when the right-hand side is a *reference* rather than a literal:
 *
 *  - a shell/env variable: `$NAME`, `${NAME}`, `${NAME:-default}`
 *  - a CI expression: `${{ secrets.X }}`, `${{ env.X }}`, `${{ vars.X }}`, or
 *    any `${{ ... }}`
 *  - a command substitution: `$( ... )` or a backtick `` ` ... ` `` — the value
 *    is the command's runtime output, so no secret literal is assigned in source
 *    (`GH_TOKEN="$(gh auth token)"`)
 *
 * These reference forms appear on essentially every CI workflow line that wires
 * a secret into an env var (`GH_TOKEN="$AUTOAPPROVE_PAT"`,
 * `TOKEN: "${{ secrets.FOO }}"`). Nothing is embedded in source there — the real
 * secret is resolved at runtime from the environment or the CI secret store — so
 * reporting it as a leaked literal is a false positive that blocks unrelated PRs.
 * This module decides whether an extracted value is reference-only.
 *
 * It also recognises a grep pattern (`grep '^TOKEN=' .env`), whose closing quote
 * the same rules mistake for the start of a value, and holds the one search loop
 * (`hasLiteralSecret`) that both detectors use.
 */

// CI expression: `${{ ... }}` (secrets / env / vars / anything). The inner
// class excludes braces so the whole `${{ … }}` is consumed as one token rather
// than leaving a stray `}` behind.
const CI_EXPRESSION = /\$\{\{[^{}]*\}\}/g;
// Shell/env brace form: `${NAME}`, `${NAME:-default}`, `${NAME#glob}`, …
const SHELL_BRACE_VAR = /\$\{[^{}]*\}/g;
// Shell/env bare form: `$NAME`.
const SHELL_BARE_VAR = /\$[A-Za-z_][A-Za-z0-9_]*/g;
// Command substitution, single level: `$( ... )`. The value is produced by
// running the command at runtime — nothing is embedded in source. The inner
// class excludes parens so a single level is consumed whole; a nested
// substitution (`$(a $(b))`) is deliberately NOT fully consumed, leaving
// residue so the conservative branch keeps it flagged.
const COMMAND_SUBSTITUTION = /\$\([^()]*\)/g;
// Backtick command substitution: `` ` ... ` ``. Same runtime-output rationale.
const BACKTICK_SUBSTITUTION = /`[^`]*`/g;

/**
 * True when `value` (the extracted right-hand side of a secret-shaped
 * assignment) carries no literal secret material — i.e. it is composed solely of
 * variable/expression references plus surrounding punctuation and whitespace.
 *
 * Order matters: `${{ … }}` is stripped before `${ … }` so the CI-expression
 * form is consumed whole rather than leaving a stray `{ … }`. After every
 * reference form is removed, a genuine literal leaves alphanumeric residue
 * (`sk-ant-...` → `skant...`), whereas a pure reference leaves none. A partial
 * literal such as `prefix-${VAR}` deliberately keeps its `prefix` residue and is
 * therefore NOT treated as reference-only — the conservative choice keeps real
 * secret detection intact.
 *
 * Command substitution is stripped whole, so `"$(gh auth token)"` is
 * reference-only. Two conservative boundaries follow from that, both favoring a
 * false positive over a false negative:
 *  - a mixed value keeps its literal residue and stays flagged
 *    (`"$(id)-sk-ant-live"` → `-skantlive`);
 *  - a literal placed *inside* a command substitution (`"$(echo sk-ant-x)"`) is
 *    treated as reference-only. This is accepted: a command substitution assigns
 *    the command's runtime output, not a static literal, and a directly written
 *    literal is still caught — the entropy/gitleaks tiers backstop the
 *    adversarial `echo`-a-secret shape.
 */
export function isReferenceOnlySecretValue(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed === '') return false;
  const withoutRefs = trimmed
    .replace(CI_EXPRESSION, '')
    .replace(COMMAND_SUBSTITUTION, '')
    .replace(BACKTICK_SUBSTITUTION, '')
    .replace(SHELL_BRACE_VAR, '')
    .replace(SHELL_BARE_VAR, '');
  return !/[A-Za-z0-9]/.test(withoutRefs);
}

/**
 * Body of a quoted string: characters up to the *matching* close quote.
 *
 * Two properties matter, and getting either wrong truncates the value:
 *
 *  - **Quote-type aware.** `(?!\1)` lets the opposite quote appear inside, so
 *    `"$(sed -n 's/^TOKEN=//p' .env)"` yields the whole command substitution
 *    rather than stopping at the inner `'`. A class like `[^'"]` stops at the
 *    first quote of *either* type.
 *  - **Escape aware.** `\\.` consumes `\"` as one unit, so
 *    `"${TOKEN#\"}"` yields the whole brace expansion rather than stopping at
 *    the escaped quote.
 *
 * Truncation is what makes this a correctness bug rather than cosmetics: a
 * half-captured `$(sed -n ` or `${TOKEN#\` is no longer recognizable as a
 * reference, so `isReferenceOnlySecretValue` sees literal residue and the line
 * is reported as a hardcoded secret (capwell#1372).
 */
const QUOTED_BODY = /(['"])((?:\\.|(?!\1)[^\\])*)\1/;

/**
 * Extract the quoted value from a matched secret assignment, e.g.
 * `TOKEN="$AUTOAPPROVE_PAT"` → `$AUTOAPPROVE_PAT`. Returns `null` when the match
 * carries no quoted value, so callers treat unquoted/bare-token matches (which
 * the reference forms never produce) as literals rather than suppressing them.
 */
export function extractQuotedSecretValue(matchText: string): string | null {
  const m = QUOTED_BODY.exec(matchText);
  return m ? (m[2] ?? '') : null;
}

/** A `$VAR` / `${VAR}` / `${{ … }}` reference. `${VAR:-default}` is not one: it can hold a literal. */
const PLAIN_REFERENCE = /\$\{\{[^{}]*\}\}|\$\{\w+\}|\$(?:[a-z_]\w*|\d)/gi;

/** An escaped character, or a quoted string (group 1: a double-quoted body). */
const ESCAPE_OR_STRING = /\\.|"((?:\\.|[^"\\])*)"|'[^']*'/g;

/**
 * Where a command can start on a line, with the text up to the next such point
 * in group 2. `2>&1` and `&>` are redirects, not separators. The bound keeps long
 * lines linear; a command that reaches it is not trusted.
 */
const COMMAND_START =
  /(^|\|\|?|&&|(?<![<>])&(?!>)|;|\(|\)|`|<<|(?<=\s)#)(?=((?:>&|&>|[^|&;()`]){0,300}))/g;
const MAX_COMMAND = 300;

/** What may precede a command: a comment or list marker, a workflow `run:` key, shell keywords. */
const COMMAND_PREFIX =
  /^(?:(?:\*|\/\/|#|-)\s+)?(?:run:\s+)?(?:(?:!|if|elif|while|until|then|do|else)(?:\s+|$))*/;

/** Commands that only read, print or stop. Their arguments must be harmless too. */
const READ_ONLY_COMMAND =
  /^(?:[ef]?grep|cut|head|tail|tr|sort|uniq|wc|cat|awk|echo|printf|true|false|:|fi|done|continue|break|exit|return|\[\[?)$/;

/**
 * An argument that holds no value, once `maskLine` has run. This lists what is
 * harmless, because a secret can be any text: masked references (`$`) and escapes
 * (`_`), a short number or range, an option (`-f2-`, `-d=`, `--max-count=1`), a redirect,
 * or a `[ … ]` operator. Files are `isFilePath`.
 */
const HARMLESS_ARGUMENT =
  /^(?:\$+|__|[:,]|\d{1,3}(?:[,-]\d{0,3})?|-[a-z]{1,3}[=:,]?[\d,-]{0,8}|--[a-z-]{1,30}(?:=\d{1,3})?|\d?>&\d|\d?>>?|&>|<|!?==?|!|\]\]?)$/i;

/** A lowercase path to a dotenv or config file, or `/dev/null`, perhaps after a redirect. */
const FILE_PATH =
  /^(?:\$*(?:\d?>>?|&>|<))?(?:\/dev\/null|[$a-z./_-]*\.(?:env(?:\.[a-z]+)*|ya?ml|json|toml|ini|conf|properties|txt))$/;

/** `FILE_PATH` can backtrack, so longer text is not tried. */
const MAX_PATH = 100;

function isFilePath(text: string): boolean {
  return text.length <= MAX_PATH && FILE_PATH.test(text);
}

/** An assignment of references only, once `maskLine` has run: `X=$$$`. */
const REFERENCE_ASSIGNMENT = /^(?:(?:export|local|readonly)\s+)?[a-z_]\w*=\$*$/i;

/** Quoted text that holds no value: empty, one character (`'='`), `^NAME=`, or an awk `{print $2}`. */
const EMPTY_STRING_BODY = /^(?:\\?.|\^[\w.-]*[=:]|\{\s*print \$\d+;?\s*\})?$/;

/** What may stand beside the references in a double-quoted string: `"API_KEY=$API_KEY"`. */
const REFERENCE_LABEL = /^\s*(?:[A-Z][A-Z_]*=)?\s*$/;

/**
 * Replaces, at equal length, each reference (and each quoted string that holds
 * only references or no value) with `$`, and every other quoted string with `"`,
 * so that quoted text is never read as shell syntax.
 */
function maskLine(text: string): string {
  const fill = (s: string, c: string) => c.repeat(s.length);
  return text
    .replace(ESCAPE_OR_STRING, (s, doubleQuoted?: string) => {
      if (s.startsWith('\\')) return fill(s, '_');
      const holdsNoValue =
        EMPTY_STRING_BODY.test(s.slice(1, -1)) ||
        // Single quotes do not expand, so `'Tr$ecret'` is a literal.
        isFilePath(
          doubleQuoted?.replace(PLAIN_REFERENCE, '$') ?? s.slice(1, -1).replace('$', '\\')
        ) ||
        (doubleQuoted !== undefined &&
          REFERENCE_LABEL.test(doubleQuoted.replace(PLAIN_REFERENCE, '')));
      return fill(s, holdsNoValue ? '$' : '"');
    })
    .replace(PLAIN_REFERENCE, (s) => fill(s, '$'));
}

/** True when the command after `separator` cannot put a literal anywhere. */
function isHarmlessCommand(separator: string, rest: string): boolean {
  if (separator === '<<' || separator === '#' || rest.length >= MAX_COMMAND) return false;
  // After `)` come the remaining arguments of the outer command, not a command.
  if (separator === ')') return /^[$\s]*$/.test(rest);
  const command = rest.trim().replace(COMMAND_PREFIX, '');
  if (command === '' || REFERENCE_ASSIGNMENT.test(command)) return true;
  const [name = '', ...args] = command.split(/\s+/);
  return (
    (READ_ONLY_COMMAND.test(name) || /^\$+$/.test(name)) &&
    args.every((arg) => HARMLESS_ARGUMENT.test(arg) || isFilePath(arg))
  );
}

/** A string still open at some index: its quote character and where it opened. */
export interface OpenQuote {
  quote: '"' | "'";
  at: number;
}

/**
 * Tracks which quoted string, if any, is open at an index of a single line.
 * Backslash escapes count outside single quotes; inside single quotes nothing
 * is escaped, as in shell. A heuristic: one line, no heredocs.
 *
 * Stateful so that a caller asking about increasing indices walks the line once
 * in total. Re-walking from 0 per match was quadratic on a long line of
 * repeated grep patterns.
 */
export class QuoteTracker {
  private pos = 0;
  private onlyReadsCache: boolean | undefined;
  private open: OpenQuote | null = null;

  constructor(readonly text: string) {}

  openAt(index: number): OpenQuote | null {
    if (index < this.pos) {
      this.pos = 0;
      this.open = null;
    }
    for (; this.pos < index; this.pos++) {
      const c = this.text[this.pos];
      if (c === '\\' && this.open?.quote !== "'") this.pos++;
      else if (c === '"' || c === "'") this.toggle(c);
    }
    return this.open;
  }

  /** True when every command on the line only reads (`isHarmlessCommand`). */
  onlyReads(): boolean {
    this.onlyReadsCache ??= [...maskLine(this.text).matchAll(COMMAND_START)].every((m) =>
      isHarmlessCommand(m[1] ?? '', m[2] ?? '')
    );
    return this.onlyReadsCache;
  }

  private toggle(quote: '"' | "'"): void {
    if (this.open === null) this.open = { quote, at: this.pos };
    else if (this.open.quote === quote) this.open = null;
  }
}

/**
 * What a grep pattern puts between its opening quote and the matched name: a
 * `^` anchor, then perhaps a name prefix (`EXPO_`). The anchor is required: a
 * bare `'API_KEY='` is as likely to be half of `'API_KEY=' + "<secret>"`.
 */
const PATTERN_PREFIX = /^\^[\w.-]*$/;

/** The text before a grep pattern: `grep`, then its options, in the same command. */
const GREP_COMMAND = /(?:^|[\s|;&(`])[ef]?grep\s[^|;&()`]*$/;

/** How far back to look for that `grep`; a bound keeps long lines linear. */
const GREP_LOOKBEHIND = 200;

/** What may follow a shell word's closing quote: the word ends there. */
const WORD_END = /^[\s;|&)>]?$/;

/**
 * True when a secret-assignment match starting at `nameIndex` sits inside an
 * already-open string AND the quote after its `=`/`:` (at `quoteIndex`) is that
 * string's quote character. That quote then CLOSES the enclosing string rather
 * than opening a value: `grep '^API_KEY=' .env` is a pattern, not an assignment
 * (capwell#3311). A value quoted with the OTHER character is still a nested
 * literal (`echo "API_KEY='…'"`) and is not excused.
 *
 * Missing a secret is worse than a false positive, so four more things must hold:
 *
 *  - **The enclosing string is `^` plus the name.** `QuoteTracker` reads
 *    shell quoting, so a contraction, regex literal or template literal earlier
 *    on the line looks like an open string, and trusting it alone would excuse
 *    a real literal that follows.
 *  - **The word ends at the closing quote.** Shell joins adjacent text into one
 *    word, so `docker run -e 'API_KEY='hunter2…` assigns the secret that
 *    follows the quote.
 *  - **`grep` runs it.** Anything else may be storing the text.
 *  - **Every other command on the line only reads.** In
 *    `grep -q '^API_KEY=' .env || echo 'API_KEY=<secret>' >> .env` the pattern is
 *    harmless but the line is not. This looks at the commands, not at whether
 *    the text resembles a secret, because a password can be any text.
 */
export function isHarmlessGrepPattern(
  tracker: QuoteTracker,
  nameIndex: number,
  quoteIndex: number
): boolean {
  const { text } = tracker;
  const open = tracker.openAt(nameIndex);
  if (open === null || text[quoteIndex] !== open.quote) return false;
  if (!WORD_END.test(text.charAt(quoteIndex + 1))) return false;
  if (!PATTERN_PREFIX.test(text.slice(open.at + 1, nameIndex))) return false;
  if (!GREP_COMMAND.test(text.slice(Math.max(0, open.at - GREP_LOOKBEHIND), open.at))) return false;
  return tracker.onlyReads();
}

/** The quote that opens the value of a matched secret assignment. */
const VALUE_OPENER = /[:=]\s*['"]/;

/**
 * True when a secret `pattern` matches a literal on the line. Skipped, with the
 * search resuming after each: a match whose quote merely closes a grep pattern
 * (`isHarmlessGrepPattern`), and a value that is only a reference
 * (`isReferenceOnlySecretValue`), which is resolved at runtime rather than
 * embedded in source. `valueOf` reads the value from a match; `null` means the
 * match has no quoted value and counts as a literal.
 */
export function hasLiteralSecret(
  pattern: RegExp,
  text: string,
  valueOf: (match: RegExpExecArray) => string | null = (m) => extractQuotedSecretValue(m[0])
): boolean {
  const tracker = new QuoteTracker(text);
  let search = pattern;
  for (let from = 0; from < text.length; ) {
    search.lastIndex = from;
    const m = search.exec(text);
    if (!m) return false;
    // Only a global pattern resumes at `lastIndex`. Slicing the text instead
    // would be quadratic, and would move `^` and `\b`.
    if (!search.global) search = new RegExp(pattern.source, `${pattern.flags}g`);
    const at = m.index;
    const opener = VALUE_OPENER.exec(m[0]);
    const quoteIndex = opener ? at + opener.index + opener[0].length - 1 : -1;
    if (quoteIndex >= 0 && isHarmlessGrepPattern(tracker, at, quoteIndex)) {
      from = at + 1;
      continue;
    }
    const value = valueOf(m);
    if (value === null || !isReferenceOnlySecretValue(value)) return true;
    from = at + m[0].length;
  }
  return false;
}
