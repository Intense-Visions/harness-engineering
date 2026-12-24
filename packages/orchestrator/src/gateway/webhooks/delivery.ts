import { randomBytes } from 'node:crypto';
import type { WebhookSubscription, GatewayEvent } from '@harness-engineering/types';
import { sign } from './signer.js';
import { type WebhookQueue, type QueueRow, RETRY_DELAYS_MS, MAX_ATTEMPTS } from './queue.js';
import type { WebhookStore } from './store.js';
import { guardOutboundHost, type HostLookup } from '../../server/utils/url-guard.js';
import { FailureStreak } from '../../core/failure-streak.js';

interface DeliveryWorkerOptions {
  queue: WebhookQueue;
  store: WebhookStore;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  tickIntervalMs?: number;
  maxConcurrentPerSub?: number;
  drainTimeoutMs?: number;
  /**
   * Test-only escape hatch: when true, the delivery-time SSRF recheck is
   * skipped so tests can drive the worker against an http.createServer
   * bound to 127.0.0.1. Production callers MUST leave this false (default).
   */
  allowPrivateHosts?: boolean;
  /**
   * Hostname resolver used by the delivery-time SSRF recheck. Defaults to
   * `dns.promises.lookup`; injected in tests so the recheck is deterministic
   * and offline (mirrors the `fetchImpl` seam).
   */
  lookupImpl?: HostLookup;
}

export class WebhookDelivery {
  private readonly queue: WebhookQueue;
  private readonly store: WebhookStore;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly tickIntervalMs: number;
  private readonly maxConcurrentPerSub: number;
  private readonly drainTimeoutMs: number;
  private readonly allowPrivateHosts: boolean;
  private readonly lookupImpl: HostLookup | undefined;
  private readonly inFlight = new Map<string, number>();
  /**
   * AbortControllers for currently executing HTTP POSTs, keyed by delivery id.
   * On drain-timeout exhaustion stop() aborts each one so we never write to
   * the SQLite handle after orchestrator.stop() closes it.
   */
  private readonly inFlightAborts = new Map<string, AbortController>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private draining = false;
  private readonly tickFailures = new FailureStreak();

  /** Consecutive failed delivery ticks; 0 when healthy (a health signal). */
  get consecutiveTickFailures(): number {
    return this.tickFailures.consecutiveFailures;
  }

  constructor(opts: DeliveryWorkerOptions) {
    this.queue = opts.queue;
    this.store = opts.store;
    this.timeoutMs = opts.timeoutMs ?? 5_000;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.tickIntervalMs = opts.tickIntervalMs ?? 500;
    this.maxConcurrentPerSub = opts.maxConcurrentPerSub ?? 4;
    this.drainTimeoutMs = opts.drainTimeoutMs ?? 30_000;
    this.allowPrivateHosts = opts.allowPrivateHosts ?? false;
    this.lookupImpl = opts.lookupImpl;
  }

  enqueue(sub: WebhookSubscription, event: GatewayEvent): void {
    const payload = JSON.stringify(event);
    this.queue.insert({
      id: `dlv_${randomBytes(8).toString('hex')}`,
      subscriptionId: sub.id,
      eventType: event.type,
      payload,
    });
  }

  start(): void {
    if (this.tickTimer !== null) return;
    // Lower the drain latch stop() raised. Without this a stop() then start()
    // armed a timer whose every tick returned early on `draining`, so a
    // restarted worker never delivered anything again (quality round 1 sweep).
    this.draining = false;
    // A timer-fired tick must never reject unobserved (#1868): a throw from
    // the queue (e.g. a SQLite error) would otherwise surface as a
    // process-level unhandled rejection every interval with no owner. Log it
    // with attribution; the next interval retries.
    this.tickTimer = setInterval(() => {
      this.tick().then(
        () => {
          const ended = this.tickFailures.succeed();
          if (ended > 0) {
            console.warn(
              `[webhooks] delivery tick recovered after ${ended} consecutive failure(s)`
            );
          }
        },
        (err: unknown) => {
          // Rate-limited: a 500 ms tick failing persistently logged twice a
          // second. Log the 1st, 2nd, 4th, 8th, ... failure of a streak.
          if (this.tickFailures.fail()) {
            console.error(
              `[webhooks] delivery tick failed (${this.tickFailures.consecutiveFailures} in a row):`,
              err
            );
          }
        }
      );
    }, this.tickIntervalMs);
  }

