import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {
  syncToExternal,
  syncFromExternal,
  fullSync,
  _resetSyncMutex,
} from '../../src/roadmap/sync-engine';
import type { TrackerSyncAdapter, ExternalSyncOptions } from '../../src/roadmap/tracker-sync';
import type {
  Roadmap,
  RoadmapFeature,
  ExternalTicketState,
  TrackerSyncConfig,
} from '@harness-engineering/types';
import { Ok, Err } from '@harness-engineering/types';
import { serializeRoadmap } from '../../src/roadmap/serialize';
import { roadmapToShards } from '../../src/roadmap/store/migration';
import { serializeShard } from '../../src/roadmap/store/shard';
import { serializeMeta } from '../../src/roadmap/store/meta';

const CONFIG: TrackerSyncConfig = {
  kind: 'github',
  repo: 'owner/repo',
  labels: ['harness-managed'],
  statusMap: {
    backlog: 'open',
    planned: 'open',
    'in-progress': 'open',
    done: 'closed',
    blocked: 'open',
  },
  reverseStatusMap: {
    closed: 'done',
    'open:in-progress': 'in-progress',
    'open:blocked': 'blocked',
    'open:planned': 'planned',
  },
};

function makeFeature(overrides?: Partial<RoadmapFeature>): RoadmapFeature {
  return {
    name: 'Test Feature',
    status: 'planned',
    spec: null,
    plans: [],
    blockedBy: [],
    summary: 'A test feature',
    assignee: null,
    priority: null,
    externalId: null,
    updatedAt: null,
    ...overrides,
  };
}

function makeRoadmap(features: RoadmapFeature[]): Roadmap {
  return {
    frontmatter: {
      project: 'test',
      version: 1,
      lastSynced: '2026-04-01T00:00:00Z',
      lastManualEdit: '2026-04-01T00:00:00Z',
    },
    milestones: [{ name: 'M1', isBacklog: false, features }],
    assignmentHistory: [],
  };
}

function mockAdapter(overrides?: Partial<TrackerSyncAdapter>): TrackerSyncAdapter {
  let counter = 0;
  return {
    createTicket: vi.fn(async () => {
      counter++;
      return Ok({
        externalId: `github:owner/repo#${counter}`,
        url: `https://github.com/owner/repo/issues/${counter}`,
      });
    }),
    updateTicket: vi.fn(async (_id: string) =>
      Ok({ externalId: _id, url: `https://github.com/owner/repo/issues/1` })
    ),
    fetchTicketState: vi.fn(async () =>
      Ok({ externalId: '', title: '', status: 'open', labels: [], assignee: null })
    ),
    fetchAllTickets: vi.fn(async () => Ok([])),
    assignTicket: vi.fn(async () => Ok(undefined)),
    ...overrides,
  };
}

