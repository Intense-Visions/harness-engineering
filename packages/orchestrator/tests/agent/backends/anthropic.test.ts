import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AnthropicBackend } from '../../../src/agent/backends/anthropic';

// Mock the @anthropic-ai/sdk module
vi.mock('@anthropic-ai/sdk', () => {
  const mockStream = {
    [Symbol.asyncIterator]: async function* () {
      yield {
        type: 'content_block_delta',
        delta: { type: 'text_delta', text: 'Hello ' },
      };
      yield {
        type: 'content_block_delta',
        delta: { type: 'text_delta', text: 'world' },
      };
      yield {
        type: 'message_stop',
      };
      yield {
        type: 'message_delta',
        usage: { output_tokens: 10 },
      };
    },
    finalMessage: async () => ({
      stop_reason: 'end_turn',
      content: [{ type: 'text', text: 'Hello world' }],
      usage: {
        input_tokens: 50,
        output_tokens: 10,
        cache_creation_input_tokens: 1200,
        cache_read_input_tokens: 800,
      },
    }),
  };

  const mockMessagesStream = vi.fn().mockReturnValue(mockStream);

  const MockAnthropic = vi.fn().mockImplementation(function () {
    return {
      messages: {
        stream: mockMessagesStream,
      },
    };
  });

  return {
    default: MockAnthropic,
    __mockMessagesStream: mockMessagesStream,
  };
});

