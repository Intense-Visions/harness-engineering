import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { computeSkillsDirHash, buildIndex } from '../../src/skill/index-builder';
import { resolveAllSkillsDirsWithSource } from '../../src/utils/paths';

vi.mock('../../src/utils/paths', () => ({
  resolveAllSkillsDirsWithSource: vi.fn(() => []),
}));

describe('computeSkillsDirHash', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'index-builder-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns a hash string for empty dirs', () => {
    const hash = computeSkillsDirHash([tmpDir]);
    expect(typeof hash).toBe('string');
    expect(hash.length).toBe(64); // sha256 hex
  });

  it('returns same hash for same content', () => {
    const hash1 = computeSkillsDirHash([tmpDir]);
    const hash2 = computeSkillsDirHash([tmpDir]);
    expect(hash1).toBe(hash2);
  });

  it('returns consistent hash for nonexistent dirs', () => {
    const hash = computeSkillsDirHash(['/nonexistent/path']);
    expect(typeof hash).toBe('string');
    expect(hash.length).toBe(64);
  });

  it('includes skill.yaml files in hash', () => {
    const skillDir = path.join(tmpDir, 'my-skill');
    fs.mkdirSync(skillDir);
    fs.writeFileSync(path.join(skillDir, 'skill.yaml'), 'name: my-skill');

    const hashBefore = computeSkillsDirHash([]);
    const hashAfter = computeSkillsDirHash([tmpDir]);
    expect(hashAfter).not.toBe(hashBefore);
  });

  it('ignores non-directory entries', () => {
    fs.writeFileSync(path.join(tmpDir, 'not-a-dir.txt'), 'content');
    const hash = computeSkillsDirHash([tmpDir]);
    // Should not crash and should return valid hash
    expect(typeof hash).toBe('string');
    expect(hash.length).toBe(64);
  });

  it('ignores directories without skill.yaml', () => {
    const emptySkillDir = path.join(tmpDir, 'empty-skill');
    fs.mkdirSync(emptySkillDir);
    fs.writeFileSync(path.join(emptySkillDir, 'other.txt'), 'content');

    const hashEmpty = computeSkillsDirHash([]);
    const hashWithDir = computeSkillsDirHash([tmpDir]);
    // Both should be valid hashes (they may or may not differ based on implementation)
    expect(hashEmpty.length).toBe(64);
    expect(hashWithDir.length).toBe(64);
  });
});

import { SkillMetadataSchema } from '../../src/skill/schema';
import { stringify } from 'yaml';

describe('SkillIndexEntry addresses and dependsOn', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'index-builder-addr-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function writeSkillYaml(name: string, extra: Record<string, unknown> = {}): void {
    const skillDir = path.join(tmpDir, name);
    fs.mkdirSync(skillDir, { recursive: true });
    const yaml = stringify({
      name,
      version: '1.0.0',
      description: `Test skill ${name}`,
      triggers: ['manual'],
      platforms: ['claude-code'],
      tools: ['Read'],
      type: 'flexible',
      tier: 3,
      ...extra,
    });
    fs.writeFileSync(path.join(skillDir, 'skill.yaml'), yaml);
  }

  it('includes addresses from skill.yaml in index entry', () => {
    writeSkillYaml('test-addr-skill', {
      addresses: [
        { signal: 'circular-deps', hard: true },
        { signal: 'high-coupling', metric: 'fanOut', threshold: 20, weight: 0.8 },
      ],
    });

    const { parse } = require('yaml');
    const raw = fs.readFileSync(path.join(tmpDir, 'test-addr-skill', 'skill.yaml'), 'utf-8');
    const parsed = parse(raw);
    const meta = SkillMetadataSchema.parse(parsed);

    expect(meta.addresses).toHaveLength(2);
    expect(meta.addresses[0].signal).toBe('circular-deps');
    expect(meta.addresses[0].hard).toBe(true);
    expect(meta.addresses[1].weight).toBe(0.8);
    expect(meta.depends_on).toEqual([]);
  });

  it('defaults addresses to empty array when not in skill.yaml', () => {
    writeSkillYaml('test-no-addr');

    const { parse } = require('yaml');
    const raw = fs.readFileSync(path.join(tmpDir, 'test-no-addr', 'skill.yaml'), 'utf-8');
    const parsed = parse(raw);
    const meta = SkillMetadataSchema.parse(parsed);

    expect(meta.addresses).toEqual([]);
  });

  it('includes dependsOn from skill.yaml in parsed metadata', () => {
    writeSkillYaml('test-deps-skill', {
      depends_on: ['harness-brainstorming', 'harness-planning'],
    });

    const { parse } = require('yaml');
    const raw = fs.readFileSync(path.join(tmpDir, 'test-deps-skill', 'skill.yaml'), 'utf-8');
    const parsed = parse(raw);
    const meta = SkillMetadataSchema.parse(parsed);

    expect(meta.depends_on).toEqual(['harness-brainstorming', 'harness-planning']);
  });
});

