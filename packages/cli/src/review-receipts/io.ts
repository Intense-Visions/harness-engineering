import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  AUTOPILOT_STATE_FILENAME,
  FULL_SHA_PATTERN,
  REVIEWS_DIRNAME,
  REVIEW_RECEIPT_FILENAME,
  finalReviewBase,
  parseReviewReceipt,
  phaseOfReviewLabel,
  readRegularFile,
  readReviewReceiptFile,
  readSessionReviewState,
  resolveSessionDir,
  sessionDirOfReviewDir,
  standaloneReviewBase,
  type EarlierPhaseReceipt,
  type FinalReviewBase,
  type StandaloneReviewBase,
  type Result,
} from '@harness-engineering/core';

/**
 * Injectable git seam: stdout of `git <args>` run in `cwd`, less one trailing newline (never
 * trimmed: a `-z` path may start or end with whitespace). No shell. Named apart from `GitRunner`
 * in ../git/merge-driver-setup, which runs in a fixed directory and returns nothing.
 */
export type CwdGit = (args: string[], cwd: string) => string;

export const runGitIn: CwdGit = (args, cwd) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf-8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
    .toString()
    .replace(/\r?\n$/, '');

export function tryGit(git: CwdGit, args: string[], cwd: string): string | undefined {
  try {
    return git(args, cwd);
  } catch {
    return undefined;
  }
}

/**
 * The files `<base>..<head>` changes, or undefined when git cannot say. Run it at the repository
 * top (`resolveRepoRoots`): from a subdirectory a user's `diff.relative` config would list paths
 * relative to that directory. Asked for with `-z`:
 * without it git quotes and octal-escapes any path holding a non-ASCII byte (`core.quotepath`),
 * so `é.ts` would come back as `"\303\251.ts"` and match nothing a reviewer listed. Renames are
 * listed as both paths, so a rename of an entry point or of a file a reviewer read is in the set.
 */
export function listDiffFiles(
  git: CwdGit,
  base: string,
  head: string,
  cwd: string
): string[] | undefined {
  return tryGit(git, ['diff', '--name-only', '--no-renames', '-z', `${base}..${head}`], cwd)
    ?.split('\0')
    .filter((s) => s !== '');
}

/**
 * Whether the tracked files equal HEAD: `git status --porcelain=v1 -z --untracked-files=no`
 * prints nothing. Untracked files (a review directory, session state) do not count. undefined:
 * git could not say. Run it at the repository top.
 */
export function worktreeClean(git: CwdGit, top: string): boolean | undefined {
  const status = tryGit(git, ['status', '--porcelain=v1', '-z', '--untracked-files=no'], top);
  return status === undefined ? undefined : status === '';
}

/**
 * Whether two paths name one directory, links resolved. The native realpath, because on win32
 * only it expands 8.3 short names (`C:\Users\RUNNER~1`) to the long ones git prints; the JS
 * realpath keeps the short spelling, and one directory would compare unequal to itself.
 */
function sameDir(a: string, b: string): boolean {
  const real = (p: string) => {
    try {
      return fs.realpathSync.native(p);
    } catch {
      try {
        return fs.realpathSync(p);
      } catch {
        return path.resolve(p);
      }
    }
  };
  return real(a) === real(b);
}

/**
 * The common git dir as an absolute path, spelled by git itself (`--path-format=absolute`, git
 * 2.31+) like `--absolute-git-dir`, so the two compare without node re-spelling either one (a
 * `cwd` given in win32 short-name form would otherwise resolve `.git` against that spelling). An
 * older git echoes the unknown flag back: then the relative answer is resolved against `cwd`.
 */
const commonDir = (git: CwdGit, cwd: string): string | undefined => {
  const absolute = tryGit(git, ['rev-parse', '--path-format=absolute', '--git-common-dir'], cwd);
  if (absolute && !absolute.includes('\n') && path.win32.isAbsolute(absolute)) return absolute;
  const common = tryGit(git, ['rev-parse', '--git-common-dir'], cwd);
  return common ? path.resolve(cwd, common) : undefined;
};

