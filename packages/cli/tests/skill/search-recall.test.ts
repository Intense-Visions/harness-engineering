// Recall regression for skill search against the REAL bundled skills index (#1904).
//
// Bounding scoreSkill's keyword component (#1904) lowered the scores that the
// search cutoff reads, so queries that found the right skill on main returned
// nothing at all. Each query below found a relevant skill on main (or, where
// noted, found only irrelevant ones there); the test pins that it still finds
// the named relevant skill through the real handleSearchSkills cutoff.
import { describe, it, expect, vi } from 'vitest';
import * as path from 'node:path';
import { buildIndex } from '../../src/skill/index-builder';
import { handleSearchSkills } from '../../src/mcp/tools/search-skills';

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');

// Real scoring and cutoff; only the cached/IO-backed inputs are replaced, so the
// test reads the bundled skills and writes nothing to the repository.
vi.mock('../../src/skill/index-builder', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/skill/index-builder')>();
  return {
    ...actual,
    loadOrRebuildIndex: vi.fn((platform: string, root: string) =>
      actual.buildIndex(platform as 'claude-code', root)
    ),
  };
});
vi.mock('../../src/skill/stack-profile', () => ({ loadOrGenerateProfile: vi.fn(() => null) }));
vi.mock('../../src/skill/health-snapshot', () => ({
  loadCachedSnapshot: vi.fn(() => null),
  isSnapshotFresh: vi.fn(() => false),
}));
vi.mock('../../src/config/loader', () => ({
  resolveConfig: vi.fn(() => ({ ok: true, value: {} })),
}));

async function search(query: string): Promise<string[]> {
  const res = await handleSearchSkills({ query, path: REPO_ROOT, limit: 1000 });
  const body = JSON.parse(res.content[0]!.text) as { results: Array<{ name: string }> };
  return body.results.map((r) => r.name);
}

// [query, a relevant skill it must find]
const RECALL: ReadonlyArray<readonly [string, string]> = [
  ['add oauth login', 'harness-auth'],
  ['debug a failing test', 'harness-integration-test'],
  ['fix flaky test', 'harness-test-data'],
  ['tdd', 'test-tdd-workflow'],
  ['write tests first with test driven development', 'test-tdd-workflow'],
  ['refactor this module safely', 'mobile-native-modules'],
  ['add a component', 'astro-component-pattern'],
  ['integration verification', 'harness-integration-test'],
  ['database migration', 'prisma-migrations'],
  ['react performance', 'perf-client-side-rendering'],
  ['docker deploy kubernetes', 'harness-containerization'],
  ['security scan', 'harness-security-review'],
  ['code review', 'harness-pre-commit-review'],
  // On main this found only angular-state-management (a stopword match on "new").
  ['create a new skill', 'harness-skill-authoring'],
];

describe('skill search recall on the real index (#1904)', () => {
  it('the bundled skills index is present', () => {
    expect(Object.keys(buildIndex('claude-code', REPO_ROOT).skills).length).toBeGreaterThan(100);
  });

  it.each(RECALL)('%s finds %s', async (query, skill) => {
    expect(await search(query)).toContain(skill);
  });
});
