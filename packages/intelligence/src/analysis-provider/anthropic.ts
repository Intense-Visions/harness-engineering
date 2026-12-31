import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { AnalysisProvider, AnalysisRequest, AnalysisResponse } from './interface.js';

export interface AnthropicProviderOptions {
  apiKey: string;
  defaultModel?: string;
}

const DEFAULT_MODEL = 'claude-sonnet-5-6';
// Includes thinking, which is always on for the default model.
const DEFAULT_MAX_TOKENS = 16000;

/**
 * AnalysisProvider implementation backed by the Anthropic Messages API.
 *
 * Uses structured outputs (`output_config.format`) to get JSON that conforms to
 * a caller-supplied Zod schema.
 */
export class AnthropicAnalysisProvider implements AnalysisProvider {
  private readonly client: Anthropic;
  private readonly defaultModel: string;

  constructor(options: AnthropicProviderOptions) {
    this.client = new Anthropic({ apiKey: options.apiKey });
    this.defaultModel = options.defaultModel ?? DEFAULT_MODEL;
  }

  async analyze<T>(request: AnalysisRequest): Promise<AnalysisResponse<T>> {
    const model = request.model ?? this.defaultModel;
    const maxTokens = request.maxTokens ?? DEFAULT_MAX_TOKENS;

    // When images are supplied, the user turn becomes a content-block array:
    // the image block(s) first, then the text prompt. Without images we send
    // the prompt as a plain string (unchanged from the text-only path).
    const userContent: Anthropic.Messages.MessageParam['content'] =
      request.images && request.images.length > 0
        ? [
            ...request.images.map(
              (img): Anthropic.Messages.ImageBlockParam => ({
                type: 'image',
                source:
                  img.base64 !== undefined
                    ? { type: 'base64', media_type: img.mediaType ?? 'image/png', data: img.base64 }
                    : { type: 'url', url: img.url ?? '' },
              })
            ),
            { type: 'text', text: request.prompt },
          ]
        : request.prompt;

    const startMs = performance.now();

    const response = await this.client.messages.create({
      model,
      max_tokens: maxTokens,
      ...(request.systemPrompt && { system: request.systemPrompt }),
      output_config: { format: zodOutputFormat(request.responseSchema) },
      messages: [{ role: 'user', content: userContent }],
    });

    const latencyMs = Math.round(performance.now() - startMs);

    // Anything but `end_turn` (refusal, max_tokens, schema_enforcement_failed)
    // means the JSON is missing or incomplete, so it must not be parsed.
    if (response.stop_reason !== 'end_turn') {
      throw new Error(`Anthropic response did not complete. Stop reason: ${response.stop_reason}`);
    }

    // The JSON is in the last text block; thinking blocks can come before it.
    const textBlock = response.content
      .filter((block): block is Anthropic.Messages.TextBlock => block.type === 'text')
      .at(-1);

    if (!textBlock) {
      throw new Error('Anthropic response did not contain a text block.');
    }

    // Validate against the caller's Zod schema (throws ZodError on mismatch).
    const result = request.responseSchema.parse(JSON.parse(textBlock.text)) as T;

    const tokenUsage = {
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      totalTokens: response.usage.input_tokens + response.usage.output_tokens,
    };

    return { result, tokenUsage, model, latencyMs };
  }
}
