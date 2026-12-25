import { describe, it, expect, vi, afterEach } from 'vitest';
import { applyRoadmapDiff } from '../../../src/roadmap/store/apply-diff';
import type { RoadmapStore } from '../../../src/roadmap/store/roadmap-store';
import type { Roadmap, RoadmapFeature } from '@harness-engineering/types';
import { Ok, Err } from '@harness-engineering/types';
import * as reporter from '../../../src/roadmap/evidence/reporter';

// applyRoadmapDiff is the one seam every file-backed roadmap write passes, so it
// is where the evidence reporter hears about writes (proposal § The reporter seam).

afterEach(() => {
  vi.restoreAllMocks();
});

function feature(name: string, status: RoadmapFeature['status'] = 'planned'): RoadmapFeature {
  return {
    name,
    status,
    spec: null,
    plans: [],
    blockedBy: [],
    summary: '',
    assignee: null,
    priority: null,
    externalId: null,
    updatedAt: null,
    initiative: 'ivwork:F-1',
  };
}
function roadmap(features: RoadmapFeature[]): Roadmap {
  return {
    frontmatter: { version: 1 } as Roadmap['frontmatter'],
    milestones: [{ name: 'Now', isBacklog: false, features }],
  };
}
function store(fail = false): RoadmapStore {
  const ok = async () => (fail ? Err(new Error('write refused')) : Ok(undefined));
  return {
    load: async () => Ok(roadmap([])),
    patchFeature: ok,
    addFeature: ok,
    removeFeature: ok,
    patchFrontmatter: ok,
    patchAssignmentHistory: ok,
    stampLastSynced: ok,
  } as unknown as RoadmapStore;
}

describe('applyRoadmapDiff → evidence', () => {
  it('tells the reporter once after a successful write, with the project root', async () => {
    const spy = vi.spyOn(reporter, 'noteRoadmapWrite');
    const before = roadmap([feature('A')]);
    const after = roadmap([feature('A', 'done')]);
    expect((await applyRoadmapDiff(store(), before, after, { projectRoot: '/repo' })).ok).toBe(
      true
    );
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(before, after, '/repo');
  });

  it('does not tell the reporter about a refused write', async () => {
    const spy = vi.spyOn(reporter, 'noteRoadmapWrite');
    const r = await applyRoadmapDiff(
      store(true),
      roadmap([feature('A')]),
      roadmap([feature('A', 'done')])
    );
    expect(r.ok).toBe(false);
    expect(spy).not.toHaveBeenCalled();
  });

  it('returns its normal answer even if the reporter throws', async () => {
    vi.spyOn(reporter, 'noteRoadmapWrite').mockImplementation(() => {
      throw new Error('boom');
    });
    const r = await applyRoadmapDiff(
      store(),
      roadmap([feature('A')]),
      roadmap([feature('A', 'done')])
    );
    expect(r).toEqual({ ok: true, value: undefined });
  });
});
