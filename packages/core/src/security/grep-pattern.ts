/**
 * Recognises a grep pattern that looks like a secret assignment.
 *
 * In `grep '^API_KEY=' .env` the quote after `=` closes the pattern, but the
 * hardcoded-secret rules read it as the start of a value. Excusing that match also
 * excuses its line, so this module checks that the rest of the line cannot hold a
 * secret. It lists what is harmless and distrusts everything else, because a
 * secret can be any text.
 */

const REFERENCE = String.raw`\$\{\{[\s\w.-]*\}\}|\$\{\w+\}|\$(?:[A-Za-z_]\w*|\d)`;

/**
 * A `$VAR` / `${VAR}` / `${{ secrets.X }}` reference. `${VAR:-default}` and
 * `${{ secrets.X || 'default' }}` are not: they can hold a literal.
 */
const PLAIN_REFERENCE = new RegExp(REFERENCE, 'g');

/** An escaped character, a quoted string (group 1: a double-quoted body), or a reference. */
const SHELL_TOKEN = new RegExp(String.raw`\\.|"((?:\\.|[^"\\])*)"|'[^']*'|${REFERENCE}`, 'g');

/** What ends one command and starts the next. `2>&1`, `<&3` and `&>` are redirects. */
const COMMAND_SEPARATOR = /(\|\|?|&&|(?<![<>])&(?!>)|[;()`])/;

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
  /^(?:\$+|__|[:,]|\d{1,3}(?:[,-]\d{0,3})?|-[a-z]{1,3}[=:,]?[\d,-]{0,8}\$*|-\d{1,3}|--[a-z-]{1,30}(?:=\d{1,3})?|\d?[<>]&\d|\d?>>?|&>|<|!?==?|!|\]\]?)$/i;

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
const REFERENCE_LABEL = /^(?:[A-Z][A-Z_]*=)?$/;

/** True when a quoted string holds no value. `doubleQuoted` is its body when `"` quotes it. */
function isEmptyOfValue(body: string, doubleQuoted: string | undefined): boolean {
  if (EMPTY_STRING_BODY.test(body)) return true;
  // Single quotes do not expand, so `'Tr$ecret'` is a literal.
  if (doubleQuoted === undefined) return !body.includes('$') && isFilePath(body);
  return (
    isFilePath(doubleQuoted.replace(PLAIN_REFERENCE, '$')) ||
    // Trim first: `\s*` on both sides of an optional label takes quadratic time.
    REFERENCE_LABEL.test(doubleQuoted.replace(PLAIN_REFERENCE, '').trim())
  );
}

/**
 * Replaces each reference, and each quoted string that holds no value, with `$`,
 * and every other quoted string with `"`, so that quoted text is never read as
 * shell syntax. One pass: a second could read `"$A"text`, masked as `$text`, as
 * a reference.
 */
function maskLine(text: string): string {
  return text.replace(SHELL_TOKEN, (token, doubleQuoted?: string) => {
    if (token.startsWith('\\')) return '__';
    if (token.startsWith('$')) return '$';
    return isEmptyOfValue(token.slice(1, -1), doubleQuoted) ? '$' : '"';
  });
}

/** True when the command after `separator` cannot put a literal anywhere. */
function isHarmlessCommand(separator: string, rest: string): boolean {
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

/** True when every command on the line only reads. */
function onlyReads(text: string): boolean {
  // `split` keeps the separators, so parts alternate: command, separator, command…
  const parts = maskLine(text).split(COMMAND_SEPARATOR);
  return parts.every((part, i) => i % 2 === 1 || isHarmlessCommand(parts[i - 1] ?? '', part));
}

/** A string still open at some index: its quote character and where it opened. */
export interface OpenQuote {
  quote: '"' | "'";
  at: number;
}

/**
 * One line read as shell: which quoted string, if any, is open at an index, and
 * whether its commands only read.
 * Backslash escapes count outside single quotes; inside single quotes nothing
 * is escaped, as in shell. A heuristic: one line, no heredocs.
 *
 * Stateful so that a caller asking about increasing indices walks the line once
 * in total. Re-walking from 0 per match was quadratic on a long line of
 * repeated grep patterns.
 */
export class ShellLine {
  private pos = 0;
  private readOnlyCache: boolean | undefined;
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

  /** True when every command on the line only reads, so none can hold a literal. */
  get isReadOnly(): boolean {
    this.readOnlyCache ??= onlyReads(this.text);
    return this.readOnlyCache;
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
 *  - **The enclosing string is `^` plus the name.** `ShellLine` reads
 *    shell quoting, so a contraction, regex literal or template literal earlier
 *    on the line looks like an open string, and trusting it alone would excuse
 *    a real literal that follows.
 *  - **The word ends at the closing quote.** Shell joins adjacent text into one
 *    word, so `docker run -e 'API_KEY='hunter2…` assigns the secret that
 *    follows the quote.
 *  - **`grep` runs it.** Anything else may be storing the text.
 *  - **Every other command on the line only reads.** The pattern may be harmless
 *    and the line not: a common next step is `|| echo` of the name with a real
 *    value, appended to the same file. This looks at the commands, not at whether
 *    the text resembles a secret, because a password can be any text.
 */
export function isHarmlessGrepPattern(
  line: ShellLine,
  nameIndex: number,
  quoteIndex: number
): boolean {
  const { text } = line;
  const open = line.openAt(nameIndex);
  if (open === null || text[quoteIndex] !== open.quote) return false;
  if (!WORD_END.test(text.charAt(quoteIndex + 1))) return false;
  if (!PATTERN_PREFIX.test(text.slice(open.at + 1, nameIndex))) return false;
  if (!GREP_COMMAND.test(text.slice(Math.max(0, open.at - GREP_LOOKBEHIND), open.at))) return false;
  return line.isReadOnly;
}
