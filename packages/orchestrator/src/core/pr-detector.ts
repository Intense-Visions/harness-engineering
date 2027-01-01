import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { Issue } from '@harness-engineering/types';
import {
  parseExternalId as parseCanonicalExternalId,
  githubRepoPath,
} from '@harness-engineering/core';

/**
 * Minimal logger interface for PR detection.
 * Accepts any structured logger that provides debug/info/warn.
 */
export interface PRDetectorLogger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
}

/**
 * Function signature compatible with Node's `child_process.execFile`.
 * Allows injection for testing.
 */
export type ExecFileFn = typeof execFile;

/** Most open PRs one list call reads. */
const OPEN_PR_LIMIT = 1000;

/**
 * Detects whether GitHub issues or branches already have open pull requests.
 *
 * Uses the `gh` CLI under the hood. All checks are fail-open: if `gh` is not
 * installed, auth is missing, or the network is down, candidates pass through
 * rather than being incorrectly blocked.
 */
export class PRDetector {
  private logger: PRDetectorLogger;
  private execFileFn: ExecFileFn;
  private projectRoot: string;

  constructor(opts: { logger: PRDetectorLogger; execFileFn?: ExecFileFn; projectRoot: string }) {
    this.logger = opts.logger;
    this.execFileFn = opts.execFileFn ?? execFile;
    this.projectRoot = opts.projectRoot;
  }

  /**
   * Parse a `github:owner/repo#N` externalId into its parts.
   * Returns null for invalid or non-GitHub formats.
   *
   * Delegates to the `@harness-engineering/core` authority rather than inlining
   * the regex, which is the rule `roadmap/external-id.ts` states about itself and
   * which this class was violating (#1857). The copy that lived here was the
   * verbatim PRE-#1843 pattern `/^github:([^/]+)\/([^#]+)#(\d+)$/`, so the
   * hardening landed by #1854 never reached this consumer and
   * `github:x/../../../user/emails?#1` still parsed to
   * `owner="x"`, `repo="../../../user/emails?"`.
   *
   * Kept as a thin instance method because it is part of this class's public
   * surface — `tests/orchestrator-pr-guard.test.ts` calls
   * `detector.parseExternalId(...)` directly.
   */
  parseExternalId(externalId: string): { owner: string; repo: string; number: number } | null {
    return parseCanonicalExternalId(externalId);
  }

  /**
   * Checks whether a remote branch has a pull request (any state) via `gh`.
   * Returns `{ found: true }` if a PR exists, `{ found: false }` if none,
   * or `{ found: false, error }` if the check itself failed (gh not installed,
   * network error, etc.). Callers should distinguish "no PR" from "check failed"
   * to avoid false escalations.
   */
  async branchHasPullRequest(branch: string): Promise<{ found: boolean; error?: string }> {
    try {
      const exec = promisify(this.execFileFn);
      const { stdout } = await exec(
        'gh',
        ['pr', 'list', '--head', branch, '--state', 'all', '--json', 'number', '--jq', 'length'],
        {
          cwd: this.projectRoot,
          timeout: 10_000,
        }
      );
      return { found: parseInt(stdout.trim(), 10) > 0 };
    } catch (err) {
      // If gh fails (not installed, no auth, network error), report the error
      // so callers can preserve worktrees without raising false escalations.
      return { found: false, error: String(err) };
    }
  }

