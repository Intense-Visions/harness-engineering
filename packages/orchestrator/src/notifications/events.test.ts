import { describe, it, expect, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import type { NotificationsConfig } from '@harness-engineering/types';
import { SinkRegistry } from './registry';
import { wireNotificationSinks } from './events';

const SLACK_URL = 'https://hooks.slack.com/services/T/B/X';

/**
 * Resolve when the sink adapter's deliver() has settled for one event (#1870).
 * `dispatchToEntry` emits `notification.delivery.attempted` after every
 * delivery attempt, success or failure, so awaiting it is the completion signal.
 * Fixed 10-30ms sleeps used to stand in for it, and those are a guess that a
 * loaded runner can lose. Registered before the emit, and bounded so a genuine
 * hang fails loudly instead of timing out the suite.
 */
function nextAttempt(bus: EventEmitter): Promise<{ eventType: string; ok: boolean }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('no notification.delivery.attempted within 10000ms')),
      10_000
    );
    bus.once('notification.delivery.attempted', (summary: { eventType: string; ok: boolean }) => {
      clearTimeout(timer);
      resolve(summary);
    });
  });
}

function okResp(): Response {
  return new Response('ok', { status: 200 });
}

function cfgWithSink(
  over: { events?: string[]; wrap_response?: boolean } = {}
): NotificationsConfig {
  return {
    sinks: [
      {
        id: 'team',
        kind: 'slack',
        events: over.events ?? ['maintenance.*'],
        wrap_response: over.wrap_response ?? false,
        config: { webhookUrlEnv: 'HARNESS_SLACK_TEST_URL' },
      },
    ],
  };
}

describe('wireNotificationSinks', () => {
  it('delivers a matching event to the configured sink', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResp());
    const registry = SinkRegistry.fromConfig(cfgWithSink(), {
      env: { HARNESS_SLACK_TEST_URL: SLACK_URL },
      fetchImpl,
    });
    const bus = new EventEmitter();
    wireNotificationSinks({ bus, registry });
    const attempted = nextAttempt(bus);
    bus.emit('maintenance:completed', { taskId: 't1' });
    await attempted;
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('ignores events that do not match the sink filter', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResp());
    const registry = SinkRegistry.fromConfig(cfgWithSink({ events: ['interaction.*'] }), {
      env: { HARNESS_SLACK_TEST_URL: SLACK_URL },
      fetchImpl,
    });
    const bus = new EventEmitter();
    wireNotificationSinks({ bus, registry });
    // The filter decision is synchronous at emit time, so emitting a matching
    // control event afterwards and awaiting its attempt proves the dispatch
    // pass for the non-matching event has completed too. Without the control,
    // a "nothing happened" assertion after a sleep passes vacuously whether or
    // not the filter works.
    const attempted = nextAttempt(bus);
    bus.emit('maintenance:completed', { taskId: 't1' });
    bus.emit('interaction.created', { id: 'int_control' });
    const summary = await attempted;
    expect(summary.eventType).toBe('interaction.created');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String((fetchImpl.mock.calls[0]![1] as { body: string }).body)).toContain('int_control');
  });

  it('wraps the payload when wrap_response is true', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResp());
    const registry = SinkRegistry.fromConfig(cfgWithSink({ wrap_response: true }), {
      env: { HARNESS_SLACK_TEST_URL: SLACK_URL },
      fetchImpl,
    });
    const bus = new EventEmitter();
    wireNotificationSinks({ bus, registry });
    const attempted = nextAttempt(bus);
    bus.emit('maintenance:completed', { taskId: 'task-id' });
    await attempted;
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchImpl.mock.calls[0]![1].body) as { text: string };
    expect(body.text).toContain('task-id');
  });

  it('returns an unsubscribe function that detaches all listeners', () => {
    const bus = new EventEmitter();
    const registry = SinkRegistry.fromConfig({ sinks: [] }, { env: {} });
    const before = bus.eventNames().length;
    const off = wireNotificationSinks({ bus, registry });
    expect(bus.eventNames().length).toBeGreaterThan(before);
    off();
    expect(bus.eventNames().length).toBe(before);
  });

  it('emits notification.delivery.failed when sink returns non-2xx', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('boom', { status: 500 }));
    const registry = SinkRegistry.fromConfig(cfgWithSink(), {
      env: { HARNESS_SLACK_TEST_URL: SLACK_URL },
      fetchImpl,
    });
    const bus = new EventEmitter();
    wireNotificationSinks({ bus, registry });
    const failed = vi.fn();
    bus.on('notification.delivery.failed', failed);
    const attempted = nextAttempt(bus);
    bus.emit('maintenance:completed', { taskId: 't1' });
    // The failed event is emitted synchronously right after `attempted`.
    await attempted;
    expect(failed).toHaveBeenCalledTimes(1);
    expect(failed.mock.calls[0]![0].sinkId).toBe('team');
  });

  // ── LMLM Phase 7 — model-proposal notifications reach subscribed sinks ──
  it('delivers a local-models:proposal bus emit to a subscribed sink as an envelope', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResp());
    const registry = SinkRegistry.fromConfig(
      cfgWithSink({ events: ['local-models.*'], wrap_response: true }),
      { env: { HARNESS_SLACK_TEST_URL: SLACK_URL }, fetchImpl }
    );
    const bus = new EventEmitter();
    wireNotificationSinks({ bus, registry });
    // The scheduler / model handlers emit the colon-form topic on the bus.
    const attempted = nextAttempt(bus);
    bus.emit('local-models:proposal', {
      id: 'p1',
      status: 'created',
      action: 'add',
      target: 'qwen3:32b',
    });
    await attempted;

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    // wrap_response=true → the Slack sink posts the derived envelope title.
    const body = String((fetchImpl.mock.calls[0]![1] as { body: string }).body);
    expect(body).toContain('qwen3:32b');
  });
});