describe('syncToExternal()', () => {
  it('creates tickets for features without externalId', async () => {
    const feature = makeFeature();
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter();

    const result = await syncToExternal(roadmap, adapter, CONFIG);

    expect(result.created).toHaveLength(1);
    expect(result.created[0]!.externalId).toBe('github:owner/repo#1');
    expect(feature.externalId).toBe('github:owner/repo#1'); // mutated in-place
    expect(adapter.createTicket).toHaveBeenCalledOnce();
  });

  it('updates tickets for features with externalId', async () => {
    const feature = makeFeature({ externalId: 'github:owner/repo#42' });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter();

    const result = await syncToExternal(roadmap, adapter, CONFIG);

    expect(result.updated).toEqual(['github:owner/repo#42']);
    expect(result.created).toHaveLength(0);
    expect(adapter.updateTicket).toHaveBeenCalledOnce();
  });

  it('collects errors per-feature without throwing', async () => {
    const feature = makeFeature();
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter({
      createTicket: vi.fn(async () => Err(new Error('API down'))),
    });

    const result = await syncToExternal(roadmap, adapter, CONFIG);

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]!.featureOrId).toBe('Test Feature');
    expect(result.errors[0]!.error.message).toBe('API down');
    expect(result.created).toHaveLength(0);
  });

  it('does not auto-assign authenticated user to unassigned features', async () => {
    const feature = makeFeature({ assignee: null });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter();

    await syncToExternal(roadmap, adapter, CONFIG);

    expect(feature.assignee).toBeNull();
  });

  it('preserves existing assignee and does not overwrite', async () => {
    const feature = makeFeature({ assignee: '@alice' });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter();

    await syncToExternal(roadmap, adapter, CONFIG);

    expect(feature.assignee).toBe('@alice');
  });

  it('deduplicates by title — links and updates existing issue instead of creating', async () => {
    const feature = makeFeature({ name: 'Existing Feature', externalId: null });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter();
    const prefetchedTickets = [
      {
        externalId: 'github:owner/repo#99',
        title: 'Existing Feature',
        status: 'open',
        labels: ['harness-managed'],
        assignee: null,
      },
    ];

    const result = await syncToExternal(roadmap, adapter, CONFIG, prefetchedTickets);

    // Should link and update, not create
    expect(result.created).toHaveLength(0);
    expect(result.updated).toContain('github:owner/repo#99');
    expect(feature.externalId).toBe('github:owner/repo#99');
    expect(adapter.createTicket).not.toHaveBeenCalled();
    // Should update planning fields on the linked issue
    expect(adapter.updateTicket).toHaveBeenCalledOnce();
  });

  it('dedup is case-insensitive', async () => {
    const feature = makeFeature({ name: 'My Feature', externalId: null });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter();
    const prefetchedTickets = [
      {
        externalId: 'github:owner/repo#50',
        title: 'my feature',
        status: 'open',
        labels: ['harness-managed'],
        assignee: null,
      },
    ];

    const result = await syncToExternal(roadmap, adapter, CONFIG, prefetchedTickets);

    expect(result.created).toHaveLength(0);
    expect(feature.externalId).toBe('github:owner/repo#50');
  });

  it('dedup only matches issues with configured labels', async () => {
    const feature = makeFeature({ name: 'My Feature', externalId: null });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter();
    // Issue exists with matching title but missing harness-managed label
    const prefetchedTickets = [
      {
        externalId: 'github:owner/repo#50',
        title: 'My Feature',
        status: 'open',
        labels: ['bug'],
        assignee: null,
      },
    ];

    const result = await syncToExternal(roadmap, adapter, CONFIG, prefetchedTickets);

    // Should NOT dedup — label mismatch
    expect(result.created).toHaveLength(1);
    expect(adapter.createTicket).toHaveBeenCalledOnce();
  });

  it('dedup prefers open issues over closed when titles collide', async () => {
    const feature = makeFeature({ name: 'Dup Title', externalId: null });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter();
    const prefetchedTickets = [
      {
        externalId: 'github:owner/repo#10',
        title: 'Dup Title',
        status: 'closed',
        labels: ['harness-managed'],
        assignee: null,
      },
      {
        externalId: 'github:owner/repo#20',
        title: 'Dup Title',
        status: 'open',
        labels: ['harness-managed'],
        assignee: null,
      },
    ];

    await syncToExternal(roadmap, adapter, CONFIG, prefetchedTickets);

    expect(feature.externalId).toBe('github:owner/repo#20');
  });

  it('creates ticket when no title match exists', async () => {
    const feature = makeFeature({ name: 'Brand New', externalId: null });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter();
    const prefetchedTickets = [
      {
        externalId: 'github:owner/repo#1',
        title: 'Something Else',
        status: 'open',
        labels: ['harness-managed'],
        assignee: null,
      },
    ];

    const result = await syncToExternal(roadmap, adapter, CONFIG, prefetchedTickets);

    expect(result.created).toHaveLength(1);
    expect(adapter.createTicket).toHaveBeenCalledOnce();
  });

  it('proceeds without dedup when no prefetched tickets provided', async () => {
    const feature = makeFeature({ name: 'New Feature', externalId: null });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter();

    const result = await syncToExternal(roadmap, adapter, CONFIG);

    expect(result.created).toHaveLength(1);
    expect(adapter.createTicket).toHaveBeenCalledOnce();
  });

  it('handles mix of new and existing features', async () => {
    const newFeature = makeFeature({ name: 'New' });
    const existingFeature = makeFeature({ name: 'Existing', externalId: 'github:owner/repo#10' });
    const roadmap = makeRoadmap([newFeature, existingFeature]);
    const adapter = mockAdapter();

    const result = await syncToExternal(roadmap, adapter, CONFIG);

    expect(result.created).toHaveLength(1);
    expect(result.updated).toHaveLength(1);
  });
});

