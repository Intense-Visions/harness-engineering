import { paginate } from '@harness-engineering/core';
import { loadOrRebuildIndex } from '../../skill/index-builder.js';
import { loadOrGenerateProfile } from '../../skill/stack-profile.js';
import {
  isExactNameQuery,
  queryTermsOf,
  scoreCutoff,
  scoreSkill,
  scoringTermCount,
  skillQueryTerms,
} from '../../skill/dispatcher.js';
import { loadCachedSnapshot, isSnapshotFresh } from '../../skill/health-snapshot.js';
import { resolveConfig } from '../../config/loader.js';

export const searchSkillsDefinition = {
  name: 'search_skills',
  description:
    'Search the skill catalog for domain-specific skills. Returns ranked results based on keyword, name, description, and stack-signal matching. Use this to discover catalog skills that are not loaded as slash commands.',
  inputSchema: {
    type: 'object' as const,
    properties: {
      query: {
        type: 'string',
        description: 'Natural language or keyword query to search for skills',
      },
      path: {
        type: 'string',
        description: 'Project root path (defaults to cwd)',
      },
      platform: {
        type: 'string',
        enum: ['claude-code', 'gemini-cli'],
        description: 'Target platform (defaults to claude-code)',
      },
      offset: {
        type: 'number',
        description: 'Number of results to skip (default 0)',
      },
      limit: {
        type: 'number',
        description: 'Maximum results to return (default 5)',
      },
    },
    required: ['query'],
  },
};

export async function handleSearchSkills(
  input: Record<string, unknown>
): Promise<{ content: Array<{ type: string; text: string }> }> {
  const query = input.query as string;
  const projectRoot = (input.path as string) || process.cwd();
  const platform = (input.platform as string) || 'claude-code';

  // Load config for tier overrides
  const configResult = resolveConfig();
  const tierOverrides = configResult.ok ? configResult.value.skills?.tierOverrides : undefined;

  const index = loadOrRebuildIndex(platform, projectRoot, tierOverrides);
  const profile = loadOrGenerateProfile(projectRoot);

  // Load cached health snapshot for passive search boost
  const snapshot = loadCachedSnapshot(projectRoot);
  const freshSnapshot = snapshot && isSnapshotFresh(snapshot, projectRoot) ? snapshot : undefined;

  const queryTerms = queryTermsOf(query);

  // Minimum score to surface a result — filters noise from incidental substring matches.
  // The suggest() dispatcher uses RECOMMEND_CUTOFF (0.34); search uses a lower base since
  // it's exploratory.
  // Both scale with the query's term count (scoreCutoff), because scoreSkill's
  // query-match components are fractions of the query terms.
  const MIN_SCORE = scoreCutoff(0.25, scoringTermCount(queryTerms));
  // The terms each skill is scored on: the whole query, or its domain words alone
  // when no skill matches them together with a longer term ("fix ci").
  const termsFor = skillQueryTerms(index, queryTerms);
  const listAll = query.trim().length === 0;

  const results: Array<{
    name: string;
    description: string;
    keywords: string[];
    phases: string[];
    score: number;
    source: string;
  }> = [];

  for (const [name, entry] of Object.entries(index.skills)) {
    // A query that is the skill's own name finds it first, whatever its other
    // scores. Everything else is scored by the shared scoreSkill, with no
    // recency context in search.
    const exactName = isExactNameQuery(query, name);
    const score = exactName
      ? 1
      : scoreSkill(entry, termsFor(entry, name), profile, [], name, freshSnapshot);

    // Only an empty query lists everything; a query of nothing but filler words
    // ("how to use") has no terms either, but asked for something, so it gets
    // the ordinary cutoff and no results.
    if (exactName || score >= MIN_SCORE || listAll) {
      results.push({
        name,
        description: entry.description,
        keywords: entry.keywords,
        phases: entry.phases,
        score: Math.round(score * 100) / 100,
        source: entry.source,
      });
    }
  }

  results.sort((a, b) => b.score - a.score);
  const { items, pagination } = paginate(
    results,
    (input.offset as number) ?? 0,
    (input.limit as number) ?? 5
  );

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify({ results: items, pagination }, null, 2),
      },
    ],
  };
}
