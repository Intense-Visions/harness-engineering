/**
 * Tier B (gated live): one snapshot of one linked row to a real IV Work API,
 * then the link check for that feature.
 *
 * Runs only with HARNESS_E2E_LIVE=1 and all of IVWORK_E2E_URL, IVWORK_E2E_KEY
 * (an integration key scoped to the feature), IVWORK_E2E_WORKSPACE and
 * IVWORK_E2E_FEATURE (`F-<n>`) set in the environment. None of them is ever
 * committed. Everything else in the suite runs against a mocked fetch.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createIvWorkContext } from '@harness-engineering/core';
import { runRoadmapReport } from '../../src/commands/roadmap/report';
import { isTierBEnabled } from './support/tiers';

const env = {
  url: process.env.IVWORK_E2E_URL,
  key: process.env.IVWORK_E2E_KEY,
  workspace: process.env.IVWORK_E2E_WORKSPACE,
  feature: process.env.IVWORK_E2E_FEATURE,
};
const skip = !isTierBEnabled() || Object.values(env).some((v) => !v);

describe.skipIf(skip)('ivwork evidence (live)', () => {
  let dir: string;
  // IVWORK_URL confirms the configured host (a non-default URL needs it for the key).
  const deps = () => ({
    env: { IVWORK_KEY: env.key, IVWORK_URL: env.url },
    readEnvFile: () => undefined,
  });

  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ivwork-live-'));
    fs.mkdirSync(path.join(dir, 'docs'));
    fs.writeFileSync(
      path.join(dir, 'harness.config.json'),
      JSON.stringify({
        version: 1,
        roadmap: {
          evidence: {
            kind: 'ivwork',
            workspace: env.workspace,
            source: 'github.com/harness-e2e/ivwork-evidence',
            url: env.url,
          },
        },
      })
    );
    fs.writeFileSync(
      path.join(dir, 'docs', 'roadmap.md'),
      [
        '---',
        'project: harness-e2e',
        'version: 1',
        'last_synced: 2026-12-24T00:00:00Z',
        'last_manual_edit: 2026-12-24T00:00:00Z',
        '---',
        '',
        '# Roadmap',
        '',
        '## Now',
        '',
        '### Harness live evidence check',
        '',
        '- **Status:** in-progress',
        '- **Spec:** —',
        '- **Summary:** —',
        '- **Blockers:** —',
        '- **Plan:** —',
        `- **Initiative:** ivwork:${env.feature}`,
        '',
      ].join('\n')
    );
  });

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('sends a snapshot of the linked row and IV Work takes it', async () => {
    const r = await runRoadmapReport({ cwd: dir, deps: deps() });
    if (!r.ok) throw r.error;
    expect(r.value.report.snapshot).toBe(true);
    expect(r.value.report.observations).toHaveLength(1);
    expect(r.value.answer?.results).toHaveLength(1);
    expect(['applied', 'unchanged']).toContain(r.value.answer?.results[0]?.result);
    expect(r.value.exitCode).toBe(0);
  });

  it('the link check finds the feature by its ref', async () => {
    const ctx = createIvWorkContext(dir, deps());
    if (!ctx.ok || !ctx.value) throw new Error('roadmap.evidence did not load');
    const feature = await ctx.value.sink.linkCheck(env.feature!);
    expect(feature?.ref).toBe(env.feature);
    expect(feature?.canReport).toBe(true);
  });
});
