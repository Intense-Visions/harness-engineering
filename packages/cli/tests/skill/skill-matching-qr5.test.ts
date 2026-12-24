// Quality round 5 follow-ups on skill matching:
// S1 — a neverSuggest skill must not decide the "fix ci" domain-word fallback.
// S2 — only allow-listed stems take `-ize` (`container` -> `containerized`),
//      so `author` / `local` do not drift to `authorized` / `localize`.
import { describe, it, expect } from 'vitest';
import * as path from 'node:path';
import { buildIndex } from '../../src/skill/index-builder';
import type { SkillIndexEntry, SkillsIndex } from '../../src/skill/index-builder';
import { suggest } from '../../src/skill/dispatcher';
import { containsMarker, matchesWholeWord } from '../../src/skill/signal-extractor';

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');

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

const index = (skills: Record<string, SkillIndexEntry>): SkillsIndex => ({
  version: 1,
  hash: 'abc',
  generatedAt: '2025-01-01',
  skills,
});

const names = (idx: SkillsIndex, task: string, neverSuggest: string[] = []): string[] =>
  suggest(idx, task, null, [], { neverSuggest, alwaysSuggest: [] }).suggestions.map((s) => s.name);

describe('S1: a neverSuggest skill does not decide the domain-word fallback', () => {
  const skills = {
    'ci-pipelines': entry({ keywords: ['ci', 'continuous integration'] }),
    'bug-triage': entry({ keywords: ['bug-fix'] }),
    'legacy-ci-fixer': entry({ keywords: ['ci', 'fix'] }),
  };

  it('positive control: unbanned, the skill about both suppresses the fallback', () => {
    const got = names(index(skills), 'fix ci');
    expect(got).toContain('legacy-ci-fixer');
    expect(got).not.toContain('ci-pipelines');
  });

  it('banned, the skill about both no longer suppresses the fallback', () => {
    const got = names(index(skills), 'fix ci', ['legacy-ci-fixer']);
    expect(got).not.toContain('legacy-ci-fixer');
    expect(got).toContain('ci-pipelines');
  });

  it('real index: banning an added ci+fix skill keeps the CI skills for "fix ci"', () => {
    const real = buildIndex('claude-code', REPO_ROOT);
    const withBanned: SkillsIndex = {
      ...real,
      skills: {
        ...real.skills,
        'legacy-ci-fixer': entry({ keywords: ['ci', 'fix'], description: 'old ci fixer' }),
      },
    };
    // Positive control: unbanned, it covers the domain and the CI skills drop out.
    expect(names(withBanned, 'fix ci')).not.toContain('harness-workflow-audit');
    const got = names(withBanned, 'fix ci', ['legacy-ci-fixer']);
    expect(got).toContain('harness-workflow-audit');
    expect(got).not.toContain('legacy-ci-fixer');
  });
});

describe('S2: only allow-listed stems take -ize', () => {
  it('container still matches its -ize forms (intended)', () => {
    expect(containsMarker('a containerized app', 'container')).toBe(true);
    expect(matchesWholeWord('container', 'containerize')).toBe(true);
    expect(containsMarker('normalize the schema', 'normal')).toBe(true);
  });

  it('memo matches memoize (react-memoization-pattern keyword)', () => {
    expect(containsMarker('memoize the selector', 'memo')).toBe(true);
  });

  it('visual matches visualize', () => {
    expect(containsMarker('visualize the data', 'visual')).toBe(true);
  });

  it('author does not match authorized, local does not match localize', () => {
    expect(containsMarker('authorized requests only', 'author')).toBe(false);
    expect(matchesWholeWord('author', 'authorized')).toBe(false);
    expect(containsMarker('localize the strings', 'local')).toBe(false);
    expect(matchesWholeWord('local', 'localize')).toBe(false);
    // The ordinary inflections of those stems still match.
    expect(containsMarker('the authors', 'author')).toBe(true);
    expect(containsMarker('local models', 'local')).toBe(true);
  });
});