describe('AnthropicBackend', () => {
  let backend: AnthropicBackend;

  beforeEach(() => {
    vi.clearAllMocks();
    backend = new AnthropicBackend({ model: 'claude-sonnet-5-6', apiKey: 'test-key' });
  });

  describe('startSession', () => {
    it('returns Ok with session containing backendName anthropic', async () => {
      const result = await backend.startSession({
        workspacePath: '/tmp/workspace',
        permissionMode: 'full',
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.backendName).toBe('anthropic');
        expect(result.value.sessionId).toMatch(/^anthropic-session-/);
      }
    });

    it('returns Err when apiKey is empty', async () => {
      const noKeyBackend = new AnthropicBackend({ apiKey: '' });
      const result = await noKeyBackend.startSession({
        workspacePath: '/tmp/workspace',
        permissionMode: 'full',
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.message).toMatch(/ANTHROPIC_API_KEY/);
      }
    });

    it('stores systemPrompt from params', async () => {
      const result = await backend.startSession({
        workspacePath: '/tmp/workspace',
        permissionMode: 'full',
        systemPrompt: 'You are a coding assistant.',
      });
      expect(result.ok).toBe(true);
      if (result.ok) {
        const session =
          result.value as import('../../../src/agent/backends/anthropic').AnthropicSession;
        expect(session.systemPrompt).toBe('You are a coding assistant.');
      }
    });
  });

  describe('stopSession', () => {
    it('returns Ok(undefined)', async () => {
      const sessionResult = await backend.startSession({
        workspacePath: '/tmp/workspace',
        permissionMode: 'full',
      });
      if (sessionResult.ok) {
        const result = await backend.stopSession(sessionResult.value);
        expect(result.ok).toBe(true);
      }
    });
  });

  describe('runTurn', () => {
    it('yields text events and returns TurnResult with cache usage', async () => {
      const sessionResult = await backend.startSession({
        workspacePath: '/tmp/workspace',
        permissionMode: 'full',
      });
      expect(sessionResult.ok).toBe(true);
      if (!sessionResult.ok) return;

      const session = sessionResult.value;
      const events: import('@harness-engineering/types').AgentEvent[] = [];
      const gen = backend.runTurn(session, {
        sessionId: session.sessionId,
        prompt: 'Say hello',
        isContinuation: false,
      });

      let next = await gen.next();
      while (!next.done) {
        events.push(next.value);
        next = await gen.next();
      }
      const result = next.value;

      expect(events.length).toBeGreaterThan(0);
      expect(events[0].type).toBe('text');
      expect(result.success).toBe(true);
      expect(result.usage.inputTokens).toBe(50);
      expect(result.usage.outputTokens).toBe(10);
      expect(result.usage.cacheCreationTokens).toBe(1200);
      expect(result.usage.cacheReadTokens).toBe(800);
    });

    // Regression: TurnResult.usage is discarded by the orchestrator's
    // for-await-of loop. Backends must surface usage on a yielded AgentEvent.
    it('yields a terminal usage event so state machine sees token totals', async () => {
      const sessionResult = await backend.startSession({
        workspacePath: '/tmp/workspace',
        permissionMode: 'full',
      });
      if (!sessionResult.ok) return;

      const session = sessionResult.value;
      const events: import('@harness-engineering/types').AgentEvent[] = [];
      const gen = backend.runTurn(session, {
        sessionId: session.sessionId,
        prompt: 'Say hello',
        isContinuation: false,
      });
      let next = await gen.next();
      while (!next.done) {
        events.push(next.value);
        next = await gen.next();
      }

      const withUsage = events.filter((e) => e.usage);
      expect(withUsage.length).toBeGreaterThanOrEqual(1);
      const last = withUsage.at(-1)!;
      expect(last.usage!.inputTokens).toBe(50);
      expect(last.usage!.outputTokens).toBe(10);
      expect(last.usage!.cacheCreationTokens).toBe(1200);
      expect(last.usage!.cacheReadTokens).toBe(800);
    });

    it('passes system prompt with cache_control to API', async () => {
      const sdkModule = await import('@anthropic-ai/sdk');
      const mockCreate = (sdkModule as unknown as Record<string, ReturnType<typeof vi.fn>>)[
        '__mockMessagesStream'
      ];

      const sessionResult = await backend.startSession({
        workspacePath: '/tmp/workspace',
        permissionMode: 'full',
        systemPrompt: 'You are an expert.',
      });
      if (!sessionResult.ok) return;

      const gen = backend.runTurn(sessionResult.value, {
        sessionId: sessionResult.value.sessionId,
        prompt: 'Help',
        isContinuation: false,
      });
      let next = await gen.next();
      while (!next.done) next = await gen.next();

      const callArgs = mockCreate.mock.calls[0]?.[0];
      expect(callArgs.system).toBeDefined();
      // System block should have cache_control from AnthropicCacheAdapter
      const systemBlocks = callArgs.system;
      expect(systemBlocks[0].cache_control).toBeDefined();
      expect(systemBlocks[0].cache_control.type).toBe('ephemeral');
    });

    it('returns failed TurnResult when SDK throws', async () => {
      const sdkModule = await import('@anthropic-ai/sdk');
      const mockStream = (sdkModule as unknown as Record<string, ReturnType<typeof vi.fn>>)[
        '__mockMessagesStream'
      ];
      mockStream.mockImplementationOnce(() => {
        throw new Error('Rate limited');
      });

      const sessionResult = await backend.startSession({
        workspacePath: '/tmp/workspace',
        permissionMode: 'full',
      });
      if (!sessionResult.ok) return;

      const events: import('@harness-engineering/types').AgentEvent[] = [];
      const gen = backend.runTurn(sessionResult.value, {
        sessionId: sessionResult.value.sessionId,
        prompt: 'Fail',
        isContinuation: false,
      });
      let next = await gen.next();
      while (!next.done) {
        events.push(next.value);
        next = await gen.next();
      }

      expect(next.value.success).toBe(false);
      expect(next.value.error).toContain('Rate limited');
    });
  });

  describe('replies that did not finish, and later turns', () => {
    type Final = { stop_reason: string; content: Array<Record<string, unknown>> };

    /** Run one turn per scripted reply on one session; return results and sent messages. */
    async function converse(finals: Final[]) {
      const sdk = (await import('@anthropic-ai/sdk')) as unknown as Record<
        string,
        ReturnType<typeof vi.fn>
      >;
      const stream = sdk['__mockMessagesStream'];
      for (const final of finals) {
        stream.mockImplementationOnce(() => ({
          [Symbol.asyncIterator]: async function* () {},
          finalMessage: async () => ({ ...final, usage: { input_tokens: 5, output_tokens: 3 } }),
        }));
      }
      const started = await backend.startSession({
        workspacePath: '/tmp/workspace',
        permissionMode: 'full',
      });
      if (!started.ok) throw new Error('session did not start');
      const results = [];
      for (let i = 0; i < finals.length; i++) {
        const gen = backend.runTurn(started.value, {
          sessionId: started.value.sessionId,
          prompt: `prompt ${i + 1}`,
          isContinuation: i > 0,
        });
        let next = await gen.next();
        while (!next.done) next = await gen.next();
        results.push(next.value);
      }
      return { results, sent: stream.mock.calls.map((call) => call[0].messages) };
    }

    it('reports a refusal as a failure that another turn cannot fix, with its usage', async () => {
      const { results } = await converse([{ stop_reason: 'refusal', content: [] }]);
      expect(results[0]).toMatchObject({
        success: false,
        retryable: false,
        usage: { inputTokens: 5, outputTokens: 3 },
      });
      expect(results[0].error).toContain('refusal');
    });

    it('reports a cut-off reply as unfinished but worth another turn', async () => {
      const { results } = await converse([
        { stop_reason: 'max_tokens', content: [{ type: 'text', text: 'half' }] },
      ]);
      expect(results[0]).toMatchObject({ success: false, retryable: true });
    });

    it('sends the earlier turns with each later one', async () => {
      const half = [{ type: 'text', text: 'half' }];
      const { results, sent } = await converse([
        { stop_reason: 'max_tokens', content: half },
        { stop_reason: 'end_turn', content: [{ type: 'text', text: 'done' }] },
      ]);
      expect(sent[0]).toEqual([{ role: 'user', content: 'prompt 1' }]);
      expect(sent[1]).toEqual([
        { role: 'user', content: 'prompt 1' },
        { role: 'assistant', content: half },
        { role: 'user', content: 'prompt 2' },
      ]);
      expect(results[1].success).toBe(true);
    });

    it('replays signed thinking unchanged and drops a block cut off before its signature', async () => {
      const signed = { type: 'thinking', thinking: '', signature: 'sig' };
      const { sent } = await converse([
        {
          stop_reason: 'max_tokens',
          content: [signed, { type: 'thinking', thinking: 'par', signature: '' }],
        },
        { stop_reason: 'end_turn', content: [] },
      ]);
      expect(sent[1][1]).toEqual({ role: 'assistant', content: [signed] });
    });
  });

  describe('healthCheck', () => {
    it('returns Ok when API key is set', async () => {
      const result = await backend.healthCheck();
      expect(result.ok).toBe(true);
    });
  });
});
