import { minimatch } from 'minimatch';
import type { SkillsIndex, SkillIndexEntry } from './index-builder.js';
import type { StackProfile } from './stack-profile.js';
import type { HealthSnapshot } from './health-snapshot.js';
import { containsMarker, matchesWholeWord } from './signal-extractor.js';

export interface DispatcherConfig {
  alwaysSuggest?: string[];
  neverSuggest?: string[];
}

export interface Suggestion {
  name: string;
  description: string;
  score: number;
  reason?: string;
}

export interface SuggestResult {
  /** Behavioral skills (up to 3) + knowledge recommendations (up to 3), sorted by score */
  suggestions: Suggestion[];
  /** Knowledge skills with score ≥ 0.7 (scaled by scoreCutoff) — auto-injected as Instructions context */
  autoInjectKnowledge: Suggestion[];
  /** Knowledge skills with score 0.34–0.7 (scaled by scoreCutoff), plus related_skills traversal results */
  knowledgeRecommendations: Suggestion[];
}

const TIER_1_SKILLS = new Set([
  'harness-brainstorming',
  'harness-planning',
  'harness-execution',
  'harness-autopilot',
  'harness-tdd',
  'harness-debugging',
  'harness-refactoring',
]);

/**
 * Check whether a skill name belongs to the Tier 1 workflow set.
 * The dispatcher only fires for Tier 1 skills.
 */
export function isTier1Skill(skillName: string): boolean {
  return TIER_1_SKILLS.has(skillName);
}

/**
 * Compute a 0-1 health relevance score for a skill against a health snapshot.
 *
 * Score is proportional to the overlap between the skill's declared `addresses`
 * signals and the snapshot's active signals. When addresses specify weights,
 * the weighted sum is used; otherwise each address contributes equally.
 *
 * Returns 0 when the skill has no addresses.
 */
export function computeHealthScore(entry: SkillIndexEntry, snapshot: HealthSnapshot): number {
  if (entry.addresses.length === 0) return 0;

  const activeSignals = new Set(snapshot.signals);

  const hasWeights = entry.addresses.some((a) => a.weight !== undefined);

  if (hasWeights) {
    // Weighted mode: sum matched weights / total weight
    let totalWeight = 0;
    let matchedWeight = 0;
    for (const addr of entry.addresses) {
      const w = addr.weight ?? 0.5;
      totalWeight += w;
      if (activeSignals.has(addr.signal)) {
        matchedWeight += w;
      }
    }
    return totalWeight > 0 ? matchedWeight / totalWeight : 0;
  }

  // Unweighted mode: count matched / total
  const matched = entry.addresses.filter((a) => activeSignals.has(a.signal)).length;
  return matched / entry.addresses.length;
}

/**
 * Words that carry no skill signal in a task or search query: English function
 * words and generic task verbs ("add", "make", "using"). They are dropped before
 * scoring because every component of {@link scoreSkill} divides by the number of
 * query terms — a filler word cannot match a skill, so leaving it in only
 * dilutes every real match ("add oauth login" scores harness-auth on two terms,
 * not three).
 *
 * A word that is a whole keyword of some catalog skill is NOT filler, however
 * generic it looks (`new`, `get`, `set`, `create`, `and`, `not`, `from`,
 * `where` are each one), so it is kept out of this list; the real-index test in
 * tests/skill/search-recall.test.ts pins that.
 */
export const QUERY_STOPWORDS: ReadonlySet<string> = new Set([
  'the',
  'for',
  'with',
  'into',
  'onto',
  'that',
  'this',
  'these',
  'those',
  'are',
  'was',
  'were',
  'been',
  'being',
  'have',
  'has',
  'had',
  'does',
  'did',
  'can',
  'could',
  'should',
  'would',
  'will',
  'shall',
  'may',
  'might',
  'must',
  'but',
  'our',
  'your',
  'their',
  'its',
  'his',
  'her',
  'them',
  'they',
  'you',
  'all',
  'any',
  'some',
  'how',
  'what',
  'when',
  'which',
  'who',
  'why',
  'there',
  'here',
  'about',
  'then',
  'than',
  'also',
  'just',
  'very',
  'via',
  'per',
  'add',
  'adding',
  'creating',
  'make',
  'making',
  'use',
  'using',
  'want',
  'need',
  'please',
  'help',
  'let',
  'way',
  'thing',
  'things',
]);