  /**
   * Checks whether a GitHub issue (identified by externalId) has an open PR
   * linked to it via `closes #N` or similar keywords. Fail-open on API errors
   * or non-GitHub externalId formats.
   */
  async hasOpenPRForExternalId(externalId: string): Promise<boolean> {
    const parsed = this.parseExternalId(externalId);
    if (!parsed) return false;
    // Second, independent defence (#1843/#1857): assert at the sink, immediately
    // before the argv is built, so loosening the regex again cannot silently
    // re-open the traversal. A rejection degrades exactly as an unparseable
    // External-ID does — fail open, never block a candidate.
    const repoPath = githubRepoPath(parsed.owner, parsed.repo);
    if (!repoPath) {
      this.logger.debug(`Refusing to query gh for unsafe externalId ${externalId}`);
      return false;
    }

    try {
      const exec = promisify(this.execFileFn);
      const { stdout } = await exec(
        'gh',
        [
          'pr',
          'list',
          '--repo',
          repoPath,
          '--search',
          `closes #${parsed.number}`,
          '--state',
          'open',
          '--json',
          'number',
          '--jq',
          'length',
        ],
        {
          cwd: this.projectRoot,
          timeout: 10_000,
        }
      );
      return parseInt(stdout.trim(), 10) > 0;
    } catch (err) {
      this.logger.debug(`Failed to check open PRs for externalId ${externalId}`, {
        error: String(err),
      });
      return false;
    }
  }

  /**
   * Checks whether an issue identifier has an open GitHub PR by searching
   * for a branch matching the `feat/<identifier>` naming convention used
   * by dispatched agents. Fail-open on API errors.
   */
  async hasOpenPRForIdentifier(identifier: string): Promise<boolean> {
    try {
      const exec = promisify(this.execFileFn);
      const { stdout } = await exec(
        'gh',
        [
          'pr',
          'list',
          '--head',
          `feat/${identifier}`,
          '--state',
          'open',
          '--json',
          'number',
          '--jq',
          'length',
        ],
        {
          cwd: this.projectRoot,
          timeout: 10_000,
        }
      );
      return parseInt(stdout.trim(), 10) > 0;
    } catch (err) {
      this.logger.debug(`Failed to check open PRs for ${identifier}`, {
        error: String(err),
      });
      return false;
    }
  }

