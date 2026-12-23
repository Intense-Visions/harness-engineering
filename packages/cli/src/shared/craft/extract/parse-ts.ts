/**
 * The one TS Compiler parse the craft extractors share (#1925).
 *
 * Every TS/JS craft extractor used to wrap `ts.createSourceFile` in a bare
 * `catch { return []; }`. The parser recovers from syntax errors, so it throws
 * only when it cannot build a tree at all (measured: 10 000 nested parentheses
 * overflow the call stack, which generated or minified sources reach). The
 * swallowing catch turned that "could not look" into an empty extraction, and
 * every caller reads an empty extraction as "nothing here", so an unparseable
 * file was reported exactly like a clean one. In security-craft that is a
 * fail-open: the file that defeated the parser got a clean security pass.
 *
 * This throws instead. A caller that can carry on past one bad file catches
 * {@link CraftSourceParseError} and reports the file as unanalyzable; a caller
 * that cannot lets it surface as an error. Neither may turn it into `[]`.
 */

import ts from 'typescript';

export class CraftSourceParseError extends Error {
  readonly file: string;

  constructor(file: string, cause: unknown) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    super(`could not parse ${file}: ${reason}`, { cause });
    this.name = 'CraftSourceParseError';
    this.file = file;
  }
}

/**
 * Parse `sourceText` as TSX. Throws {@link CraftSourceParseError} when the
 * parser cannot produce a tree; never returns a partial or empty stand-in.
 */
export function parseCraftSourceFile(filePath: string, sourceText: string): ts.SourceFile {
  try {
    return ts.createSourceFile(
      filePath,
      sourceText,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX
    );
  } catch (err) {
    throw new CraftSourceParseError(filePath, err);
  }
}
