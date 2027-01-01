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

/** A quoted run of 8+ key characters with both a letter and a digit. */
const QUOTED_KEY = /(['"])(?=[\w+=-]*\d)(?=[\w+=-]*[a-z])[\w+=-]{8,}\1/gi;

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
  private lastLiteral: number | undefined;
  private open: OpenQuote | null = null;

  constructor(private readonly text: string) {}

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

  /** True when a quoted, key-like literal (letters AND digits) starts after `index`. */
  hasLiteralAfter(index: number): boolean {
    this.lastLiteral ??= [...this.text.matchAll(QUOTED_KEY)].at(-1)?.index ?? -1;
    return this.lastLiteral > index;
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
 * Missing a secret is worse than a false positive, so three more things must hold:
 *
 *  - **The enclosing string is `^` plus the name.** `QuoteTracker` reads
 *    shell quoting, so a contraction, regex literal or template literal earlier
 *    on the line looks like an open string, and trusting it alone would excuse
 *    a real literal that follows.
 *  - **The word ends at the closing quote.** Shell joins adjacent text into one
 *    word, so `docker run -e 'API_KEY='hunter2…` assigns the secret that
 *    follows the quote.
 *  - **No key-like literal follows on the line.** In
 *    `$(grep '^API_KEY=' .env || echo "<secret>")` the pattern is harmless but
 *    the line is not.
 */
export function quoteClosesEnclosingString(
  text: string,
  nameIndex: number,
  quoteIndex: number,
  tracker: QuoteTracker = new QuoteTracker(text)
): boolean {
  const open = tracker.openAt(nameIndex);
  if (open === null || text[quoteIndex] !== open.quote) return false;
  if (!WORD_END.test(text.charAt(quoteIndex + 1))) return false;
  if (!PATTERN_PREFIX.test(text.slice(open.at + 1, nameIndex))) return false;
  return !tracker.hasLiteralAfter(quoteIndex);
}

/** The quote that opens the value of a matched secret assignment. */
const VALUE_OPENER = /[:=]\s*['"]/;

/**
 * The first match of a secret rule's `pattern` on the line that embeds a
 * literal, or `null`. Skipped, with the search resuming after each: a match
 * whose quote merely closes a grep pattern (`quoteClosesEnclosingString`), and
 * a value that is only a reference (`isReferenceOnlySecretValue`). Returns the
 * matched text.
 */
export function firstLiteralSecretMatch(pattern: RegExp, text: string): string | null {
  const tracker = new QuoteTracker(text);
  for (let from = 0; from < text.length; ) {
    pattern.lastIndex = 0;
    const m = pattern.exec(text.slice(from));
    if (!m) return null;
    const at = from + m.index;
    const opener = VALUE_OPENER.exec(m[0]);
    const quoteIndex = opener ? at + opener.index + opener[0].length - 1 : -1;
    if (quoteIndex >= 0 && quoteClosesEnclosingString(text, at, quoteIndex, tracker)) {
      from = at + 1;
      continue;
    }
    const value = extractQuotedSecretValue(m[0]);
    if (value === null || !isReferenceOnlySecretValue(value)) return m[0];
    from = at + m[0].length;
  }
  return null;
}
