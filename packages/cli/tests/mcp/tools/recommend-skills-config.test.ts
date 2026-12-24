/**
 * recommend_skills must honour the project's `skills.neverSuggest` and
 * `skills.alwaysSuggest` (qr4 A-S3). It passed no config to `suggest()`, and it
 * resolved the config from the server's working directory instead of the
 * `path` it was given. Since it started returning knowledge skills (#2807), a
 * knowledge skill the project bans could be auto-injected.
 *
 * Only the index, health snapshot, recommendation engine and stack profile are
 * stubbed. The config is a real harness.config.json in a temp project, and
 * `suggest()` is the real dispatcher.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

vi.mock('../../../src/skill/health-snapshot', () => ({
  captureHealthSnapshot: vi.fn(async () => null),
  loadCachedSnapshot: vi.fn(() => null),
  isSnapshotFresh: vi.fn(() => false),
}));
vi.mock('../../../src/skill/recommendation-engine', () => ({
  recommend: vi.fn(() => ({ recommendations: [] })),
}));
vi.mock('../../../src/skill/index-builder', () => ({
  loadOrRebuildIndex: vi.fn(),
}));
vi.mock('../../../src/skill/stack-profile', () => ({
  loadOrGenerateProfile: vi.fn(() => null),
}));

import { handleRecommendSkills } from '../../../src/mcp/tools/recommend-skills.js';
import { loadOrRebuildIndex } from '../../../src/skill/index-builder';

function knowledge(name: string, keywords: string[], relatedSkills: string[] = []) {
  return {
    name,
    type: 'knowledge' as const,
    tier: 3,
    description: `${name} guidance`,
    keywords,
    stackSignals: [],
    paths: [],
    relatedSkills,
    addresses: [],
    dependsOn: [],
    cognitiveMode: 'advisory-guide',
    phases: [],
    source: 'community' as const,
  };
}

const INDEX = {
  version: 1,
  hash: 'h',
  generatedAt: '2026-01-01T00:00:00.000Z',
  skills: {
    // Matches the task strongly: returned unless banned.
    'banned-hooks-pattern': knowledge('banned-hooks-pattern', ['react', 'hooks', 'state']),
    // Matches the task strongly and is not banned: the positive control.
    'allowed-hooks-pattern': knowledge('allowed-hooks-pattern', ['react', 'hooks', 'state']),
    // Matches nothing: returned only when forced. It names the banned skill as
    // related, so forcing it walks to the banned one.
    'forced-queue-pattern': knowledge(
      'forced-queue-pattern',
      ['kafka', 'queue'],
      ['banned-hooks-pattern']
    ),
  },
};

type Named = Array<{ name: string }>;

async function recommendFor(projectRoot: string): Promise<string[]> {
  const result = await handleRecommendSkills({
    path: projectRoot,
    noCache: true,
    task: 'react hooks state',
  });
  const parsed = JSON.parse(result.content[0]!.text) as {
    autoInjectKnowledge: Named;
    knowledgeRecommendations: Named;
  };
  return [...parsed.autoInjectKnowledge, ...parsed.knowledgeRecommendations].map((s) => s.name);
}

describe('recommend_skills honours the project skills config (qr4 A-S3)', () => {
  let root: string;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'recommend-skills-config-'));
    (loadOrRebuildIndex as ReturnType<typeof vi.fn>).mockReturnValue(INDEX);
  });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  function writeConfig(skills: Record<string, unknown>): void {
    fs.writeFileSync(
      path.join(root, 'harness.config.json'),
      JSON.stringify({ version: 1, skills }, null, 2)
    );
  }

  it('never returns a skill the project lists in neverSuggest', async () => {
    writeConfig({ neverSuggest: ['banned-hooks-pattern'] });
    const names = await recommendFor(root);
    expect(names).toContain('allowed-hooks-pattern');
    expect(names).not.toContain('banned-hooks-pattern');
  });

  it('includes a skill the project lists in alwaysSuggest', async () => {
    writeConfig({ alwaysSuggest: ['forced-queue-pattern'] });
    const names = await recommendFor(root);
    expect(names).toContain('forced-queue-pattern');
  });

  it('does not return a banned skill that a returned skill names as related', async () => {
    writeConfig({
      alwaysSuggest: ['forced-queue-pattern'],
      neverSuggest: ['banned-hooks-pattern'],
    });
    const names = await recommendFor(root);
    expect(names).toContain('forced-queue-pattern');
    expect(names).not.toContain('banned-hooks-pattern');
  });

  it('without the project config, the banned skill is returned and the forced one is not', async () => {
    // Positive control for both tests above: the fixtures do score as assumed.
    writeConfig({});
    const names = await recommendFor(root);
    expect(names).toContain('banned-hooks-pattern');
    expect(names).not.toContain('forced-queue-pattern');
  });
});