function firstListedWorktree(git: CwdGit, cwd: string): string | undefined {
  const listing = tryGit(git, ['worktree', 'list', '--porcelain'], cwd) ?? '';
  const first = listing.split('\n\n')[0] ?? '';
  const line = first.split('\n').find((l) => l.startsWith('worktree '));
  return line?.slice('worktree '.length);
}

/**
 * The repository's main worktree, where the attribution log lives, so that every worktree and
 * every directory inside one resolve to the same place. It is the current worktree when this is
 * not a linked one (which covers a separate git dir and a submodule). From a linked worktree it
 * is the first worktree git lists, taken only when git confirms it is a worktree of this
 * repository. undefined: there is none (a bare repository's worktrees have no main one), or
 * `cwd` is in no repository.
 */
export function mainWorktreeOf(git: CwdGit, cwd: string): string | undefined {
  const top = resolveRepoRoots(git, cwd)?.top;
  const common = commonDir(git, cwd);
  const gitDir = tryGit(git, ['rev-parse', '--absolute-git-dir'], cwd);
  if (top === undefined || common === undefined || !gitDir) return undefined;
  if (sameDir(gitDir, common)) return top;
  const listed = firstListedWorktree(git, cwd);
  // A bare repository lists its own directory first, and git names no top level inside it.
  const main = listed === undefined ? '' : tryGit(git, ['rev-parse', '--show-toplevel'], listed);
  if (!main) return undefined;
  const itsCommon = commonDir(git, main);
  return itsCommon !== undefined && sameDir(itsCommon, common) ? main : undefined;
}

export interface RepoRoots {
  /** Top level of the worktree `cwd` is in: sessions, config and diff paths are under it. */
  top: string;
}

/**
 * The one root rule of the review commands, so each gives the same answer from the root, a
 * subdirectory and a linked worktree. undefined outside a git repository.
 */
export function resolveRepoRoots(git: CwdGit, cwd: string): RepoRoots | undefined {
  const top = tryGit(git, ['rev-parse', '--show-toplevel'], cwd);
  if (top === undefined || top === '') return undefined;
  return { top };
}

/** A session's directory under the worktree `cwd` is in (under `cwd` itself outside a repository). */
export function sessionDirFrom(git: CwdGit, cwd: string, slug: string): Result<string, Error> {
  return resolveSessionDir(resolveRepoRoots(git, cwd)?.top ?? cwd, slug);
}

/**
 * A session's autopilot-state.json, read as a regular file of at most 5 MB (like a receipt);
 * undefined when it is absent, not a regular file, too large or unreadable. The one read of the
 * file; core `readSessionReviewState` is the one parser of what the review commands use of it.
 */
export function readSessionStateText(sessionDir: string): string | undefined {
  const read = readRegularFile(path.join(sessionDir, AUTOPILOT_STATE_FILENAME));
  return 'text' in read ? read.text : undefined;
}

/** The session's starting commit when its state holds a full sha; undefined: unknown. */
export function sessionStartingCommit(sessionDir: string | undefined): string | undefined {
  if (sessionDir === undefined) return undefined;
  return readSessionReviewState(readSessionStateText(sessionDir)).startingCommit;
}

/**
 * A directory's subdirectories by name (`labels`, as core `assembleStamp` takes them) and how
 * many other entries sit beside them (`skipped`). None when it cannot be read: a session with no
 * reviews directory ran no review.
 */
export function listDirectoryEntries(dir: string): { labels: string[]; skipped: number } {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return { labels: [], skipped: 0 };
  }
  const labels = entries.filter((e) => e.isDirectory()).map((e) => e.name);
  return { labels, skipped: entries.length - labels.length };
}

