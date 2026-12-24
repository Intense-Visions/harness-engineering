import { describe, it, expect } from 'vitest';
import { RoadmapEvidenceConfigSchema } from '../src/roadmap-evidence';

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

  it('refuses an unknown key, a credential included', () => {
    expect(RoadmapEvidenceConfigSchema.safeParse({ ...base, token: 'x' }).success).toBe(false);
  });
});
