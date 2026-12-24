import { describe, it, expect } from 'vitest';
import { HarnessConfigSchema } from '../../src/config/schema';

describe('HarnessConfigSchema — roadmap.evidence', () => {
  const base = { version: 1 as const };
  const parse = (evidence: unknown) =>
    HarnessConfigSchema.safeParse({ ...base, roadmap: { evidence } }).success;

  it('accepts the minimal ivwork block and the optional source and url', () => {
    expect(parse({ kind: 'ivwork', workspace: 'acme' })).toBe(true);
    expect(
      parse({
        kind: 'ivwork',
        workspace: 'acme',
        source: 'github.com/acme/api',
        url: 'https://work.example.test',
      })
    ).toBe(true);
  });

  it('refuses a credential, an unknown key, another kind and a plain-http url', () => {
    expect(parse({ kind: 'ivwork', workspace: 'acme', token: 'x' })).toBe(false);
    expect(parse({ kind: 'ivwork', workspace: 'acme', extra: 1 })).toBe(false);
    expect(parse({ kind: 'jira', workspace: 'acme' })).toBe(false);
    expect(parse({ kind: 'ivwork', workspace: 'acme', url: 'http://work.example.test' })).toBe(
      false
    );
    expect(parse({ kind: 'ivwork', workspace: 'Not A Key' })).toBe(false);
  });
});
