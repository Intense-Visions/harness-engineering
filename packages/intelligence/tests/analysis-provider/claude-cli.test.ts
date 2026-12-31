import { describe, it, expect, vi, beforeEach } from 'vitest';
import { z } from 'zod';
import { EventEmitter } from 'node:events';

// Build a fake ChildProcess using plain EventEmitters for stdout/stderr
function makeFakeChild() {
  const stdout = new EventEmitter();
  const stderr = new EventEmitter();
  const child = new EventEmitter() as EventEmitter & {
    stdout: EventEmitter;
    stderr: EventEmitter;
    stdin: { end: ReturnType<typeof vi.fn> };
  };
  child.stdout = stdout;
  child.stderr = stderr;
  child.stdin = { end: vi.fn(), on: vi.fn() } as unknown as typeof child.stdin;
  return child;
}

const mockSpawn = vi.fn<(...args: unknown[]) => ReturnType<typeof makeFakeChild>>();
vi.mock('node:child_process', () => ({
  spawn: (...args: unknown[]) => mockSpawn(...args),
}));

import { ClaudeCliAnalysisProvider } from '../../src/analysis-provider/claude-cli.js';
import {
  extractEmbeddedJson,
  coerceStructuredContent,
  buildCorrectionPrompt,
} from '../../src/analysis-provider/structured-output.js';

const testSchema = z.object({
  summary: z.string(),
  score: z.number(),
});

