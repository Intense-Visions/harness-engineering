import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { parse } from 'yaml';
import { SkillMetadataSchema } from './schema.js';
import type { SkillAddress } from './schema.js';
import { resolveAllSkillsDirsWithSource } from '../utils/paths.js';

export interface SkillIndexEntry {
  tier: number;
  type: 'rigid' | 'flexible' | 'knowledge';
  description: string;
  keywords: string[];
  stackSignals: string[];
  cognitiveMode: string | undefined;
  phases: string[];
  paths: string[];
  relatedSkills: string[];
  source: 'bundled' | 'community' | 'project';
  addresses: SkillAddress[];
  dependsOn: string[];
  triggers: string[];
  contextBudget?: { maxTokens: number; priority: number };
}

export interface SkillsIndex {
  version: number;
  hash: string;
  generatedAt: string;
  skills: Record<string, SkillIndexEntry>;
}

/**
 * Compute a hash of all skill.yaml mtimes across the given directories, plus the
 * tier overrides applied on top of them.
 * Used for staleness detection — if the hash changes, the index needs rebuilding.
 *
 * `tierOverrides` participates because it materially changes the built index
 * (parseSkillEntry applies it to every entry's `tier`). Keyed on mtimes alone,
 * a changed override map was invisible to the cache and the previous caller's
 * tiers were served indefinitely.
 */
export function computeSkillsDirHash(
  skillsDirs: string[],
  tierOverrides?: Record<string, number>
): string {
  const hash = crypto.createHash('sha256');
  for (const dir of skillsDirs) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const yamlPath = path.join(dir, entry.name, 'skill.yaml');
      if (!fs.existsSync(yamlPath)) continue;
      const stat = fs.statSync(yamlPath);
      hash.update(`${yamlPath}:${stat.mtimeMs}`);
    }
  }
  const overrideEntries = Object.entries(tierOverrides ?? {}).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  for (const [name, tier] of overrideEntries) {
    hash.update(`tier:${name}=${tier}`);
  }
  return hash.digest('hex');
}

/**
 * The trimmed, non-blank entries of a skill.yaml string list. A blank keyword,
 * stack signal or path glob carries no meaning, and as a matcher it is worse
 * than absent: an empty string is a substring of every file path and query.
 */
function nonBlank(values: string[] | undefined): string[] {
  return (values ?? []).map((v) => v.trim()).filter((v) => v.length > 0);
}

/**
 * Try to parse a single skill.yaml and return an index entry if it qualifies.
 * Returns null if the skill should not be indexed.
 */
function parseSkillEntry(
  yamlPath: string,
  source: 'project' | 'community' | 'bundled',
  tierOverrides?: Record<string, number>
): SkillIndexEntry | null {
  const raw = fs.readFileSync(yamlPath, 'utf-8');
  const parsed = parse(raw);
  const result = SkillMetadataSchema.safeParse(parsed);
  if (!result.success) return null;

  const meta = result.data;
  const effectiveTier = tierOverrides?.[meta.name] ?? meta.tier;

  if (meta.internal) return null;

  return {
    tier: effectiveTier ?? 3,
    type: meta.type,
    description: meta.description,
    keywords: nonBlank(meta.keywords),
    stackSignals: nonBlank(meta.stack_signals),
    cognitiveMode: meta.cognitive_mode,
    phases: (meta.phases ?? []).map((p) => p.name),
    paths: nonBlank(meta.paths),
    relatedSkills: meta.related_skills ?? [],
    source,
    addresses: meta.addresses ?? [],
    dependsOn: meta.depends_on ?? [],
    triggers: meta.triggers ?? ['manual'],
    ...(meta.context_budget && {
      contextBudget: {
        maxTokens: meta.context_budget.max_tokens,
        priority: meta.context_budget.priority,
      },
    }),
  };
}

/**
 * Scan a single skills directory and add qualifying entries to the index.
 */
function scanDirectory(
  dir: string,
  source: 'project' | 'community' | 'bundled',
  index: SkillsIndex,
  tierOverrides?: Record<string, number>
): void {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (index.skills[entry.name]) continue; // first-found wins
    const yamlPath = path.join(dir, entry.name, 'skill.yaml');
    if (!fs.existsSync(yamlPath)) continue;
    try {
      const parsed = parseSkillEntry(yamlPath, source, tierOverrides);
      if (parsed) index.skills[entry.name] = parsed;
    } catch {
      continue;
    }
  }
}

/**
 * Build a fresh skills index by scanning all skill directories.
 * Indexes all non-internal skills so the router and search can discover them.
 *
 * Provenance travels with each directory (issue #902): the old positional
 * source mapping labeled the bundled catalog `source:"project"` in any repo
 * without project skills, and the projectRoot argument was ignored, so a
 * downstream repo's own skills never made it into the index when the process
 * cwd was not inside the repo.
 */
export function buildIndex(
  platform: string,
  projectRoot: string,
  tierOverrides?: Record<string, number>
): SkillsIndex {
  const skillsDirs = resolveAllSkillsDirsWithSource(platform, projectRoot);
  const index: SkillsIndex = {
    version: 1,
    hash: computeSkillsDirHash(
      skillsDirs.map((d) => d.dir),
      tierOverrides
    ),
    generatedAt: new Date().toISOString(),
    skills: {},
  };

  for (const { dir, source } of skillsDirs) {
    scanDirectory(dir, source, index, tierOverrides);
  }

  return index;
}

/**
 * Load the cached skills index or rebuild it if stale.
 * Hash-based staleness: compares skill.yaml mtimes against stored hash.
 */
export function loadOrRebuildIndex(
  platform: string,
  projectRoot: string,
  tierOverrides?: Record<string, number>
): SkillsIndex {
  const indexPath = path.join(projectRoot, '.harness', 'skills-index.json');
  const skillsDirs = resolveAllSkillsDirsWithSource(platform, projectRoot).map((d) => d.dir);
  const currentHash = computeSkillsDirHash(skillsDirs, tierOverrides);

  if (fs.existsSync(indexPath)) {
    try {
      const existing: SkillsIndex = JSON.parse(fs.readFileSync(indexPath, 'utf-8'));
      if (existing.hash === currentHash) return existing;
    } catch {
      // Corrupt index, rebuild
    }
  }

  const index = buildIndex(platform, projectRoot, tierOverrides);
  fs.mkdirSync(path.dirname(indexPath), { recursive: true });
  fs.writeFileSync(indexPath, JSON.stringify(index, null, 2));
  return index;
}
