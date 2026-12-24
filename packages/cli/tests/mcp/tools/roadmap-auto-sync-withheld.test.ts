/**
 * The background tracker sync behind manage_roadmap (`triggerExternalSync`)
 * printed the engine's errors and dropped everything else it reported. An
 * inbound write the engine withheld (a GitHub unassign it would not apply, for
 * one) and a reopen it refused were recorded in the SyncResult with a reason,
 * then lost one layer up. `harness roadmap sync` prints them; so must this path.
 *
 * `fullSync` and the GitHub adapter are replaced so the test needs no network.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { SyncResult } from '@harness-engineering/types';

const fullSync = vi.fn<(...args: unknown[]) => Promise<SyncResult>>();

vi.mock('@harness-engineering/core', async (importOriginal) => {
  const real = await importOriginal<typeof import('@harness-engineering/core')>();
  return {
    ...real,
    fullSync: (...args: unknown[]) => fullSync(...args),
    GitHubIssuesSyncAdapter: class {},
  };
});

import { triggerExternalSync } from '../../../src/mcp/tools/roadmap-auto-sync';

const TRACKER_CONFIG = {
  kind: 'github' as const,
  repo: 'owner/repo',
  labels: ['harness-managed'],
  statusMap: {
    backlog: 'open',
    planned: 'open',
    'in-progress': 'open',
    done: 'closed',
    blocked: 'open',
  },
};

function resultWith(extra: Partial<SyncResult>): SyncResult {
  return {
    created: [],
    updated: [],
    assignmentChanges: [],
    errors: [],
    dryRun: false,
    planned: { creates: [], updates: [], localWrites: [] },
    skippedCreates: [],
    skippedStateChanges: [],
    suppressedInbound: [],
    examined: { roadmapRows: 1, ticketsFetched: 1 },
    ...extra,
  } as SyncResult;
}

describe('triggerExternalSync reports what the engine withheld', () => {
  let tmpDir: string;
  let warn: ReturnType<typeof vi.spyOn>;
  let origToken: string | undefined;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autosync-withheld-'));
    fs.writeFileSync(
      path.join(tmpDir, 'harness.config.json'),
      JSON.stringify({ version: 1, roadmap: { tracker: TRACKER_CONFIG } }),
      'utf-8'
    );
    origToken = process.env.GITHUB_TOKEN;
    process.env.GITHUB_TOKEN = 'test-token';
    warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fullSync.mockReset();
  });

  afterEach(() => {
    if (origToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = origToken;
    vi.restoreAllMocks();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const warned = (): string => warn.mock.calls.map((c) => String(c[0])).join('\n');

  it('logs a suppressed inbound write with its feature, field and reason', async () => {
    fullSync.mockResolvedValue(
      resultWith({
        suppressedInbound: [
          {
            feature: 'Auth',
            field: 'assignee',
            from: '@alice',
            to: null,
            reason: 'tracker reported no assignee',
          },
        ],
      })
    );
    await triggerExternalSync(tmpDir);
    expect(fullSync).toHaveBeenCalledTimes(1);
    expect(warned()).toMatch(/Auth assignee "@alice".*tracker reported no assignee/);
  });

  it('logs a reopen the engine refused', async () => {
    fullSync.mockResolvedValue(
      resultWith({
        skippedStateChanges: [{ externalId: 'github:owner/repo#7', from: 'closed', to: 'open' }],
      })
    );
    await triggerExternalSync(tmpDir);
    expect(warned()).toMatch(/github:owner\/repo#7 closed \(roadmap maps to open\)/);
  });

  it('logs a create the engine withheld', async () => {
    fullSync.mockResolvedValue(
      resultWith({ skippedCreates: [{ feature: 'Billing', milestone: 'MVP', reason: 'dry-run' }] })
    );
    await triggerExternalSync(tmpDir);
    expect(warned()).toMatch(/Did not create a ticket for Billing: dry-run/);
  });

  it('stays quiet when nothing was withheld (positive control for the spy)', async () => {
    fullSync.mockResolvedValue(resultWith({}));
    await triggerExternalSync(tmpDir);
    expect(fullSync).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
  });
});