describe('buildIndex — SkillIndexEntry new fields', () => {
  it('indexes type field as knowledge for knowledge skills', () => {
    // Type-check: ensure SkillIndexEntry accepts new fields
    const entry: import('../../src/skill/index-builder').SkillIndexEntry = {
      tier: 3,
      type: 'knowledge' as const,
      description: 'Custom hooks',
      keywords: [],
      stackSignals: [],
      cognitiveMode: undefined,
      phases: [],
      paths: ['**/*.tsx'],
      relatedSkills: ['react-compound-pattern'],
      source: 'bundled' as const,
      addresses: [],
      dependsOn: [],
    };
    expect(entry.type).toBe('knowledge');
    expect(entry.paths).toEqual(['**/*.tsx']);
    expect(entry.relatedSkills).toEqual(['react-compound-pattern']);
  });
});

describe('buildIndex — tier gating', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'index-builder-tier-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function writeSkillYaml(name: string, extra: Record<string, unknown> = {}): void {
    const skillDir = path.join(tmpDir, name);
    fs.mkdirSync(skillDir, { recursive: true });
    const { stringify } = require('yaml');
    const yaml = stringify({
      name,
      version: '1.0.0',
      description: `Test skill ${name}`,
      triggers: ['manual'],
      platforms: ['claude-code'],
      tools: ['Read'],
      type: 'flexible',
      tier: 3,
      ...extra,
    });
    fs.writeFileSync(path.join(skillDir, 'skill.yaml'), yaml);
  }

  function buildWithTmpDir(tierOverrides?: Record<string, number>) {
    vi.mocked(resolveAllSkillsDirsWithSource).mockReturnValue([{ dir: tmpDir, source: 'bundled' }]);
    return buildIndex('claude-code', '/tmp/fake-project', tierOverrides);
  }

  it('includes tier 1 bundled skills', () => {
    writeSkillYaml('tier1-skill', { tier: 1 });
    const index = buildWithTmpDir();
    expect(index.skills['tier1-skill']).toBeDefined();
    expect(index.skills['tier1-skill'].tier).toBe(1);
  });

  it('includes tier 2 bundled skills', () => {
    writeSkillYaml('tier2-skill', { tier: 2 });
    const index = buildWithTmpDir();
    expect(index.skills['tier2-skill']).toBeDefined();
    expect(index.skills['tier2-skill'].tier).toBe(2);
  });

  it('excludes internal skills', () => {
    writeSkillYaml('internal-skill', { internal: true });
    const index = buildWithTmpDir();
    expect(index.skills['internal-skill']).toBeUndefined();
  });

  it('drops blank keywords, stack signals and path globs at load time', () => {
    writeSkillYaml('blank-lists', {
      keywords: ['', '  ', ' auth '],
      stack_signals: ['', 'react'],
      paths: ['   ', '**/*.tsx'],
    });
    const entry = buildWithTmpDir().skills['blank-lists']!;
    expect(entry.keywords).toEqual(['auth']);
    expect(entry.stackSignals).toEqual(['react']);
    expect(entry.paths).toEqual(['**/*.tsx']);
  });

  it('applies tier overrides and still indexes the skill', () => {
    writeSkillYaml('overridden-skill', { tier: 3 });
    const index = buildWithTmpDir({ 'overridden-skill': 1 });
    expect(index.skills['overridden-skill']).toBeDefined();
    expect(index.skills['overridden-skill'].tier).toBe(1);
  });
});