/**
 * Two-letter words that name a whole domain, so a query keeps them although it
 * drops every other word shorter than 3 characters: "set up ci" is about CI,
 * not about `set`. Skill name segments (`db-`, `ui-`) keep them too.
 */
export const SHORT_QUERY_TERMS: ReadonlySet<string> = new Set([
  'ai',
  'cd',
  'ci',
  'db',
  'ml',
  'qa',
  'ts',
  'ui',
  'ux',
]);

/** True when a word is long enough to match on, or is a {@link SHORT_QUERY_TERMS} word. */
function isMatchableWord(word: string): boolean {
  return word.length > 2 || SHORT_QUERY_TERMS.has(word);
}

/**
 * Split a task description or search query into the terms {@link scoreSkill}
 * matches: lower-cased, whitespace-separated, stripped of leading and trailing
 * punctuation (`test,` is `test`; `c++` and `c#` keep their suffix), at least 3
 * characters or a {@link SHORT_QUERY_TERMS} word, and not a
 * {@link QUERY_STOPWORDS} filler word.
 */
export function queryTermsOf(text: string): string[] {
  const terms = text
    .toLowerCase()
    // The phrasal verb "set up" (or "set-up") is filler like "add" or "make";
    // alone, `set` found db-nested-sets for "set up ci", and the hyphenated
    // `set-up` survived as one term that matched the keyword `set`. `set` by
    // itself is a catalog keyword, so it stays a term.
    .replace(/\bset[\s-]+up\b/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}+#]+$/gu, ''))
    .filter((t) => isMatchableWord(t) && !QUERY_STOPWORDS.has(t));
  // Each distinct term counts once: a repeated word must not inflate the term
  // count, which would both dilute every match and lower scoreCutoff.
  return [...new Set(terms)];
}

/**
 * How many query terms {@link scoreSkill}'s match fractions divide by, and
 * {@link scoreCutoff} scales by: the terms that are not {@link SHORT_QUERY_TERMS}
 * words. A short domain word is a bonus when it matches and no penalty when it
 * does not, because many skills about a domain never spell its abbreviation
 * ("db migration" must find drizzle-migrations). A query of short words only
 * ("ci") divides by all of them.
 */
export function scoringTermCount(queryTerms: readonly string[]): number {
  const long = queryTerms.filter((t) => !SHORT_QUERY_TERMS.has(t)).length;
  return long > 0 ? long : queryTerms.length;
}

/**
 * A score cutoff adjusted for how many terms the query has.
 *
 * Every query-match component of {@link scoreSkill} is a fraction of the query
 * terms, so a skill that matches one term of a three-term query perfectly
 * scores a third of what it scores for that term alone. A fixed cutoff therefore
 * rejects multi-term queries that a one-term query would pass ("debug a failing
 * test" vs "test"). Up to two terms the cutoff is `base`; beyond that it scales
 * by `2 / termCount`, but never below `base / 2`, so a long task description
 * cannot pull it toward zero and let every incidental match through.
 */
export function scoreCutoff(base: number, termCount: number): number {
  return base * Math.max(0.5, Math.min(1, 2 / Math.max(termCount, 1)));
}

/**
 * The base cutoff for a knowledge recommendation from {@link suggest}, for a one-
 * or two-term task (scaled by {@link scoreCutoff} beyond that).
 *
 * A skill whose keywords match every term of the task scores 0.3 from keywords,
 * plus 0.1 times the share of terms its description also carries. At 0.4 that
 * was not enough: "oauth2 login" scored harness-auth 0.35 and recommended
 * nothing. 0.34 admits a full keyword match with some description support,
 * with a margin below 0.35, but not a keyword match alone (0.3) or a partial one.
 * On a 30-query labelled sample it raised the queries with a relevant
 * recommendation from 13 to 19, with precision within one result of 0.4's (31/35
 * at 0.4, 46/52 at 0.34); 0.32 and 0.30 lowered it (47/54, 50/61).
 */
export const RECOMMEND_CUTOFF = 0.34;