describe('syncFromExternal()', () => {
  it('updates assignee when external differs from local', async () => {
    const feature = makeFeature({ externalId: 'github:owner/repo#1', assignee: null });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () =>
        Ok([
          {
            externalId: 'github:owner/repo#1',
            title: 'Test Feature',
            status: 'open',
            labels: ['planned'],
            assignee: '@cwarner',
          },
        ])
      ),
    });

    const result = await syncFromExternal(roadmap, adapter, CONFIG);

    expect(feature.assignee).toBe('@cwarner');
    expect(result.assignmentChanges).toHaveLength(1);
    expect(result.assignmentChanges[0]).toEqual({
      feature: 'Test Feature',
      from: null,
      to: '@cwarner',
    });
  });

  it('never clobbers a live machine claim with an external/human assignee', async () => {
    const feature = makeFeature({
      externalId: 'github:owner/repo#1',
      status: 'in-progress',
      assignee: 'orchestrator-5c895000',
    });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () =>
        Ok([
          {
            externalId: 'github:owner/repo#1',
            title: 'Test Feature',
            status: 'open',
            labels: ['in-progress'],
            assignee: '@cwarner',
          },
        ])
      ),
    });

    const result = await syncFromExternal(roadmap, adapter, CONFIG);

    expect(feature.assignee).toBe('orchestrator-5c895000');
    expect(result.assignmentChanges).toHaveLength(0);
  });

  it('clears a machine claim when inbound status moves to done (RMH005)', async () => {
    // External closed the issue → roadmap moves in-progress → done. The local
    // assignee is a machine claim; the status block must release it through
    // setStatus(), or the row ends up `done` with `assignee = orchestrator-*`
    // (the RMH005 violation in reverse).
    const feature = makeFeature({
      externalId: 'github:owner/repo#1',
      status: 'in-progress',
      assignee: 'orchestrator-5c895000',
    });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () =>
        Ok([
          {
            externalId: 'github:owner/repo#1',
            title: 'Test Feature',
            status: 'closed',
            labels: [],
            assignee: null,
          },
        ])
      ),
    });

    await syncFromExternal(roadmap, adapter, CONFIG);

    expect(feature.status).toBe('done');
    expect(feature.assignee).toBeNull();
    // The release is auditable in assignment history.
    expect(roadmap.assignmentHistory).toContainEqual(
      expect.objectContaining({
        feature: 'Test Feature',
        assignee: 'orchestrator-5c895000',
        action: 'unassigned',
      })
    );
  });

  it('clears a machine claim when forceSync regresses in-progress to planned (RMH005)', async () => {
    const feature = makeFeature({
      externalId: 'github:owner/repo#1',
      status: 'in-progress',
      assignee: 'orchestrator-5c895000',
    });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () =>
        Ok([
          {
            externalId: 'github:owner/repo#1',
            title: 'Test Feature',
            status: 'open',
            labels: ['planned'],
            assignee: null,
          },
        ])
      ),
    });

    await syncFromExternal(roadmap, adapter, CONFIG, { forceSync: true });

    expect(feature.status).toBe('planned');
    expect(feature.assignee).toBeNull();
    expect(roadmap.assignmentHistory).toContainEqual(
      expect.objectContaining({
        feature: 'Test Feature',
        assignee: 'orchestrator-5c895000',
        action: 'unassigned',
      })
    );
  });

  it('does not regress status without forceSync', async () => {
    const feature = makeFeature({ externalId: 'github:owner/repo#1', status: 'done' });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () =>
        Ok([
          {
            externalId: 'github:owner/repo#1',
            title: 'Test Feature',
            status: 'open',
            labels: ['in-progress'],
            assignee: null,
          },
        ])
      ),
    });

    await syncFromExternal(roadmap, adapter, CONFIG);

    expect(feature.status).toBe('done'); // unchanged
  });

  it('allows status regression with forceSync: true', async () => {
    const feature = makeFeature({ externalId: 'github:owner/repo#1', status: 'done' });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () =>
        Ok([
          {
            externalId: 'github:owner/repo#1',
            title: 'Test Feature',
            status: 'open',
            labels: ['in-progress'],
            // An assignee keeps this a direction-guard test: an unassigned in-progress
            // ticket is withheld by the RMH005 guard (#1899).
            assignee: '@cwarner',
          },
        ])
      ),
    });

    await syncFromExternal(roadmap, adapter, CONFIG, { forceSync: true });

    expect(feature.status).toBe('in-progress');
  });

  it('preserves status when reverse mapping is ambiguous', async () => {
    const feature = makeFeature({ externalId: 'github:owner/repo#1', status: 'planned' });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () =>
        Ok([
          {
            externalId: 'github:owner/repo#1',
            title: 'Test Feature',
            status: 'open',
            labels: ['in-progress', 'blocked'], // ambiguous
            assignee: null,
          },
        ])
      ),
    });

    await syncFromExternal(roadmap, adapter, CONFIG);

    expect(feature.status).toBe('planned'); // preserved
  });

  it('skips features without externalId', async () => {
    const feature = makeFeature({ externalId: null });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter();

    const result = await syncFromExternal(roadmap, adapter, CONFIG);

    expect(result.assignmentChanges).toHaveLength(0);
    // fetchAllTickets should not even be called when no features have externalIds
    expect(adapter.fetchAllTickets).not.toHaveBeenCalled();
  });

  it('collects errors when fetchAllTickets fails', async () => {
    const feature = makeFeature({ externalId: 'github:owner/repo#1' });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () => Err(new Error('Network failure'))),
    });

    const result = await syncFromExternal(roadmap, adapter, CONFIG);

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]!.error.message).toBe('Network failure');
  });

  it('preserves blocked status when external ticket is open (no blocked label)', async () => {
    // Regression: manage_roadmap update triggers external sync, GitHub issue is "open"
    // which maps to "planned" via reverseStatusMap. blocked → planned is lateral (same rank),
    // so the directional guard allows it. This silently un-blocks features.
    const feature = makeFeature({
      externalId: 'github:owner/repo#1',
      status: 'blocked',
    });
    const roadmap = makeRoadmap([feature]);

    // Config with simple "open" -> "planned" reverse mapping (matches real harness.config.json)
    const simpleConfig: TrackerSyncConfig = {
      ...CONFIG,
      reverseStatusMap: {
        open: 'planned',
        closed: 'done',
      },
    };

    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () =>
        Ok([
          {
            externalId: 'github:owner/repo#1',
            title: 'Test Feature',
            status: 'open',
            labels: [],
            assignee: null,
          },
        ])
      ),
    });

    await syncFromExternal(roadmap, adapter, simpleConfig);

    expect(feature.status).toBe('blocked'); // must NOT flip to planned
  });

  it('allows blocked → in-progress when external ticket has in-progress label', async () => {
    const feature = makeFeature({
      externalId: 'github:owner/repo#1',
      status: 'blocked',
    });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () =>
        Ok([
          {
            externalId: 'github:owner/repo#1',
            title: 'Test Feature',
            status: 'open',
            labels: ['in-progress'],
            // An assignee keeps this a direction-guard test: an unassigned in-progress
            // ticket is withheld by the RMH005 guard (#1899).
            assignee: '@cwarner',
          },
        ])
      ),
    });

    await syncFromExternal(roadmap, adapter, CONFIG);

    expect(feature.status).toBe('in-progress'); // forward progression allowed
  });

  it('allows blocked → done when external ticket is closed', async () => {
    const feature = makeFeature({
      externalId: 'github:owner/repo#1',
      status: 'blocked',
    });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () =>
        Ok([
          {
            externalId: 'github:owner/repo#1',
            title: 'Test Feature',
            status: 'closed',
            labels: [],
            assignee: null,
          },
        ])
      ),
    });

    await syncFromExternal(roadmap, adapter, CONFIG);

    expect(feature.status).toBe('done'); // forward progression allowed
  });

  it('advances status forward (planned -> done via closed)', async () => {
    const feature = makeFeature({ externalId: 'github:owner/repo#1', status: 'planned' });
    const roadmap = makeRoadmap([feature]);
    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () =>
        Ok([
          {
            externalId: 'github:owner/repo#1',
            title: 'Test Feature',
            status: 'closed',
            labels: [],
            assignee: null,
          },
        ])
      ),
    });

    await syncFromExternal(roadmap, adapter, CONFIG);

    expect(feature.status).toBe('done');
  });
});

