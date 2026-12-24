/**
 * search_skills and run_skill read the `skills` config of the project named by
 * `path`, not of the MCP server's working directory (qr4 A-S3 sweep). They
 * used `resolveConfig()`, which searches up from `process.cwd()`; under vitest
 * that is packages/cli, whose nearest config is the repository's own, so a
 * regression reads the wrong file and these tests fail.
 *
 * The config is a real harness.config.json in a temp project; the skill index,
 * stack profile and snapshot are stubbed so the test observes only which
 * config reached them.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

let mockSkillsDir = '';
vi.mock('../../../src/utils/paths.js', () => ({
  resolveSkillsDir: () => mockSkillsDir,
}));
vi.mock('../../../src/skill/index-builder.js', () => ({
  loadOrRebuildIndex: vi.fn(() => ({
    version: 1,
    hash: 'h',
    generatedAt: '2026-01-01T00:00:00.000Z',
    skills: {},
  })),
}));
vi.mock('../../../src/skill/stack-profile.js', () => ({
  loadOrGenerateProfile: vi.fn(() => null),
}));
vi.mock('../../../src/skill/health-snapshot.js', () => ({
  loadCachedSnapshot: vi.fn(() => null),
  isSnapshotFresh: vi.fn(() => false),
}));
vi.mock('../../../src/mcp/tools/event-emitter.js', () => ({
  emitSkillEvent: vi.fn(async () => undefined),
}));
vi.mock('../../../src/skill/dispatcher.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/skill/dispatcher.js')>();
  return {
    ...actual,
    isTier1Skill: vi.fn(() => true),
    suggest: vi.fn(() => ({
      suggestions: [],
      autoInjectKnowledge: [],
      knowledgeRecommendations: [],
    })),
  };
});

import { handleSearchSkills } from '../../../src/mcp/tools/search-skills.js';
import { handleRunSkill } from '../../../src/mcp/tools/skill.js';
import { loadOrRebuildIndex } from '../../../src/skill/index-builder.js';
import { suggest } from '../../../src/skill/dispatcher.js';

const SKILLS = {
  tierOverrides: { 'probe-tier-skill': 1 },
  neverSuggest: ['probe-banned-skill'],
  alwaysSuggest: ['probe-forced-skill'],
};

describe('MCP skill tools read the skills config of the `path` project', () => {
  let root: string;
  beforeEach(() => {
    vi.clearAllMocks();
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-tools-config-root-'));
    fs.writeFileSync(
      path.join(root, 'harness.config.json'),
      JSON.stringify({ version: 1, skills: SKILLS }, null, 2)
    );
    mockSkillsDir = path.join(root, 'skills');
    fs.mkdirSync(path.join(mockSkillsDir, 'probe-workflow'), { recursive: true });
    fs.writeFileSync(path.join(mockSkillsDir, 'probe-workflow', 'SKILL.md'), '# Probe\n');
  });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('the server cwd is not inside the temp project (premise of both tests)', () => {
    // Outside means a relative path that climbs out, or, when the two are on
    // different drives (Windows CI: temp on C:, checkout on D:), an absolute one.
    const rel = path.relative(root, process.cwd());
    expect(rel !== '' && (path.isAbsolute(rel) || rel.startsWith('..'))).toBe(true);
  });

  it('search_skills builds the index with the tierOverrides of `path`', async () => {
    await handleSearchSkills({ query: 'anything', path: root });
    expect(loadOrRebuildIndex).toHaveBeenCalledWith('claude-code', root, SKILLS.tierOverrides);
  });

  it('run_skill passes the `path` project config to the index and the dispatcher', async () => {
    await handleRunSkill({ skill: 'probe-workflow', path: root });
    expect(loadOrRebuildIndex).toHaveBeenCalledWith('claude-code', root, SKILLS.tierOverrides);
    expect(suggest).toHaveBeenCalledTimes(1);
    const config = vi.mocked(suggest).mock.calls[0]![4];
    expect(config?.neverSuggest).toEqual(SKILLS.neverSuggest);
    expect(config?.alwaysSuggest).toEqual(SKILLS.alwaysSuggest);
  });
});