/**
 * True when a search query is a skill's own name: `harness-brainstorming`,
 * `harness brainstorming`, the slash-command form `/harness:brainstorming`, or
 * the bare `brainstorming` for a `harness-` skill. {@link scoreSkill} caps a
 * name match at 0.15, below the search cutoff, so a skill without keywords
 * could not be found by its own name.
 */
export function isExactNameQuery(query: string, skillName: string): boolean {
  const q = query
    .trim()
    .toLowerCase()
    .replace(/^\/+/, '')
    .replace(/^harness:/, 'harness-')
    .replace(/[\s_]+/g, '-');
  if (q.length === 0) return false;
  const name = skillName.toLowerCase();
  return q === name || `harness-${q}` === name;
}

/** The query terms a skill's keywords, name segments and description each match. */
interface MatchedTerms {
  keyword: string[];
  name: string[];
  description: string[];
}

/**
 * Which query terms a skill matches, per component of {@link scoreSkill}. Every
 * match is a whole word (or an inflection of one), never a substring.
 */
function matchedQueryTerms(
  entry: SkillIndexEntry,
  queryTerms: readonly string[],
  skillName: string
): MatchedTerms {
  // Keyword match — the fraction of QUERY TERMS that some skill keyword matches.
  // Numerator and denominator both count query terms (like name/description
  // below), so the component stays in [0, 1] however many keywords a skill
  // lists. Counting matched skill keywords instead let a keyword-stuffed skill
  // score above 1 (#1904).
  const keywordsLower = entry.keywords.map((kw) => kw.toLowerCase());
  const matchedKeywordTerms = queryTerms.filter((term) => {
    const t = term.toLowerCase();
    // Whole-word containment, either way round ("unit testing" carries "testing",
    // "oauth2" carries "oauth"). A bare substring test let the two-letter keyword
    // `in` match every -ing / -tion term ("monitoring", "integration"). A blank
    // keyword matches nothing.
    return keywordsLower.some((kw) => matchesWholeWord(kw, t));
  });
  // Name match — skill name segments matched against query terms
  const nameSegments =
    skillName.length > 0 ? skillName.toLowerCase().split('-').filter(isMatchableWord) : [];
  // Whole words, as for keywords: a substring test made `brainstorming` match
  // the segment `storming` (events-event-storming) and `latest` match `test`.
  const matchedNameTerms = queryTerms.filter((term) =>
    nameSegments.some((seg) => matchesWholeWord(seg, term))
  );

  // Description match — query terms found in description text. A whole word of
  // the description, not a substring: `form` must not match "performance" or
  // "platform". Pass the description as written: containsMarker lower-cases it
  // itself, and needs the original case to split camelCase words, so `svelte`
  // still matches "SvelteKit".
  const matchedDescTerms = queryTerms.filter((term) => containsMarker(entry.description, term));
  return { keyword: matchedKeywordTerms, name: matchedNameTerms, description: matchedDescTerms };
}

/**
 * Longer query words that say what is wrong rather than what the task is
 * about. Next to a domain word ("fix ci", "ci failing", "debug ui") they name
 * no topic of their own, so the domain word is the topic.
 */
const PROBLEM_TERMS: ReadonlySet<string> = new Set([
  'fix',
  'fixes',
  'fixed',
  'fixing',
  'fail',
  'fails',
  'failed',
  'failing',
  'failure',
  'failures',
  'broken',
  'error',
  'errors',
  'debug',
  'debugging',
]);

/**
 * The query terms each skill is scored on.
 *
 * A two-letter domain word ({@link SHORT_QUERY_TERMS}) is normally a bonus that
 * counts only with a longer term (see {@link scoreSkill}), so "db migration"
 * does not surface every skill that merely says "db". That leaves no way to
 * find the domain when every longer word only says what is wrong
 * ({@link PROBLEM_TERMS}): "fix ci" and "ci failing" found no CI skill, because
 * no CI skill is about "fix" or "failing". For such a query, when no skill
 * matches a domain word together with a longer word in its keywords or name, a
 * skill whose keywords and name match no longer word is scored on the domain
 * words alone, as if the query were "ci"; every other skill is scored on the
 * whole query as before.
 *
 * A query with any longer word that names a topic ("ui accessibility audit",
 * "ci caching dependencies") never falls back: that word is the topic, and a
 * skill matching only "ui" or "ci" must not outrank the skills about it.
 *
 * `excluded` names skills the caller will not return (`neverSuggest`); they do
 * not count as covering the domain.
 */
