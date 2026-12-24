// Residual skill-matching fixes: the hyphenated "set-up" filler, the domain-word
// fallback when a query's longer terms miss its domain ("fix ci"), the
// recommendation cutoff that dropped a skill matching every term by keyword
// ("oauth2 login"), the `-ize` inflection ("containerized"), and whole-word
// phase classification in sequenceRecommendations.
//
// Synthetic indexes pin each rule; the real bundled index pins the queries that
// motivated it, through the real search_skills and suggest() paths.
import { describe, it, expect, vi } from 'vitest';
import * as path from 'node:path';
import { buildIndex } from '../../src/skill/index-builder';
import type { SkillIndexEntry, SkillsIndex } from '../../src/skill/index-builder';
import { handleSearchSkills } from '../../src/mcp/tools/search-skills';
import { queryTermsOf, suggest } from '../../src/skill/dispatcher';
import { containsMarker, matchesWholeWord } from '../../src/skill/signal-extractor';
import { sequenceRecommendations } from '../../src/skill/recommendation-engine';
import type { Recommendation } from '../../src/skill/recommendation-types';

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');

// Real scoring and cutoffs; only the cached/IO-backed inputs are replaced, so the
// test reads the bundled skills and writes nothing to the repository.
vi.mock('../../src/skill/index-builder', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/skill/index-builder')>();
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

function entry(overrides: Partial<SkillIndexEntry>): SkillIndexEntry {
  return {
    tier: 3,
    type: 'knowledge',
    description: '',
    keywords: [],
    stackSignals: [],
    cognitiveMode: undefined,
    phases: [],
    paths: [],
    relatedSkills: [],
    source: 'bundled',
    addresses: [],
    dependsOn: [],
    ...overrides,
  };
}

function index(skills: Record<string, SkillIndexEntry>): SkillsIndex {
  return { version: 1, hash: 'abc', generatedAt: '2025-01-01', skills };
}

const suggested = (idx: SkillsIndex, task: string): string[] =>
  suggest(idx, task, null, []).suggestions.map((s) => s.name);

/** Every skill suggest() returns in any of its lists, highest score first. */
function recommended(idx: SkillsIndex, task: string): string[] {
  const r = suggest(idx, task, null, []);
  const best = new Map<string, number>();
  for (const s of [...r.autoInjectKnowledge, ...r.knowledgeRecommendations, ...r.suggestions]) {
    best.set(s.name, Math.max(best.get(s.name) ?? 0, s.score));
  }
  return [...best.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

describe('"set-up" is filler like "set up"', () => {
  it('drops the hyphenated phrasal verb', () => {
    expect(queryTermsOf('set-up ci')).toEqual(['ci']);
    expect(queryTermsOf('set up ci')).toEqual(['ci']);
    // Positive control: `set` alone is a catalog keyword and stays a term.
    expect(queryTermsOf('set')).toEqual(['set']);
  });

  it('set-up ci finds CI skills, not a skill matched only by the word set', async () => {
    const found = await search('set-up ci');
    expect(found).toContain('security-ci-security-testing');
    expect(found).not.toContain('zod-array-validation');
  });
});

describe('domain words stand alone when the longer terms miss the domain', () => {
  const ciSkill = entry({ keywords: ['ci', 'continuous integration'] });
  const bugFix = entry({ keywords: ['bug-fix'] });

  it('fix ci recommends the CI skill when no skill is about both fix and ci', () => {
    expect(suggested(index({ 'ci-pipelines': ciSkill, 'bug-triage': bugFix }), 'fix ci')).toContain(
      'ci-pipelines'
    );
  });

  it('a skill about both keeps the domain word a bonus, as before', () => {
    const idx = index({
      'ci-pipelines': ciSkill,
      'bug-triage': bugFix,
      'ci-fixes': entry({ keywords: ['ci', 'fix'] }),
    });
    const names = suggested(idx, 'fix ci');
    expect(names).toContain('ci-fixes');
    // The longer term found the domain, so a skill matching `ci` alone is not
    // scored as if the query were "ci".
    expect(names).not.toContain('ci-pipelines');
  });

  it('a description that only mentions both words does not count as covering the domain', () => {
    const idx = index({
      'ci-pipelines': ciSkill,
      'bug-triage': bugFix,
      'fleet-sweep': entry({ description: 'Fix things across CI and everywhere else' }),
    });
    expect(suggested(idx, 'fix ci')).toContain('ci-pipelines');
  });

  it('a longer word that names a topic keeps the domain word a bonus (synthetic)', () => {
    const idx = index({
      'ui-kit': entry({ keywords: ['ui', 'components'] }),
      'a11y-review': entry({
        keywords: ['accessibility', 'audit'],
        description: 'Accessibility audit',
      }),
    });
    // No skill is about both "ui" and accessibility, but "accessibility" names
    // the topic, so the ui-only skill is not scored as if the query were "ui".
    const names = suggested(idx, 'ui accessibility audit');
    expect(names).toContain('a11y-review');
    expect(names).not.toContain('ui-kit');
  });

  it('a problem word next to a topic word does not trigger the fallback (synthetic)', () => {
    const idx = index({
      'ui-kit': entry({ keywords: ['ui', 'components'] }),
      'a11y-review': entry({ keywords: ['accessibility', 'audit'] }),
    });
    // Positive control: with only a problem word, "ui" stands alone.
    expect(suggested(idx, 'fix ui')).toContain('ui-kit');
    // "accessibility" names the topic, so the ui-only skill is not scored as if
    // the query were "ui".
    expect(suggested(idx, 'fix ui accessibility')).not.toContain('ui-kit');
  });

  it('real index: fix ui accessibility recommends no skill matched only by ui', () => {
    const idx = buildIndex('claude-code', REPO_ROOT);
    const offTopic = recommended(idx, 'fix ui accessibility').filter((n) => {
      const e = idx.skills[n]!;
      const text = [n, ...e.keywords, e.description].join(' ').toLowerCase();
      return !/accessib|\bfix/.test(text);
    });
    expect(offTopic).toEqual([]);
  });

  it('real index: ui accessibility audit recommends harness-accessibility first', () => {
    const names = recommended(buildIndex('claude-code', REPO_ROOT), 'ui accessibility audit');
    expect(names[0]).toBe('harness-accessibility');
  });

  it('real index: ui dark mode toggle recommends the dark-mode skills first', () => {
    const names = recommended(buildIndex('claude-code', REPO_ROOT), 'ui dark mode toggle');
    expect(names.slice(0, 2).sort()).toEqual(['css-dark-mode', 'design-dark-mode-color']);
  });

  it('real index: ci caching dependencies recommends no skill matched only by ci', () => {
    const idx = buildIndex('claude-code', REPO_ROOT);
    const names = recommended(idx, 'ci caching dependencies');
    // Every recommendation must match a longer word of the task.
    const offTopic = names.filter((n) => {
      const e = idx.skills[n]!;
      const text = [n, ...e.keywords, e.description].join(' ').toLowerCase();
      return !/cach|dependenc/.test(text);
    });
    expect(offTopic).toEqual([]);
  });

  it.each([
    ['fix ci', 'harness-workflow-audit'],
    ['ci failing', 'harness-workflow-audit'],
    ['fix ci', 'security-ci-security-testing'],
  ])('real index: search %s finds %s', async (query, skill) => {
    expect(await search(query)).toContain(skill);
  });

  it.each(['fix ci', 'ci failing'])('real index: suggest %s recommends a CI skill', (task) => {
    const names = suggested(buildIndex('claude-code', REPO_ROOT), task);
    expect(names).toEqual(expect.arrayContaining(['harness-workflow-audit']));
  });
});

describe('a skill matching every term by keyword, with description support, is recommended', () => {
  // Two terms, both keywords (0.3), one of two in the description (0.05): 0.35.
  const auth = entry({ keywords: ['oauth2', 'login'], description: 'Login flows' });
  // Both keywords, no description support: 0.3.
  const bare = entry({ keywords: ['oauth2', 'login'] });

  it('recommends the 0.35 skill and not the keyword-only 0.3 one', () => {
    const names = suggested(index({ 'auth-flows': auth, 'auth-bare': bare }), 'oauth2 login');
    expect(names).toContain('auth-flows');
    expect(names).not.toContain('auth-bare');
  });

  it('real index: suggest oauth2 login recommends harness-auth', () => {
    expect(suggested(buildIndex('claude-code', REPO_ROOT), 'oauth2 login')).toContain(
      'harness-auth'
    );
  });
});

describe('-ize inflections are the same word', () => {
  it('container matches containerized, not author authorization', () => {
    expect(containsMarker('a containerized app', 'container')).toBe(true);
    expect(matchesWholeWord('container', 'containerizing')).toBe(true);
    // The -ization nouns drift too far from short stems.
    expect(matchesWholeWord('author', 'authorization')).toBe(false);
    expect(matchesWholeWord('local', 'localization')).toBe(false);
    // Still whole words: no match inside another word.
    expect(containsMarker('a recontainerized app', 'container')).toBe(false);
  });

  it('real index: search containerized finds harness-containerization', async () => {
    expect(await search('containerized')).toContain('harness-containerization');
  });
});

describe('sequenceRecommendations classifies phases by whole words of the name', () => {
  function rec(name: string, score: number): Recommendation {
    return {
      skillName: name,
      score,
      urgency: 'recommended',
      reasons: [],
      sequence: 0,
      triggeredBy: [],
    };
  }

  it('latest-* is not a validation skill and prefix-* is not a fix skill', () => {
    // All three are unclassified, so they order by score alone.
    const order = sequenceRecommendations(
      [rec('latest-changelog', 0.1), rec('prefix-routes', 0.2), rec('unrelated-skill', 0.9)],
      new Map()
    ).map((r) => r.skillName);
    expect(order).toEqual(['unrelated-skill', 'prefix-routes', 'latest-changelog']);
  });

  it('inflected names still classify (positive control)', () => {
    const order = sequenceRecommendations(
      [
        rec('node-testing-patterns', 0.9),
        rec('harness-refactoring', 0.5),
        rec('security-dependency-auditing', 0.1),
      ],
      new Map()
    ).map((r) => r.skillName);
    expect(order).toEqual([
      'security-dependency-auditing',
      'harness-refactoring',
      'node-testing-patterns',
    ]);
  });
});
