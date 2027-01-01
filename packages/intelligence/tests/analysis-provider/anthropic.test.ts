import { describe, it, expect, vi, beforeEach } from 'vitest';
import { z } from 'zod';

// Mock the Anthropic SDK before importing the provider
const mockCreate = vi.fn();
vi.mock('@anthropic-ai/sdk', () => {
  return {
    default: class MockAnthropic {
      messages = { create: mockCreate };
      constructor(_opts: Record<string, unknown>) {
        // capture nothing — we test via mockCreate
      }
    },
  };
});

import { AnthropicAnalysisProvider } from '../../src/analysis-provider/anthropic.js';

const testSchema = z.object({
  summary: z.string(),
  score: z.number(),
});

function makeJsonResponse(input: unknown, overrides: Record<string, unknown> = {}) {
  return {
    content: [{ type: 'text', text: JSON.stringify(input) }],
    stop_reason: 'end_turn',
    usage: { input_tokens: 120, output_tokens: 45 },
    ...overrides,
  };
}

describe('AnthropicAnalysisProvider', () => {
  let provider: AnthropicAnalysisProvider;

  beforeEach(() => {
    vi.clearAllMocks();
    provider = new AnthropicAnalysisProvider({ apiKey: 'test-key-123' });
  });

  describe('successful analysis', () => {
    it('returns parsed result with token usage and latency', async () => {
      const payload = { summary: 'All good', score: 0.95 };
      mockCreate.mockResolvedValueOnce(makeJsonResponse(payload));

      const response = await provider.analyze({
        prompt: 'Analyze this code',
        responseSchema: testSchema,
      });

      expect(response.result).toEqual(payload);
      expect(response.tokenUsage).toEqual({
        inputTokens: 120,
        outputTokens: 45,
        totalTokens: 165,
      });
      expect(response.model).toBe('claude-sonnet-5-6');
      expect(response.latencyMs).toBeGreaterThanOrEqual(0);
    });

    it('uses custom model when specified', async () => {
      mockCreate.mockResolvedValueOnce(makeJsonResponse({ summary: 'ok', score: 1 }));

      await provider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
        model: 'claude-opus-5-6',
      });

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ model: 'claude-opus-5-6' })
      );
    });

    it('uses defaultModel from constructor options', async () => {
      const customProvider = new AnthropicAnalysisProvider({
        apiKey: 'key',
        defaultModel: 'claude-haiku-5-5',
      });
      mockCreate.mockResolvedValueOnce(makeJsonResponse({ summary: 'ok', score: 1 }));

      const response = await customProvider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
      });

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({ model: 'claude-haiku-5-5' })
      );
      expect(response.model).toBe('claude-haiku-5-5');
    });
  });

  describe('request construction', () => {
    it('sends the schema as output_config.format, with no tools', async () => {
      mockCreate.mockResolvedValueOnce(makeJsonResponse({ summary: 'ok', score: 1 }));

      await provider.analyze({
        prompt: 'Analyze this',
        responseSchema: testSchema,
      });

      const call = mockCreate.mock.calls[0][0];
      expect(call.output_config.format.type).toBe('json_schema');
      expect(call.output_config.format.schema.required).toEqual(['summary', 'score']);
      expect(call.tools).toBeUndefined();
      expect(call.tool_choice).toBeUndefined();
    });

    it('includes system prompt when provided', async () => {
      mockCreate.mockResolvedValueOnce(makeJsonResponse({ summary: 'ok', score: 1 }));

      await provider.analyze({
        prompt: 'Analyze this',
        systemPrompt: 'You are an expert reviewer.',
        responseSchema: testSchema,
      });

      const call = mockCreate.mock.calls[0][0];
      expect(call.system).toBe('You are an expert reviewer.');
    });

    it('omits system when no system prompt is provided', async () => {
      mockCreate.mockResolvedValueOnce(makeJsonResponse({ summary: 'ok', score: 1 }));

      await provider.analyze({
        prompt: 'Analyze this',
        responseSchema: testSchema,
      });

      const call = mockCreate.mock.calls[0][0];
      expect(call.system).toBeUndefined();
    });

    it('passes custom maxTokens', async () => {
      mockCreate.mockResolvedValueOnce(makeJsonResponse({ summary: 'ok', score: 1 }));

      await provider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
        maxTokens: 2048,
      });

      expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ max_tokens: 2048 }));
    });

    it('uses default maxTokens of 16000', async () => {
      mockCreate.mockResolvedValueOnce(makeJsonResponse({ summary: 'ok', score: 1 }));

      await provider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
      });

      expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ max_tokens: 16000 }));
    });
  });

  describe('vision / image content', () => {
    it('sends a plain string user prompt when no images are supplied', async () => {
      mockCreate.mockResolvedValueOnce(makeJsonResponse({ summary: 'ok', score: 1 }));

      await provider.analyze({ prompt: 'text only', responseSchema: testSchema });

      const call = mockCreate.mock.calls[0][0];
      expect(call.messages).toEqual([{ role: 'user', content: 'text only' }]);
    });

    it('builds an image block (base64) ahead of the text prompt', async () => {
      mockCreate.mockResolvedValueOnce(makeJsonResponse({ summary: 'ok', score: 1 }));

      await provider.analyze({
        prompt: 'judge the rendered page',
        responseSchema: testSchema,
        images: [{ base64: 'QUJD', mediaType: 'image/png' }],
      });

      const call = mockCreate.mock.calls[0][0];
      expect(call.messages).toEqual([
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'QUJD' } },
            { type: 'text', text: 'judge the rendered page' },
          ],
        },
      ]);
    });

    it('defaults mediaType to image/png when omitted', async () => {
      mockCreate.mockResolvedValueOnce(makeJsonResponse({ summary: 'ok', score: 1 }));

      await provider.analyze({
        prompt: 'p',
        responseSchema: testSchema,
        images: [{ base64: 'QUJD' }],
      });

      const call = mockCreate.mock.calls[0][0];
      expect(call.messages[0].content[0].source.media_type).toBe('image/png');
    });

    it('builds a URL image source when a url is supplied', async () => {
      mockCreate.mockResolvedValueOnce(makeJsonResponse({ summary: 'ok', score: 1 }));

      await provider.analyze({
        prompt: 'p',
        responseSchema: testSchema,
        images: [{ url: 'https://example.com/shot.png' }],
      });

      const call = mockCreate.mock.calls[0][0];
      expect(call.messages[0].content[0]).toEqual({
        type: 'image',
        source: { type: 'url', url: 'https://example.com/shot.png' },
      });
    });
  });

  describe('error handling', () => {
    it('throws when response has no text block', async () => {
      mockCreate.mockResolvedValueOnce({
        content: [],
        stop_reason: 'end_turn',
        usage: { input_tokens: 10, output_tokens: 5 },
      });

      await expect(
        provider.analyze({ prompt: 'test', responseSchema: testSchema })
      ).rejects.toThrow('did not contain a text block');
    });

    it.each(['refusal', 'max_tokens', 'schema_enforcement_failed'])(
      'throws without parsing when stop_reason is %s',
      async (stopReason) => {
        mockCreate.mockResolvedValueOnce(
          makeJsonResponse({ summary: 'partial', score: 1 }, { stop_reason: stopReason })
        );

        await expect(
          provider.analyze({ prompt: 'test', responseSchema: testSchema })
        ).rejects.toThrow(`Stop reason: ${stopReason}`);
      }
    );

    it('throws on API network error', async () => {
      mockCreate.mockRejectedValueOnce(new Error('Connection refused'));

      await expect(
        provider.analyze({ prompt: 'test', responseSchema: testSchema })
      ).rejects.toThrow('Connection refused');
    });

    it('throws ZodError when response does not match schema', async () => {
      mockCreate.mockResolvedValueOnce(makeJsonResponse({ summary: 42, score: 'not-a-number' }));

      await expect(
        provider.analyze({ prompt: 'test', responseSchema: testSchema })
      ).rejects.toThrow(); // ZodError
    });
  });
});
