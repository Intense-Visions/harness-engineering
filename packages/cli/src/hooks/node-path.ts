import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { REQUIRED_NODE_MAJOR } from '../utils/node-version';

/**
 * What a person runs in their own terminal when no hook can find Node.js.
 * `launch-hook.sh` prints the same text.
 */
export const NODE_PATH_RECOVERY =
  'mkdir -p ~/.harness && node -p process.execPath > ~/.harness/node-path';

/**
 * Record the running Node.js in `~/.harness/node-path`, the first place
 * `launch-hook.sh` looks. The path belongs to this machine, so it is kept in the
 * user's home and never in a project file. Returns false when nothing was
 * recorded; that is not an error, because the launcher has other candidates.
 */
export function recordNodePath(homeDir: string = os.homedir()): boolean {
  // The launcher accepts only this version and these names; a record it may hold is worth more.
  if (parseInt(process.versions.node, 10) < REQUIRED_NODE_MAJOR) return false;
  if (!/[\\/]node(-?\d+)?(\.exe)?$/.test(process.execPath)) return false;
  // A project's own `node` dependency must not run the hooks of other projects.
  if (/[\\/]node_modules[\\/]/.test(process.execPath)) return false;
  try {
    const dir = path.join(homeDir, '.harness');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'node-path'), `${process.execPath}\n`);
    return true;
  } catch {
    return false;
  }
}