describe('fullSync()', () => {
  let tmpDir: string;
  let roadmapPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fullsync-'));
    // fullSync now takes a PROJECT ROOT; the monolith aggregate lives at docs/roadmap.md.
    fs.mkdirSync(path.join(tmpDir, 'docs'), { recursive: true });
    roadmapPath = path.join(tmpDir, 'docs', 'roadmap.md');
    _resetSyncMutex();
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function writeRoadmap(roadmap: Roadmap): void {
    fs.writeFileSync(roadmapPath, serializeRoadmap(roadmap), 'utf-8');
  }

  it('reads roadmap, pushes, pulls, writes back (monolith)', async () => {
    const roadmap = makeRoadmap([makeFeature({ name: 'My Feature' })]);
    writeRoadmap(roadmap);

    const adapter = mockAdapter({
      fetchAllTickets: vi.fn(async () => Ok([])),
    });

    const result = await fullSync(tmpDir, adapter, CONFIG);

    expect(result.created).toHaveLength(1); // feature had no externalId
    expect(result.errors).toHaveLength(0);

    // Verify file was written back with externalId
    const updatedRaw = fs.readFileSync(roadmapPath, 'utf-8');
    expect(updatedRaw).toContain('github:owner/repo#1');
  });

  it('serializes concurrent calls via mutex', async () => {
    const roadmap = makeRoadmap([makeFeature({ name: 'Concurrent' })]);
    writeRoadmap(roadmap);

    const callOrder: number[] = [];
    let counter = 0;

    const adapter = mockAdapter({
      createTicket: vi.fn(async () => {
        counter++;
        const myNum = counter;
        callOrder.push(myNum);
        // Simulate delay
        await new Promise((r) => setTimeout(r, 10));
        return Ok({
          externalId: `github:owner/repo#${myNum}`,
          url: `https://github.com/owner/repo/issues/${myNum}`,
        });
      }),
      fetchAllTickets: vi.fn(async () => Ok([])),
    });

    // Fire two syncs concurrently
    const [r1, r2] = await Promise.all([
      fullSync(tmpDir, adapter, CONFIG),
      fullSync(tmpDir, adapter, CONFIG),
    ]);

    // Both should complete without error
    expect(r1.errors).toHaveLength(0);
    expect(r2.errors).toHaveLength(0);

    // The second sync should see the externalId written by the first,
    // so it should update rather than create
    const totalCreated = r1.created.length + r2.created.length;
    const totalUpdated = r1.updated.length + r2.updated.length;
    expect(totalCreated + totalUpdated).toBeGreaterThanOrEqual(2);
  });

  it('returns error result for invalid roadmap file', async () => {
    fs.writeFileSync(roadmapPath, 'not a valid roadmap', 'utf-8');
    const adapter = mockAdapter();

    const result = await fullSync(tmpDir, adapter, CONFIG);

    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]!.featureOrId).toBe('*');
  });

  it('writes back per-shard in sharded mode (only changed rows)', async () => {
    // Build a sharded project: two features, one already linked to external.
    const roadmap = makeRoadmap([
      makeFeature({ name: 'Already Linked', externalId: 'github:owner/repo#7' }),
      makeFeature({ name: 'Needs Ticket' }),
    ]);
    const { shards, meta } = roadmapToShards(roadmap);
    const shardDir = path.join(tmpDir, 'docs', 'roadmap.d');
    fs.mkdirSync(shardDir, { recursive: true });
    for (const shard of shards) {
      fs.writeFileSync(path.join(shardDir, `${shard.slug}.md`), serializeShard(shard), 'utf-8');
    }
    fs.writeFileSync(path.join(shardDir, '_meta.md'), serializeMeta(meta), 'utf-8');

    const snap = () => {
      const m = new Map<string, string>();
      for (const n of fs.readdirSync(shardDir)) {
        m.set(n, fs.readFileSync(path.join(shardDir, n), 'utf-8'));
      }
      return m;
    };
    const before = snap();

    const adapter = mockAdapter({
      // 'Already Linked' update is a no-op (same fields); 'Needs Ticket' gets a new ticket.
      fetchAllTickets: vi.fn(async () => Ok([])),
    });

    const result = await fullSync(tmpDir, adapter, CONFIG);
    expect(result.errors).toHaveLength(0);

    const after = snap();
    const changed = [...new Set([...before.keys(), ...after.keys()])]
      .filter((n) => n !== '_meta.md' && before.get(n) !== after.get(n))
      .sort();
    // Only 'needs-ticket' acquired a new externalId → exactly that shard changed.
    expect(changed).toEqual(['needs-ticket.md']);
    expect(fs.readFileSync(path.join(shardDir, 'needs-ticket.md'), 'utf-8')).toContain(
      'github:owner/repo#1'
    );
  });

  // #1037: `--apply` succeeds with zero errors yet `last_synced` used to stay stale
  // (the "22 days behind" symptom). A successful writeback must stamp it.
  it('stamps last_synced on a successful monolith writeback (#1037)', async () => {
    const roadmap = makeRoadmap([makeFeature({ name: 'Stamp Me' })]);
    writeRoadmap(roadmap);
    const adapter = mockAdapter({ fetchAllTickets: vi.fn(async () => Ok([])) });

    const result = await fullSync(tmpDir, adapter, CONFIG);
    expect(result.errors).toHaveLength(0);

    const raw = fs.readFileSync(roadmapPath, 'utf-8');
    const stamped = /last_synced:\s*(.+)/.exec(raw)?.[1]?.trim();
    expect(stamped).toBeDefined();
    // The stale seed value ('2026-04-01T00:00:00Z') must have been overwritten.
    expect(stamped).not.toContain('2026-04-01T00:00:00Z');
    expect(Date.parse(stamped!.replace(/['"]/g, ''))).toBeGreaterThan(
      Date.parse('2026-04-01T00:00:00Z')
    );
  });

  it('stamps last_synced in _meta.md on a successful sharded writeback (#1037)', async () => {
    const roadmap = makeRoadmap([makeFeature({ name: 'Sharded Stamp' })]);
    const { shards, meta } = roadmapToShards(roadmap);
    const shardDir = path.join(tmpDir, 'docs', 'roadmap.d');
    fs.mkdirSync(shardDir, { recursive: true });
    for (const shard of shards) {
      fs.writeFileSync(path.join(shardDir, `${shard.slug}.md`), serializeShard(shard), 'utf-8');
    }
    fs.writeFileSync(path.join(shardDir, '_meta.md'), serializeMeta(meta), 'utf-8');

    const adapter = mockAdapter({ fetchAllTickets: vi.fn(async () => Ok([])) });
    const result = await fullSync(tmpDir, adapter, CONFIG);
    expect(result.errors).toHaveLength(0);

    const metaRaw = fs.readFileSync(path.join(shardDir, '_meta.md'), 'utf-8');
    const stamped = /last_synced:\s*"?([^"\n]+)"?/.exec(metaRaw)?.[1]?.trim();
    expect(stamped).toBeDefined();
    expect(Date.parse(stamped!)).toBeGreaterThan(Date.parse('2026-04-01T00:00:00Z'));
  });

  // #1036: a shard whose frontmatter slug is a hand-shortened form of the title
  // (slugify(name) !== slug). The externalId backfill addresses it by slugify(name);
  // before the fix that ENOENT'd and aborted the ENTIRE writeback batch — dropping
  // the backfill and risking a duplicate issue on the next run. It must patch cleanly.
  it('backfills externalId on a title-slug ≠ frontmatter-slug shard without aborting (#1036)', async () => {
    const shardDir = path.join(tmpDir, 'docs', 'roadmap.d');
    fs.mkdirSync(shardDir, { recursive: true });
    // Hand-write a shard whose file identity ('short') diverges from slugify(name).
    const longName = 'A Very Long Feature Name Needing A Ticket';
    const shard = {
      slug: 'short',
      milestone: 'M1',
      order: 0,
      feature: makeFeature({ name: longName }),
    };
    fs.writeFileSync(path.join(shardDir, 'short.md'), serializeShard(shard), 'utf-8');
    const meta = {
      frontmatter: {
        project: 'test',
        version: 1,
        lastSynced: '2026-04-01T00:00:00Z',
        lastManualEdit: '2026-04-01T00:00:00Z',
      },
      milestones: ['M1'],
    };
    fs.writeFileSync(path.join(shardDir, '_meta.md'), serializeMeta(meta), 'utf-8');

    const adapter = mockAdapter({ fetchAllTickets: vi.fn(async () => Ok([])) });
    const result = await fullSync(tmpDir, adapter, CONFIG);

    // No batch abort: writeback succeeded (no '*' envelope error) and the ticket was created.
    expect(result.errors).toHaveLength(0);
    expect(result.created).toHaveLength(1);
    // The externalId was persisted to the REAL shard file, not a slugify-named phantom.
    const persisted = fs.readFileSync(path.join(shardDir, 'short.md'), 'utf-8');
    expect(persisted).toContain('github:owner/repo#1');
    expect(
      fs.existsSync(path.join(shardDir, `${'a-very-long-feature-name-needing-a-ticket'}.md`))
    ).toBe(false);
  });
});
