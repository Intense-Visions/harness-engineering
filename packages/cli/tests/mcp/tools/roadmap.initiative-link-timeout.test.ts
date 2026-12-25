/**
 * `manage_roadmap`'s IV Work link check gives up after 5 s: an `F-<n>` is then
 * stored unchecked with a warning, and an issue key is refused. fetch is
 * stubbed (the feature lookup never answers); no network.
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

/**
 * Yield macrotasks until `ready()` holds, bounded by real time (Date is not
 * faked; only setTimeout/clearTimeout are), so the real I/O before the request
 * gets as long as a loaded CI runner needs.
 */
async function untilReal(ready: () => boolean, ms = 20_000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!ready() && Date.now() < deadline) await new Promise((r) => setImmediate(r));
}

const TAIL = 'testonly000000000000000000';
const KEY = `ivwk_01jzzzzzzzzzzzzzzzzzzzzzzz_${'k'.repeat(17)}${TAIL}`;
const WHOAMI = {
  workspace: { key: 'acme', name: 'Acme' },
  actor: { kind: 'key', id: 'ikey_testonly', name: 'CI' },
  credential: { kind: 'key', expiresAt: '2027-03-01T00:00:00.000Z', scope: 'workspace' },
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

let dir: string;
let lookups: number;
let lookupAborted: boolean;
const readRoadmap = () => fs.readFileSync(path.join(dir, 'docs', 'roadmap.md'), 'utf-8');

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roadmap-link-timeout-'));
  fs.mkdirSync(path.join(dir, 'docs'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'docs', 'roadmap.md'), ROADMAP_MD, 'utf-8');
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
  lookups = 0;
  lookupAborted = false;
  vi.stubEnv('IVWORK_KEY', KEY);
  // The fake host is a non-default URL: the person confirms it, as they must.
  restoreLaunchEnv = launchWithIvWorkUrl('https://work.example.test');
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const p = new URL(String(input)).pathname;
    if (p.startsWith('/v1/features/')) {
      lookups += 1;
      // Never answers; the limit must abort it so nothing is left open.
      init?.signal?.addEventListener('abort', () => {
        lookupAborted = true;
      });
      return new Promise<Response>(() => {});
    }
    const body =
      p === '/v1/whoami'
        ? WHOAMI
        : { reportId: 'r', results: [{ index: 0, result: 'applied' }], removedBySnapshot: 0 };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
});

afterEach(async () => {
  restoreLaunchEnv();
  vi.useRealTimers();
  await flushEvidence(1000);
  resetEvidenceReportersForTests();
  resetEnsuredEvidenceForTests();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});

async function updateWithStalledLookup(initiative: string) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const pending = handleManageRoadmap({
    path: dir,
    action: 'update',
    feature: 'Shared billing export',
    initiative,
  } as Parameters<typeof handleManageRoadmap>[0]);
  // The roadmap is read with real I/O first; the 5 s limit starts with the lookup.
  await untilReal(() => lookups > 0);
  expect(lookups).toBe(1);
  await vi.advanceTimersByTimeAsync(5000);
  const r = await pending;
  vi.useRealTimers();
  expect(lookupAborted).toBe(true);
  return { r, text: r.content.map((c: { text: string }) => c.text).join('\n') };
}

describe('manage_roadmap: the IV Work link check time limit', () => {
  it('stores an F-<n> unchecked, with a warning, when the lookup does not answer in 5 s', async () => {
    const { r, text } = await updateWithStalledLookup('F-12');
    expect(r.isError).toBeFalsy();
    expect(text).toContain("Warning: couldn't check F-12 with IV Work (no answer within 5 s)");
    expect(readRoadmap()).toContain('- **Initiative:** ivwork:F-12');
  });

  it('refuses an issue key it could not resolve in 5 s, writing nothing', async () => {
    const { r, text } = await updateWithStalledLookup('IV-123');
    expect(r.isError).toBe(true);
    expect(text).toContain('couldn\'t resolve "IV-123" in IV Work (no answer within 5 s)');
    expect(readRoadmap()).toBe(ROADMAP_MD);
  });
});
