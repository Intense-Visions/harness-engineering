/**
 * Monolith write-preservation guard (#839).
 *
 * `serializeRoadmap` emits ONLY the fields `parseRoadmap` models, each on a single
 * line. A whole-file rewrite of a hand-authored single-file roadmap therefore silently
 * discards everything the parser does not capture: continuation lines of a
 * multi-line field body, `- **Key:**` bullets whose key is not modeled (e.g.
 * `- **Issue:**` links), `>` blockquote intros, HTML comments, and any other
 * prose. This module detects that unpreservable content so the monolith store can
 * refuse the destructive write instead of losing it.
 */
// The `## Assignment History` heading is owned by `./assignment-history`, the
// single source of truth shared with that section's emitter and both readers.
import { ASSIGNMENT_HISTORY_HEADING } from './assignment-history';

/**
 * Field keys the roadmap model round-trips. Source of truth is
 * `parseFeatureBlock` in `./parse` (which reads exactly these keys, including the
 * `Blocked by`/`Plans` input aliases the serializer canonicalizes to
 * `Blockers`/`Plan`). Kept in sync by `preservation.test.ts`, which asserts that
 * `findUnpreservedLines(serializeRoadmap(...))` is empty for representative
 * roadmaps — so a new serialized field fails that test until it is added here.
 */
const MODELED_FIELD_KEYS: ReadonlySet<string> = new Set([
  'Status',
  'Spec',
  'Summary',
  'Blockers',
  'Blocked by',
  'Plan',
  'Plans',
  'Assignee',
  'Priority',
  'External-ID',
  'Initiative',
  'Updated-At',
]);

/**
 * Field keys modeled ONLY inside the `## Assignment History` section (#1811),
 * where a record is four `- **Key:** value` bullets reusing the feature-row line
 * grammar. (`Assignee` is the fourth; it is already modeled document-wide above
 * because a feature row carries it too.)
 *
 * These are deliberately section-scoped rather than merged into
 * {@link MODELED_FIELD_KEYS}: `parseFeatureBlock` does NOT read `Feature`,
 * `Action` or `Date`, so a hand-authored `- **Date:** …` bullet inside a FEATURE
 * block is dropped by a `serializeRoadmap` rewrite exactly like the `- **Issue:**`
 * bullet this guard was built to catch (#839). Declaring them preservable
 * everywhere let that loss through silently.
 */
const HISTORY_ONLY_FIELD_KEYS: ReadonlySet<string> = new Set(['Feature', 'Action', 'Date']);

/** A source line whose content a monolith rewrite would drop. */
export interface UnpreservedLine {
  /** 1-based line number in the original document. */
  line: number;
  /** The line's text (trailing whitespace trimmed). */
  text: string;
}

/**
 * Return the lines of `markdown` that a `serializeRoadmap` rewrite would silently
 * drop. A line is preservable iff it is frontmatter (regenerated from the model),
 * part of the preamble (everything before the first `## ` heading, which the model
 * now carries verbatim — #1328), blank, an H1 title, an H2/H3 heading, a legacy
 * assignment-history table row, or a single-line modeled `- **Key:** …` field
 * (which now includes the `Feature`/`Action`/`Date` bullets an assignment-history
 * record is written as, #1811).
 * Everything else — multi-line field
 * continuations, unmodeled bullets, blockquotes, comments, arbitrary prose — is
 * reported. An empty result means the document round-trips without content loss.
 *
 * H1 / heading-prefix / frontmatter differences are treated as preservable: the
 * serializer canonicalizes the title to `# Roadmap` and strips `Milestone:`/
 * `Feature:` prefixes, and it rewrites frontmatter timestamps — all cosmetic,
 * single-line normalizations the reporter explicitly did not count as loss. The
 * guard fires only on the catastrophic body loss (#839): dropped prose, Issue
 * bullets, blockquote intros, and truncated multi-line summaries.
 *
 * Patterns are anchored at column 0 to mirror `parseRoadmap`'s own anchoring: an
 * indented `  ### x` or `  - **Status:** x` is NOT parsed as a heading/field and
 * so is (correctly) reported as unpreserved.
 */
export function findUnpreservedLines(markdown: string): UnpreservedLine[] {
  const lines = markdown.split('\n');
  const lost: UnpreservedLine[] = [];

  let inFrontmatter = false;
  let frontmatterDone = false;
  /** Past the first `## ` heading — before it the lines are the modeled preamble. */
  let inBody = false;
  /** Inside the `## Assignment History` section, where the record bullets live. */
  let inHistory = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const text = line.replace(/\s+$/, '');
    const trimmed = line.trim();

    // Frontmatter fence: the opening `---` on line 0 through the next `---`. Every
    // frontmatter line is regenerated from the model, so none can be "lost".
    if (!frontmatterDone) {
      if (i === 0 && trimmed === '---') {
        inFrontmatter = true;
        continue;
      }
      if (inFrontmatter) {
        if (trimmed === '---') {
          inFrontmatter = false;
          frontmatterDone = true;
        }
        continue;
      }
      // No frontmatter fence at all: begin body classification immediately.
      frontmatterDone = true;
    }

    // Preamble region: everything up to the first `## ` heading is captured as
    // `Roadmap.preamble` and re-emitted verbatim under the title (#1328), so it is
    // preservable — reporting it would block a write that loses nothing. Past the
    // first milestone heading the body is unmodeled again and the guard applies.
    if (!inBody) {
      if (!/^## /.test(text)) continue;
      inBody = true;
    }

    // A heading at level <= 2 opens a new section; only the history heading opens
    // the one whose record bullets are modeled. Trailing whitespace is already
    // stripped from `text`, so an exact compare matches the reader's `[ \t]*`
    // tolerance. The `#{1,2}` bound must stay identical to `NEXT_HEADING` in
    // `./assignment-history` — this guard decides whether a line is safe to drop,
    // and if its section boundary disagrees with the parser's it grants history
    // tolerances to lines `serializeRoadmap` will in fact delete (#1862 review).
    if (/^#{1,2} /.test(text)) inHistory = text === ASSIGNMENT_HISTORY_HEADING;

    if (!isPreservableBodyLine(text, inHistory)) lost.push({ line: i + 1, text });
  }

  return lost;
}

/**
 * Does a post-preamble body line survive a `serializeRoadmap` rewrite?
 *
 * `inHistory` reports whether the line sits under the `## Assignment History`
 * heading, which is where — and only where — the record-only field keys are
 * modeled.
 */
function isPreservableBodyLine(text: string, inHistory: boolean): boolean {
  if (text.trim() === '') return true; // blank lines carry no content
  if (/^# /.test(text)) return true; // H1 title (serializer canonicalizes it to `# Roadmap`)
  if (/^## /.test(text)) return true; // milestone / Backlog / Assignment History heading
  if (/^### /.test(text)) return true; // feature heading (`### x` or `### Feature: x`)
  if (/^\s*\|.*\|\s*$/.test(text)) return true; // assignment-history table row/header/separator

  // Single-line modeled field. The value is optional: the serializer emits
  // `- **Status:** …` etc. unconditionally, so the line survives whether or not
  // it carries a value. A modeled key with a MULTI-line body still surfaces its
  // continuation lines here — they fail every pattern above and are reported.
  const field = text.match(/^- \*\*(.+?):\*\*/);
  if (!field) return false;
  const key = field[1]!;
  return MODELED_FIELD_KEYS.has(key) || (inHistory && HISTORY_ONLY_FIELD_KEYS.has(key));
}
