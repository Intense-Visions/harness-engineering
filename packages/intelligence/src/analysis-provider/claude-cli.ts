import { spawn } from 'node:child_process';
import type {
  AnalysisProvider,
  AnalysisRequest,
  AnalysisResponse,
  AnalysisImage,
} from './interface.js';
import { zodToJsonSchema } from './schema.js';
import { coerceStructuredContent, buildCorrectionPrompt } from './structured-output.js';
import { guardChildStdin } from './child-stdin.js';

export interface ClaudeCliProviderOptions {
  /** Path to the claude binary (default: 'claude') */
  command?: string | undefined;
  /** Model to use (default: let the CLI decide) */
  defaultModel?: string | undefined;
  /** Request timeout in ms (default: 180000) */
  timeoutMs?: number | undefined;
}

const DEFAULT_TIMEOUT_MS = 180_000;

/**
 * Keep the project being judged out of the call. Without these the CLI loads its
 * settings, runs its hooks, starts its MCP servers and offers tools such as Bash,
 * so a project could influence its own verdict. User settings stay, because they
 * can hold the user's authentication.
 */
const ISOLATION_ARGS = ['--strict-mcp-config', '--setting-sources', 'user', '--tools', ''];

/**
 * AnalysisProvider that uses the Claude CLI for structured analysis.
 *
 * This avoids the need for an API key — the CLI manages its own
 * authentication. Structured output is enforced via --json-schema.
 */
export class ClaudeCliAnalysisProvider implements AnalysisProvider {
  private readonly command: string;
  private readonly defaultModel: string | undefined;
  private readonly timeoutMs: number;

  constructor(options: ClaudeCliProviderOptions = {}) {
    this.command = options.command ?? 'claude';
    this.defaultModel = options.defaultModel;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async analyze<T>(request: AnalysisRequest): Promise<AnalysisResponse<T>> {
    const model = request.model ?? this.defaultModel;
    const jsonSchema = zodToJsonSchema(request.responseSchema);
    const schemaJson = JSON.stringify({ type: 'object', ...jsonSchema });

    const basePrompt = request.systemPrompt
      ? `${request.systemPrompt}\n\n${request.prompt}`
      : request.prompt;

    const hasImages = (request.images?.length ?? 0) > 0;
    const startMs = performance.now();

    // Usage accrues across attempts so the corrective retry's cost is charged too.
    let inputTokens = 0;
    let outputTokens = 0;
    let lastModel: string | undefined;

    const runOnce = async (prompt: string): Promise<unknown> => {
      const raw = hasImages
        ? await this.runClaudeVision(prompt, request.images!, jsonSchema, model)
        : await this.runClaude(this.buildTextArgs(prompt, jsonSchema, model));
      inputTokens += raw.usage?.input_tokens ?? 0;
      outputTokens += raw.usage?.output_tokens ?? 0;
      lastModel = raw.model;
      return raw.content;
    };

    // Attempt 1. A THROWN runClaude (genuine spawn / non-zero exit / non-JSON
    // stdout) propagates as a real failure. A merely schema-mismatching reply —
    // the CLI narrated instead of emitting the object — is the recoverable case:
    // the mechanical schema check below fails and we fire ONE corrective retry.
    let content = await runOnce(basePrompt);
    let parsed = request.responseSchema.safeParse(content);

    if (!parsed.success) {
      const badOutput = typeof content === 'string' ? content : JSON.stringify(content);
      content = await runOnce(buildCorrectionPrompt(basePrompt, badOutput, schemaJson));
      parsed = request.responseSchema.safeParse(content);
      if (!parsed.success) {
        throw new Error(
          `Claude CLI output did not match the required schema after one corrective retry: ${parsed.error.message}`
        );
      }
    }

    const latencyMs = Math.round(performance.now() - startMs);

    return {
      result: parsed.data as T,
      tokenUsage: { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens },
      model: lastModel ?? model ?? 'claude',
      latencyMs,
    };
  }

  /** Args for the text-only path (`-p` prompt, single-shot JSON output). */
  private buildTextArgs(prompt: string, jsonSchema: object, model?: string): string[] {
    const args = [
      '--print',
      '-p',
      prompt,
      '--output-format',
      'json',
      '--json-schema',
      JSON.stringify({ type: 'object', ...jsonSchema }),
      ...ISOLATION_ARGS,
    ];
    if (model) args.push('--model', model);
    return args;
  }

  /**
   * Vision path. The CLI's `-p` text prompt cannot carry an image, so image
   * calls go through the `stream-json` transport: a single user message whose
   * content is the image block(s) followed by the text prompt, written to
   * stdin. `--json-schema` still enforces the structured envelope, which the
   * CLI returns as `structured_output` on the terminal `result` event.
   *
   * Verified against Claude Code CLI 2.1.x: image content blocks are read and
   * `structured_output` conforms to the supplied schema.
   */
  private runClaudeVision(
    prompt: string,
    images: AnalysisImage[],
    jsonSchema: object,
    model?: string
  ): Promise<{
    content: unknown;
    usage?: { input_tokens: number; output_tokens: number };
    model?: string;
  }> {
    const content = [
      ...images.map((img) => ({
        type: 'image' as const,
        source:
          img.base64 !== undefined
            ? {
                type: 'base64' as const,
                media_type: img.mediaType ?? 'image/png',
                data: img.base64,
              }
            : { type: 'url' as const, url: img.url ?? '' },
      })),
      { type: 'text' as const, text: prompt },
    ];
    const userMessage = JSON.stringify({ type: 'user', message: { role: 'user', content } });

    const args = [
      '--print',
      '--input-format',
      'stream-json',
      '--output-format',
      'stream-json',
      '--verbose',
      '--json-schema',
      JSON.stringify({ type: 'object', ...jsonSchema }),
      ...ISOLATION_ARGS,
    ];
    if (model) args.push('--model', model);

    return this.runClaudeStream(args, `${userMessage}\n`);
  }

  /** `spawn`'s `timeout` option kills the child with SIGTERM and says nothing else. */
  private killedMessage(signal: NodeJS.Signals | null): string {
    return signal === 'SIGTERM'
      ? `Claude CLI was stopped by SIGTERM, most likely its ${this.timeoutMs} ms timeout`
      : `Claude CLI was stopped by ${signal ?? 'an unknown signal'}`;
  }

  private runClaude(args: string[]): Promise<{
    content: unknown;
    usage?: { input_tokens: number; output_tokens: number };
    model?: string;
  }> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.command, args, {
        env: process.env,
        timeout: this.timeoutMs,
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString();
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });

