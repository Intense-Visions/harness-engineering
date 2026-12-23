import { describe, it, expect, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import React from 'react';
import { render } from 'ink';
import type { Orchestrator } from '../orchestrator';
import { Dashboard } from './app';

// review9 on #2808: the CLI that launches the TUI owns stopping the
// orchestrator, exactly once, after the TUI unmounts. The TUI must therefore
// only unmount on 'q'; a stop() of its own made two stops per process.

function fakeStdin(): NodeJS.ReadStream {
  const stdin = new PassThrough() as unknown as NodeJS.ReadStream & { isTTY: boolean };
  stdin.isTTY = true;
  stdin.setRawMode = () => stdin;
  stdin.ref = () => stdin;
  stdin.unref = () => stdin;
  return stdin;
}

function fakeStdout(): NodeJS.WriteStream {
  const out = new PassThrough() as unknown as NodeJS.WriteStream & { columns: number };
  out.columns = 120;
  out.resume();
  return out;
}

function fakeOrchestrator(): { o: Orchestrator; stop: ReturnType<typeof vi.fn> } {
  const bus = new EventEmitter();
  const stop = vi.fn(() => Promise.resolve());
  const o = Object.assign(bus, {
    stop,
    getSnapshot: () => ({
      running: [],
      retryAttempts: [],
      claimed: [],
      tokenTotals: { inputTokens: 0, outputTokens: 0, totalTokens: 0, secondsRunning: 0 },
      maxConcurrentAgents: 1,
      globalCooldownUntilMs: null,
      recentRequestTimestamps: [],
      recentInputTokens: [],
      recentOutputTokens: [],
      maxRequestsPerMinute: 0,
      maxRequestsPerSecond: 0,
      maxInputTokensPerMinute: 0,
      maxOutputTokensPerMinute: 0,
    }),
  }) as unknown as Orchestrator;
  return { o, stop };
}

describe('Dashboard quit key', () => {
  it("'q' unmounts the TUI and leaves stop() to the CLI", async () => {
    const { o, stop } = fakeOrchestrator();
    const stdin = fakeStdin();
    const app = render(React.createElement(Dashboard, { orchestrator: o }), {
      stdin,
      stdout: fakeStdout(),
      stderr: fakeStdout(),
      patchConsole: false,
      exitOnCtrlC: true,
      debug: true,
    });
    let exited = false;
    const done = app.waitUntilExit().then(() => (exited = true));
    await new Promise((r) => setTimeout(r, 50));
    expect(exited).toBe(false);

    stdin.write('q');
    await Promise.race([done, new Promise((r) => setTimeout(r, 2_000))]);
    expect(exited).toBe(true);
    expect(stop).not.toHaveBeenCalled();
  });
});
