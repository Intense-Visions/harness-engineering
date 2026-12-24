import { describe, it, expect } from 'vitest';
import type { Roadmap, RoadmapFeature, FeatureStatus } from '@harness-engineering/types';
import { linkedRowDiff } from '../../../src/roadmap/evidence/diff';
import {
  buildEvidenceSnapshot,
  buildEvidenceSnapshotReport,
} from '../../../src/roadmap/evidence/snapshot';
import { ivworkRefOf } from '../../../src/roadmap/evidence/ivwork/ref';

const AT = '2026-12-24T12:00:00.000Z';

function row(name: string, status: FeatureStatus, initiative?: string | null): RoadmapFeature {
  const f: RoadmapFeature = {
    name,
    status,
    spec: 'docs/changes/x/proposal.md',
    plans: ['docs/plans/x.md'],
    blockedBy: ['Other'],
    summary: 'Secret summary text',
    assignee: 'someone',
    priority: null,
    externalId: null,
    updatedAt: null,
  };
  if (initiative !== undefined) f.initiative = initiative;
  return f;
}

function roadmap(features: RoadmapFeature[]): Roadmap {
  return {
    frontmatter: {
      project: 'demo',
      version: 1,
      lastSynced: '2026-12-24T00:00:00.000Z',
      lastManualEdit: '2026-12-24T00:00:00.000Z',
    },
    milestones: [{ name: 'Current Work', isBacklog: false, features }],
    assignmentHistory: [],
  };
}

const diff = (before: RoadmapFeature[], after: RoadmapFeature[]) =>
  linkedRowDiff(roadmap(before), roadmap(after), {
    kind: 'ivwork',
    refOf: ivworkRefOf,
    observedAt: AT,
  });

describe('linkedRowDiff', () => {
  it('reports an added linked row with its slug, name and status only', () => {
    const out = diff([], [row('Shared billing export', 'planned', 'ivwork:F-12')]);
    expect(out.observations).toEqual([
      {
        feature: 'F-12',
        key: 'shared-billing-export',
        name: 'Shared billing export',
        status: 'planned',
        observedAt: AT,
      },
    ]);
    expect(out.skipped).toEqual([]);
    // Nothing else from the row leaves harness (summary, spec, plans, assignee, blockers).
    expect(JSON.stringify(out)).not.toMatch(/Secret summary|docs\/|someone|Other/);
  });

  it('reports a removed linked row as removed', () => {
    const out = diff([row('A thing', 'done', 'ivwork:F-3')], []);
    expect(out.observations).toEqual([
      { feature: 'F-3', key: 'a-thing', removed: true, observedAt: AT },
    ]);
  });

  it('reports a status change and ignores an unchanged row', () => {
    const out = diff(
      [row('A', 'planned', 'ivwork:F-1'), row('B', 'planned', 'ivwork:F-1')],
      [row('A', 'in-progress', 'ivwork:F-1'), row('B', 'planned', 'ivwork:F-1')]
    );
    expect(out.observations).toEqual([
      { feature: 'F-1', key: 'a', name: 'A', status: 'in-progress', observedAt: AT },
    ]);
  });

  it('ignores a change to a field that is never sent', () => {
    const changed = row('A', 'planned', 'ivwork:F-1');
    changed.summary = 'new summary';
    expect(diff([row('A', 'planned', 'ivwork:F-1')], [changed]).observations).toEqual([]);
  });

  it('reports a relink as a removal under the old ref and an addition under the new', () => {
    const out = diff([row('A', 'planned', 'ivwork:F-1')], [row('A', 'planned', 'ivwork:F-2')]);
    expect(out.observations).toEqual([
      { feature: 'F-1', key: 'a', removed: true, observedAt: AT },
      { feature: 'F-2', key: 'a', name: 'A', status: 'planned', observedAt: AT },
    ]);
  });

  it('reports unlinking as a removal and linking as an addition', () => {
    expect(diff([row('A', 'planned', 'ivwork:F-1')], [row('A', 'planned')]).observations).toEqual([
      { feature: 'F-1', key: 'a', removed: true, observedAt: AT },
    ]);
    expect(
      diff([row('A', 'planned', null)], [row('A', 'done', 'ivwork:F-1')]).observations
    ).toEqual([{ feature: 'F-1', key: 'a', name: 'A', status: 'done', observedAt: AT }]);
  });

  it('ignores unlinked rows and rows linked to another kind', () => {
    const out = diff([], [row('A', 'planned'), row('B', 'done', 'jira:PROJ-1')]);
    expect(out).toEqual({ observations: [], skipped: [] });
  });

  it('skips a linked row whose ref this sink cannot send, and says why', () => {
    const out = diff([], [row('A', 'planned', 'ivwork:IV-123')]);
    expect(out.observations).toEqual([]);
    expect(out.skipped).toEqual([
      { name: 'A', initiative: 'ivwork:IV-123', reason: expect.stringMatching(/F-<n>/) },
    ]);
  });

  it('skips a row whose slug is not a valid row key', () => {
    const out = diff(
      [],
      [row('!!!', 'planned', 'ivwork:F-1'), row('x'.repeat(101), 'planned', 'ivwork:F-1')]
    );
    expect(out.observations).toEqual([]);
    expect(out.skipped.map((s) => s.reason)).toEqual([
      expect.stringMatching(/row key/),
      expect.stringMatching(/row key/),
    ]);
  });

  it('cuts a name over 200 characters without splitting a surrogate pair', () => {
    const name = `ab${' '.repeat(197)}😀tail`;
    const out = diff([], [row(name, 'planned', 'ivwork:F-1')]);
    // The key is the full name's slug; only the shown name is cut.
    expect(out.observations[0]?.key).toBe('ab-tail');
    expect(out.observations[0]?.name).toBe(`ab${' '.repeat(197)}`);
  });
});