export function skillQueryTerms(
  index: SkillsIndex,
  queryTerms: string[],
  excluded: ReadonlySet<string> = new Set()
): (entry: SkillIndexEntry, skillName: string) => string[] {
  const shortTerms = queryTerms.filter((t) => SHORT_QUERY_TERMS.has(t));
  const longTerms = queryTerms.filter((t) => !SHORT_QUERY_TERMS.has(t));
  if (shortTerms.length === 0 || longTerms.length === 0) return () => queryTerms;
  if (!longTerms.every((t) => PROBLEM_TERMS.has(t))) return () => queryTerms;

  // Keyword and name matches only: a long description mentions many words in
  // passing (several fleet skills say both "fix" and "CI"), which is no
  // evidence that the skill is about both.
  const matchedSet = (entry: SkillIndexEntry, name: string): Set<string> => {
    const m = matchedQueryTerms(entry, queryTerms, name);
    return new Set([...m.keyword, ...m.name]);
  };
  const isShort = (t: string): boolean => SHORT_QUERY_TERMS.has(t);
  // A skill the caller will never return (neverSuggest) cannot cover the
  // domain: banning one skill about both "fix" and "ci" must not leave
  // "fix ci" with no CI skill at all.
  const domainCoveredByLongTerm = Object.entries(index.skills).some(([name, entry]) => {
    if (excluded.has(name)) return false;
    const matched = [...matchedSet(entry, name)];
    return matched.some(isShort) && matched.some((t) => !isShort(t));
  });
  if (domainCoveredByLongTerm) return () => queryTerms;

  return (entry, name) => {
    const matched = [...matchedSet(entry, name)];
    return matched.some((t) => !isShort(t)) ? queryTerms : shortTerms;
  };
}

/**
 * Score a single catalog skill against the current task context.
 *
 * Weights:
 *   0.30 — keyword match (fraction of query terms matched by a skill keyword)
 *   0.15 — name match (skill name segments ∩ query terms)
 *   0.10 — description match (query terms found in description)
 *   0.15 — stack signal match (project signals ∩ skill signals)
 *   0.10 — recency boost (agent recently touched matching files)
 *   0.20 — paths glob match (skill paths ∩ recent files)
 *
 * Every component is in [0, 1] and the weights sum to 1, so the result is in
 * [0, 1]; with a health snapshot it is a 0.7/0.3 blend of two [0, 1] values.
 */
