import type {
  RoadmapFeature,
  Result,
  ExternalTicket,
  ExternalTicketState,
  GitHubTrackerSyncConfig,
  TrackerComment,
} from '@harness-engineering/types';
import { Ok, Err } from '@harness-engineering/types';
import type { TrackerSyncAdapter, TicketWriteOptions } from '../tracker-sync';
import { pushAssigneeToExternal } from '../assignee-lifecycle';
// External-ID parse/build live in one canonical module (../external-id) so the
// `github:owner/repo#NNN` format never drifts between the sync and reconcile edges.
// Re-exported here so this adapter's existing import site stays stable.
import { parseExternalId, buildExternalId, githubRepoPath } from '../external-id';
export { parseExternalId, buildExternalId, githubRepoPath } from '../external-id';

/**
 * Determine which labels to apply based on status and config.
 * Returns the configured labels plus a status-specific label if the
 * status maps to "open" (to disambiguate open statuses).
 */
function labelsForStatus(status: string, config: GitHubTrackerSyncConfig): string[] {
  const base = config.labels ?? [];
  const externalStatus = config.statusMap[status as keyof typeof config.statusMap];
  if (externalStatus === 'open' && status !== 'backlog') {
    return [...base, status];
  }
  return [...base];
}

/**
 * Narrow GitHub's raw `state_reason` (a nullable free string in the REST payload)
 * to the known closed-reason union, or `undefined` when absent/unrecognized.
 * Keeping the field absent (rather than guessing) lets consumers apply their own
 * conservative default for issues whose reason GitHub does not report.
 */
function normalizeStateReason(
  raw: string | null | undefined
): 'completed' | 'not_planned' | 'reopened' | undefined {
  return raw === 'completed' || raw === 'not_planned' || raw === 'reopened' ? raw : undefined;
}

/** Default retry settings for rate-limited requests. */
const RETRY_DEFAULTS = { maxRetries: 5, baseDelayMs: 1000 };

/**
 * Parse "owner/repo" into { owner, repo }.
 * Throws if the format is invalid.
 */
function parseRepoParts(repo: string | undefined): { owner: string; repo: string } {
  const parts = (repo ?? '').split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error(`Invalid repo format: "${repo}". Expected "owner/repo".`);
  }
  return { owner: parts[0], repo: parts[1] };
}

/**
 * Sleep helper that can be overridden in tests.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Wrap a fetch call with retry logic for GitHub rate limits (403 secondary, 429 primary).
 * Respects the Retry-After header when present, otherwise uses exponential backoff with jitter.
 */
async function fetchWithRetry(
  fetchFn: typeof fetch,
  input: string,
  init: RequestInit,
  opts: { maxRetries: number; baseDelayMs: number } = RETRY_DEFAULTS
): Promise<Response> {
  let lastResponse: Response | undefined;
  for (let attempt = 0; attempt <= opts.maxRetries; attempt++) {
    const response = await fetchFn(input, init);
    if (response.status !== 403 && response.status !== 429) return response;

    lastResponse = response;
    if (attempt === opts.maxRetries) break;

    // Determine delay: prefer Retry-After header, else exponential backoff + jitter
    const retryAfter = response.headers.get('Retry-After');
    let delayMs: number;
    if (retryAfter) {
      const seconds = parseInt(retryAfter, 10);
      delayMs = isNaN(seconds) ? opts.baseDelayMs : seconds * 1000;
    } else {
      delayMs = opts.baseDelayMs * Math.pow(2, attempt) + Math.random() * 500;
    }
    await sleep(delayMs);
  }
  return lastResponse!;
}

export interface GitHubAdapterOptions {
  /** GitHub API token */
  token: string;
  /** Tracker sync config */
  config: GitHubTrackerSyncConfig;
  /** Override fetch for testing */
  fetchFn?: typeof fetch;
  /** Override API base URL (for GitHub Enterprise) */
  apiBase?: string;
  /** Max retries on rate limit (default: 5) */
  maxRetries?: number;
  /** Base delay in ms for exponential backoff (default: 1000) */
  baseDelayMs?: number;
}

