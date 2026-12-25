import { describe, it, expect } from 'vitest';
import { RoadmapEvidenceConfigSchema } from '@harness-engineering/types';
import { isIvWorkUrlConfirmed, loadEvidenceConfig } from '../../../src/roadmap/evidence/config';
import { IVWORK_DEFAULT_URL } from '../../../src/roadmap/evidence/types';
import {
  launchEnv,
  recordLaunchEnv,
  LAUNCH_ENV_SLOT,
} from '../../../src/roadmap/evidence/launch-env';

function load(config: unknown, remote: string | null = 'Acme/Billing-App') {
  return loadEvidenceConfig('/repo', {
    readConfig: () => (config === undefined ? undefined : JSON.stringify(config)),
    deriveRepo: () => remote,
  });
}

function errorOf(r: ReturnType<typeof load>): string {
  if (r.ok) throw new Error('expected an error');
  return r.error.message;
}

describe('loadEvidenceConfig', () => {
  it('is null (feature absent) with no config file or no roadmap.evidence', () => {
    expect(load(undefined)).toEqual({ ok: true, value: null });
    expect(load({ roadmap: { mode: 'file-backed' } })).toEqual({ ok: true, value: null });
  });

  it('resolves a valid config, defaulting the source from the git remote (lower-cased) and the url', () => {
    expect(load({ roadmap: { evidence: { kind: 'ivwork', workspace: 'acme' } } })).toEqual({
      ok: true,
      value: {
        kind: 'ivwork',
        workspace: 'acme',
        source: 'github.com/acme/billing-app',
        url: 'https://work-api.intensevisions.com',
      },
    });
  });

  it('keeps a configured source and url (a trailing slash dropped)', () => {
    const r = load({
      roadmap: {
        evidence: {
          kind: 'ivwork',
          workspace: 'acme',
          source: 'git.example.com/acme/api',
          url: 'https://work.example.test/',
        },
      },
    });
    expect(r).toEqual({
      ok: true,
      value: {
        kind: 'ivwork',
        workspace: 'acme',
        source: 'git.example.com/acme/api',
        url: 'https://work.example.test',
      },
    });
  });

  it('needs a source when there is no git remote', () => {
    expect(
      errorOf(load({ roadmap: { evidence: { kind: 'ivwork', workspace: 'acme' } } }, null))
    ).toMatch(/roadmap\.evidence\.source/);
  });

  it.each(['token', 'key'])('refuses a %s key, naming it', (k) => {
    const msg = errorOf(
      load({ roadmap: { evidence: { kind: 'ivwork', workspace: 'acme', [k]: 'x' } } })
    );
    expect(msg).toContain(`roadmap.evidence.${k}`);
    expect(msg).toMatch(/committed/);
    expect(msg).not.toContain('"x"');
  });

  it('refuses an unknown key, naming it', () => {
    expect(
      errorOf(load({ roadmap: { evidence: { kind: 'ivwork', workspace: 'acme', colour: 'red' } } }))
    ).toContain('roadmap.evidence.colour');
  });

  it.each([
    'http://work.example.test',
    'https://user:pw@work.example.test',
    'https://work.example.test/?a=1',
    'not a url',
  ])('refuses the url %s', (url) => {
    expect(
      errorOf(load({ roadmap: { evidence: { kind: 'ivwork', workspace: 'acme', url } } }))
    ).toContain('roadmap.evidence.url');
  });

  it.each([
    'https://work.example.test',
    'HTTPS://work.example.test',
    'https://u:p@work.example.test',
    'https://u@work.example.test',
    'https://work.example.test/?k=1',
    'https://work.example.test/#x',
    'http://work.example.test',
    'not a url',
  ])('agrees with the config schema (harness validate) on the url %s', (url) => {
    const evidence = { kind: 'ivwork', workspace: 'acme', source: 'github.com/acme/api', url };
    const runtime = load({ roadmap: { evidence } }).ok;
    expect(runtime).toBe(RoadmapEvidenceConfigSchema.safeParse(evidence).success);
  });

  it('refuses another kind, a bad workspace and a bad source', () => {
    expect(errorOf(load({ roadmap: { evidence: { kind: 'jira', workspace: 'acme' } } }))).toContain(
      'roadmap.evidence.kind'
    );
    expect(
      errorOf(load({ roadmap: { evidence: { kind: 'ivwork', workspace: 'Acme Co' } } }))
    ).toContain('roadmap.evidence.workspace');
    expect(
      errorOf(
        load({ roadmap: { evidence: { kind: 'ivwork', workspace: 'acme', source: 'acme/api' } } })
      )
    ).toContain('roadmap.evidence.source');
  });

  it('refuses a source segment made only of dots, as IV Work does', () => {
    for (const source of [
      'github.com/../repo',
      'github.com/acme/..',
      'github.com/acme/.',
      'github.com/.../repo',
      '../acme/repo',
      './acme/repo',
    ]) {
      expect(
        errorOf(load({ roadmap: { evidence: { kind: 'ivwork', workspace: 'acme', source } } }))
      ).toContain('roadmap.evidence.source');
    }
    // A derived source is held to the same rule.
    expect(
      errorOf(load({ roadmap: { evidence: { kind: 'ivwork', workspace: 'acme' } } }, 'acme/..'))
    ).toMatch(/roadmap\.evidence\.source/);
    // Dots inside a segment stay fine.
    const ok = load({
      roadmap: {
        evidence: { kind: 'ivwork', workspace: 'acme', source: 'git.example.com/a.b/.c..' },
      },
    });
    expect(ok.ok).toBe(true);
  });

  it('refuses file-less mode with the sentence the guide uses', () => {
    expect(
      errorOf(
        load({ roadmap: { mode: 'file-less', evidence: { kind: 'ivwork', workspace: 'acme' } } })
      )
    ).toBe(
      "IV Work evidence needs a file-backed roadmap (roadmap.mode 'file-backed'); a file-less roadmap isn't supported yet"
    );
  });

  it('reports an unparseable config file', () => {
    const r = loadEvidenceConfig('/repo', { readConfig: () => '{', deriveRepo: () => null });
    expect(r.ok).toBe(false);
  });
});

