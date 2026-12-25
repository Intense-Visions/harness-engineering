/**
 * `manage_roadmap` resolves an `ivwork` Initiative through IV Work's link check
 * when `roadmap.evidence` is configured
 * (docs/changes/roadmap-evidence-reporter/proposal.md § manage_roadmap).
 *
 * `F-12`, `IV-123`, `ivwork:F-12` and `ivwork:IV-123` are checked and stored as
 * `ivwork:F-<n>`. A feature the credential can't see leaves the link unset and
 * the rest of the write goes through. With IV Work unreachable an `F-<n>` is
 * stored unchecked with a warning and an issue key is refused. Without the
 * config nothing is checked. fetch is stubbed; no network.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import {
  flushEvidence,
  resetEvidenceReportersForTests,
  resetEnsuredEvidenceForTests,
} from '@harness-engineering/core';
import { handleManageRoadmap } from '../../../src/mcp/tools/roadmap';
import { launchWithIvWorkUrl } from '../../helpers/launch-env';

let restoreLaunchEnv: () => void = () => {};

const TAIL = 'testonly000000000000000000';
const KEY = `ivwk_01jzzzzzzzzzzzzzzzzzzzzzzz_${'k'.repeat(17)}${TAIL}`;
const WHOAMI = {
  workspace: { key: 'acme', name: 'Acme' },
  actor: { kind: 'key', id: 'ikey_testonly', name: 'CI' },
  credential: { kind: 'key', expiresAt: '2027-03-01T00:00:00.000Z', scope: 'workspace' },
};
const FEATURE = {
  ref: 'F-12',
  key: 'IV-123',
  title: 'Shared billing export\u202e',
  team: 'IV',
  state: { name: 'In Progress', category: 'started' },
  url: 'https://work.example.test/f/12',
  canReport: true,
  version: 3,
};

const ROADMAP_MD = `---
project: demo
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

type Route = (path: string, init?: RequestInit) => { status: number; body: unknown } | 'down';
interface Seen {
  method: string;
  path: string;
  body: string;
}

let dir: string;
let seen: Seen[];
let route: Route;
const readRoadmap = () => fs.readFileSync(path.join(dir, 'docs', 'roadmap.md'), 'utf-8');

function json(status: number, body: unknown) {
  return { status, body };
}

const happy: Route = (p) => {
  if (p === '/v1/whoami') return json(200, WHOAMI);
  if (p === '/v1/features/IV-123' || p === '/v1/features/F-12') return json(200, FEATURE);
  if (p === '/v1/evidence')
    return json(200, {
      reportId: 'r',
      results: [{ index: 0, result: 'applied' }],
      removedBySnapshot: 0,
    });
  return json(404, { error: { code: 'not_found', message: 'No such feature.', ref: 'r' } });
};

function configure(): void {
  fs.writeFileSync(
    path.join(dir, 'harness.config.json'),
    JSON.stringify({
      version: 1,
      roadmap: {
        evidence: {
          kind: 'ivwork',
          workspace: 'acme',
          source: 'github.com/acme/api',
          url: 'https://work.example.test',
        },
      },
    })
  );
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-link-'));
  fs.mkdirSync(path.join(dir, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'docs', 'roadmap.md'), ROADMAP_MD, 'utf-8');
  seen = [];
  route = happy;
  vi.stubEnv('IVWORK_KEY', KEY);
  // The fake host is a non-default URL: the person confirms it, as they must.
  restoreLaunchEnv = launchWithIvWorkUrl('https://work.example.test');
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const u = new URL(String(input));
    seen.push({ method: init?.method ?? 'GET', path: u.pathname, body: String(init?.body ?? '') });
    const a = route(u.pathname, init);
    if (a === 'down') throw new TypeError('fetch failed');
    return new Response(JSON.stringify(a.body), {
      status: a.status,
      headers: { 'content-type': 'application/json' },
    });
  });
});

afterEach(async () => {
  restoreLaunchEnv();
  await flushEvidence(1000);
  resetEvidenceReportersForTests();
  resetEnsuredEvidenceForTests();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});

function text(r: { content: Array<{ text: string }> }): string {
  return r.content.map((c) => c.text).join('\n');
}

function update(fields: Record<string, unknown>) {
  return handleManageRoadmap({
    path: dir,
    action: 'update',
    feature: 'Shared billing export',
    ...fields,
  } as Parameters<typeof handleManageRoadmap>[0]);
}

describe('manage_roadmap: the IV Work link check', () => {
  it.each(['IV-123', 'ivwork:IV-123', 'F-12', 'ivwork:F-12'])(
    'checks %s and stores ivwork:F-12, naming the feature',
    async (value) => {
      configure();
      const r = await update({ initiative: value });
      expect(r.isError).toBeFalsy();
      expect(readRoadmap()).toContain('- **Initiative:** ivwork:F-12');
      expect(text(r)).toContain('Linked to IV Work F-12 (IV-123): "Shared billing export"');
      expect(text(r)).not.toContain('\u202e');
      expect(seen.some((s) => s.path.startsWith('/v1/features/'))).toBe(true);
    }
  );

  it.each(['../../etc', 'F-12/../../x', 'ZZ-0099', 'F-0'])(
    'refuses a server answer whose ref is %s, writing nothing',
    async (ref) => {
      configure();
      route = (p) => (p.startsWith('/v1/features/') ? json(200, { ...FEATURE, ref }) : happy(p));
      const before = readRoadmap();
      const r = await update({ initiative: 'IV-123', status: 'in-progress' });
      expect(r.isError).toBe(true);
      expect(text(r)).toMatch(/feature ref that isn't F-<n>.*nothing written/);
      expect(readRoadmap()).toBe(before);
    }
  );

  it('leaves the link unset, but saves the rest, when the feature is not visible', async () => {
    configure();
    const r = await update({ initiative: 'IV-999', status: 'in-progress' });
    expect(r.isError).toBeFalsy();
    const md = readRoadmap();
    expect(md).toContain('- **Status:** in-progress');
    expect(md).not.toContain('Initiative');
    expect(text(r)).toMatch(/IV Work has no feature "IV-999".*not linked/);
  });

  it('keeps an existing link when a new value is not visible', async () => {
    configure();
    await update({ initiative: 'F-12' });
    const r = await update({ initiative: 'F-77' });
    expect(r.isError).toBeFalsy();
    expect(readRoadmap()).toContain('- **Initiative:** ivwork:F-12');
    expect(text(r)).toMatch(/"F-77".*not linked/);
  });

  it('with IV Work unreachable, stores an F-<n> unchecked with a warning', async () => {
    configure();
    route = () => 'down';
    const r = await update({ initiative: 'F-12' });
    expect(r.isError).toBeFalsy();
    expect(readRoadmap()).toContain('- **Initiative:** ivwork:F-12');
    expect(text(r)).toMatch(/Warning: couldn't check F-12 with IV Work.*stored unchecked/);
  });

  it('with IV Work unreachable, refuses an issue key it cannot resolve, writing nothing', async () => {
    configure();
    route = () => 'down';
    const r = await update({ initiative: 'IV-123', status: 'in-progress' });
    expect(r.isError).toBe(true);
    expect(text(r)).toMatch(/couldn't resolve "IV-123".*nothing written/);
    expect(readRoadmap()).toBe(ROADMAP_MD);
  });

  it('refuses an ivwork value that is neither F-<n> nor an issue key', async () => {
    configure();
    const r = await update({ initiative: 'ivwork:billing' });
    expect(r.isError).toBe(true);
    expect(text(r)).toMatch(/ivwork:F-<n>/);
    expect(readRoadmap()).toBe(ROADMAP_MD);
  });

  it('warns when the credential may not report on the linked feature', async () => {
    configure();
    route = (p, init) =>
      p === '/v1/features/F-12' ? json(200, { ...FEATURE, canReport: false }) : happy(p, init);
    const r = await update({ initiative: 'F-12' });
    expect(readRoadmap()).toContain('- **Initiative:** ivwork:F-12');
    expect(text(r)).toMatch(/may not report on F-12/);
  });

  it('passes another kind through unchecked', async () => {
    configure();
    const r = await update({ initiative: 'jira:PROJ-1' });
    expect(r.isError).toBeFalsy();
    expect(readRoadmap()).toContain('- **Initiative:** jira:PROJ-1');
    expect(seen.filter((s) => s.path.startsWith('/v1/features/'))).toHaveLength(0);
  });

  it('runs no link check without roadmap.evidence', async () => {
    const r = await update({ initiative: 'ivwork:F-12' });
    expect(r.isError).toBeFalsy();
    expect(readRoadmap()).toContain('- **Initiative:** ivwork:F-12');
    expect(seen).toHaveLength(0);
  });

  it('a status change to a linked row sends one partial report, and returns normally with IV Work down', async () => {
    configure();
    await update({ initiative: 'F-12' });
    await flushEvidence(1000);
    seen = [];
    const ok = await update({ status: 'in-progress' });
    await flushEvidence(1000);
    expect(ok.isError).toBeFalsy();
    const posts = seen.filter((s) => s.path === '/v1/evidence');
    expect(posts).toHaveLength(1);
    expect(JSON.parse(posts[0]!.body)).toMatchObject({
      snapshot: false,
      observations: [{ feature: 'F-12', key: 'shared-billing-export', status: 'in-progress' }],
    });

    route = () => 'down';
    const down = await update({ status: 'done' });
    expect(down.isError).toBeFalsy();
    expect(readRoadmap()).toContain('- **Status:** done');
  });
});
