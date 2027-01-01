import { execFileSync } from 'node:child_process';
import type {
  BoundedList,
  LaterMerge,
  ResolvedTarget,
  RollbackIO,
} from '@harness-engineering/core';
import { parsePrFiles, prFilesArgs } from '../github/pr-files';

/** Trimmed stdout of `git <args>` (no shell — args are an array). */
const git = (args: string[]): string => execFileSync('git', args, { encoding: 'utf-8' }).toString();

/**
 * Injectable git seam for the (otherwise process-bound) dry-run logic. `run`
 * throws on any non-zero exit (like `execFileSync`); `tryMergeTree` is exit-code
 * aware and returns the raw status + stdout so the caller can distinguish a
 * CONFLICT (exit 1) from a real ERROR (exit 128, e.g. a bad/missing object).
 */
export interface GitSeam {
  run(args: string[]): string;
  tryMergeTree(args: string[]): { status: number; stdout: string };
}

/** Real git seam backing `computeRevertDryRun` via `execFileSync` (no shell). */
const nodeGitSeam: GitSeam = {
  run: (args) => git(args).trim(),
  tryMergeTree: (args) => {
    try {
      const stdout = execFileSync('git', args, {
        encoding: 'utf-8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).toString();
      return { status: 0, stdout };
    } catch (err) {
      const e = err as { status?: number; stdout?: Buffer | string };
      return { status: e?.status ?? 1, stdout: e?.stdout?.toString?.() ?? '' };
    }
  },
};

/** 100 pull requests with 100 paths each can pass the 1 MB default. */
const GH_MAX_BUFFER = 64 * 1024 * 1024;

/** Stdout of `gh <args>` (no shell). Throws when gh fails: a failure is never an empty list. */
const gh = (args: string[]): string =>
  execFileSync('gh', args, { encoding: 'utf-8', maxBuffer: GH_MAX_BUFFER }).toString();

/**
 * Parse `git merge-tree --write-tree` output. On CLEAN merges git prints only the
 * result tree OID. On CONFLICT it exits non-zero and prints:
 *   <tree-oid>\n
 *   <conflicted file info: "<mode> <oid> <stage>\t<path>" lines>\n
 *   \n
 *   <informational "CONFLICT ..." messages>
 * We recover the conflicted paths from the stage-entry block (deduped).
 */
function parseConflictPaths(stdout: string): string[] {
  const lines = stdout.split('\n');
  const paths = new Set<string>();
  // Skip line 0 (tree OID). Collect stage entries until the first blank line.
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (line === undefined || line.trim() === '') break;
    // "<mode> <oid> <stage>\t<path>"
    const tab = line.indexOf('\t');
    if (tab === -1) continue;
    const path = line.slice(tab + 1).trim();
    if (path) paths.add(path);
  }
  return [...paths];
}

/**
 * Compute the revert of a commit as an in-memory 3-way merge via
 * `git merge-tree --write-tree` (base = the commit, ours = HEAD, theirs = the
 * commit's parent). This inverts the commit's changes onto HEAD purely in the
 * object database — it touches NEITHER the working tree NOR the index.
 *
 * Parent selection (#3b): a real 2+-parent merge commit inverts relative to its
 * FIRST parent (the `-m 1` mainline); a squash/rebase merge is a single-parent
 * commit and inverts relative to its SOLE parent. We read the parent list from
 * `rev-list --parents` and pick parent 1 either way (correct for both shapes),
 * guarding the degenerate zero-parent (root) commit.
 *
 * Exit-code discipline (#1): `git merge-tree --write-tree` exits 0 on a CLEAN
 * merge, 1 on CONFLICT, and anything else (e.g. 128 for a bad/missing object) on
 * a real ERROR. Only exit 1 is treated as a conflict; any other non-zero status
 * re-throws so a transient/bad-SHA failure is never misclassified as a skip.
 */
export async function computeRevertDryRun(
  mergeSha: string,
  gitSeam: GitSeam = nodeGitSeam
): Promise<{ clean: boolean; conflictPaths: string[] }> {
  // "<commit> <parent1> [<parent2> ...]" — the commit's own sha is element 0.
  const revList = gitSeam.run(['rev-list', '--parents', '-n', '1', mergeSha]);
  const parents = revList.trim().split(/\s+/).slice(1);
  if (parents.length === 0) {
    throw new Error(`cannot revert ${mergeSha}: commit has no parent (root commit)`);
  }
  // First (mainline) parent for merges; sole parent for squash/rebase commits.
  const parent = parents[0]!;

  const { status, stdout } = gitSeam.tryMergeTree([
    'merge-tree',
    '--write-tree',
    '--merge-base',
    mergeSha,
    'HEAD',
    parent,
  ]);
  if (status === 0) return { clean: true, conflictPaths: [] };
  if (status === 1) return { clean: false, conflictPaths: parseConflictPaths(stdout) };
  // Any other non-zero status is a real error (bad object, transient failure) —
  // re-throw rather than silently reporting a (falsely empty) conflict.
  throw new Error(
    `git merge-tree failed for ${mergeSha} (exit ${status})${stdout ? `: ${stdout.trim()}` : ''}`
  );
}

/** Process-bound `revertDryRun` used by the real RollbackIO adapter. */
async function revertDryRun(
  mergeSha: string
): Promise<{ clean: boolean; conflictPaths: string[] }> {
  return computeRevertDryRun(mergeSha, nodeGitSeam);
}

/** Where a pull request lives: what `gh api` needs to ask the repository `gh pr view` resolved. */
interface RepoRef {
  host: string;
  owner: string;
  name: string;
}

/** The repository of a PR URL (`https://<host>/<owner>/<name>/pull/<n>`). */
function repoOfUrl(url: string): RepoRef {
  const { host, pathname } = new URL(url);
  const [, owner, name] = pathname.split('/');
  if (!owner || !name) throw new Error(`not a pull request URL: ${url}`);
  return { host, owner, name };
}

/**
 * All the files of a pull request: the inline ones when they are all there, else the paginated
 * list. Incomplete when that is still shorter than the pull request's own count.
 */
function completeFiles(
  repo: RepoRef,
  pr: number,
  inline: string[],
  changedFiles: number
): BoundedList<string> {
  if (inline.length >= changedFiles) return { complete: true, items: inline };
  const items = parsePrFiles(gh(prFilesArgs(`${repo.owner}/${repo.name}`, pr, repo.host)));
  if (items.length >= changedFiles) return { complete: true, items };
  return {
    complete: false,
    items,
    reason: `PR #${pr} changed ${changedFiles} files and only ${items.length} could be listed`,
  };
}

/** Resolve a merged PR to its merge commit, changed files, and title via `gh`. */
async function resolveTarget(pr: number): Promise<ResolvedTarget> {
  const raw = gh(['pr', 'view', String(pr), '--json', 'mergeCommit,files,title,changedFiles,url']);
  const parsed = JSON.parse(raw) as {
    mergeCommit: { oid: string } | null;
    files: { path: string }[] | null;
    title: string | null;
    changedFiles: number;
    url: string;
  };
  const inline = (parsed.files ?? []).map((f) => f.path);
  return {
    mergeSha: parsed.mergeCommit?.oid ?? '',
    changedFiles: completeFiles(repoOfUrl(parsed.url), pr, inline, parsed.changedFiles),
    title: parsed.title ?? `PR #${pr}`,
  };
}

/** Pages of 100 merged pull requests read before the walk gives up. */
const MAX_PAGES = 20;

/**
 * Merged pull requests, last updated first. Merging updates a pull request, so `updatedAt` is
 * never before `mergedAt`: past the first one last updated before a moment, nothing merged after
 * that moment is left. Creation order, which `gh pr list` uses, has no such stopping point.
 */
const MERGED_PRS_QUERY = `query($owner:String!,$name:String!,$cursor:String){
  repository(owner:$owner,name:$name){
    pullRequests(states:MERGED,first:100,after:$cursor,orderBy:{field:UPDATED_AT,direction:DESC}){
      pageInfo{hasNextPage endCursor}
      nodes{number mergedAt updatedAt changedFiles files(first:100){nodes{path}}}
    }
  }
}`;

interface MergedPr {
  number: number;
  mergedAt: string;
  updatedAt: string;
  changedFiles: number;
  files: { nodes: { path: string }[] } | null;
}

interface MergedPrPage {
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: MergedPr[];
}

function readMergedPage(repo: RepoRef, cursor: string | null): MergedPrPage {
  const raw = gh([
    'api',
    'graphql',
    '--hostname',
    repo.host,
    '-f',
    `owner=${repo.owner}`,
    '-f',
    `name=${repo.name}`,
    ...(cursor !== null ? ['-f', `cursor=${cursor}`] : []),
    '-f',
    `query=${MERGED_PRS_QUERY}`,
  ]);
  const reply = JSON.parse(raw) as { data: { repository: { pullRequests: MergedPrPage } } };
  return reply.data.repository.pullRequests;
}

/** Merged pull requests from the last updated back to `moment`, and whether the read got there. */
function readUpdatedSince(
  repo: RepoRef,
  moment: string
): { nodes: MergedPr[]; pages: number; finished: boolean } {
  const nodes: MergedPr[] = [];
  let cursor: string | null = null;
  let finished = false;
  let pages = 0;
  while (!finished && pages < MAX_PAGES) {
    const page = readMergedPage(repo, cursor);
    pages++;
    nodes.push(...page.nodes);
    cursor = page.pageInfo.endCursor;
    finished = !page.pageInfo.hasNextPage || page.nodes.some((node) => node.updatedAt < moment);
  }
  return { nodes, pages, finished };
}

/**
 * Every pull request merged at or after `since`, by number, and whether the walk got to the end.
 * The same second counts: which of the two came first is not known, and blocking is the safe side.
 */
function walkMergedSince(
  repo: RepoRef,
  since: string
): { merged: Map<number, MergedPr>; finished: boolean } {
  const walk = readUpdatedSince(repo, since);
  const newest = walk.nodes[0]?.updatedAt;
  // A pull request updated during the walk moved to the front, past the pages already read: read
  // again, back to where the walk began.
  const moved =
    walk.pages > 1 && newest !== undefined
      ? readUpdatedSince(repo, newest)
      : { nodes: [], finished: true };
  const merged = new Map<number, MergedPr>();
  for (const node of [...walk.nodes, ...moved.nodes]) {
    if (node.mergedAt >= since) merged.set(node.number, node);
  }
  return { merged, finished: walk.finished && moved.finished };
}

/** PRs merged at or after the target (by mergedAt), with their changed-file sets. */
async function listLaterMerges(pr: number): Promise<BoundedList<LaterMerge>> {
  const target = JSON.parse(gh(['pr', 'view', String(pr), '--json', 'mergedAt,url'])) as {
    mergedAt: string | null;
    url: string;
  };
  // Not merged: nothing is later than it, and the classifier skips it on the empty merge sha.
  if (!target.mergedAt) return { complete: true, items: [] };

  const repo = repoOfUrl(target.url);
  const { merged, finished } = walkMergedSince(repo, target.mergedAt);
  merged.delete(pr);

  const reasons: string[] = [];
  if (!finished) {
    reasons.push(
      `stopped at the cap of ${MAX_PAGES * 100} merged pull requests before reaching the target's merge`
    );
  }
  const items: LaterMerge[] = [];
  for (const node of merged.values()) {
    const inline = (node.files?.nodes ?? []).map((f) => f.path);
    const files = completeFiles(repo, node.number, inline, node.changedFiles);
    if (!files.complete) reasons.push(files.reason);
    items.push({ pr: node.number, changedFiles: files.items });
  }
  return reasons.length === 0
    ? { complete: true, items }
    : { complete: false, items, reason: reasons.join('; ') };
}

/**
 * Real RollbackIO binding git/gh via `execFileSync` (no shell). Every list it returns says
 * whether it is the whole list; the classifier decides what an incomplete one means.
 */
export function createNodeRollbackIO(): RollbackIO {
  return { revertDryRun, resolveTarget, listLaterMerges };
}
