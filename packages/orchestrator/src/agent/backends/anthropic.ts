import Anthropic from '@anthropic-ai/sdk';
import type {
  ContentBlock,
  MessageParam,
  TextBlockParam,
} from '@anthropic-ai/sdk/resources/messages/messages';
import {
  AgentBackend,
  SessionStartParams,
  AgentSession,
  TurnParams,
  AgentEvent,
  TurnResult,
  Result,
  Ok,
  Err,
  AgentError,
} from '@harness-engineering/types';
import { AnthropicCacheAdapter } from '@harness-engineering/core';

export interface AnthropicBackendConfig {
  /** Anthropic model to use. Defaults to 'claude-sonnet-5-6'. */
  model?: string;
  /** API key. Defaults to process.env.ANTHROPIC_API_KEY. */
  apiKey?: string;
  /** Maximum output tokens, thinking included. Defaults to 16000. */
  maxTokens?: number;
}

export interface AnthropicSession extends AgentSession {
  systemPrompt?: string;
  /** The conversation so far. The API keeps none, so every turn sends all of it. */
  messages: MessageParam[];
}

/** Why a reply that ended with this stop reason is not a finished turn, or null if it is. */
function unfinishedReason(stopReason: string | null): { error: string; retryable: boolean } | null {
  switch (stopReason) {
    case 'refusal':
      return {
        error: 'Anthropic declined the request (stop_reason: refusal)',
        retryable: false,
      };
    case 'model_context_window_exceeded':
      return {
        error: 'The conversation no longer fits the model context window',
        retryable: false,
      };
    case 'max_tokens':
      return {
        error: 'The reply was cut off at the output token limit (stop_reason: max_tokens)',
        retryable: true,
      };
    default:
      return null;
  }
}

/** Drop a thinking block that was cut off before its signature: the API rejects it. */
function replayable(content: ContentBlock[]): ContentBlock[] {
  return content.filter((block) => block.type !== 'thinking' || Boolean(block.signature));
}

export class AnthropicBackend implements AgentBackend {
  readonly name = 'anthropic';
  private config: Required<AnthropicBackendConfig>;
  private client: Anthropic;
  private cacheAdapter: AnthropicCacheAdapter;

  constructor(config: AnthropicBackendConfig = {}) {
    this.config = {
      model: config.model ?? 'claude-sonnet-5-6',
      apiKey: config.apiKey ?? process.env.ANTHROPIC_API_KEY ?? '',
      maxTokens: config.maxTokens ?? 16000,
    };
    this.client = new Anthropic({ apiKey: this.config.apiKey });
    this.cacheAdapter = new AnthropicCacheAdapter();
  }

  async startSession(params: SessionStartParams): Promise<Result<AgentSession, AgentError>> {
    if (!this.config.apiKey) {
      return Err({
        category: 'agent_not_found',
        message: 'ANTHROPIC_API_KEY is not set',
      });
    }

    const session: AnthropicSession = {
      sessionId: `anthropic-session-${Date.now()}`,
      workspacePath: params.workspacePath,
      backendName: this.name,
      startedAt: new Date().toISOString(),
      messages: [],
      ...(params.systemPrompt !== undefined && { systemPrompt: params.systemPrompt }),
    };
    return Ok(session);
  }

  async *runTurn(
    session: AgentSession,
    params: TurnParams
  ): AsyncGenerator<AgentEvent, TurnResult, void> {
    const anthropicSession = session as AnthropicSession;

    // Cast is safe: wrapSystemBlock('session') returns { type, text, cache_control: { type: 'ephemeral' } }
    // which is structurally compatible with TextBlockParam. The ttl field is only added for 'static' tier.
    const systemBlocks = anthropicSession.systemPrompt
      ? [
          this.cacheAdapter.wrapSystemBlock(
            anthropicSession.systemPrompt,
            'session'
          ) as unknown as TextBlockParam,
        ]
      : undefined;

    anthropicSession.messages.push({ role: 'user', content: params.prompt });

    try {
      const stream = this.client.messages.stream({
        model: this.config.model,
        max_tokens: this.config.maxTokens,
        ...(systemBlocks && { system: systemBlocks }),
        // A copy, so a later turn cannot change a request already in flight.
        messages: [...anthropicSession.messages],
      });

      for await (const event of stream) {
        if (event.type === 'content_block_delta' && 'text' in event.delta) {
          yield {
            type: 'text',
            timestamp: new Date().toISOString(),
            content: (event.delta as { text: string }).text,
            sessionId: session.sessionId,
          };
        }
      }

      // Extract final usage from the stream — use SDK's typed usage object directly
      const finalMessage = await stream.finalMessage();
      const unfinished = unfinishedReason(finalMessage.stop_reason);
      const reply = replayable(finalMessage.content);
      if (unfinished?.retryable !== false && reply.length > 0) {
        anthropicSession.messages.push({ role: 'assistant', content: reply });
      }
      const { input_tokens, output_tokens } = finalMessage.usage;
      const cacheUsage = this.cacheAdapter.parseCacheUsage(finalMessage);

      const usage = {
        inputTokens: input_tokens,
        outputTokens: output_tokens,
        totalTokens: input_tokens + output_tokens,
        cacheCreationTokens: cacheUsage.cacheCreationTokens,
        cacheReadTokens: cacheUsage.cacheReadTokens,
      };

      // Surface usage on a yielded event so the orchestrator state machine can
      // advance session totals and rate-limit windows. TurnResult.usage alone is
      // dropped by the for-await-of consumption loop in runAgentInBackgroundTask.
      yield {
        type: 'usage',
        timestamp: new Date().toISOString(),
        sessionId: session.sessionId,
        usage,
      };

      if (unfinished) {
        yield {
          type: 'error',
          timestamp: new Date().toISOString(),
          content: unfinished.error,
          sessionId: session.sessionId,
        };
        return { success: false, sessionId: session.sessionId, usage, ...unfinished };
      }

      return {
        success: true,
        sessionId: session.sessionId,
        usage,
      };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Anthropic request failed';
      yield {
        type: 'error',
        timestamp: new Date().toISOString(),
        content: errorMessage,
        sessionId: session.sessionId,
      };
      return {
        success: false,
        sessionId: session.sessionId,
        usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
        error: errorMessage,
      };
    }
  }

  async stopSession(_session: AgentSession): Promise<Result<void, AgentError>> {
    return Ok(undefined);
  }

  async healthCheck(): Promise<Result<void, AgentError>> {
    if (!this.config.apiKey) {
      return Err({
        category: 'response_error',
        message: 'ANTHROPIC_API_KEY is not set',
      });
    }
    return Ok(undefined);
  }
}
