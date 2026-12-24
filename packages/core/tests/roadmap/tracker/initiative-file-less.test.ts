import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { RoadmapFeature, RoadmapMilestone } from '@harness-engineering/types';
import { parseBodyBlock, serializeBodyBlock } from '../../../src/roadmap/tracker/body-metadata';
import { GitHubIssuesTrackerAdapter } from '../../../src/roadmap/tracker/adapters/github-issues';
import { LinearTrackerAdapter } from '../../../src/roadmap/tracker/adapters/linear';
import { bodyMetaMatches } from '../../../src/roadmap/migrate/body-diff';
import { buildMigrationPlan } from '../../../src/roadmap/migrate/plan-builder';

// File-less mode carries the optional Initiative row field in the tracker body's
// harness-meta block (docs/changes/roadmap-evidence-reporter/proposal.md).

const META_BODY = [
  'Export invoices as CSV.',
  '',
  '<!-- harness-meta:start -->',
  'spec: docs/changes/billing-export/proposal.md',
  'initiative: ivwork:F-12',
  '<!-- harness-meta:end -->',
].join('\n');

describe('body-meta: initiative', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => warnSpy.mockRestore());

  it('parses `initiative:` from the block', () => {
    expect(parseBodyBlock(META_BODY).meta.initiative).toBe('ivwork:F-12');
  });

  it('serializes it after the other fields, round-tripping byte for byte', () => {
    const { summary, meta } = parseBodyBlock(META_BODY);
    expect(serializeBodyBlock(summary, meta)).toBe(META_BODY);
  });

  it('places it last even when every other field is present', () => {
    const body = serializeBodyBlock('S', {
      spec: 's.md',
      plan: 'p.md',
      blocked_by: ['a'],
      priority: 'P1',
      milestone: 'M1',
      initiative: 'ivwork:F-1',
    });
    const lines = body.split('\n');
    expect(lines[lines.length - 2]).toBe('initiative: ivwork:F-1');
    const again = parseBodyBlock(body);
    expect(serializeBodyBlock(again.summary, again.meta)).toBe(body);
  });

  it('drops a value outside the shape with a warning, like other malformed metadata', () => {
    const body = META_BODY.replace('ivwork:F-12', 'ivwork:F 12');
    expect(parseBodyBlock(body).meta.initiative).toBeUndefined();
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('initiative'));
  });

  it('ignores a non-string value', () => {
    const body = META_BODY.replace('initiative: ivwork:F-12', 'initiative: 12');
    expect(parseBodyBlock(body).meta.initiative).toBeUndefined();
  });

  it('a null initiative emits nothing', () => {
    expect(serializeBodyBlock('S', { initiative: null })).toBe('S');
  });
});

// --- GitHub Issues adapter --------------------------------------------------

function mockResponse(status: number, body: unknown, etag?: string) {
  const headers = new Headers();
  if (etag) headers.set('ETag', etag);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers,
    text: async () => JSON.stringify(body),
    json: async () => body,
  };
}

function mockFetchSequence(
  ...responses: Array<{ status: number; body: unknown; etag?: string }>
): typeof fetch {
  const fn = vi.fn();
  for (const r of responses) fn.mockResolvedValueOnce(mockResponse(r.status, r.body, r.etag));
  return fn as unknown as typeof fetch;
}

function rawIssue(over: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    number: 1,
    title: 'Shared billing export',
    state: 'open',
    body: META_BODY,
    labels: [{ name: 'harness-managed' }],
    assignees: [],
    milestone: null,
    created_at: '2026-12-24T00:00:00Z',
    updated_at: '2026-12-24T00:00:00Z',
    ...over,
  };
}

function calls(fetchFn: typeof fetch): unknown[][] {
  return (fetchFn as unknown as { mock: { calls: unknown[][] } }).mock.calls;
}

function sentBody(fetchFn: typeof fetch, index: number): string {
  const init = calls(fetchFn)[index]![1] as { body: string };
  return (JSON.parse(init.body) as { body: string }).body;
}

