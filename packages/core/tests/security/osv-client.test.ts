import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { createOsvClient } from '../../src/security/osv-client';

function makeFetchOk(vulns: Array<{ id: string; summary?: string }>): typeof fetch {
  return (async (_url: string, _init?: unknown) => {
    return {
      ok: true,
      status: 200,
      json: async () => ({ vulns }),
    } as unknown as Response;
  }) as unknown as typeof fetch;
}

describe('OsvClient', () => {
  let cacheDir: string;

  beforeEach(async () => {
    cacheDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'osv-client-'));
  });

  afterEach(async () => {
    await fs.promises.rm(cacheDir, { recursive: true, force: true });
  });

  it('returns empty arrays when OSV reports no vulnerabilities', async () => {
    const client = createOsvClient({ cacheDir, fetchFn: makeFetchOk([]) });
    const result = await client.check({ ecosystem: 'npm', name: 'lodash', version: '4.17.21' });
    expect(result.malicious).toEqual([]);
    expect(result.other).toEqual([]);
    expect(result.source).toBe('network');
  });

  it('classifies MAL-* advisories as malicious', async () => {
    const fetchFn = makeFetchOk([
      { id: 'MAL-2026-0042', summary: 'malicious package' },
      { id: 'GHSA-xxxx', summary: 'regular vuln' },
    ]);
    const client = createOsvClient({ cacheDir, fetchFn });
    const result = await client.check({ ecosystem: 'npm', name: 'bad-pkg' });
    expect(result.malicious.length).toBe(1);
    expect(result.malicious[0]?.id).toBe('MAL-2026-0042');
    expect(result.other.length).toBe(1);
    expect(result.other[0]?.id).toBe('GHSA-xxxx');
  });

  it('finds a MAL-* advisory past the first page, even when that page is empty', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const pages = [
      { next_page_token: 'p2' },
      { vulns: [{ id: 'GHSA-xxxx' }], next_page_token: 'p3' },
      { vulns: [{ id: 'MAL-2026-0042' }] },
    ];
    const fetchFn = (async (_url: string, init: { body: string }) => {
      bodies.push(JSON.parse(init.body) as Record<string, unknown>);
      return { ok: true, status: 200, json: async () => pages[bodies.length - 1] };
    }) as unknown as typeof fetch;
    const client = createOsvClient({ cacheDir, fetchFn });
    const result = await client.check({ ecosystem: 'npm', name: 'bad-pkg', version: '1.0.0' });
    expect(result.malicious.map((a) => a.id)).toEqual(['MAL-2026-0042']);
    expect(result.other).toHaveLength(1);
    expect(bodies.map((b) => b.page_token)).toEqual([undefined, 'p2', 'p3']);
    expect(bodies[2]).toMatchObject({ version: '1.0.0', package: { name: 'bad-pkg' } });
  });

  /** Answers with `pages` in turn, then fails with HTTP 503. */
  const failingAfter = (...pages: object[]): typeof fetch =>
    (async () => {
      const page = pages.shift();
      return page
        ? { ok: true, status: 200, json: async () => page }
        : { ok: false, status: 503, json: async () => ({}) };
    }) as unknown as typeof fetch;
  const malPage = { vulns: [{ id: 'MAL-2026-0042' }], next_page_token: 'p2' };

  it.each([false, true])(
    'keeps a MAL-* advisory already read when a later page fails (strict=%s)',
    async (strict) => {
      const logger = { warn: vi.fn() };
      const pkg = { ecosystem: 'npm', name: 'bad-pkg' } as const;
      const client = createOsvClient({ cacheDir, fetchFn: failingAfter(malPage), logger, strict });
      const result = await client.check(pkg);
      expect(result.malicious.map((a) => a.id)).toEqual(['MAL-2026-0042']);
      expect(result.source).toBe('network');
      expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('503'), expect.anything());
      // A partial answer is not cached: the next check asks again.
      const again = createOsvClient({ cacheDir, fetchFn: failingAfter({}) });
      expect((await again.check(pkg)).source).toBe('network');
    }
  );

  it('does not call a package clean when a later page fails before any MAL-* advisory', async () => {
    const fetchFn = failingAfter({ vulns: [{ id: 'GHSA-xxxx' }], next_page_token: 'p2' });
    const client = createOsvClient({ cacheDir, fetchFn, strict: true });
    await expect(client.check({ ecosystem: 'npm', name: 'pkg' })).rejects.toThrow('503');
  });

  it('gives up on an answer whose pages never end', async () => {
    let n = 0;
    const fetchFn = (async () => ({
      ok: true,
      status: 200,
      json: async () => ({ next_page_token: `p${++n % 2}` }),
    })) as unknown as typeof fetch;
    const client = createOsvClient({ cacheDir, fetchFn, strict: true });
    await expect(client.check({ ecosystem: 'npm', name: 'pkg' })).rejects.toThrow('100 pages');
    expect(n).toBe(100);
  });

  it('returns cached results on warm fetch within TTL', async () => {
    const fetchFn = vi.fn(makeFetchOk([{ id: 'MAL-2026-0001', summary: 's' }]));
    const client = createOsvClient({ cacheDir, fetchFn: fetchFn as unknown as typeof fetch });
    const first = await client.check({ ecosystem: 'npm', name: 'pkg', version: '1.0.0' });
    expect(first.source).toBe('network');
    const second = await client.check({ ecosystem: 'npm', name: 'pkg', version: '1.0.0' });
    expect(second.source).toBe('cache');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('fails open on network errors when strict=false', async () => {
    const fetchFn = (async () => {
      throw new Error('network down');
    }) as unknown as typeof fetch;
    const logger = { warn: vi.fn() };
    const client = createOsvClient({ cacheDir, fetchFn, logger });
    const result = await client.check({ ecosystem: 'npm', name: 'pkg' });
    expect(result.source).toBe('fail-open');
    expect(result.malicious).toEqual([]);
    expect(logger.warn).toHaveBeenCalled();
  });

  it('fails closed on network errors when strict=true', async () => {
    const fetchFn = (async () => {
      throw new Error('network down');
    }) as unknown as typeof fetch;
    const client = createOsvClient({ cacheDir, fetchFn, strict: true });
    await expect(client.check({ ecosystem: 'npm', name: 'pkg' })).rejects.toThrow(
      'OSV query failed'
    );
  });

  it('treats HTTP non-2xx as a network error (fail-open)', async () => {
    const fetchFn = (async () =>
      ({
        ok: false,
        status: 500,
        json: async () => ({}),
      }) as unknown as Response) as unknown as typeof fetch;
    const client = createOsvClient({ cacheDir, fetchFn, logger: { warn: () => {} } });
    const result = await client.check({ ecosystem: 'npm', name: 'pkg' });
    expect(result.source).toBe('fail-open');
  });

  it('clearCache removes cached entries', async () => {
    const fetchFn = vi.fn(makeFetchOk([]));
    const client = createOsvClient({ cacheDir, fetchFn: fetchFn as unknown as typeof fetch });
    await client.check({ ecosystem: 'npm', name: 'pkg', version: '1' });
    expect(await fs.promises.readdir(cacheDir)).not.toHaveLength(0);
    await client.clearCache();
    expect(fs.existsSync(cacheDir)).toBe(false);
  });

  it('uses sanitized cache filenames for scoped packages', async () => {
    const client = createOsvClient({ cacheDir, fetchFn: makeFetchOk([]) });
    await client.check({ ecosystem: 'npm', name: '@scope/pkg', version: '1' });
    const files = await fs.promises.readdir(cacheDir);
    expect(files.some((f) => f.includes('@scope__pkg'))).toBe(true);
  });
});