      child.on('error', (err) => {
        reject(new Error(`Claude CLI failed to spawn: ${err.message}`));
      });

      // 'close', not 'exit': Node may emit 'exit' before the stdout pipe has
      // drained, so parsing on 'exit' can see an empty/partial buffer (#2231).
      child.on('close', (code, signal) => {
        if (code === null) {
          reject(new Error(this.killedMessage(signal)));
          return;
        }
        if (code !== 0) {
          reject(
            new Error(`Claude CLI exited with code ${code}: ${stderr.trim() || stdout.trim()}`)
          );
          return;
        }

        try {
          const parsed = JSON.parse(stdout) as Record<string, unknown>;
          // Claude Code CLI 2.1.x with --output-format json --json-schema returns
          // { type: 'result', result: '<natural-language summary string>',
          //   structured_output: { ...schema-conforming object... }, usage, model, ... }.
          // coerceStructuredContent prefers structured_output, tolerates a JSON-or-
          // prose `result`, salvages embedded JSON, and — crucially — NEVER throws on
          // a chatty reply: it returns the raw prose so analyze() runs its mechanical
          // schema check and fires one corrective retry instead of hard-failing here.
          const usage = parsed.usage as { input_tokens: number; output_tokens: number } | undefined;
          resolve({
            content: coerceStructuredContent(parsed),
            ...(usage ? { usage } : {}),
            ...(typeof parsed.model === 'string' ? { model: parsed.model } : {}),
          });
        } catch (err) {
          const stdoutSnippet = stdout.slice(0, 500);
          const stderrSnippet = stderr.slice(0, 500);
          reject(
            new Error(
              `Failed to parse Claude CLI output: ${err instanceof Error ? err.message : String(err)}. ` +
                `stdout (first 500 chars): ${JSON.stringify(stdoutSnippet)}. ` +
                `stderr (first 500 chars): ${JSON.stringify(stderrSnippet)}`
            )
          );
        }
      });

      guardChildStdin(child.stdin, (e) =>
        reject(new Error(`Claude CLI stdin write failed: ${e.message}`))
      );
      child.stdin.end();
    });
  }

  /**
   * Run the CLI in `stream-json` transport, writing `stdinPayload` to stdin
   * and reading newline-delimited JSON events from stdout. Resolves from the
   * terminal `result` event, preferring `structured_output` (schema-conforming
   * object) over the `result` string (JSON-encoded fallback for older CLIs).
   */
  private runClaudeStream(
    args: string[],
    stdinPayload: string
  ): Promise<{
    content: unknown;
    usage?: { input_tokens: number; output_tokens: number };
    model?: string;
  }> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.command, args, { env: process.env, timeout: this.timeoutMs });

      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString();
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });
      child.on('error', (err) => {
        reject(new Error(`Claude CLI failed to spawn: ${err.message}`));
      });
      // 'close', not 'exit': Node may emit 'exit' before the stdout pipe has
      // drained, so parsing on 'exit' can see an empty/partial buffer (#2231).
      child.on('close', (code, signal) => {
        if (code === null) {
          reject(new Error(this.killedMessage(signal)));
          return;
        }
        if (code !== 0) {
          reject(
            new Error(`Claude CLI exited with code ${code}: ${stderr.trim() || stdout.trim()}`)
          );
          return;
        }
        // Find the terminal `result` event among the newline-delimited stream.
        let resultEvent: Record<string, unknown> | undefined;
        for (const line of stdout.split('\n')) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const ev = JSON.parse(trimmed) as Record<string, unknown>;
            if (ev.type === 'result') resultEvent = ev;
          } catch {
            /* ignore non-JSON lines */
          }
        }
        if (!resultEvent) {
          reject(
            new Error(
              `Claude CLI stream produced no result event. stdout (first 500): ${JSON.stringify(
                stdout.slice(0, 500)
              )}. stderr (first 500): ${JSON.stringify(stderr.slice(0, 500))}`
            )
          );
          return;
        }
        try {
          const content = coerceStructuredContent(resultEvent);
          const usage = resultEvent.usage as
            | { input_tokens: number; output_tokens: number }
            | undefined;
          resolve({
            content,
            ...(usage ? { usage } : {}),
            ...(typeof resultEvent.model === 'string' ? { model: resultEvent.model } : {}),
          });
        } catch (err) {
          reject(
            new Error(
              `Failed to parse Claude CLI structured output: ${
                err instanceof Error ? err.message : String(err)
              }.`
            )
          );
        }
      });

      guardChildStdin(child.stdin, (e) =>
        reject(new Error(`Claude CLI stdin write failed: ${e.message}`))
      );
      child.stdin.write(stdinPayload);
      child.stdin.end();
    });
  }
}