export function scoreSkill(
  entry: SkillIndexEntry,
  queryTerms: string[],
  profile: StackProfile | null,
  recentFiles: string[],
  skillName: string,
  healthSnapshot?: HealthSnapshot
): number {
  const {
    keyword: matchedKeywordTerms,
    name: matchedNameTerms,
    description: matchedDescTerms,
  } = matchedQueryTerms(entry, queryTerms, skillName);

  // A two-letter domain word (SHORT_QUERY_TERMS) in a query that also has longer
  // terms is a bonus: the fractions divide by the longer terms only
  // (scoringTermCount), so "db migration" still finds drizzle-migrations, which
  // never says "db". The bonus counts only for a skill that matches a longer
  // term too; a skill matching `db` alone must not score as if it matched
  // "migration".
  const termCount = scoringTermCount(queryTerms);
  const isBonusTerm = (t: string): boolean =>
    termCount < queryTerms.length && SHORT_QUERY_TERMS.has(t);
  const matchesLongTerm = [matchedKeywordTerms, matchedNameTerms, matchedDescTerms].some((terms) =>
    terms.some((t) => !isBonusTerm(t))
  );
  const fraction = (matched: string[]): number => {
    if (termCount === 0) return 0;
    const counted = matchesLongTerm ? matched.length : 0;
    return Math.min(1, counted / termCount);
  };
  const keywordScore = fraction(matchedKeywordTerms);
  const nameScore = fraction(matchedNameTerms);
  const descScore = fraction(matchedDescTerms);

  // Stack signal match
  let stackScore = 0;
  if (profile && entry.stackSignals.length > 0) {
    const matchedSignals = entry.stackSignals.filter((signal) => {
      // Check direct signal match
      if (profile.signals[signal]) return true;
      // Check if any detected domain appears in the signal or keywords
      return profile.detectedDomains.some((domain) =>
        entry.keywords.some((kw) => kw.toLowerCase() === domain.toLowerCase())
      );
    });
    stackScore = matchedSignals.length / entry.stackSignals.length;
  }

  // Recency boost
  let recencyBoost = 0;
  if (recentFiles.length > 0) {
    const hasRecentMatch = entry.stackSignals.some((signal) => {
      const cleanSignal = signal.replace(/\*/g, '').trim();
      // A signal that is blank or all `*` would be a substring of every path.
      if (cleanSignal.length === 0) return false;
      return recentFiles.some((f) => f.includes(cleanSignal));
    });
    recencyBoost = hasRecentMatch ? 1.0 : 0;
  }

  // Paths glob match — score 1.0 if any paths glob matches any recent file
  let pathsScore = 0;
  if (entry.paths && entry.paths.length > 0 && recentFiles.length > 0) {
    const hasPathsMatch = recentFiles.some((file) =>
      entry.paths.some((glob) => minimatch(file, glob, { matchBase: true }))
    );
    pathsScore = hasPathsMatch ? 1.0 : 0;
  }

  let score =
    0.3 * keywordScore +
    0.15 * nameScore +
    0.1 * descScore +
    0.15 * stackScore +
    0.1 * recencyBoost +
    0.2 * pathsScore;

  // Health boost: blend when a snapshot is provided
  if (healthSnapshot) {
    const healthScore = computeHealthScore(entry, healthSnapshot);
    score = 0.7 * score + 0.3 * healthScore;
  }

  return score;
}

/**
 * Suggest relevant catalog skills for the current task.
 *
 * Returns:
 * - suggestions: behavioral skills (up to 3) + knowledge recommendations (up to 3)
 * - autoInjectKnowledge: knowledge skills with score ≥ 0.7 (for Instructions auto-inject)
 * - knowledgeRecommendations: knowledge skills 0.34–0.7, plus related_skills traversal results
 *
 * Knowledge skills scored ≥ 0.7 go to autoInjectKnowledge. Scored 0.34–0.7 go to
 * knowledgeRecommendations (top 3 also spliced into suggestions). Below 0.34: discarded
 * (see {@link RECOMMEND_CUTOFF}).
 * Both cutoffs are for a one- or two-term task and scale down for longer ones
 * (see {@link scoreCutoff}); query terms exclude filler words ({@link queryTermsOf}).
 *
 * related_skills traversal runs for both auto-injected knowledge skills and
 * recommended behavioral skills, surfacing related knowledge as secondary recommendations.
 *
 * Respects alwaysSuggest (forced inclusion) and neverSuggest (forced exclusion).
 */