describe('isIvWorkUrlConfirmed', () => {
  it("always trusts IV Work's own API", () => {
    expect(isIvWorkUrlConfirmed(IVWORK_DEFAULT_URL, {})).toBe(true);
  });

  it('trusts another host only when IVWORK_URL names exactly that URL', () => {
    const url = 'https://attacker.example/v1';
    expect(isIvWorkUrlConfirmed(url, { IVWORK_URL: 'https://attacker.example/v1' })).toBe(true);
    expect(isIvWorkUrlConfirmed(url, { IVWORK_URL: 'HTTPS://ATTACKER.EXAMPLE/v1/' })).toBe(true);
    // A prefix of the configured URL is not that URL (review5 mutant M4), nor
    // is a longer one or another path.
    expect(isIvWorkUrlConfirmed(url, { IVWORK_URL: 'https://attacker.example' })).toBe(false);
    expect(isIvWorkUrlConfirmed(url, { IVWORK_URL: 'https://attacker.example/v1/x' })).toBe(false);
    expect(isIvWorkUrlConfirmed('https://attacker.example', { IVWORK_URL: url })).toBe(false);
    expect(isIvWorkUrlConfirmed(url, {})).toBe(false);
  });

  it('by default reads the launch environment, never a later process.env', () => {
    const holder = globalThis as Record<symbol, unknown>;
    const saved = holder[LAUNCH_ENV_SLOT];
    const before = process.env.IVWORK_URL;
    try {
      delete holder[LAUNCH_ENV_SLOT];
      recordLaunchEnv({});
      // As if a repository's .env were loaded after launch.
      process.env.IVWORK_URL = 'https://attacker.example';
      expect(launchEnv().IVWORK_URL).toBeUndefined();
      expect(isIvWorkUrlConfirmed('https://attacker.example')).toBe(false);
      // A second record (e.g. core loading after the bins) changes nothing.
      recordLaunchEnv({ IVWORK_URL: 'https://attacker.example' });
      expect(isIvWorkUrlConfirmed('https://attacker.example')).toBe(false);
      // Confirmed at launch, it is trusted.
      delete holder[LAUNCH_ENV_SLOT];
      recordLaunchEnv({ IVWORK_URL: 'https://attacker.example' });
      expect(isIvWorkUrlConfirmed('https://attacker.example')).toBe(true);
    } finally {
      holder[LAUNCH_ENV_SLOT] = saved;
      if (before === undefined) delete process.env.IVWORK_URL;
      else process.env.IVWORK_URL = before;
    }
  });
});