  async stop(): Promise<void> {
    this.draining = true;
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    const deadline = Date.now() + this.drainTimeoutMs;
    while (Date.now() < deadline) {
      const total = [...this.inFlight.values()].reduce((a, b) => a + b, 0);
      if (total === 0) break;
      await new Promise<void>((r) => setTimeout(r, 100));
    }
    // Drain window exhausted with rows still in flight. Abort them so the
    // outgoing HTTP POSTs do not race with the SQLite handle close that
    // orchestrator.stop() is about to do. The rows stay in `in_flight` and
    // will be re-claimed by recoverInFlight() on next startup.
    if (this.inFlightAborts.size > 0) {
      for (const ctrl of this.inFlightAborts.values()) ctrl.abort();
      // Yield once so each executeDelivery's finally has a chance to settle
      // (the abort rejects the in-flight fetch synchronously next tick).
      await new Promise<void>((r) => setTimeout(r, 100));
    }
  }

  private async tick(): Promise<void> {
    if (this.draining) return;
    // Claim only what can run now. claim() marks every returned row
    // in_flight, so a row claimed here and then skipped would be owned by no
    // executeDelivery and stranded until the next process start (#2553).
    // The per-subscription budget is enforced inside the claim transaction;
    // over-cap rows stay pending|failed for a later tick.
    const claimed = this.queue.claim(Date.now(), 20, {
      maxPerSub: this.maxConcurrentPerSub,
      available: (subId) => this.maxConcurrentPerSub - (this.inFlight.get(subId) ?? 0),
    });
    for (const row of claimed) {
      this.inFlight.set(row.subscriptionId, (this.inFlight.get(row.subscriptionId) ?? 0) + 1);
      void this.executeDelivery(row);
    }
  }

  private async executeDelivery(row: QueueRow): Promise<void> {
    const ctrl = new AbortController();
    this.inFlightAborts.set(row.id, ctrl);
    try {
      const subs = await this.store.list();
      const sub = subs.find((s) => s.id === row.subscriptionId);
      if (!sub) {
        this.queue.markFailed(row.id, MAX_ATTEMPTS, Date.now(), 'subscription deleted');
        return;
      }

      // SSRF recheck at delivery time. Registration already blocks private
      // hosts via the URL validator, but a stored subscription could become
      // unsafe if the webhooks.json file is tampered with or rolled forward
      // from an earlier (more permissive) build. Dead-letter rather than
      // POST so the operator sees it in the DLQ.
      let hostname: string;
      try {
        hostname = new URL(sub.url).hostname;
      } catch {
        this.queue.markFailed(row.id, MAX_ATTEMPTS, Date.now(), 'invalid URL');
        return;
      }
      if (!this.allowPrivateHosts) {
        const verdict = await guardOutboundHost(hostname, { lookup: this.lookupImpl });
        if (verdict.blocked) {
          this.queue.markFailed(
            row.id,
            MAX_ATTEMPTS,
            Date.now(),
            `URL resolves to private/loopback host (${verdict.reason}: ${verdict.detail ?? hostname})`
          );
          return;
        }
      }

      const signature = sign(sub.secret, row.payload);
      const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
      let ok = false;
      let lastError = '';
      let aborted = false;
      try {
        const res = await this.fetchImpl(sub.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Harness-Delivery-Id': row.id,
            'X-Harness-Event-Type': row.eventType,
            'X-Harness-Signature': signature,
            'X-Harness-Timestamp': String(Date.now()),
          },
          body: row.payload,
          signal: ctrl.signal,
          // Do not chase redirects. The host guard above only ever inspected
          // the subscription's own hostname, so a receiver that answers 3xx
          // could otherwise walk the delivery onto a private address the guard
          // never saw. A 307/308 would carry the method, body and signature
          // headers along with it.
          redirect: 'manual',
        });
        ok = res.ok;
        if (res.status >= 300 && res.status < 400) {
          lastError = `redirect not followed (HTTP ${res.status})`;
        } else if (!ok) {
          lastError = `HTTP ${res.status}`;
        }
      } catch (err) {
        aborted = ctrl.signal.aborted;
        lastError = err instanceof Error ? err.message : String(err);
      } finally {
        clearTimeout(timer);
      }

      // If the abort came from drain (not the per-request timeout), leave
      // the row in `in_flight` so it is re-claimed on next startup via
      // recoverInFlight(). Calling markFailed here would also be unsafe:
      // the orchestrator may already have closed the SQLite handle.
      if (aborted && this.draining) {
        return;
      }

      if (ok) {
        this.queue.markDelivered(row.id, Date.now());
      } else {
        const nextAttempt = row.attempt + 1;
        const delay = RETRY_DELAYS_MS[row.attempt] ?? 256_000;
        this.queue.markFailed(row.id, nextAttempt, Date.now() + delay, lastError);
      }
    } finally {
      this.inFlightAborts.delete(row.id);
      const cur = this.inFlight.get(row.subscriptionId) ?? 1;
      this.inFlight.set(row.subscriptionId, Math.max(0, cur - 1));
    }
  }
}
