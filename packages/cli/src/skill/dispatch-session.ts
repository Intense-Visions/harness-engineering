/**
 * Session-start dispatch integration.
 *
 * Detects HEAD delta since last dispatch and returns skill recommendations
 * when the codebase has changed. Uses cached health snapshot for speed.
 */

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { dispatchSkillsFromGit } from './dispatch-engine.js';
import type { DispatchResult } from './dispatch-types.js';

const LAST_HEAD_FILE = '.harness/dispatch-last-head.txt';

/**
 * Resolve the git repository root for the given path.
 * Falls back to projectPath if not inside a git repo.
 */
function resolveGitRoot(projectPath: string): string {
  try {
    return execSync('git rev-parse --show-toplevel', {
      cwd: projectPath,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return path.resolve(projectPath);
  }
}

/**
 * Get the current git HEAD SHA, or null if not in a git repo.
 */
export function getCurrentHead(projectPath: string): string | null {
  try {
    return execSync('git rev-parse HEAD', {
      cwd: projectPath,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return null;
  }
}

/**
 * Read the last-seen HEAD from the dispatch tracking file.
 * Always reads from the git root, not the given projectPath.
 */
export function readLastHead(projectPath: string): string | null {
  const root = resolveGitRoot(projectPath);
  const filePath = path.join(root, LAST_HEAD_FILE);
  try {
    return fs.readFileSync(filePath, 'utf8').trim();
  } catch {
    return null;
  }
}

/**
 * Write the current HEAD to the dispatch tracking file.
 * Always writes to the git root, not the given projectPath.
 */
export function writeLastHead(projectPath: string, head: string): void {
  const root = resolveGitRoot(projectPath);
  const fd = openUnderRootNoFollow(root);
  if (fd === null) return;
  try {
    fs.writeSync(fd, head + '\n');
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Open `<root>/.harness/dispatch-last-head.txt` for writing (truncating) without
 * following a symlink: `.harness` must be a real directory (created when
 * missing) and the file, if present, a regular file; it is opened with
 * O_NOFOLLOW where the platform has it. Returns null — the caller skips the
 * write, which is advisory — when a symlink or other non-regular entry is found,
 * so a repository cannot steer this write outside itself.
 */
function openUnderRootNoFollow(root: string): number | null {
  const dir = path.join(root, path.dirname(LAST_HEAD_FILE));
  const filePath = path.join(dir, path.basename(LAST_HEAD_FILE));
  try {
    if (!ensureRealDir(dir) || !isAbsentOrRegularFile(filePath)) return null;
    const { O_WRONLY, O_CREAT, O_TRUNC } = fs.constants;
    const noFollow = fs.constants.O_NOFOLLOW ?? 0;
    return fs.openSync(filePath, O_WRONLY | O_CREAT | O_TRUNC | noFollow, 0o644);
  } catch {
    return null;
  }
}

/** lstat that maps ENOENT to null and rethrows anything else. */
function lstatOrNull(p: string): fs.Stats | null {
  try {
    return fs.lstatSync(p);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

/** True when `dir` is (or, when missing, was just created as) a real directory. */
function ensureRealDir(dir: string): boolean {
  let st = lstatOrNull(dir);
  if (!st) {
    fs.mkdirSync(dir, { recursive: true });
    st = fs.lstatSync(dir);
  }
  return !st.isSymbolicLink() && st.isDirectory();
}

/** True when `file` does not exist or is a regular file (never a symlink). */
function isAbsentOrRegularFile(file: string): boolean {
  const st = lstatOrNull(file);
  return st === null || (!st.isSymbolicLink() && st.isFile());
}

/**
 * Check if the HEAD has changed since last dispatch.
 * Returns the current HEAD if changed, null if unchanged or not available.
 */
export function detectHeadDelta(projectPath: string): string | null {
  const currentHead = getCurrentHead(projectPath);
  if (!currentHead) return null;

  const lastHead = readLastHead(projectPath);
  if (lastHead === null) {
    // First run — write HEAD but don't dispatch (no baseline to compare)
    writeLastHead(projectPath, currentHead);
    return null;
  }

  if (currentHead === lastHead) return null;
  return currentHead;
}

export interface SessionDispatchResult {
  dispatched: boolean;
  result?: DispatchResult;
  currentHead?: string;
}

/**
 * Run session-start dispatch if HEAD has changed.
 *
 * Returns the dispatch result if new recommendations were generated,
 * or { dispatched: false } if HEAD hasn't changed.
 *
 * Always uses cached health snapshot for speed.
 */
export async function sessionStartDispatch(projectPath: string): Promise<SessionDispatchResult> {
  const currentHead = detectHeadDelta(projectPath);
  if (!currentHead) {
    return { dispatched: false };
  }

  try {
    // cachedOnly: this advisory banner must never block the CLI. Because it fires
    // only on a HEAD delta — which also invalidates the health-snapshot cache — a
    // fresh capture would run on every command and hang. Degrade to cached/neutral.
    const result = await dispatchSkillsFromGit(projectPath, { cachedOnly: true });
    writeLastHead(projectPath, currentHead);
    return { dispatched: true, result, currentHead };
  } catch {
    // Non-fatal — write HEAD to avoid retrying next time
    writeLastHead(projectPath, currentHead);
    return { dispatched: false };
  }
}

/**
 * Format a session dispatch result as a human-readable advisory banner.
 */
export function formatDispatchBanner(result: SessionDispatchResult): string | null {
  if (!result.dispatched || !result.result || result.result.skills.length === 0) {
    return null;
  }

  const { context, skills } = result.result;
  const lines = [
    `Skill dispatch (${context.changeType} change, ${context.domains.length} domain(s)):`,
  ];

  for (const skill of skills.slice(0, 3)) {
    const parallel = skill.parallelSafe ? ' [parallel-safe]' : '';
    lines.push(
      `  ${skill.urgency === 'critical' ? '!' : '-'} ${skill.name} (${skill.estimatedImpact} impact)${parallel}`
    );
  }

  if (skills.length > 3) {
    lines.push(`  ... and ${skills.length - 3} more`);
  }

  return lines.join('\n');
}