/** Whether `p` is a directory (following links); false when it cannot be read. */
export function isDirectory(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

export const isSha = (v: unknown): v is string => typeof v === 'string' && FULL_SHA_PATTERN.test(v);

/**
 * `git merge-base --is-ancestor <ancestor> <of>`: true, false (git exits 1), or undefined when git
 * cannot say (a missing object, no git).
 */
export function isAncestor(
  git: CwdGit,
  ancestor: string,
  of: string,
  cwd: string
): boolean | undefined {
  try {
    git(['merge-base', '--is-ancestor', ancestor, of], cwd);
    return true;
  } catch (err) {
    return (err as { status?: unknown }).status === 1 ? false : undefined;
  }
}

/**
 * The nearest earlier phase review of the same session with a usable receipt: read as a receipt
 * is read (a regular file of at most 5 MB inside the reviews directory), valid under the receipt
 * schema with `moment: "phase"`, and whose `diff.head` `reachable` accepts (an ancestor of the
 * head under review). Any other earlier phase is passed over, which only widens the review.
 * `reviewDir` is `phase-N`.
 */
export function earlierPhaseReceipt(
  reviewDir: string,
  reachable: (head: string) => boolean
): EarlierPhaseReceipt {
  const n = phaseOfReviewLabel(path.basename(reviewDir));
  const sessionDir = sessionDirOfReviewDir(reviewDir);
  if (n === undefined || sessionDir === undefined) return { status: 'none' };
  const reviews = path.join(sessionDir, REVIEWS_DIRNAME);
  let entries: string[];
  try {
    entries = fs.readdirSync(reviews);
  } catch {
    return { status: 'none' };
  }
  const earlier = entries
    .map((label) => ({ label, phase: phaseOfReviewLabel(label) }))
    .filter((e): e is { label: string; phase: number } => e.phase !== undefined && e.phase < n)
    .sort((a, b) => b.phase - a.phase);
  for (const { label, phase } of earlier) {
    const file = path.join(reviews, label, REVIEW_RECEIPT_FILENAME);
    const read = readReviewReceiptFile(file, { within: reviews });
    const parsed = read.status === 'ok' ? parseReviewReceipt(read.raw) : undefined;
    const head = parsed?.ok && parsed.value.moment === 'phase' ? parsed.value.diff.head : undefined;
    if (head !== undefined && reachable(head)) return { status: 'found', phase, head };
  }
  return { status: 'none' };
}

/** A user-supplied ref as a commit sha. The ref can never be read as an option. */
export function resolveCommit(
  git: CwdGit,
  ref: string | undefined,
  cwd: string
): string | undefined {
  if (ref === undefined) return undefined;
  const args = ['rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`];
  return tryGit(git, args, cwd) || undefined;
}

/**
 * `ref` as the full name of a remote-tracking branch (`refs/remotes/...`), or undefined: a sha, a
 * HEAD-relative name, a local branch and a tag name no remote-tracking branch.
 */
export function remoteTrackingRef(git: CwdGit, ref: string, cwd: string): string | undefined {
  const args = ['rev-parse', '--verify', '--quiet', '--symbolic-full-name', '--end-of-options'];
  const full = tryGit(git, [...args, ref], cwd);
  return full !== undefined && /^refs\/remotes\//.test(full) ? full : undefined;
}

/** The merge base a final or standalone review is measured from, and the ref it came from. */
export type MergeBaseLookup =
  | { status: 'resolved'; mergeBase: string; with: string }
  /** No default branch resolved (no target was named). */
  | { status: 'none' }
  /** The target is no remote-tracking branch with a merge base with the head. */
  | { status: 'target-unresolved'; target: string }
  /** The target is the branch under review itself (`isOwnBranchRef`). */
  | { status: 'target-own-branch'; target: string; ref: string };

/**
 * Whether the remote-tracking ref `ref` is the branch checked out in `cwd` itself: exactly
 * `refs/remotes/<r>/<current branch name>` for a remote `r` that `git remote` lists. A final review
 * measured from it would start at the branch's own last pushed commit. The upstream is not
 * consulted: a stacked branch's upstream is its parent (git's default for
 * `git checkout -b child origin/parent`), which is the target such a review names.
 */
export function isOwnBranchRef(git: CwdGit, ref: string, cwd: string): boolean {
  const branch = tryGit(git, ['symbolic-ref', '--quiet', '--short', 'HEAD'], cwd);
  if (!branch) return false;
  const remotes = (tryGit(git, ['remote'], cwd) ?? '').split(/\r?\n/).filter((r) => r !== '');
  return remotes.some((r) => ref === `refs/remotes/${r}/${branch}`);
}

/**
 * `git merge-base <ref> <head>` for the branch the review merges into. With `target` (a stacked
 * branch's parent) that remote-tracking branch (`remoteTrackingRef`), and nothing else. Without it
 * the default branch: origin/HEAD's target, else origin/main, else origin/master, each by its full
 * `refs/remotes/` name, the first for which git answers. These are local remote-tracking refs, which the session can rewrite, so the
 * answer is only as current, and as trustworthy, as the clone's refs.
 */
export function reviewMergeBase(
  git: CwdGit,
  head: string,
  cwd: string,
  target?: string
): MergeBaseLookup {
  if (target !== undefined) {
    const ref = remoteTrackingRef(git, target, cwd);
    if (ref !== undefined && isOwnBranchRef(git, ref, cwd))
      return { status: 'target-own-branch', target, ref };
    const base = ref && tryGit(git, ['merge-base', '--end-of-options', ref, head], cwd);
    return ref && base
      ? { status: 'resolved', mergeBase: base, with: ref }
      : { status: 'target-unresolved', target };
  }
  for (const ref of defaultBranchCandidates(git, cwd)) {
    const base = tryGit(git, ['merge-base', '--end-of-options', ref, head], cwd);
    if (base) return { status: 'resolved', mergeBase: base, with: ref };
  }
  return { status: 'none' };
}

/**
 * The default branch's remote-tracking refs, in the order they are tried: origin/HEAD's target,
 * then origin/main, then origin/master, each by its full `refs/remotes/` name (a local branch
 * named `origin/main` would shadow the short name).
 */
function defaultBranchCandidates(git: CwdGit, cwd: string): string[] {
  const named = tryGit(git, ['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD'], cwd);
  const followed = named !== undefined && /^refs\/remotes\//.test(named) ? [named] : [];
  return [...followed, 'refs/remotes/origin/main', 'refs/remotes/origin/master'];
}

/** The first default-branch remote-tracking ref (`defaultBranchCandidates`) that resolves. */
export function defaultBranchRef(git: CwdGit, cwd: string): string | undefined {
  return defaultBranchCandidates(git, cwd).find(
    (ref) => resolveCommit(git, ref, cwd) !== undefined
  );
}

const mergeBaseOf = (lookup: MergeBaseLookup): string | undefined =>
  lookup.status === 'resolved' ? lookup.mergeBase : undefined;

/** A final review's base, or why none can be demanded (including an unresolvable target). */
export type FinalBaseOutcome = FinalReviewBase | { status: 'unresolved'; reason: TargetRefused };

/** Why a named target gives no base. */
export type TargetRefused = 'target-unresolved' | 'target-own-branch';

/**
 * The base a final review must have: core `finalReviewBase` over the merge base (`reviewMergeBase`)
 * and the session's starting commit. The gate takes its merge base from the same lookup, and
 * `harness review-tier --moment final` prints this.
 */
export function resolveFinalReviewBase(opts: {
  cwd: string;
  head: string;
  startingCommit?: string | undefined;
  target?: string | undefined;
  git?: CwdGit;
}): FinalBaseOutcome {
  const lookup = reviewMergeBase(opts.git ?? runGitIn, opts.head, opts.cwd, opts.target);
  if (lookup.status === 'target-unresolved' || lookup.status === 'target-own-branch')
    return { status: 'unresolved', reason: lookup.status };
  return finalReviewBase(mergeBaseOf(lookup), opts.startingCommit);
}

/** A standalone review's advised base (core `standaloneReviewBase`), or why none resolves. */
export type StandaloneBaseOutcome =
  | StandaloneReviewBase
  | { status: 'unresolved'; reason: TargetRefused };

export function resolveStandaloneReviewBase(opts: {
  cwd: string;
  head: string;
  target?: string | undefined;
  git?: CwdGit;
}): StandaloneBaseOutcome {
  const lookup = reviewMergeBase(opts.git ?? runGitIn, opts.head, opts.cwd, opts.target);
  if (lookup.status === 'target-unresolved' || lookup.status === 'target-own-branch')
    return { status: 'unresolved', reason: lookup.status };
  return standaloneReviewBase(mergeBaseOf(lookup));
}
