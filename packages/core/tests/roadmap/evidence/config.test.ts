import { describe, it, expect } from 'vitest';
import { RoadmapEvidenceConfigSchema } from '@harness-engineering/types';
import { loadEvidenceConfig } from '../../../src/roadmap/evidence/config';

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
