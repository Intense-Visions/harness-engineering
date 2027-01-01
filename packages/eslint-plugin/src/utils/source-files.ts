// src/utils/source-files.ts
//
// What the rules that follow imports need to know about files on disk. Every
// function answers for any path: a missing or unreadable one never throws.
import * as fs from 'node:fs';
import * as path from 'node:path';

/** Extensions of the files an import is followed to, in the order they are tried. */
export const SOURCE_EXTS = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'];

/**
 * The stats of a file, or `null` when the path is missing, is no file or cannot
 * be read at all (no permission, a link to itself, an impossible name).
 */
export function statFile(p: string): fs.Stats | null {
  try {
    const stat = fs.statSync(p, { throwIfNoEntry: false });
    return stat?.isFile() ? stat : null;
  } catch {
    return null;
  }
}

export function isFile(p: string): boolean {
  return statFile(p) !== null;
}

/** The text of a regular file, or `null`. A link to a device would never stop reading. */
export function readText(file: string): string | null {
  if (!isFile(file)) return null;
  try {
    return fs.readFileSync(file, 'utf-8');
  } catch {
    return null;
  }
}

/** Use `/` separators, the form every graph key has. */
function toPosix(filePath: string): string {
  return filePath.replaceAll('\\', '/');
}

/**
 * The path of a file or directory with every symbolic link resolved and forward
 * slashes. Graph keys must have this form: through a link to a parent directory one
 * file has endless other paths, and the graph would never be complete. A file that
 * is not saved yet keeps its name below its real directory.
 */
export function realPath(filePath: string): string {
  try {
    return toPosix(fs.realpathSync(filePath));
  } catch {
    const parent = path.dirname(filePath);
    if (parent === filePath) return toPosix(filePath);
    return toPosix(path.join(realPath(parent), path.basename(filePath)));
  }
}
