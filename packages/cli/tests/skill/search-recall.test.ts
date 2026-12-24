// Recall and precision regressions for skill search against the REAL bundled
// skills index (#1904).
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
import { QUERY_STOPWORDS, suggest } from '../../src/skill/dispatcher';

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');

// Real scoring and cutoff; only the cached/IO-backed inputs are replaced, so the
// test reads the bundled skills and writes nothing to the repository.
vi.mock('../../src/skill/index-builder', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/skill/index-builder')>();
  // Built once per root: the catalog does not change during the run.
  const built = new Map<string, ReturnType<typeof actual.buildIndex>>();
  return {
    ...actual,
    loadOrRebuildIndex: vi.fn((platform: string, root: string) => {
      const key = `${platform}:${root}`;
      if (!built.has(key)) built.set(key, actual.buildIndex(platform as 'claude-code', root));
      return built.get(key)!;
    }),
  };
});
vi.mock('../../src/skill/stack-profile', () => ({ loadOrGenerateProfile: vi.fn(() => null) }));
vi.mock('../../src/skill/health-snapshot', () => ({
  loadCachedSnapshot: vi.fn(() => null),
  isSnapshotFresh: vi.fn(() => false),
}));
vi.mock('../../src/config/loader', () => ({
  resolveConfig: vi.fn(() => ({ ok: true, value: {} })),
  findConfigFile: vi.fn(() => ({ ok: false, error: new Error('no config') })),
  loadConfig: vi.fn(() => ({ ok: true, value: {} })),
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
  ['refactoring', 'harness-refactoring'],
  ['debugging', 'harness-debugging'],
  ['add a component', 'astro-component-pattern'],
  ['integration verification', 'harness-integration-test'],
  ['database migration', 'prisma-migrations'],
  ['react performance', 'perf-client-side-rendering'],
  ['docker deploy kubernetes', 'harness-containerization'],
  ['security scan', 'harness-security-review'],
  ['code review', 'harness-pre-commit-review'],
  // Whole-word matching ended the substring matches that found these; each skill
  // now carries the keyword (#2790).
  ['debug', 'harness-debugging'],
  ['perf', 'harness-perf'],
  ['perf', 'perf-fleet'],
  ['performance', 'harness-perf'],
  ['performance', 'perf-fleet'],
  ['plan', 'harness-planning'],
  ['workflow audit', 'harness-workflow-audit'],
  ['security cryptographic randomness', 'security-cryptographic-randomness'],
  // Two-letter domain words were dropped from queries, so "set up ci" searched
  // for `set` alone and found db-nested-sets.
  ['set up ci', 'security-ci-security-testing'],
  ['ci', 'harness-workflow-audit'],
  ['ui components', 'css-headless-ui'],
  // A two-letter word adds when a skill matches it and costs nothing when it does
  // not: counted as a full term, it halved these skills' scores (#2807 review).
  ['db migration', 'drizzle-migrations'],
  ['db migration', 'harness-database'],
  ['ux writing', 'ux-writing-for-scanning'],
  ['ux copy', 'ux-button-cta-copy'],
  ['ux copy', 'ux-onboarding-copy'],
  ['ui testing', 'harness-visual-regression'],
  ['ui testing', 'test-playwright-setup'],
  // A skill's own name finds it, though a name match alone scores below the cutoff.
  ['harness-brainstorming', 'harness-brainstorming'],
  ['harness-autopilot', 'harness-autopilot'],
  ['harness-skill-authoring', 'harness-skill-authoring'],
  ['/harness:tdd', 'harness-tdd'],
  ['brainstorming', 'harness-brainstorming'],
];

describe('skill search recall on the real index (#1904)', () => {
  it('the bundled skills index is present', () => {
    expect(Object.keys(buildIndex('claude-code', REPO_ROOT).skills).length).toBeGreaterThan(100);
  });

  it.each(RECALL)('%s finds %s', async (query, skill) => {
    expect(await search(query)).toContain(skill);
  });
});

// Skills that only ever matched through a two-letter keyword (`IN`, `in`, `or`)
// sitting inside an -ing / -tion word.
const SUBSTRING_JUNK = ['db-query-rewriting', 'svelte-transitions-animations'];

describe('skill search precision on the real index (#1904)', () => {
  const index = buildIndex('claude-code', REPO_ROOT);

  it.each(['monitoring logging alerting', 'brainstorming', 'integration testing pipeline'])(
    'search %s returns no skill matched only by a substring keyword',
    async (query) => {
      const found = await search(query);
      for (const junk of SUBSTRING_JUNK) expect(found).not.toContain(junk);
    }
  );

  it('set up ci finds no skill matched only by the word set', async () => {
    const found = await search('set up ci');
    for (const junk of ['db-nested-sets', 'db-hierarchical-data', 'zod-array-validation']) {
      expect(found).not.toContain(junk);
    }
  });

  it('db migration finds no skill matched only by the word db', async () => {
    const found = await search('db migration');
    for (const dbOnly of ['drizzle-raw-sql', 'trpc-context-pattern', 'db-time-series']) {
      expect(found).not.toContain(dbOnly);
    }
    // Positive control: those skills are found for "db" alone.
    expect(await search('db')).toEqual(expect.arrayContaining(['drizzle-raw-sql']));
  });

  it('every skill is the first result for its own exact name', async () => {
    const names = Object.keys(index.skills);
    const missed: string[] = [];
    for (const name of names) {
      const res = await handleSearchSkills({ query: name, path: REPO_ROOT, limit: 1 });
      const body = JSON.parse(res.content[0]!.text) as { results: Array<{ name: string }> };
      if (body.results[0]?.name !== name) missed.push(name);
    }
    expect(missed).toEqual([]);
  }, 120_000);

  it('monitoring logging alerting finds harness-observability', async () => {
    expect(await search('monitoring logging alerting')).toContain('harness-observability');
  });

  it.each([
    'set up a new typescript project with linting formatting testing and continuous integration',
    'integration testing pipeline',
    'monitoring logging alerting',
  ])('suggest() for %s recommends no substring-keyword junk', (task) => {
    const names = suggest(index, task, null, []).suggestions.map((s) => s.name);
    for (const junk of SUBSTRING_JUNK) expect(names).not.toContain(junk);
  });

  it('a repeated word is one term, so it cannot lower the cutoffs and auto-inject', () => {
    const result = suggest(index, Array(8).fill('data').join(' '), null, []);
    expect(result.autoInjectKnowledge).toEqual([]);
  });

  it('no filler word dropped from queries is a whole catalog keyword', () => {
    const keywords = new Set(
      Object.values(index.skills).flatMap((e) => e.keywords.map((k) => k.toLowerCase()))
    );
    expect([...QUERY_STOPWORDS].filter((w) => keywords.has(w))).toEqual([]);
  });
});
