import * as fs from 'node:fs';
import * as path from 'node:path';

export interface HookLaunchFailures {
  count: number;
  /** UTC time of the last failure, or null when there is none. */
  lastAt: string | null;
}

/** Twice the size at which the launcher stops appending: a larger file is not its log. */
const MAX_LOG_BYTES = 2 * 1024 * 1024;

const UTC_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

function failureTime(line: string): string | null {
  try {
    const record = JSON.parse(line) as { at?: unknown } | null;
    return typeof record?.at === 'string' && UTC_TIME.test(record.at) ? record.at : null;
  } catch {
    return null;
  }
}

/**
 * Count the launch failures `launch-hook.sh` recorded in a project. `projectRoot`
 * is the main checkout: linked worktrees run its hooks and share its log. Lines
 * that are not launch records are not counted; a missing log is zero failures, and
 * so is one too large to be the launcher's.
 */
export function readHookLaunchFailures(projectRoot: string): HookLaunchFailures {
  const log = path.join(projectRoot, '.harness', 'metrics', 'hook-launch-failures.jsonl');
  let text: string;
  try {
    const stat = fs.lstatSync(log);
    if (!stat.isFile() || stat.size > MAX_LOG_BYTES) return { count: 0, lastAt: null };
    text = fs.readFileSync(log, 'utf-8');
  } catch {
    return { count: 0, lastAt: null };
  }
  const times = text
    .split('\n')
    .map(failureTime)
    .filter((at): at is string => at !== null);
  return { count: times.length, lastAt: times.at(-1) ?? null };
}
