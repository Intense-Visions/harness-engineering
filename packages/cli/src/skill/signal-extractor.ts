/**
 * Signal extractor for the Pipeline Skill Advisor.
 * Extracts ContentSignals from spec text and project dependency information.
 * Pure functions — no file I/O. Callers provide raw text and parsed deps.
 */

import type { ContentSignals } from './content-matcher-types.js';
import { DOMAIN_KEYWORD_MAP } from './content-matcher-types.js';

// ---------------------------------------------------------------------------
// Stemming
// ---------------------------------------------------------------------------

/** Suffixes to strip, ordered longest-first for greedy matching. */
const STEM_SUFFIXES = [
  'ation',
  'tion',
  'sion',
  'ment',
  'ness',
  'ible',
  'able',
  'ive',
  'ous',
  'ful',
  'ing',
  'ity',
  'ly',
  'ed',
  'er',
  'es',
  's',
];

/**
 * Naive stemmer: lowercase + strip one common English suffix.
 * Good enough for keyword matching; not a full Porter stemmer.
 */
export function simpleStem(word: string): string {
  const w = word.toLowerCase();
  if (w.length <= 4) return w;
  for (const suffix of STEM_SUFFIXES) {
    if (w.endsWith(suffix) && w.length - suffix.length >= 3) {
      return w.slice(0, -suffix.length);
    }
  }
  return w;
}

// ---------------------------------------------------------------------------
// Anchored marker matching
// ---------------------------------------------------------------------------

/**
 * Inflections a marker may carry and still count as the same word
 * (`test` -> `testing`, `encrypt` -> `encryption`, `sanitiz` -> `sanitization`).
 * Short markers (<= 3 chars: `ui`, `ci`, `api`, ...) only take a plural `s`.
 */
const MARKER_INFLECTIONS =
  '(?:s|es|e|ed|d|er|ers|r|rs|ing|ings|ion|ions|ation|ations|ment|ments|ful|ity|al|ness|ability)?';
const SHORT_MARKER_INFLECTIONS = 's?';

/**
 * A small allowlist, chosen from a scan of the catalog, of stems that take
 * `-ize` (`container` -> `containerized`, `memo` -> `memoize`, `normal` ->
 * `normalize`, `visual` -> `visualize`). Most stems drift under `-ize`
 * (`author` -> `authorized`, `local` -> `localize`, `organ` -> `organize`,
 * `special` -> `specialized`), and no stem length separates the two groups
 * (`author` and `normal` are both six letters).
 * The `-ization` nouns are left out for the same reason.
 */
const IZE_STEMS: ReadonlySet<string> = new Set(['container', 'memo', 'normal', 'visual']);
const IZE_INFLECTIONS = '(?:ize|izes|ized|izing)';

const markerPatternCache = new Map<string, RegExp>();

function markerPattern(marker: string): RegExp {
  const cached = markerPatternCache.get(marker);
  if (cached) return cached;
  const escaped = marker.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const inflections =
    marker.length <= 3
      ? SHORT_MARKER_INFLECTIONS
      : IZE_STEMS.has(marker)
        ? `(?:${IZE_INFLECTIONS}|${MARKER_INFLECTIONS})`
        : MARKER_INFLECTIONS;
  // Left edge: not preceded by a letter or digit. Right edge: not followed by a
  // letter (a trailing digit is allowed, so `oauth` still matches `oauth2`).
  const re = new RegExp(`(?<![a-z0-9])${escaped}${inflections}(?![a-z])`);
  markerPatternCache.set(marker, re);
  return re;
}

/**
 * True when `marker` occurs in `text` as a whole word (or an inflection of one),
 * never as a substring inside another word. Both arguments are compared
 * case-insensitively. This is what stops the two-letter design marker `ui`
 * from matching `build` / `guide` (#1905).
 */
export function containsMarker(text: string, marker: string): boolean {
  const m = marker.toLowerCase();
  if (m.length === 0) return false;
  const lower = text.toLowerCase();
  // Fast path: every match contains the marker itself, and splitting camelCase
  // only inserts spaces, which cannot create a space-free marker that the text
  // lacks. So a marker with no whitespace that is not a substring cannot match.
  if (!/\s/.test(m) && !lower.includes(m)) return false;
  const re = markerPattern(m);
  if (re.test(lower)) return true;
  // Also try camelCase words split apart, so `useQuery` / `loadComponent`
  // still carry the words `query` / `component`. The unsplit form is tried
  // first so glued acronyms like `GraphQL` / `OAuth` keep matching.
  const split = text.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  return split !== text && re.test(split.toLowerCase());
}

