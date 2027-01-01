import { describe, it, expect } from 'vitest';
import { AgentRunner } from '../../src/agent/runner';
import type { AgentBackend, Issue, TurnResult } from '@harness-engineering/types';
import { Ok } from '@harness-engineering/types';

/** Run a session whose every turn fails with `extra`; return the result and the turn count. */
async function runFailing(extra: Partial<TurnResult>) {
  let turns = 0;
  let stopped = 0;
  const backend: AgentBackend = {
    name: 'mock',
    startSession: async () =>
      Ok({ sessionId: 's', workspacePath: '/tmp/ws', backendName: 'mock', startedAt: '' }),
    // eslint-disable-next-line require-yield
    async *runTurn() {
      turns++;
      return {
        success: false,
        sessionId: 's',
        usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
        error: 'declined',
        ...extra,
      };
    },
    stopSession: async () => {
      stopped++;
      return Ok(undefined);
    },
    healthCheck: async () => Ok(undefined),
  };
  const gen = new AgentRunner(backend, { maxTurns: 4 }).runSession(
    { id: 'i', identifier: 'i' } as Issue,
    '/tmp/ws',
    'prompt'
  );
  let next = await gen.next();
  while (!next.done) next = await gen.next();
  return { result: next.value, turns, stopped };
}

describe('AgentRunner and turns that cannot be retried', () => {
  it('ends the session after one turn and keeps the reason', async () => {
    const { result, turns, stopped } = await runFailing({ retryable: false });
    expect(turns).toBe(1);
    expect(stopped).toBe(1);
    expect(result).toMatchObject({ success: false, error: 'declined' });
  });

  it('keeps trying up to the cap when the backend does not say', async () => {
    expect((await runFailing({})).turns).toBe(4);
  });
});