export function suggest(
  index: SkillsIndex,
  taskDescription: string,
  profile: StackProfile | null,
  recentFiles: string[],
  config?: DispatcherConfig
): SuggestResult {
  const queryTerms = queryTermsOf(taskDescription);
  const banned = new Set(config?.neverSuggest ?? []);
  const termsFor = skillQueryTerms(index, queryTerms, banned);
  // 0.7 / 0.34 are the cutoffs for a one- or two-term task; see scoreCutoff.
  const autoInjectCutoff = scoreCutoff(0.7, scoringTermCount(queryTerms));
  const recommendCutoff = scoreCutoff(RECOMMEND_CUTOFF, scoringTermCount(queryTerms));

  const behavioralScored: Suggestion[] = [];
  let autoInjectKnowledge: Suggestion[] = [];
  let knowledgeRecommendations: Suggestion[] = [];

  for (const [name, entry] of Object.entries(index.skills)) {
    if (banned.has(name)) continue;

    const score = scoreSkill(entry, termsFor(entry, name), profile, recentFiles, name);
    const isForced = config?.alwaysSuggest?.includes(name);
    const effectiveScore = isForced ? Math.max(score, 1.0) : score;

    if (entry.type === 'knowledge') {
      if (effectiveScore >= autoInjectCutoff) {
        autoInjectKnowledge.push({
          name,
          description: entry.description,
          score: effectiveScore,
        });
      } else if (effectiveScore >= recommendCutoff) {
        knowledgeRecommendations.push({
          name,
          description: entry.description,
          score: effectiveScore,
        });
      }
      // score below recommendCutoff: discard
    } else {
      // Behavioral skill (rigid / flexible)
      if (effectiveScore >= recommendCutoff || isForced) {
        behavioralScored.push({ name, description: entry.description, score: effectiveScore });
      }
    }
  }

  // Sort all scored lists
  autoInjectKnowledge.sort((a, b) => b.score - a.score);
  knowledgeRecommendations.sort((a, b) => b.score - a.score);

  // Cap auto-injection at 3 knowledge skills; demote excess to recommendations
  if (autoInjectKnowledge.length > 3) {
    const demoted = autoInjectKnowledge.slice(3);
    autoInjectKnowledge = autoInjectKnowledge.slice(0, 3);
    knowledgeRecommendations.unshift(...demoted);
  }

  // Walk related_skills of each auto-injected knowledge skill; surface neighbors as secondary recommendations
  for (const injectedSkill of autoInjectKnowledge) {
    const entry = index.skills[injectedSkill.name];
    if (!entry?.relatedSkills?.length) continue;
    for (const relatedName of entry.relatedSkills) {
      const related = index.skills[relatedName];
      // A banned skill stays out even when an allowed one names it as related.
      if (!related || banned.has(relatedName)) continue;
      const alreadySurfaced =
        autoInjectKnowledge.some((s) => s.name === relatedName) ||
        knowledgeRecommendations.some((r) => r.name === relatedName);
      if (!alreadySurfaced) {
        knowledgeRecommendations.push({
          name: relatedName,
          description: related.description,
          score: 0.45,
          reason: `related to auto-injected ${injectedSkill.name}`,
        });
      }
    }
  }

  // Walk related_skills of each recommended behavioral skill; surface knowledge neighbors
  for (const behavioralSkill of behavioralScored) {
    const entry = index.skills[behavioralSkill.name];
    if (!entry?.relatedSkills?.length) continue;
    for (const relatedName of entry.relatedSkills) {
      const related = index.skills[relatedName];
      // A banned skill stays out even when an allowed one names it as related.
      if (!related || banned.has(relatedName)) continue;
      const alreadySurfaced =
        autoInjectKnowledge.some((s) => s.name === relatedName) ||
        knowledgeRecommendations.some((r) => r.name === relatedName);
      if (!alreadySurfaced) {
        knowledgeRecommendations.push({
          name: relatedName,
          description: related.description,
          score: 0.45,
          reason: `related to recommended ${behavioralSkill.name}`,
        });
      }
    }
  }

  // Cap traversal results
  knowledgeRecommendations = knowledgeRecommendations.slice(0, 10);

  const suggestions = [
    ...behavioralScored.sort((a, b) => b.score - a.score).slice(0, 3),
    ...knowledgeRecommendations.slice(0, 3),
  ];

  // Backstop: whatever path added it, a neverSuggest skill is never returned.
  const allowed = (s: Suggestion): boolean => !banned.has(s.name);
  return {
    suggestions: suggestions.filter(allowed),
    autoInjectKnowledge: autoInjectKnowledge.filter(allowed),
    knowledgeRecommendations: knowledgeRecommendations.filter(allowed),
  };
}

/**
 * Format suggestions as a markdown notice block for injection into skill context.
 * Returns empty string if no suggestions.
 */
export function formatSuggestions(suggestions: Suggestion[]): string {
  if (suggestions.length === 0) return '';
  const lines = suggestions.map((s) => `- **${s.name}** — ${s.description}`);
  return [
    '',
    '---',
    '## Suggested Domain Skills',
    'Based on your task and project stack, these catalog skills may be relevant:',
    ...lines,
    '',
    'To load a skill: call search_skills("<skill-name>") for full details.',
    '---',
  ].join('\n');
}
