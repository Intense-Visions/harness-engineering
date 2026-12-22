import { describe, it, expect, vi } from 'vitest';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { handleV1JobsMaintenanceRoute } from './jobs-maintenance';
import type { MaintenanceRouteDeps } from '../maintenance';

/**
 * Resolve the instant the handler calls `res.end()` (#1870), bounded so a
 * genuine hang fails loudly instead of timing out the suite. This replaces a
 * fixed sleep that guessed how long the async handler would take: a loaded
 * runner can outlast any guess, and then the assertion reads a response that
 * was never written.
 */
const RESPONSE_END_TIMEOUT_MS = 10_000;

function endedSignal(res: ServerResponse): () => Promise<void> {
  let markEnded: () => void = () => {};
  const ended = new Promise<void>((resolve) => {
    markEnded = resolve;
  });
  const inner = res.end.bind(res);
  res.end = ((...args: unknown[]) => {
    const out = (inner as (...a: unknown[]) => ServerResponse)(...args);
    markEnded();
    return out;
  }) as typeof res.end;
  return async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        ended,
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(
            () =>
              reject(
                new Error(`handler did not end the response within ${RESPONSE_END_TIMEOUT_MS}ms`)
              ),
            RESPONSE_END_TIMEOUT_MS
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
}

function makeReqRes(
  method: string,
  url: string,
  body?: string
): {
  req: IncomingMessage;
  res: ServerResponse;
  sent: () => { status: number; body: string };
  whenEnded: () => Promise<void>;
} {
  const socket = new Socket();
  const req = new IncomingMessage(socket);
  req.method = method;
  req.url = url;
  // Stream the body if provided.
  if (body) {
    process.nextTick(() => {
      req.push(body);
      req.push(null);
    });
  } else {
    req.push(null);
  }
  const res = new ServerResponse(req);
  let status = 0;
  let buf = '';
  const origWriteHead = res.writeHead.bind(res);
  res.writeHead = ((s: number, ...rest: unknown[]) => {
    status = s;
    return origWriteHead(s, ...(rest as []));
  }) as typeof res.writeHead;
  const origEnd = res.end.bind(res);
  res.end = ((chunk?: unknown) => {
    if (typeof chunk === 'string') buf += chunk;
    return origEnd(chunk as never);
  }) as typeof res.end;
  return { req, res, sent: () => ({ status, body: buf }), whenEnded: endedSignal(res) };
}

function fakeDeps(triggerFn: MaintenanceRouteDeps['triggerFn']): MaintenanceRouteDeps {
  return {
    scheduler: { getStatus: () => ({ schedule: {} as never }) } as never,
    reporter: { getHistory: () => [] } as never,
    triggerFn,
  };
}

describe('POST /api/v1/jobs/maintenance', () => {
  it('returns 200 and runId on valid POST', async () => {
    const trigger = vi.fn().mockResolvedValue(undefined);
    const { req, res, sent, whenEnded } = makeReqRes(
      'POST',
      '/api/v1/jobs/maintenance',
      JSON.stringify({ taskId: 'cleanup-sessions' })
    );
    const handled = handleV1JobsMaintenanceRoute(req, res, fakeDeps(trigger));
    expect(handled).toBe(true);
    await whenEnded();
    const { status, body } = sent();
    expect(status).toBe(200);
    const parsed = JSON.parse(body) as { ok: boolean; taskId: string; runId: string };
    expect(parsed.ok).toBe(true);
    expect(parsed.taskId).toBe('cleanup-sessions');
    expect(parsed.runId).toMatch(/^run_[a-f0-9]+$/);
    expect(trigger).toHaveBeenCalledWith('cleanup-sessions');
  });

  it('returns 400 on missing taskId', async () => {
    const { req, res, sent, whenEnded } = makeReqRes('POST', '/api/v1/jobs/maintenance', '{}');
    handleV1JobsMaintenanceRoute(req, res, fakeDeps(vi.fn()));
    await whenEnded();
    expect(sent().status).toBe(400);
  });

  it('returns 404 when triggerFn throws "Unknown task" (real orchestrator wording)', async () => {
    // Mirrors the actual throw at orchestrator.ts:593 — `Unknown task: ${taskId}`.
    const trigger = vi.fn().mockRejectedValue(new Error('Unknown task: bogus'));
    const { req, res, sent, whenEnded } = makeReqRes(
      'POST',
      '/api/v1/jobs/maintenance',
      JSON.stringify({ taskId: 'bogus' })
    );
    handleV1JobsMaintenanceRoute(req, res, fakeDeps(trigger));
    await whenEnded();
    expect(sent().status).toBe(404);
  });

  it('returns 404 when triggerFn throws "not found" (alternate wording)', async () => {
    // Defensive: keep the generic-substring path covered for callers that
    // surface their own "not found" error variants.
    const trigger = vi.fn().mockRejectedValue(new Error('task not found: bogus'));
    const { req, res, sent, whenEnded } = makeReqRes(
      'POST',
      '/api/v1/jobs/maintenance',
      JSON.stringify({ taskId: 'bogus' })
    );
    handleV1JobsMaintenanceRoute(req, res, fakeDeps(trigger));
    await whenEnded();
    expect(sent().status).toBe(404);
  });

  it('returns 409 when triggerFn throws "already running"', async () => {
    const trigger = vi.fn().mockRejectedValue(new Error('task cleanup-sessions already running'));
    const { req, res, sent, whenEnded } = makeReqRes(
      'POST',
      '/api/v1/jobs/maintenance',
      JSON.stringify({ taskId: 'cleanup-sessions' })
    );
    handleV1JobsMaintenanceRoute(req, res, fakeDeps(trigger));
    await whenEnded();
    expect(sent().status).toBe(409);
  });

  it('returns false (does not match) for non-/api/v1/jobs/maintenance paths', () => {
    const { req, res } = makeReqRes('POST', '/api/maintenance/trigger');
    const handled = handleV1JobsMaintenanceRoute(req, res, fakeDeps(vi.fn()));
    expect(handled).toBe(false);
  });
});
