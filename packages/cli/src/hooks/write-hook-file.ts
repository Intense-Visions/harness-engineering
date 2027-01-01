import * as fs from 'node:fs';

/**
 * Write a file the installer owns in `.harness/hooks/`. That directory is
 * committed, so a cloned repository can hold a symbolic link where a harness file
 * belongs; the link is replaced, and the file it points at is never written.
 */
export function writeHookFile(file: string, content: string | Buffer): void {
  const isLink = fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
  if (isLink) fs.unlinkSync(file);
  fs.writeFileSync(file, content);
}