describe('GitHubIssuesTrackerAdapter: initiative', () => {
  it('reads initiative from the issue body', async () => {
    const fetchFn = mockFetchSequence({ status: 200, body: [rawIssue()], etag: 'W/"a"' });
    const adapter = new GitHubIssuesTrackerAdapter({ token: 'tok', repo: 'o/r', fetchFn });
    const r = await adapter.fetchAll();
    expect(r.ok && r.value.features[0]!.initiative).toBe('ivwork:F-12');
  });

  it('leaves initiative unset on an issue whose body has none', async () => {
    const fetchFn = mockFetchSequence({
      status: 200,
      body: [rawIssue({ body: serializeBodyBlock('S', { spec: 'x.md' }) })],
      etag: 'W/"a"',
    });
    const adapter = new GitHubIssuesTrackerAdapter({ token: 'tok', repo: 'o/r', fetchFn });
    const r = await adapter.fetchAll();
    expect(r.ok && 'initiative' in r.value.features[0]!).toBe(false);
  });

  it('create writes initiative into the body-meta block', async () => {
    const fetchFn = mockFetchSequence({ status: 201, body: rawIssue(), etag: 'W/"n"' });
    const adapter = new GitHubIssuesTrackerAdapter({ token: 'tok', repo: 'o/r', fetchFn });
    const r = await adapter.create({ name: 'X', summary: 'S', initiative: 'ivwork:F-12' });
    expect(r.ok).toBe(true);
    expect(sentBody(fetchFn, 0)).toContain('initiative: ivwork:F-12');
  });

  it('update sets initiative and keeps the other body fields', async () => {
    const fetchFn = mockFetchSequence(
      { status: 200, body: rawIssue(), etag: 'W/"a"' },
      { status: 200, body: rawIssue(), etag: 'W/"b"' }
    );
    const adapter = new GitHubIssuesTrackerAdapter({ token: 'tok', repo: 'o/r', fetchFn });
    await adapter.update('github:o/r#1', { initiative: 'ivwork:F-99' });
    const body = sentBody(fetchFn, 1);
    expect(body).toContain('initiative: ivwork:F-99');
    expect(body).toContain('spec: docs/changes/billing-export/proposal.md');
  });

  it('update with initiative: null clears it', async () => {
    const fetchFn = mockFetchSequence(
      { status: 200, body: rawIssue(), etag: 'W/"a"' },
      { status: 200, body: rawIssue(), etag: 'W/"b"' }
    );
    const adapter = new GitHubIssuesTrackerAdapter({ token: 'tok', repo: 'o/r', fetchFn });
    await adapter.update('github:o/r#1', { initiative: null });
    expect(sentBody(fetchFn, 1)).not.toContain('initiative:');
  });

  it('an update of another body field keeps the existing initiative', async () => {
    const fetchFn = mockFetchSequence(
      { status: 200, body: rawIssue(), etag: 'W/"a"' },
      { status: 200, body: rawIssue(), etag: 'W/"b"' }
    );
    const adapter = new GitHubIssuesTrackerAdapter({ token: 'tok', repo: 'o/r', fetchFn });
    await adapter.update('github:o/r#1', { priority: 'P0' });
    const body = sentBody(fetchFn, 1);
    expect(body).toContain('priority: P0');
    expect(body).toContain('initiative: ivwork:F-12');
  });
});

// --- Linear adapter ----------------------------------------------------------