describe('buildEvidenceSnapshot', () => {
  it('lists every linked row of the roadmap, and only those', () => {
    const out = buildEvidenceSnapshot(
      roadmap([
        row('A', 'planned', 'ivwork:F-1'),
        row('B', 'done'),
        row('C', 'blocked', 'ivwork:F-2'),
      ]),
      { kind: 'ivwork', refOf: ivworkRefOf, observedAt: AT }
    );
    expect(out.observations).toEqual([
      { feature: 'F-1', key: 'a', name: 'A', status: 'planned', observedAt: AT },
      { feature: 'F-2', key: 'c', name: 'C', status: 'blocked', observedAt: AT },
    ]);
  });

  it('is empty for a roadmap with no linked rows (a snapshot removing every row)', () => {
    expect(
      buildEvidenceSnapshot(roadmap([row('A', 'planned')]), {
        kind: 'ivwork',
        refOf: ivworkRefOf,
        observedAt: AT,
      })
    ).toEqual({
      observations: [],
      skipped: [],
    });
  });
});

describe('buildEvidenceSnapshotReport', () => {
  it('is one snapshot report of every linked row', () => {
    const out = buildEvidenceSnapshotReport(
      roadmap([row('A', 'done', 'ivwork:F-1')]),
      'github.com/acme/api',
      {
        kind: 'ivwork',
        refOf: ivworkRefOf,
        observedAt: AT,
      }
    );
    expect(out).toEqual({
      ok: true,
      skipped: [],
      report: {
        source: 'github.com/acme/api',
        snapshot: true,
        observations: [{ feature: 'F-1', key: 'a', name: 'A', status: 'done', observedAt: AT }],
      },
    });
  });

  it('refuses rather than splits a snapshot over 500 rows', () => {
    const many = Array.from({ length: 501 }, (_, i) => row(`Row ${i}`, 'planned', 'ivwork:F-1'));
    const out = buildEvidenceSnapshotReport(roadmap(many), 'github.com/acme/api', {
      kind: 'ivwork',
      refOf: ivworkRefOf,
      observedAt: AT,
    });
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.error).toMatch(/501.*500/);
  });
});