export class GitHubIssuesSyncAdapter implements TrackerSyncAdapter {
  private readonly token: string;
  private readonly config: GitHubTrackerSyncConfig;
  private readonly fetchFn: typeof fetch;
  private readonly apiBase: string;
  private readonly owner: string;
  private readonly repo: string;
  private readonly retryOpts: { maxRetries: number; baseDelayMs: number };
  /** Cached GitHub milestone name -> ID mapping */
  private readonly milestones = new Map<string, number>();
  /** Whether every page was read. Until then `milestones` holds only what was seen or created. */
  private milestonesLoaded = false;

  constructor(options: GitHubAdapterOptions) {
    this.token = options.token;
    this.config = options.config;
    this.fetchFn = options.fetchFn ?? globalThis.fetch;
    this.apiBase = options.apiBase ?? 'https://api.github.com';
    this.retryOpts = {
      maxRetries: options.maxRetries ?? RETRY_DEFAULTS.maxRetries,
      baseDelayMs: options.baseDelayMs ?? RETRY_DEFAULTS.baseDelayMs,
    };

    const { owner, repo } = parseRepoParts(options.config.repo);
    this.owner = owner;
    this.repo = repo;
  }

  /**
   * Fetch all GitHub milestones, every page, and build the name -> ID cache. A walk that
   * fails is not taken as complete, so one bad response does not make milestones look absent for the
   * rest of the run.
   */
  private async loadMilestones(): Promise<Map<string, number>> {
    const { milestones } = this;
    if (this.milestonesLoaded) return milestones;
    const perPage = 100;

    for (let page = 1; ; page++) {
      const response = await fetchWithRetry(
        this.fetchFn,
        `${this.apiBase}/repos/${this.owner}/${this.repo}/milestones?state=all&per_page=${perPage}&page=${page}`,
        { method: 'GET', headers: this.headers() },
        this.retryOpts
      );
      if (!response.ok) return milestones;

      const data = (await response.json()) as Array<{ number: number; title: string }>;
      for (const m of data) milestones.set(m.title, m.number);
      if (data.length < perPage) break;
    }
    this.milestonesLoaded = true;
    return milestones;
  }

  /**
   * Get or create a GitHub milestone by name. Returns the milestone number.
   */
  private async ensureMilestone(name: string): Promise<number | null> {
    const cache = await this.loadMilestones();
    if (cache.has(name)) return cache.get(name)!;

    const response = await fetchWithRetry(
      this.fetchFn,
      `${this.apiBase}/repos/${this.owner}/${this.repo}/milestones`,
      { method: 'POST', headers: this.headers(), body: JSON.stringify({ title: name }) },
      this.retryOpts
    );

    if (!response.ok) return null;
    const data = (await response.json()) as { number: number };
    cache.set(name, data.number);
    return data.number;
  }

  /**
   * Resolve a *human* assignee value to a GitHub login.
   * - "@username" → "username"
   * - "username" (no @) → "username"
   *
   * Machine (orchestrator) ids are NOT GitHub logins and must never reach the
   * issue `assignee` field — callers gate on `pushAssigneeToExternal` before
   * calling this, so a machine id should not arrive here. As defense in depth
   * this returns `null` for one (rather than laundering it to the authenticated
   * user, the original bug that made machine claims look human-owned).
   */
  private resolveAssigneeLogin(assignee: string): string | null {
    if (!pushAssigneeToExternal(assignee)) return null;
    if (assignee.startsWith('@')) return assignee.slice(1);
    return assignee;
  }