function linearFetch(issueDescription: string) {
  const sent: Array<{ query: string; variables: Record<string, unknown> }> = [];
  const issue = {
    id: 'uuid-1',
    title: 'Ship login',
    description: issueDescription,
    state: { type: 'started', name: 'In Progress' },
    assignee: null,
    priority: 0,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
  };
  const fetchFn = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse((init?.body as string | undefined) ?? '{}') as {
      query: string;
      variables: Record<string, unknown>;
    };
    sent.push(body);
    const data = body.query.includes('issueUpdate')
      ? { issueUpdate: { success: true, issue } }
      : { issue };
    return new Response(JSON.stringify({ data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  return { fetchFn: fetchFn as unknown as typeof fetch, sent };
}

describe('LinearTrackerAdapter: initiative', () => {
  it('reads it, and an update of another body field keeps it', async () => {
    const { fetchFn, sent } = linearFetch(META_BODY);
    const adapter = new LinearTrackerAdapter({ apiKey: 'lin_test', teamId: 't', fetchFn });
    const read = await adapter.fetchById('linear:uuid-1');
    expect(read.ok && read.value?.feature.initiative).toBe('ivwork:F-12');
    await adapter.update('linear:uuid-1', { spec: 'docs/new.md' });
    const input = sent.find((c) => c.query.includes('issueUpdate'))!.variables.input as Record<
      string,
      unknown
    >;
    expect(String(input.description)).toContain('initiative: ivwork:F-12');
    expect(String(input.description)).toContain('docs/new.md');
  });

  it('update sets initiative', async () => {
    const { fetchFn, sent } = linearFetch(META_BODY);
    const adapter = new LinearTrackerAdapter({ apiKey: 'lin_test', teamId: 't', fetchFn });
    await adapter.update('linear:uuid-1', { initiative: 'ivwork:F-7' });
    const input = sent.find((c) => c.query.includes('issueUpdate'))!.variables.input as Record<
      string,
      unknown
    >;
    expect(String(input.description)).toContain('initiative: ivwork:F-7');
  });
});

// --- Migration to file-less -------------------------------------------------

describe('migrate --to=file-less carries initiative', () => {
  const feature: RoadmapFeature = {
    name: 'Shared billing export',
    status: 'planned',
    spec: null,
    plans: [],
    blockedBy: [],
    summary: 'Export invoices as CSV.',
    assignee: null,
    priority: null,
    externalId: null,
    updatedAt: null,
    initiative: 'ivwork:F-12',
  };
  const milestone: RoadmapMilestone = {
    name: 'Current Work',
    isBacklog: false,
    features: [feature],
  };

  const roadmap = (features: RoadmapFeature[]) => ({
    frontmatter: {} as never,
    milestones: [{ ...milestone, features }],
    assignmentHistory: [],
  });
  const noHistory = async () => new Set<string>();

  it('creates the issue with the initiative', async () => {
    const plan = await buildMigrationPlan(roadmap([feature]), [], noHistory, async () => null);
    expect(plan.toCreate[0]!.input.initiative).toBe('ivwork:F-12');
  });

  it('patches an existing issue whose body lacks the initiative', async () => {
    const linked = { ...feature, externalId: 'github:o/r#1' };
    const tracked = {
      externalId: 'github:o/r#1',
      name: linked.name,
      status: 'planned' as const,
      summary: linked.summary,
      spec: null,
      plans: [],
      blockedBy: [],
      assignee: null,
      priority: null,
      milestone: 'Current Work',
      createdAt: '2026-12-24T00:00:00Z',
      updatedAt: null,
    };
    const body = serializeBodyBlock(linked.summary, { milestone: 'Current Work' });
    const plan = await buildMigrationPlan(
      roadmap([linked]),
      [tracked],
      noHistory,
      async () => body
    );
    expect(plan.toUpdate).toHaveLength(1);
    expect(plan.toUpdate[0]!.patch.initiative).toBe('ivwork:F-12');
    const withIt = serializeBodyBlock(linked.summary, {
      milestone: 'Current Work',
      initiative: 'ivwork:F-12',
    });
    const again = await buildMigrationPlan(
      roadmap([linked]),
      [tracked],
      noHistory,
      async () => withIt
    );
    expect(again.unchanged).toHaveLength(1);
  });

  it('bodyMetaMatches compares initiative', () => {
    expect(bodyMetaMatches({ initiative: 'ivwork:F-1' }, { initiative: 'ivwork:F-1' })).toBe(true);
    expect(bodyMetaMatches({ initiative: 'ivwork:F-1' }, {})).toBe(false);
    expect(bodyMetaMatches({ initiative: null }, {})).toBe(true);
  });
});
