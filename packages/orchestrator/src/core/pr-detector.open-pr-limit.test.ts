import { describe, it, expect, vi } from 'vitest';
import { PRDetector, type ExecFileFn } from './pr-detector';

/** A detector whose `gh` answers with `n` open PRs, number i closing issue i (from 1). */
function detectorWith(n: number) {
  const bodies = Array.from({ length: n }, (_, i) => ({ body: `Closes #${i + 1}` }));
  const execFileFn = vi.fn((_cmd: string, _args: string[], _opts: unknown, cb: unknown) => {
    (cb as (e: null, r: { stdout: string; stderr: string }) => void)(null, {
      stdout: JSON.stringify(bodies),
      stderr: '',
    });
  });
  const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn() };
  const detector = new PRDetector({
    logger,
    execFileFn: execFileFn as unknown as ExecFileFn,
    projectRoot: '/repo',
  });
  return { detector, execFileFn, logger };
}

describe('fetchOpenPRClosures on a repo with many open PRs', () => {
  it('reads past 200, in one call with room for the bodies', async () => {
    const { detector, execFileFn, logger } = detectorWith(250);
    const closures = await detector.fetchOpenPRClosures('acme', 'widgets');
    expect(closures?.has(250)).toBe(true);
    expect(logger.warn).not.toHaveBeenCalled();

    expect(execFileFn).toHaveBeenCalledTimes(1);
    const [, args, opts] = execFileFn.mock.calls[0]!;
    expect(args[args.indexOf('--limit') + 1]).toBe('1000');
    // Node kills the child past maxBuffer (1 MB by default), which reads as "check failed".
    expect((opts as { maxBuffer: number }).maxBuffer).toBeGreaterThan(64 * 1024 * 1024);
  });

  it('warns when the limit fills, and still uses what it read', async () => {
    const { detector, logger } = detectorWith(1000);
    const closures = await detector.fetchOpenPRClosures('acme', 'widgets');
    expect(closures?.size).toBe(1000);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('limit of 1000'));
  });
});
