import { Hono } from 'hono';
import type { HealthCheckResponse } from '../../shared/types';

/**
 * `GET /api/health-check`. When an SSE manager is given, the response also
 * carries its consecutive poll-tick failures, the health signal for a poll that
 * keeps failing (its error log is rate-limited).
 */
export function buildHealthCheckRouter(sseManager?: { consecutiveTickFailures: number }): Hono {
  const router = new Hono();
  router.get('/health-check', (c) => {
    const response: HealthCheckResponse = { status: 'ok' };
    if (sseManager) response.sseTickFailures = sseManager.consecutiveTickFailures;
    return c.json(response);
  });
  return router;
}