  /**
   * GitHub closing keywords that link a PR to an issue it will close.
   * @see https://docs.github.com/articles/closing-issues-using-keywords
   */
  private static readonly CLOSING_REF_RE =
    /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)[\s:]+#(\d+)/gi;

  /**
   * Extracts the issue numbers a PR body declares it will close
   * (e.g. `Closes #42`, `fixes #7`, `Resolves: #99`).
   */
  private parseClosingIssueNumbers(body: string): number[] {
    const nums: number[] = [];
    for (const match of body.matchAll(PRDetector.CLOSING_REF_RE)) {
      nums.push(parseInt(match[1]!, 10));
    }
    return nums;
  }

  /**
   * Lists every open PR for a repo in a single `gh pr list` call and returns
   * the set of issue numbers those PRs close (parsed from their bodies).
   *
   * This is the batched replacement for per-issue `gh pr list --search
   * "closes #N"` queries. Every `gh pr list` form (search or plain list) is
   * served by GitHub's GraphQL API and consumes from the shared ~5000/hr
   * GraphQL budget, so issuing one query per candidate per tick exhausted the
   * limit on busy boards. A single `--state open` list returns every open PR
   * in one request regardless of candidate count, collapsing N calls into 1.
   *
   * A repo with more open PRs than the limit logs a warning and still returns the
   * closures it read: each one is right, and a candidate whose PR was not read
   * passes through, as it does when the check fails.
   *
   * Returns `null` if the check itself failed (gh missing, rate limited,
   * network error) so callers can fail open rather than block real work.
   */
  async fetchOpenPRClosures(owner: string, repo: string): Promise<Set<number> | null> {
    // This method is public and takes raw `owner`/`repo`, so it is a sink in its
    // own right and cannot rely on the caller having parsed the pair. Assert here
    // (#1843/#1857). Returning null is the existing "check failed" signal, which
    // callers already treat as fail-open.
    const repoPath = githubRepoPath(owner, repo);
    if (!repoPath) {
      this.logger.debug(`Refusing to list PRs for unsafe repo reference ${owner}/${repo}`);
      return null;
    }
    try {
      const exec = promisify(this.execFileFn);
      const { stdout } = await exec(
        'gh',
        [
          'pr',
          'list',
          '--repo',
          repoPath,
          '--state',
          'open',
          '--json',
          'body',
          '--limit',
          String(OPEN_PR_LIMIT),
        ],
        {
          cwd: this.projectRoot,
          // Up to ten pages of PR bodies: past what 15s and the 1 MB default can hold.
          timeout: 60_000,
          maxBuffer: 256 * 1024 * 1024,
        }
      );
      const prs = JSON.parse(stdout) as Array<{ body?: string | null }>;
      if (prs.length >= OPEN_PR_LIMIT) {
        this.logger.warn(
          `Open PR list for ${owner}/${repo} reached its limit of ${OPEN_PR_LIMIT}; an issue whose PR is past it may be dispatched again`
        );
      }
      return new Set(prs.flatMap((pr) => this.parseClosingIssueNumbers(pr.body ?? '')));
    } catch (err) {
      this.logger.debug(`Failed to list open PRs for ${owner}/${repo}`, {
        error: String(err),
      });
      return null;
    }
  }

  /**
   * Filters out candidates that already have an open GitHub PR.
   *
   * For GitHub-issue candidates the check is batched: one `gh pr list` per
   * distinct repo (not one search per issue), parsing closing references
   * locally. Candidates without a GitHub externalId fall back to a
   * `feat/<identifier>` branch lookup, throttled to a few concurrent gh calls.
   * Fail-open on API errors so a flaky/rate-limited GitHub never blocks work.
   */
  async filterCandidatesWithOpenPRs(candidates: Issue[]): Promise<Issue[]> {
    // One open-PR list call per distinct repo, keyed by `owner/repo`.
    const repos = new Map<string, { owner: string; repo: string }>();
    for (const candidate of candidates) {
      const parsed = candidate.externalId ? this.parseExternalId(candidate.externalId) : null;
      if (parsed) repos.set(`${parsed.owner}/${parsed.repo}`, parsed);
    }
    const repoClosures = new Map<string, Set<number> | null>();
    await Promise.all(
      [...repos.values()].map(async ({ owner, repo }) => {
        repoClosures.set(`${owner}/${repo}`, await this.fetchOpenPRClosures(owner, repo));
      })
    );

    // Candidates without a GitHub externalId need per-candidate branch lookups
    // (`gh pr list --head`), which can't be batched without repo info.
    // Throttle to 3 concurrent gh calls to limit GitHub API pressure.
    const identifierCandidates = candidates.filter(
      (c) => !(c.externalId && this.parseExternalId(c.externalId))
    );
    const identifiersWithOpenPR = new Set<string>();
    const concurrency = 3;
    for (let i = 0; i < identifierCandidates.length; i += concurrency) {
      const batch = identifierCandidates.slice(i, i + concurrency);
      const settled = await Promise.allSettled(
        batch.map(async (c) => ({
          identifier: c.identifier,
          hasOpenPR: await this.hasOpenPRForIdentifier(c.identifier),
        }))
      );
      for (const result of settled) {
        if (result.status === 'fulfilled' && result.value.hasOpenPR) {
          identifiersWithOpenPR.add(result.value.identifier);
        }
      }
    }

    const filtered: Issue[] = [];
    for (const candidate of candidates) {
      const parsed = candidate.externalId ? this.parseExternalId(candidate.externalId) : null;
      let hasOpenPR: boolean;
      let via: string;
      if (parsed) {
        // null closures => the list call failed; fail open (keep the candidate).
        const closures = repoClosures.get(`${parsed.owner}/${parsed.repo}`);
        hasOpenPR = closures ? closures.has(parsed.number) : false;
        via = `externalId ${candidate.externalId}`;
      } else {
        hasOpenPR = identifiersWithOpenPR.has(candidate.identifier);
        via = `feat/${candidate.identifier}`;
      }
      if (hasOpenPR) {
        this.logger.info(`Skipping ${candidate.title}: open PR exists (${via})`);
      } else {
        filtered.push(candidate);
      }
    }
    return filtered;
  }
}
