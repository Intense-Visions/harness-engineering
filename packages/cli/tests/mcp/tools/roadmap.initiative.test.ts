/**
 * `manage_roadmap` sets a row's optional Initiative
 * (docs/changes/roadmap-evidence-reporter/proposal.md § manage_roadmap).
 *
 * `add` and `update` take `initiative`; `null` or `""` clears it on update; a
 * value of the wrong shape is refused before anything is written. With no
 * evidence config the value is stored as given (the link check that resolves an
 * issue key is in roadmap.initiative-link.test.ts). No network.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { Ok, type Result } from '@harness-engineering/types';
import type {
  RoadmapTrackerClient,
  TrackedFeature,
  NewFeatureInput,
  FeaturePatch,
} from '@harness-engineering/core';
import {
  parseRoadmap,
  roadmapToShards,
  serializeShard,
  serializeMeta,
} from '@harness-engineering/core';
import { handleManageRoadmap, manageRoadmapDefinition } from '../../../src/mcp/tools/roadmap';
import { handleManageRoadmapFileLess } from '../../../src/mcp/tools/roadmap-file-less';

const ROADMAP_MD = `---
project: acme
version: 1
last_synced: 2026-12-24T00:00:00.000Z
last_manual_edit: 2026-12-24T00:00:00.000Z
---

# Roadmap

## Current Work

### Shared billing export

- **Status:** planned
- **Spec:** —
- **Summary:** Export invoices as CSV.
- **Blockers:** —
- **Plan:** —
`;

let dir: string;
const roadmapPath = () => path.join(dir, 'docs', 'roadmap.md');
const readRoadmap = () => fs.readFileSync(roadmapPath(), 'utf-8');

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-initiative-'));
  fs.mkdirSync(path.join(dir, 'docs'), { recursive: true });
  fs.writeFileSync(roadmapPath(), ROADMAP_MD, 'utf-8');
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function text(r: { content: Array<{ text: string }> }): string {
  return r.content[0]!.text;
}

function update(initiative: string | null) {
  return handleManageRoadmap({
    path: dir,
    action: 'update',
    feature: 'Shared billing export',
    initiative,
  });
}

describe('manage_roadmap: the initiative parameter', () => {
  it('is advertised on the tool schema', () => {
    const prop = (manageRoadmapDefinition.inputSchema.properties as Record<string, unknown>)
      .initiative as { type: string; description: string };
    expect(prop.type).toBe('string');
    expect(prop.description).toContain('ivwork:F-12');
  });
});

describe('manage_roadmap (file-backed): add', () => {
  it('stores a well-shaped initiative on the new row', async () => {
    const r = await handleManageRoadmap({
      path: dir,
      action: 'add',
      feature: 'Invoice reminders',
      milestone: 'Current Work',
      status: 'planned',
      summary: 'Remind people about unpaid invoices.',
      initiative: 'ivwork:F-12',
    });
    expect(r.isError).toBeFalsy();
    expect(readRoadmap()).toContain(
      '### Invoice reminders\n\n- **Status:** planned\n- **Spec:** —\n' +
        '- **Summary:** Remind people about unpaid invoices.\n- **Blockers:** —\n- **Plan:** —\n' +
        '- **Initiative:** ivwork:F-12\n'
    );
  });

  it('adds no bullet when initiative is empty', async () => {
    await handleManageRoadmap({
      path: dir,
      action: 'add',
      feature: 'Invoice reminders',
      milestone: 'Current Work',
      status: 'planned',
      summary: 'S',
      initiative: '',
    });
    expect(readRoadmap()).not.toContain('Initiative');
  });

  it('refuses a malformed initiative and writes nothing', async () => {
    const r = await handleManageRoadmap({
      path: dir,
      action: 'add',
      feature: 'Invoice reminders',
      milestone: 'Current Work',
      status: 'planned',
      summary: 'S',
      initiative: 'ivwork:F 12',
    });
    expect(r.isError).toBe(true);
    expect(text(r)).toContain('initiative');
    expect(text(r)).toContain('nothing written');
    expect(readRoadmap()).toBe(ROADMAP_MD);
  });

  it('carries the initiative on a row linked to an existing ticket (external_id)', async () => {
    const r = await handleManageRoadmap({
      path: dir,
      action: 'add',
      feature: 'Invoice reminders',
      milestone: 'Current Work',
      status: 'planned',
      summary: 'S',
      external_id: 'github:acme/app#7',
      initiative: 'ivwork:F-3',
    });
    expect(r.isError).toBeFalsy();
    expect(readRoadmap()).toContain(
      '- **External-ID:** github:acme/app#7\n- **Initiative:** ivwork:F-3\n'
    );
  });
});

describe('manage_roadmap (file-backed): update', () => {
  it('sets the initiative, changing exactly one line', async () => {
    const r = await update('ivwork:F-12');
    expect(r.isError).toBeFalsy();
    const after = readRoadmap();
    expect(after).toContain('- **Plan:** —\n- **Initiative:** ivwork:F-12\n');
    expect(after).not.toContain('- **Assignee:**');
    const changed = after.split('\n').filter((l) => !ROADMAP_MD.split('\n').includes(l));
    expect(changed.filter((l) => !l.startsWith('last_manual_edit:'))).toEqual([
      '- **Initiative:** ivwork:F-12',
    ]);
  });

  it('replaces an existing initiative', async () => {
    await update('ivwork:F-12');
    await update('ivwork:F-40');
    expect(readRoadmap()).toContain('- **Initiative:** ivwork:F-40\n');
    expect(readRoadmap()).not.toContain('F-12');
  });

  it.each([
    ['null', null],
    ['an empty string', ''],
  ])('clears it with %s', async (_label, value) => {
    await update('ivwork:F-12');
    const r = await update(value);
    expect(r.isError).toBeFalsy();
    expect(readRoadmap()).not.toContain('Initiative');
    const body = JSON.parse(text(r)) as {
      milestones: Array<{ features: Array<Record<string, unknown>> }>;
    };
    expect('initiative' in body.milestones[0]!.features[0]!).toBe(false);
  });

  it.each([
    ['an issue key with no kind', 'IV-123'],
    ['a feature ref with no kind', 'F-12'],
    ['a query character', 'ivwork:F-12?x'],
    ['an upper-case kind', 'IVWORK:F-12'],
  ])('refuses %s before anything is written', async (_label, value) => {
    const r = await update(value);
    expect(r.isError).toBe(true);
    expect(text(r)).toContain('ivwork:F-12');
    expect(text(r)).toContain('nothing written');
    expect(readRoadmap()).toBe(ROADMAP_MD);
  });

  it('refuses a control character through the field guard', async () => {
    const r = await update('ivwork:F-1\n- **Status:** done');
    expect(r.isError).toBe(true);
    expect(readRoadmap()).toBe(ROADMAP_MD);
  });

  it('leaves the initiative alone when the update does not name it', async () => {
    await update('ivwork:F-12');
    await handleManageRoadmap({
      path: dir,
      action: 'update',
      feature: 'Shared billing export',
      summary: 'Export invoices as CSV and JSON.',
    });
    expect(readRoadmap()).toContain('- **Initiative:** ivwork:F-12\n');
  });
});

describe('manage_roadmap (sharded): update writes the shard', () => {
  it('sets the initiative in the row shard only', async () => {
    const parsed = parseRoadmap(ROADMAP_MD);
    if (!parsed.ok) throw parsed.error;
    const { shards, meta } = roadmapToShards(parsed.value);
    const shardDir = path.join(dir, 'docs', 'roadmap.d');
    fs.mkdirSync(shardDir, { recursive: true });
    for (const shard of shards) {
      fs.writeFileSync(path.join(shardDir, `${shard.slug}.md`), serializeShard(shard), 'utf-8');
    }
    fs.writeFileSync(path.join(shardDir, '_meta.md'), serializeMeta(meta), 'utf-8');

    const r = await update('ivwork:F-12');
    expect(r.isError).toBeFalsy();
    const shard = fs.readFileSync(path.join(shardDir, 'shared-billing-export.md'), 'utf-8');
    expect(shard).toContain('- **Plan:** —\n- **Initiative:** ivwork:F-12\n');
  });
});

// --- file-less ---------------------------------------------------------------

const tf = (over: Partial<TrackedFeature> = {}): TrackedFeature => ({
  externalId: 'github:o/r#1',
  name: 'Shared billing export',
  status: 'planned',
  summary: 'S',
  spec: null,
  plans: [],
  blockedBy: [],
  assignee: null,
  priority: null,
  milestone: null,
  createdAt: '2026-12-24T00:00:00Z',
  updatedAt: null,
  ...over,
});

function client(opts: { keeps: boolean }) {
  const create = vi.fn(
    async (f: NewFeatureInput): Promise<Result<TrackedFeature, Error>> =>
      Ok(tf({ name: f.name, ...(opts.keeps && f.initiative ? { initiative: f.initiative } : {}) }))
  );
  const update = vi.fn(
    async (_id: string, p: FeaturePatch): Promise<Result<TrackedFeature, Error>> =>
      Ok(tf(opts.keeps && p.initiative ? { initiative: p.initiative } : {}))
  );
  const c: RoadmapTrackerClient = {
    fetchAll: async () => Ok({ features: [tf()], etag: null }),
    fetchById: async () => Ok(null),
    fetchByStatus: async () => Ok([]),
    create,
    update,
    claim: async () => Ok(tf()),
    release: async () => Ok(tf()),
    complete: async () => Ok(tf()),
    appendHistory: async () => Ok(undefined as void),
    fetchHistory: async () => Ok([]),
  };
  return { c, create, update };
}

describe('manage_roadmap (file-less): initiative', () => {
  it('add passes it to the tracker', async () => {
    const { c, create } = client({ keeps: true });
    const r = await handleManageRoadmapFileLess(
      { path: dir, action: 'add', feature: 'X', initiative: 'ivwork:F-12' },
      c
    );
    expect(r.isError).toBeFalsy();
    expect(create.mock.calls[0]![0].initiative).toBe('ivwork:F-12');
    expect(text(r)).not.toContain('did not keep');
  });

  it('update sets it, and null clears it', async () => {
    const { c, update: upd } = client({ keeps: true });
    await handleManageRoadmapFileLess(
      { path: dir, action: 'update', feature: 'Shared billing export', initiative: 'ivwork:F-9' },
      c
    );
    expect(upd.mock.calls[0]![1].initiative).toBe('ivwork:F-9');
    await handleManageRoadmapFileLess(
      { path: dir, action: 'update', feature: 'Shared billing export', initiative: null },
      c
    );
    expect(upd.mock.calls[1]![1]).toHaveProperty('initiative', null);
  });

  it('refuses a malformed value before calling the tracker', async () => {
    const { c, create, update: upd } = client({ keeps: true });
    const a = await handleManageRoadmapFileLess(
      { path: dir, action: 'add', feature: 'X', initiative: 'IV-123' },
      c
    );
    const u = await handleManageRoadmapFileLess(
      { path: dir, action: 'update', feature: 'Shared billing export', initiative: 'F-12' },
      c
    );
    expect(a.isError).toBe(true);
    expect(u.isError).toBe(true);
    expect(create).not.toHaveBeenCalled();
    expect(upd).not.toHaveBeenCalled();
  });

  it('warns when the tracker did not keep the initiative', async () => {
    const { c } = client({ keeps: false });
    const r = await handleManageRoadmapFileLess(
      { path: dir, action: 'update', feature: 'Shared billing export', initiative: 'ivwork:F-9' },
      c
    );
    expect(r.isError).toBeFalsy();
    expect(text(r)).toContain('did not keep the Initiative');
  });
});