/**
 * True when `a` contains `b` or `b` contains `a` as a whole word (see
 * {@link containsMarker}), so `unit testing` matches `testing` and `oauth2`
 * matches `oauth`, but `brainstorming` never matches `storming` or `orm`. An
 * empty or whitespace-only side matches nothing: a blank keyword in a skill's
 * metadata must not match every term.
 */
export function matchesWholeWord(a: string, b: string): boolean {
  const left = a.trim();
  const right = b.trim();
  if (left.length === 0 || right.length === 0) return false;
  return containsMarker(left, right) || containsMarker(right, left);
}

// ---------------------------------------------------------------------------
// Keyword extraction
// ---------------------------------------------------------------------------

/**
 * Extract keywords from spec text.
 * Looks for a `**Keywords:**` line (bold markdown format used in this repo).
 */
export function extractSpecKeywords(specText: string): string[] {
  const match = specText.match(/\*\*Keywords?:\*\*\s*(.+)/i);
  if (!match?.[1]) return [];
  return match[1]
    .split(',')
    .map((k) => k.trim())
    .filter((k) => k.length > 0);
}

// ---------------------------------------------------------------------------
// Stack detection
// ---------------------------------------------------------------------------

/** Map from npm package names to stack signal identifiers. */
const STACK_SIGNAL_MAP: Record<string, string> = {
  react: 'react',
  'react-dom': 'react',
  'react-native': 'react-native',
  next: 'next',
  vue: 'vue',
  nuxt: 'nuxt',
  angular: 'angular',
  svelte: 'svelte',
  express: 'express',
  fastify: 'fastify',
  nestjs: 'nest',
  '@nestjs/core': 'nest',
  typescript: 'typescript',
  tailwindcss: 'tailwind',
  prisma: 'prisma',
  '@prisma/client': 'prisma',
  'drizzle-orm': 'drizzle',
  graphql: 'graphql',
  '@trpc/server': 'trpc',
  trpc: 'trpc',
  vitest: 'vitest',
  jest: 'jest',
  playwright: 'playwright',
  cypress: 'cypress',
  vite: 'vite',
  webpack: 'webpack',
  zod: 'zod',
  mongoose: 'mongoose',
  redis: 'redis',
  ioredis: 'redis',
  'socket.io': 'websocket',
  ws: 'websocket',
};

/**
 * Detect tech stack signals from parsed package.json dependencies.
 * Returns deduplicated, sorted array of signal identifiers.
 */
export function detectStackFromDeps(
  dependencies: Record<string, string>,
  devDependencies: Record<string, string>
): string[] {
  const signals = new Set<string>();
  const allDeps = { ...dependencies, ...devDependencies };

  for (const pkgName of Object.keys(allDeps)) {
    const signal = STACK_SIGNAL_MAP[pkgName];
    if (signal) {
      signals.add(signal);
    }
  }

  return [...signals].sort();
}

// ---------------------------------------------------------------------------
// Domain inference
// ---------------------------------------------------------------------------

/**
 * Infer feature domain categories from spec text.
 * Uses DOMAIN_KEYWORD_MAP (shared with content-matcher) as single source of truth.
 * Requires at least 2 marker hits per domain to reduce noise.
 */
export function inferDomain(specText: string): string[] {
  const domains: string[] = [];

  for (const [domain, markers] of Object.entries(DOMAIN_KEYWORD_MAP)) {
    const hits = markers.filter((m) => containsMarker(specText, m)).length;
    if (hits >= 2) {
      domains.push(domain);
    }
  }

  return domains.sort();
}

// ---------------------------------------------------------------------------
// Combined signal extraction
// ---------------------------------------------------------------------------

/**
 * Extract ContentSignals from spec text and project dependency info.
 *
 * Pure function — no file I/O. Callers provide raw text and parsed deps.
 */
export function extractSignals(
  specText: string,
  dependencies: Record<string, string>,
  devDependencies: Record<string, string>,
  contextKeywords?: string[],
  taskText?: string
): ContentSignals {
  const specKeywords = extractSpecKeywords(specText);

  if (contextKeywords) {
    const existing = new Set(specKeywords);
    for (const kw of contextKeywords) {
      if (!existing.has(kw)) {
        specKeywords.push(kw);
        existing.add(kw);
      }
    }
  }

  const stackSignals = detectStackFromDeps(dependencies, devDependencies);
  const featureDomain = inferDomain(specText);

  return {
    specKeywords,
    specText,
    stackSignals,
    featureDomain,
    ...(taskText !== undefined && { taskText }),
  };
}
