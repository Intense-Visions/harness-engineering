import { describe, it, expect } from 'vitest';
import { RoadmapEvidenceConfigSchema, normalizeEvidenceUrl } from '../src/roadmap-evidence';

const base = { kind: 'ivwork', workspace: 'acme' } as const;

describe('RoadmapEvidenceConfigSchema source', () => {
  it('accepts host/owner/repo in lower case, dots inside a segment included', () => {
    for (const source of ['github.com/acme/api', 'git.example.com/a.b/.c..']) {
      expect(RoadmapEvidenceConfigSchema.safeParse({ ...base, source }).success).toBe(true);
    }
  });

  it('refuses a segment made only of dots, as IV Work does', () => {
    for (const source of [
      'github.com/../repo',
      'github.com/acme/..',
      'github.com/acme/.',
      'github.com/.../repo',
      '../acme/repo',
    ]) {
      expect(RoadmapEvidenceConfigSchema.safeParse({ ...base, source }).success).toBe(false);
    }
  });
});

describe('RoadmapEvidenceConfigSchema url', () => {
  it('accepts an https URL', () => {
    const url = 'https://work-api.example.com';
    expect(RoadmapEvidenceConfigSchema.safeParse({ ...base, url }).success).toBe(true);
  });

  it('refuses a URL that is not https', () => {
    for (const url of ['http://work-api.example.com', 'ftp://example.com/x']) {
      const result = RoadmapEvidenceConfigSchema.safeParse({ ...base, url });
      expect(result.success).toBe(false);
    }
  });

  it('refuses a user, a query or a fragment, and takes the scheme in any case', () => {
    const accepts = (url: string) =>
      RoadmapEvidenceConfigSchema.safeParse({ ...base, url }).success;
    for (const url of [
      'https://u:p@work-api.example.com',
      'https://u@work-api.example.com',
      'https://work-api.example.com/?k=1',
      'https://work-api.example.com/#x',
    ]) {
      expect(accepts(url), url).toBe(false);
    }
    expect(accepts('HTTPS://work-api.example.com')).toBe(true);
  });

  it('normalises the URL the way the runtime loader stores it', () => {
    expect(normalizeEvidenceUrl('HTTPS://Work-API.example.com/v2//')).toBe(
      'https://work-api.example.com/v2'
    );
    expect(normalizeEvidenceUrl('not a url')).toBeNull();
    expect(normalizeEvidenceUrl(42)).toBeNull();
  });

  it('refuses an unknown key, a credential included', () => {
    expect(RoadmapEvidenceConfigSchema.safeParse({ ...base, token: 'x' }).success).toBe(false);
  });
});