describe('ClaudeCliAnalysisProvider', () => {
  let provider: ClaudeCliAnalysisProvider;

  beforeEach(() => {
    vi.clearAllMocks();
    provider = new ClaudeCliAnalysisProvider();
  });

  function setupChild(stdout: string, exitCode: number, stderr = '') {
    const child = makeFakeChild();
    mockSpawn.mockReturnValueOnce(child);

    // Use setTimeout(0) to ensure the provider has attached its listeners
    setTimeout(() => {
      if (stdout) child.stdout.emit('data', Buffer.from(stdout));
      if (stderr) child.stderr.emit('data', Buffer.from(stderr));
      child.emit('exit', exitCode);
      child.emit('close', exitCode);
    }, 0);

    return child;
  }

  describe('successful analysis', () => {
    it('returns parsed result with token usage and latency', async () => {
      const cliOutput = JSON.stringify({
        result: JSON.stringify({ summary: 'All clear', score: 0.9 }),
        usage: { input_tokens: 200, output_tokens: 80 },
        model: 'claude-sonnet-4-20250514',
      });
      setupChild(cliOutput, 0);

      const response = await provider.analyze({
        prompt: 'Analyze this',
        responseSchema: testSchema,
      });

      expect(response.result).toEqual({ summary: 'All clear', score: 0.9 });
      expect(response.tokenUsage).toEqual({
        inputTokens: 200,
        outputTokens: 80,
        totalTokens: 280,
      });
      expect(response.model).toBe('claude-sonnet-4-20250514');
      expect(response.latencyMs).toBeGreaterThanOrEqual(0);
    });

    it('handles result as object (not string)', async () => {
      const cliOutput = JSON.stringify({
        result: { summary: 'Direct object', score: 0.75 },
        usage: { input_tokens: 100, output_tokens: 50 },
        model: 'claude-haiku-35',
      });
      setupChild(cliOutput, 0);

      const response = await provider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
      });

      expect(response.result).toEqual({ summary: 'Direct object', score: 0.75 });
    });

    it('handles response without result key (uses parsed directly)', async () => {
      const cliOutput = JSON.stringify({ summary: 'Bare object', score: 0.5 });
      setupChild(cliOutput, 0);

      const response = await provider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
      });

      expect(response.result).toEqual({ summary: 'Bare object', score: 0.5 });
    });

    it('prefers structured_output over result (Claude Code CLI 2.1.x envelope)', async () => {
      // Claude Code CLI 2.1.x with --output-format json --json-schema puts the
      // schema-conforming object in `structured_output` and a natural-language
      // summary string in `result`. The older shape (schema-conforming JSON in
      // `result`) was the previous behavior the parser was written against.
      const cliOutput = JSON.stringify({
        type: 'result',
        subtype: 'success',
        result: 'Analyzed the work item and returned structured output. Key takeaway: ...',
        structured_output: { summary: 'From structured_output', score: 0.42 },
        usage: { input_tokens: 100, output_tokens: 50 },
        model: 'claude-opus-4-7',
      });
      setupChild(cliOutput, 0);

      const response = await provider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
      });

      expect(response.result).toEqual({ summary: 'From structured_output', score: 0.42 });
    });

    it('handles missing usage gracefully (defaults to 0)', async () => {
      const cliOutput = JSON.stringify({
        result: { summary: 'ok', score: 1 },
      });
      setupChild(cliOutput, 0);

      const response = await provider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
      });

      expect(response.tokenUsage).toEqual({
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
      });
    });

    it('falls back to default model name when none in response', async () => {
      const cliOutput = JSON.stringify({
        result: { summary: 'ok', score: 1 },
      });
      setupChild(cliOutput, 0);

      const response = await provider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
      });

      expect(response.model).toBe('claude');
    });
  });

  describe('request construction', () => {
    it('passes --print, -p, --output-format json, and --json-schema', async () => {
      const cliOutput = JSON.stringify({
        result: { summary: 'ok', score: 1 },
      });
      setupChild(cliOutput, 0);

      await provider.analyze({
        prompt: 'Analyze this',
        responseSchema: testSchema,
      });

      const args = mockSpawn.mock.calls[0][1] as string[];
      expect(args).toContain('--print');
      expect(args).toContain('-p');
      expect(args).toContain('--output-format');
      expect(args).toContain('json');
      expect(args).toContain('--json-schema');
    });

    it.each([
      ['text', undefined],
      ['image', [{ base64: 'AAAA', mediaType: 'image/png' as const }]],
    ])('keeps project settings, MCP servers and tools out of %s calls', async (_kind, images) => {
      const child = setupChild(
        JSON.stringify({ type: 'result', structured_output: { summary: 'ok', score: 1 } }),
        0
      );
      Object.assign(child.stdin, { write: vi.fn() });

      await provider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
        ...(images ? { images } : {}),
      });

      const args = mockSpawn.mock.calls[0][1] as string[];
      expect(args).toContain('--strict-mcp-config');
      expect(args[args.indexOf('--setting-sources') + 1]).toBe('user');
      expect(args[args.indexOf('--tools') + 1]).toBe('');
    });

    it('combines system prompt with user prompt', async () => {
      const cliOutput = JSON.stringify({
        result: { summary: 'ok', score: 1 },
      });
      setupChild(cliOutput, 0);

      await provider.analyze({
        prompt: 'Analyze this code',
        systemPrompt: 'You are an expert.',
        responseSchema: testSchema,
      });

      const args = mockSpawn.mock.calls[0][1] as string[];
      const promptIndex = args.indexOf('-p');
      const prompt = args[promptIndex + 1];
      expect(prompt).toBe('You are an expert.\n\nAnalyze this code');
    });

    it('passes --model when model is specified', async () => {
      const cliOutput = JSON.stringify({
        result: { summary: 'ok', score: 1 },
      });
      setupChild(cliOutput, 0);

      await provider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
        model: 'claude-opus-4-20250514',
      });

      const args = mockSpawn.mock.calls[0][1] as string[];
      expect(args).toContain('--model');
      expect(args).toContain('claude-opus-4-20250514');
    });

    it('omits --model when no model is specified and no default', async () => {
      const cliOutput = JSON.stringify({
        result: { summary: 'ok', score: 1 },
      });
      setupChild(cliOutput, 0);

      await provider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
      });

      const args = mockSpawn.mock.calls[0][1] as string[];
      expect(args).not.toContain('--model');
    });

    it('uses custom command from constructor', async () => {
      const customProvider = new ClaudeCliAnalysisProvider({
        command: '/usr/local/bin/claude',
      });
      const cliOutput = JSON.stringify({
        result: { summary: 'ok', score: 1 },
      });
      setupChild(cliOutput, 0);

      await customProvider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
      });

      expect(mockSpawn.mock.calls[0][0]).toBe('/usr/local/bin/claude');
    });

    it('uses defaultModel from constructor', async () => {
      const customProvider = new ClaudeCliAnalysisProvider({
        defaultModel: 'claude-haiku-35',
      });
      const cliOutput = JSON.stringify({
        result: { summary: 'ok', score: 1 },
        model: 'claude-haiku-35',
      });
      setupChild(cliOutput, 0);

      await customProvider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
      });

      const args = mockSpawn.mock.calls[0][1] as string[];
      expect(args).toContain('--model');
      expect(args).toContain('claude-haiku-35');
    });

    it('calls stdin.end() to close input', async () => {
      const cliOutput = JSON.stringify({
        result: { summary: 'ok', score: 1 },
      });
      const child = setupChild(cliOutput, 0);

      await provider.analyze({
        prompt: 'test',
        responseSchema: testSchema,
      });

      expect(child.stdin.end).toHaveBeenCalled();
    });
  });

  // #2231: Node may emit a child's 'exit' BEFORE its stdout pipe has drained
  // (documented: "stdio streams might still be open" at 'exit'). Resolving on
  // 'exit' parsed an empty buffer ("Unexpected end of JSON input") — a valid reply
  // lost to scheduling, seen as a flaky macOS CI failure of the comprehend smoke.
  // The provider must wait for 'close' (all stdio drained) before parsing.
  describe('stdout drained after exit (#2231)', () => {
    const good = JSON.stringify({
      type: 'result',
      result: 'done',
      structured_output: { summary: 'late stdout', score: 0.4 },
      usage: { input_tokens: 3, output_tokens: 2 },
    });

    function queueLateStdoutChild(stdout: string): void {
      mockSpawn.mockImplementationOnce(() => {
        const child = makeFakeChild();
        // The vision path writes its stream-json payload to stdin.
        Object.assign(child.stdin, { write: vi.fn() });
        setTimeout(() => {
          child.emit('exit', 0);
          child.stdout.emit('data', Buffer.from(stdout));
          child.emit('close', 0);
        }, 0);
        return child;
      });
    }

    it('text path: parses stdout that arrives after the exit event', async () => {
      queueLateStdoutChild(good);
      const res = await provider.analyze({ prompt: 'x', responseSchema: testSchema });
      expect(res.result).toEqual({ summary: 'late stdout', score: 0.4 });
      expect(mockSpawn).toHaveBeenCalledTimes(1);
    });

    it('vision (stream-json) path: parses a result event that arrives after exit', async () => {
      queueLateStdoutChild(`${good}\n`);
      const res = await provider.analyze({
        prompt: 'x',
        responseSchema: testSchema,
        images: [{ base64: 'AAAA', mediaType: 'image/png' }],
      });
      expect(res.result).toEqual({ summary: 'late stdout', score: 0.4 });
      expect(mockSpawn).toHaveBeenCalledTimes(1);
    });
  });

  describe('error handling', () => {
    it('throws when CLI exits with non-zero code', async () => {
      setupChild('', 1, 'Error: model not found');

      await expect(
        provider.analyze({ prompt: 'test', responseSchema: testSchema })
      ).rejects.toThrow('Claude CLI exited with code 1');
    });

    it('includes stderr in error message', async () => {
      setupChild('', 2, 'permission denied');

      await expect(
        provider.analyze({ prompt: 'test', responseSchema: testSchema })
      ).rejects.toThrow('permission denied');
    });

    it('throws on spawn error (binary not found)', async () => {
      const child = makeFakeChild();
      mockSpawn.mockReturnValueOnce(child);

      setTimeout(() => {
        child.emit('error', new Error('spawn claude ENOENT'));
      }, 0);

      await expect(
        provider.analyze({ prompt: 'test', responseSchema: testSchema })
      ).rejects.toThrow('Claude CLI failed to spawn');
    });

    it('throws when CLI output is invalid JSON', async () => {
      setupChild('not valid json at all', 0);

      await expect(
        provider.analyze({ prompt: 'test', responseSchema: testSchema })
      ).rejects.toThrow('Failed to parse Claude CLI output');
    });

    it('includes stdout and stderr snippets in parse-failure error', async () => {
      // Truncated leading words from `result` (e.g. "Analyzed t...", "Returned s...")
      // were what the previous error reported, with no surrounding context.
      // Including the first 500 chars of both streams makes the next
      // diagnosis a one-log-line affair instead of requiring instrumentation.
      setupChild('Analyzed the work item and returned plain prose, not JSON.', 0, 'auth warning');

      await expect(
        provider.analyze({ prompt: 'test', responseSchema: testSchema })
      ).rejects.toThrow(
        /stdout \(first 500 chars\): "Analyzed the work item.*stderr \(first 500 chars\): "auth warning"/s
      );
    });

    it('throws ZodError when response does not match schema', async () => {
      const cliOutput = JSON.stringify({
        result: { summary: 999, score: 'wrong-type' },
      });
      setupChild(cliOutput, 0);

      await expect(
        provider.analyze({ prompt: 'test', responseSchema: testSchema })
      ).rejects.toThrow();
    });
  });

  describe('mechanical structured-output recovery', () => {
    // Emit per-spawn (not pre-scheduled) so sequential attempts each get their
    // stdout AFTER the provider attaches listeners to that specific spawn.
    function queueChild(stdout: string, exitCode = 0): void {
      mockSpawn.mockImplementationOnce(() => {
        const child = makeFakeChild();
        setTimeout(() => {
          if (stdout) child.stdout.emit('data', Buffer.from(stdout));
          child.emit('exit', exitCode);
          child.emit('close', exitCode);
        }, 0);
        return child;
      });
    }

    it('salvages an embedded JSON object from a chatty prose result (no retry)', async () => {
      queueChild(
        JSON.stringify({
          result: `Sure! Here is the analysis:\n${JSON.stringify({ summary: 'ok', score: 0.5 })}\nHope that helps!`,
          usage: { input_tokens: 10, output_tokens: 5 },
        })
      );
      const res = await provider.analyze({ prompt: 'x', responseSchema: testSchema });
      expect(res.result).toEqual({ summary: 'ok', score: 0.5 });
      expect(mockSpawn).toHaveBeenCalledTimes(1); // salvaged without a retry
    });

    it('shows the model its blunder and recovers on a corrective retry', async () => {
      // Attempt 1: the real failure — narration, no structured_output, no embedded JSON.
      queueChild(
        JSON.stringify({
          result: "I've already called the StructuredOutput tool in my response above.",
          usage: { input_tokens: 100, output_tokens: 20 },
        })
      );
      // Attempt 2: a proper structured object.
      queueChild(
        JSON.stringify({
          structured_output: { summary: 'recovered', score: 0.9 },
          usage: { input_tokens: 120, output_tokens: 30 },
        })
      );

      const res = await provider.analyze({ prompt: 'summarize', responseSchema: testSchema });

      expect(res.result).toEqual({ summary: 'recovered', score: 0.9 });
      expect(mockSpawn).toHaveBeenCalledTimes(2); // one corrective retry
      // usage is summed across both attempts
      expect(res.tokenUsage.totalTokens).toBe(100 + 20 + 120 + 30);
      // the retry prompt showed the model its own rejected output
      const retryArgs = mockSpawn.mock.calls[1]![1] as string[];
      const retryPrompt = retryArgs[retryArgs.indexOf('-p') + 1]!;
      expect(retryPrompt).toContain('YOUR PREVIOUS REPLY WAS REJECTED');
      expect(retryPrompt).toContain('StructuredOutput tool');
    });

    it('throws after one corrective retry still fails (bounded, never loops)', async () => {
      queueChild(JSON.stringify({ result: 'nope, prose again' }));
      queueChild(JSON.stringify({ result: 'still just prose' }));
      await expect(provider.analyze({ prompt: 'x', responseSchema: testSchema })).rejects.toThrow(
        /after one corrective retry/
      );
      expect(mockSpawn).toHaveBeenCalledTimes(2); // exactly one retry, then give up
    });
  });
});

describe('claude-cli structured-output helpers (pure)', () => {
  it('extractEmbeddedJson salvages a balanced object, ignoring braces inside strings', () => {
    expect(extractEmbeddedJson('prefix {"a":"}{","b":1} suffix')).toEqual({ a: '}{', b: 1 });
  });
  it('extractEmbeddedJson returns undefined when no parseable object exists', () => {
    expect(extractEmbeddedJson('just prose, no json here')).toBeUndefined();
  });
  it('coerceStructuredContent prefers structured_output, then salvages, then returns raw prose', () => {
    expect(coerceStructuredContent({ structured_output: { a: 1 }, result: 'x' })).toEqual({ a: 1 });
    expect(coerceStructuredContent({ result: 'noise {"a":2} tail' })).toEqual({ a: 2 });
    expect(coerceStructuredContent({ result: 'pure prose' })).toBe('pure prose');
  });
  it('buildCorrectionPrompt shows the bad output and demands only JSON', () => {
    const p = buildCorrectionPrompt('BASE', 'I narrated instead', '{"schema":true}');
    expect(p).toContain('BASE');
    expect(p).toContain('REJECTED');
    expect(p).toContain('I narrated instead');
    expect(p).toContain('{"schema":true}');
  });
});
