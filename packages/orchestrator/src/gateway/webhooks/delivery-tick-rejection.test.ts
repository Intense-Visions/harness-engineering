import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { WebhookDelivery } from './delivery';
import { WebhookQueue } from './queue';
import { WebhookStore } from './store';

// Issue #1868 sweep: `WebhookDelivery.start()` fired `void this.tick()` from a
// setInterval. A throwing queue (e.g. a SQLite error) surfaced as a
// process-level unhandled rejection every interval, attributable to nothing.
describe('WebhookDelivery tick loop — a rejecting tick (#1868)', () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  let dir: string;
  let queue: WebhookQueue;
  let delivery: WebhookDelivery;

  beforeEach(() => {
    unhandled.length = 0;
    process.on('unhandledRejection', onUnhandled);
    dir = mkdtempSync(join(tmpdir(), 'harness-dlv-reject-'));
    queue = new WebhookQueue(':memory:');
    delivery = new WebhookDelivery({
      queue,
      store: new WebhookStore(join(dir, 'webhooks.json')),
      tickIntervalMs: 10,
      drainTimeoutMs: 0,
    });
  });

  afterEach(async () => {
    await delivery.stop();
    queue.close();
    vi.restoreAllMocks();
    process.removeListener('unhandledRejection', onUnhandled);
    rmSync(dir, { recursive: true, force: true });
  });

  it('logs the failure instead of leaking an unhandled rejection', async () => {
    vi.spyOn(queue, 'claim').mockImplementation(() => {
      throw new Error('queue exploded');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    delivery.start();

    await vi.waitFor(
      () => {
        expect(errorSpy).toHaveBeenCalledWith(
          '[webhooks] delivery tick failed (1 in a row):',
          expect.objectContaining({ message: 'queue exploded' })
        );
      },
      { timeout: 10_000, interval: 5 }
    );
    await delivery.stop();
    // Let any unobserved rejection reach the process hook.
    await new Promise<void>((resolve) => setImmediate(() => setImmediate(resolve)));
    expect(unhandled).toEqual([]);
  });

  // Quality round 1 sweep: stop() raises `draining` and start() never lowered
  // it, so a stopped-then-restarted worker armed a timer whose every tick
  // returned before claiming anything: it never delivered again.
  it('a worker restarted after stop() claims rows again', async () => {
    delivery.start();
    await delivery.stop();
    const claimSpy = vi.spyOn(queue, 'claim');

    delivery.start();

    await vi.waitFor(() => expect(claimSpy).toHaveBeenCalled(), { timeout: 5_000, interval: 5 });
  });

  // A delivery tick failing every 500 ms logged twice a second, forever. The
  // log is now rate-limited (1st, 2nd, 4th, 8th, ... of a streak), the streak
  // is exposed as consecutiveTickFailures, and the recovery is logged once.
  it('rate-limits a failing tick, exposes the streak, and logs the recovery', async () => {
    const claim = vi.spyOn(queue, 'claim').mockImplementation(() => {
      throw new Error('queue exploded');
    });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    delivery.start();
    await vi.waitFor(() => expect(delivery.consecutiveTickFailures).toBeGreaterThanOrEqual(9), {
      timeout: 10_000,
      interval: 5,
    });
    claim.mockRestore();
    await vi.waitFor(() => expect(delivery.consecutiveTickFailures).toBe(0), {
      timeout: 10_000,
      interval: 5,
    });

    const logged = errorSpy.mock.calls
      .map((c) => /\((\d+) in a row\)/.exec(String(c[0]))?.[1])
      .filter((n): n is string => n !== undefined)
      .map(Number);
    expect(logged.slice(0, 4)).toEqual([1, 2, 4, 8]);
    for (const n of logged) expect(n & (n - 1)).toBe(0);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringMatching(/delivery tick recovered after \d+ consecutive failure\(s\)/)
    );
  });
});
