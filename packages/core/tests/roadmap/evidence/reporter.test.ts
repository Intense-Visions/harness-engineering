import { describe, it, expect, vi, afterEach } from 'vitest';
import * as fs from 'node:fs';
import type { Roadmap, RoadmapFeature, FeatureStatus } from '@harness-engineering/types';
import {
  EvidenceReporter,
  installEvidenceReporter,
  noteRoadmapWrite,
  flushEvidence,
  getEvidenceReporter,
  resetEvidenceReportersForTests,
} from '../../../src/roadmap/evidence/reporter';
import { ivworkRefOf } from '../../../src/roadmap/evidence/ivwork/ref';
import { IvWorkAuthError } from '../../../src/roadmap/evidence/ivwork/credentials';
import type {
  EvidenceReport,
  EvidenceSink,
  EvidenceAnswer,
} from '../../../src/roadmap/evidence/types';

// Every fs entry point the reporter could reach, wrapped so a call is visible.
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  const names = [
    'readFileSync',
    'writeFileSync',
    'existsSync',
    'openSync',
    'mkdirSync',
    'statSync',
    'renameSync',
  ] as const;
  const wrapped = Object.fromEntries(
    names.map((n) => [n, vi.fn(actual[n] as (...a: unknown[]) => unknown)])
  );
  return { ...actual, ...wrapped, default: { ...actual, ...wrapped } };
});

afterEach(() => {
  resetEvidenceReportersForTests();
  vi.clearAllMocks();
});

function row(name: string, status: FeatureStatus, initiative?: string): RoadmapFeature {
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
    ...(initiative ? { initiative } : {}),
  };
}
function roadmap(features: RoadmapFeature[]): Roadmap {
  return {
    frontmatter: { project: 'demo', version: 1, lastSynced: 'x', lastManualEdit: 'x' },
    milestones: [{ name: 'Now', isBacklog: false, features }],
    assignmentHistory: [],
  };
}

const OK: EvidenceAnswer = {
  reportId: 'rep_1',
  results: [{ index: 0, result: 'applied' }],
  removedBySnapshot: 0,
};

function fakeSink(
  send: (r: EvidenceReport, o?: { signal?: AbortSignal }) => Promise<EvidenceAnswer>
): EvidenceSink & {
  sent: EvidenceReport[];
} {
  const sent: EvidenceReport[] = [];
  return {
    kind: 'ivwork',
    sent,
    send: async (r, o) => {
      sent.push(r);
      return send(r, o);
    },
  };
}

function reporter(sink: EvidenceSink, warn = vi.fn(), root = '/repo') {
  return new EvidenceReporter({
    projectRoot: root,
    source: 'github.com/acme/api',
    sink,
    refOf: ivworkRefOf,
    timeoutMs: 50,
    warn,
    now: () => new Date('2026-12-24T12:00:00.000Z'),
  });
}

const before = roadmap([row('A', 'planned', 'ivwork:F-1')]);
const after = roadmap([row('A', 'in-progress', 'ivwork:F-1')]);