  private headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
  }

  /**
   * Close an issue if the feature status maps to 'closed'.
   * GitHub Issues API doesn't accept state on POST — requires a follow-up PATCH.
   */
  private async closeIfDone(issueNumber: number, featureStatus: string): Promise<void> {
    const externalStatus =
      this.config.statusMap[featureStatus as keyof typeof this.config.statusMap];
    if (externalStatus !== 'closed') return;
    await fetchWithRetry(
      this.fetchFn,
      `${this.apiBase}/repos/${this.owner}/${this.repo}/issues/${issueNumber}`,
      { method: 'PATCH', headers: this.headers(), body: JSON.stringify({ state: 'closed' }) },
      this.retryOpts
    );
  }

  async createTicket(feature: RoadmapFeature, milestone: string): Promise<Result<ExternalTicket>> {
    try {
      const labels = labelsForStatus(feature.status, this.config);
      const body = [feature.summary, '', feature.spec ? `**Spec:** ${feature.spec}` : '']
        .filter(Boolean)
        .join('\n');

      const milestoneId = await this.ensureMilestone(milestone);
      const issuePayload: Record<string, unknown> = {
        title: feature.name,
        body,
        labels,
        type: 'Feature',
      };
      if (milestoneId) issuePayload.milestone = milestoneId;
      if (feature.assignee && pushAssigneeToExternal(feature.assignee)) {
        const login = this.resolveAssigneeLogin(feature.assignee);
        if (login) {
          issuePayload.assignees = [login];
        }
      }

      const response = await fetchWithRetry(
        this.fetchFn,
        `${this.apiBase}/repos/${this.owner}/${this.repo}/issues`,
        { method: 'POST', headers: this.headers(), body: JSON.stringify(issuePayload) },
        this.retryOpts
      );

      if (!response.ok) {
        const text = await response.text();
        return Err(new Error(`GitHub API error ${response.status}: ${text}`));
      }

      const data = (await response.json()) as { number: number; html_url: string };
      const externalId = buildExternalId(this.owner, this.repo, data.number);
      await this.closeIfDone(data.number, feature.status);
      return Ok({ externalId, url: data.html_url });
    } catch (error) {
      return Err(error instanceof Error ? error : new Error(String(error)));
    }
  }

  /**
   * Patch planning fields on an existing issue.
   *
   * CI-safety guard: when `options.syncIssueState === false`, the `state` field
   * is omitted from the PATCH body entirely, so labels converge but no issue is
   * ever closed or reopened. Omitting `options` keeps the default behaviour
   * (state is patched from `config.statusMap`).
   */
  async updateTicket(
    externalId: string,
    changes: Partial<RoadmapFeature>,
    milestone?: string,
    options?: TicketWriteOptions
  ): Promise<Result<ExternalTicket>> {
    try {
      const parsed = parseExternalId(externalId);
      if (!parsed) return Err(new Error(`Invalid externalId format: "${externalId}"`));
      // Re-assert at the sink, immediately before the parsed captures are spliced
      // into a path on a request carrying this.token (#1843).
      const repoPath = githubRepoPath(parsed.owner, parsed.repo);
      if (!repoPath) return Err(new Error(`Invalid externalId format: "${externalId}"`));
      const syncIssueState = options?.syncIssueState ?? true;

      const patch: Record<string, unknown> = {};
      if (changes.name !== undefined) patch.title = changes.name;
      if (changes.summary !== undefined) {
        const body = [changes.summary, '', changes.spec ? `**Spec:** ${changes.spec}` : '']
          .filter(Boolean)
          .join('\n');
        patch.body = body;
      }
      if (changes.status !== undefined) {
        if (syncIssueState) {
          patch.state = this.config.statusMap[changes.status];
        }
        // Update labels for status disambiguation, preserving the type label.
        // Runs regardless of the state guard: label convergence is the whole
        // point of the CI-safe mode.
        patch.labels = labelsForStatus(changes.status, this.config);
      }
      if (changes.assignee !== undefined) {
        if (changes.assignee) {
          // Only push real (human) assignees. A machine claim stays local-only:
          // it is never written to the GitHub assignee field, and it must not
          // clear an existing one either — so omit `assignees` from the patch.
          if (pushAssigneeToExternal(changes.assignee)) {
            const login = this.resolveAssigneeLogin(changes.assignee);
            if (login) {
              patch.assignees = [login];
            }
          }
        } else {
          patch.assignees = [];
        }
      }
      if (milestone) {
        const milestoneId = await this.ensureMilestone(milestone);
        if (milestoneId) patch.milestone = milestoneId;
      }

      const response = await fetchWithRetry(
        this.fetchFn,
        `${this.apiBase}/repos/${repoPath}/issues/${parsed.number}`,
        {
          method: 'PATCH',
          headers: this.headers(),
          body: JSON.stringify(patch),
        },
        this.retryOpts
      );

      if (!response.ok) {
        const text = await response.text();
        return Err(new Error(`GitHub API error ${response.status}: ${text}`));
      }

      const data = (await response.json()) as { html_url: string };
      return Ok({ externalId, url: data.html_url });
    } catch (error) {
      return Err(error instanceof Error ? error : new Error(String(error)));
    }
  }

  async fetchTicketState(externalId: string): Promise<Result<ExternalTicketState>> {
    try {
      const parsed = parseExternalId(externalId);
      if (!parsed) return Err(new Error(`Invalid externalId format: "${externalId}"`));
      // Re-assert at the sink, immediately before the parsed captures are spliced
      // into a path on a request carrying this.token (#1843).
      const repoPath = githubRepoPath(parsed.owner, parsed.repo);
      if (!repoPath) return Err(new Error(`Invalid externalId format: "${externalId}"`));

      const response = await fetchWithRetry(
        this.fetchFn,
        `${this.apiBase}/repos/${repoPath}/issues/${parsed.number}`,
        {
          method: 'GET',
          headers: this.headers(),
        },
        this.retryOpts
      );

      if (!response.ok) {
        const text = await response.text();
        return Err(new Error(`GitHub API error ${response.status}: ${text}`));
      }

      const data = (await response.json()) as {
        title: string;
        state: string;
        state_reason?: string | null;
        labels: Array<{ name: string }>;
        assignee: { login: string } | null;
      };

      return Ok({
        externalId,
        title: data.title,
        status: data.state,
        ...(normalizeStateReason(data.state_reason)
          ? { stateReason: normalizeStateReason(data.state_reason)! }
          : {}),
        labels: data.labels.map((l) => l.name),
        assignee: data.assignee ? `@${data.assignee.login}` : null,
      });
    } catch (error) {
      return Err(error instanceof Error ? error : new Error(String(error)));
    }
  }

  private buildLabelsParam(): string {
    const filterLabels = this.config.labels ?? [];
    return filterLabels.length > 0
      ? `&labels=${filterLabels.map(encodeURIComponent).join(',')}`
      : '';
  }

  private issueToTicketState(issue: {
    number: number;
    title: string;
    state: string;
    state_reason?: string | null;
    labels: Array<{ name: string }>;
    assignee: { login: string } | null;
  }): ExternalTicketState {
    const stateReason = normalizeStateReason(issue.state_reason);
    return {
      externalId: buildExternalId(this.owner, this.repo, issue.number),
      title: issue.title,
      status: issue.state,
      ...(stateReason ? { stateReason } : {}),
      labels: issue.labels.map((l) => l.name),
      assignee: issue.assignee ? `@${issue.assignee.login}` : null,
    };
  }

  private async fetchIssuePage(page: number, labelsParam: string): Promise<Response> {
    const perPage = 100;
    return fetchWithRetry(
      this.fetchFn,
      `${this.apiBase}/repos/${this.owner}/${this.repo}/issues?state=all&per_page=${perPage}&page=${page}${labelsParam}`,
      { method: 'GET', headers: this.headers() },
      this.retryOpts
    );
  }

  async fetchAllTickets(): Promise<Result<ExternalTicketState[]>> {
    try {
      const labelsParam = this.buildLabelsParam();
      const tickets: ExternalTicketState[] = [];
      let page = 1;
      const perPage = 100;

      while (true) {
        const response = await this.fetchIssuePage(page, labelsParam);

        if (!response.ok) {
          const text = await response.text();
          return Err(new Error(`GitHub API error ${response.status}: ${text}`));
        }

        const data = (await response.json()) as Array<{
          number: number;
          title: string;
          state: string;
          state_reason?: string | null;
          labels: Array<{ name: string }>;
          assignee: { login: string } | null;
          pull_request?: unknown;
        }>;

        const issues = data.filter((d) => !d.pull_request);
        for (const issue of issues) {
          tickets.push(this.issueToTicketState(issue));
        }

        if (data.length < perPage) break;
        page++;
      }

      return Ok(tickets);
    } catch (error) {
      return Err(error instanceof Error ? error : new Error(String(error)));
    }
  }

  async assignTicket(externalId: string, assignee: string): Promise<Result<void>> {
    try {
      const parsed = parseExternalId(externalId);
      if (!parsed) return Err(new Error(`Invalid externalId format: "${externalId}"`));
      // Re-assert at the sink, immediately before the parsed captures are spliced
      // into a path on a request carrying this.token (#1843).
      const repoPath = githubRepoPath(parsed.owner, parsed.repo);
      if (!repoPath) return Err(new Error(`Invalid externalId format: "${externalId}"`));

      // Strip leading @ from assignee
      const login = assignee.startsWith('@') ? assignee.slice(1) : assignee;

      const response = await fetchWithRetry(
        this.fetchFn,
        `${this.apiBase}/repos/${repoPath}/issues/${parsed.number}/assignees`,
        {
          method: 'POST',
          headers: this.headers(),
          body: JSON.stringify({ assignees: [login] }),
        },
        this.retryOpts
      );

      if (!response.ok) {
        const text = await response.text();
        return Err(new Error(`GitHub API error ${response.status}: ${text}`));
      }

      return Ok(undefined);
    } catch (error) {
      return Err(error instanceof Error ? error : new Error(String(error)));
    }
  }

  async addComment(externalId: string, markdownBody: string): Promise<Result<void>> {
    try {
      const parsed = parseExternalId(externalId);
      if (!parsed) return Err(new Error(`Invalid externalId format: "${externalId}"`));
      // Re-assert at the sink, immediately before the parsed captures are spliced
      // into a path on a request carrying this.token (#1843).
      const repoPath = githubRepoPath(parsed.owner, parsed.repo);
      if (!repoPath) return Err(new Error(`Invalid externalId format: "${externalId}"`));

      const response = await fetchWithRetry(
        this.fetchFn,
        `${this.apiBase}/repos/${repoPath}/issues/${parsed.number}/comments`,
        {
          method: 'POST',
          headers: this.headers(),
          body: JSON.stringify({ body: markdownBody }),
        },
        this.retryOpts
      );

      if (!response.ok) {
        const text = await response.text();
        return Err(new Error(`GitHub API error ${response.status}: ${text}`));
      }

      return Ok(undefined);
    } catch (error) {
      return Err(error instanceof Error ? error : new Error(String(error)));
    }
  }

  private toTrackerComment(comment: {
    id: number;
    body: string;
    created_at: string;
    updated_at: string | null;
    user: { login: string };
  }): TrackerComment {
    return {
      id: String(comment.id),
      body: comment.body,
      createdAt: comment.created_at,
      updatedAt: comment.updated_at ?? null,
      author: comment.user?.login ?? 'ghost',
    };
  }

  private async fetchCommentPage(
    /** Already validated and percent-encoded by the caller (#1843). */
    repoPath: string,
    parsed: { owner: string; repo: string; number: number },
    page: number
  ): Promise<
    Result<
      Array<{
        id: number;
        body: string;
        created_at: string;
        updated_at: string | null;
        user: { login: string };
      }>
    >
  > {
    const perPage = 100;
    const response = await fetchWithRetry(
      this.fetchFn,
      `${this.apiBase}/repos/${repoPath}/issues/${parsed.number}/comments?per_page=${perPage}&page=${page}`,
      { method: 'GET', headers: this.headers() },
      this.retryOpts
    );

    if (!response.ok) {
      const text = await response.text();
      return Err(new Error(`GitHub API error ${response.status}: ${text}`));
    }

    return Ok(
      (await response.json()) as Array<{
        id: number;
        body: string;
        created_at: string;
        updated_at: string | null;
        user: { login: string };
      }>
    );
  }

  async fetchComments(externalId: string): Promise<Result<TrackerComment[]>> {
    try {
      const parsed = parseExternalId(externalId);
      if (!parsed) return Err(new Error(`Invalid externalId format: "${externalId}"`));
      // Re-assert at the sink, immediately before the parsed captures are spliced
      // into a path on a request carrying this.token (#1843).
      const repoPath = githubRepoPath(parsed.owner, parsed.repo);
      if (!repoPath) return Err(new Error(`Invalid externalId format: "${externalId}"`));

      const comments: TrackerComment[] = [];
      const perPage = 100;
      let page = 1;

      while (true) {
        const pageResult = await this.fetchCommentPage(repoPath, parsed, page);
        if (!pageResult.ok) return pageResult;

        for (const comment of pageResult.value) {
          comments.push(this.toTrackerComment(comment));
        }

        if (pageResult.value.length < perPage) break;
        page++;
      }

      return Ok(comments);
    } catch (error) {
      return Err(error instanceof Error ? error : new Error(String(error)));
    }
  }
}