describe('non-adopter invariance', () => {
  it('installEvidenceReporter(undefined) installs nothing and noteRoadmapWrite touches no file and no network', () => {
    installEvidenceReporter(undefined);
    installEvidenceReporter(null);
    expect(getEvidenceReporter()).toBeNull();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    fetchSpy.mockClear();
    const fsSpies = [
      fs.readFileSync,
      fs.writeFileSync,
      fs.existsSync,
      fs.openSync,
      fs.mkdirSync,
      fs.statSync,
      fs.renameSync,
    ].map((f) => vi.mocked(f));
    for (const spy of fsSpies) spy.mockClear();
    noteRoadmapWrite(before, after);
    noteRoadmapWrite(before, after, '/repo');
    expect(fetchSpy).not.toHaveBeenCalled();
    for (const spy of fsSpies) expect(spy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('flushEvidence resolves at once with nothing installed', async () => {
    await expect(flushEvidence(10)).resolves.toBeUndefined();
  });
});

describe('EvidenceReporter', () => {
  it('sends one partial report in the background for a write that changes a linked row', async () => {
    const sink = fakeSink(async () => OK);
    installEvidenceReporter(reporter(sink));
    const returned = noteRoadmapWrite(before, after);
    expect(returned).toBeUndefined(); // synchronous, never awaited by the write
    await flushEvidence(1000);
    expect(sink.sent).toEqual([
      {
        source: 'github.com/acme/api',
        snapshot: false,
        observations: [
          {
            feature: 'F-1',
            key: 'a',
            name: 'A',
            status: 'in-progress',
            observedAt: '2026-12-24T12:00:00.000Z',
          },
        ],
      },
    ]);
  });

  it('sends nothing for a write that changes no linked row', async () => {
    const sink = fakeSink(async () => OK);
    installEvidenceReporter(reporter(sink));
    noteRoadmapWrite(roadmap([row('B', 'planned')]), roadmap([row('B', 'done')]));
    await flushEvidence(100);
    expect(sink.sent).toEqual([]);
  });

  it('never throws into the write, records a failure and prints it once', async () => {
    const warn = vi.fn();
    const sink = fakeSink(async () => {
      throw new Error("IV Work couldn't be reached (fetch failed).");
    });
    const r = reporter(sink, warn);
    installEvidenceReporter(r);
    expect(() => noteRoadmapWrite(before, after)).not.toThrow();
    expect(() => noteRoadmapWrite(before, after)).not.toThrow();
    await flushEvidence(1000);
    expect(r.failures).toHaveLength(2);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toMatch(/couldn't be reached/);
  });

  it('times a send out without holding anything up', async () => {
    const sink = fakeSink(
      (_r, o) =>
        new Promise((_resolve, reject) => {
          o?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        })
    );
    const r = reporter(sink);
    installEvidenceReporter(r);
    const t0 = Date.now();
    noteRoadmapWrite(before, after);
    expect(Date.now() - t0).toBeLessThan(50);
    await flushEvidence(2000);
    expect(r.failures).toHaveLength(1);
  });

  it('flushEvidence gives up at its timeout', async () => {
    const sink = fakeSink(() => new Promise(() => {}));
    installEvidenceReporter(
      new EvidenceReporter({
        projectRoot: '/repo',
        source: 'github.com/acme/api',
        sink,
        refOf: ivworkRefOf,
        timeoutMs: 60_000,
        warn: vi.fn(),
      })
    );
    noteRoadmapWrite(before, after);
    const t0 = Date.now();
    await flushEvidence(30);
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it('a workspace mismatch disables the reporter with one message naming both', async () => {
    const warn = vi.fn();
    const sink = fakeSink(async () => {
      throw new IvWorkAuthError(
        'workspace_mismatch',
        'credential is for "globex", config names "acme"'
      );
    });
    const r = reporter(sink, warn);
    installEvidenceReporter(r);
    noteRoadmapWrite(before, after);
    await flushEvidence(1000);
    noteRoadmapWrite(before, after);
    await flushEvidence(1000);
    expect(sink.sent).toHaveLength(1);
    expect(r.disabled).toMatch(/globex.*acme/);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('prints a row-level invalid or not_found answer once', async () => {
    const warn = vi.fn();
    const sink = fakeSink(async () => ({
      reportId: 'r',
      results: [{ index: 0, result: 'not_found', message: 'No such feature.' }],
      removedBySnapshot: 0,
    }));
    installEvidenceReporter(reporter(sink, warn));
    noteRoadmapWrite(before, after);
    noteRoadmapWrite(before, after);
    await flushEvidence(1000);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toMatch(/"A".*F-1.*No such feature/);
  });

  it('tells about a linked row it cannot send', async () => {
    const warn = vi.fn();
    const sink = fakeSink(async () => OK);
    installEvidenceReporter(reporter(sink, warn));
    noteRoadmapWrite(roadmap([]), roadmap([row('A', 'planned', 'ivwork:IV-123')]));
    await flushEvidence(100);
    expect(sink.sent).toEqual([]);
    expect(warn.mock.calls[0]?.[0]).toMatch(/"A".*ivwork:F-<n>/);
  });

  it('splits a write over 500 linked rows into reports of at most 500', async () => {
    const sink = fakeSink(async (r) => ({
      reportId: 'r',
      results: r.observations.map((_, index) => ({ index, result: 'applied' as const })),
      removedBySnapshot: 0,
    }));
    installEvidenceReporter(reporter(sink));
    const many = Array.from({ length: 1001 }, (_, i) => row(`Row ${i}`, 'planned', 'ivwork:F-1'));
    noteRoadmapWrite(roadmap([]), roadmap(many));
    await flushEvidence(1000);
    expect(sink.sent.map((r) => r.observations.length)).toEqual([500, 500, 1]);
  });

  it('routes a write to its own project, and to the only reporter when no root is given', async () => {
    const a = fakeSink(async () => OK);
    const b = fakeSink(async () => OK);
    installEvidenceReporter(reporter(a, vi.fn(), '/repo-a'));
    installEvidenceReporter(reporter(b, vi.fn(), '/repo-b'));
    noteRoadmapWrite(before, after, '/repo-b');
    noteRoadmapWrite(before, after); // ambiguous: two installed, nothing sent
    noteRoadmapWrite(before, after, '/repo-c');
    await flushEvidence(1000);
    expect(a.sent).toHaveLength(0);
    expect(b.sent).toHaveLength(1);
  });
});
