import { describe, it, expect, vi, afterEach } from 'vitest';
import { quitDashboard } from './quit';

// The TUI's quit key called stop() without awaiting it and unmounted at once;
// the CLI exits when the TUI unmounts, so everything stop() does after its first
// await (the tick drain) never ran.
describe('quitDashboard', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('unmounts only after stop() resolves', async () => {
    let release!: () => void;
    const stop = vi.fn(() => new Promise<void>((r) => (release = r)));
    const exit = vi.fn();
    const quitting = quitDashboard({ stop }, exit);
    await Promise.resolve();
    await Promise.resolve();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(exit).not.toHaveBeenCalled();
    release();
    await quitting;
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('unmounts after the bound when stop() hangs', async () => {
    vi.useFakeTimers();
    const exit = vi.fn();
    const quitting = quitDashboard({ stop: () => new Promise<void>(() => {}) }, exit, 500);
    await vi.advanceTimersByTimeAsync(499);
    expect(exit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await quitting;
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('unmounts when stop() rejects', async () => {
    const exit = vi.fn();
    await quitDashboard({ stop: () => Promise.reject(new Error('boom')) }, exit);
    expect(exit).toHaveBeenCalledTimes(1);
  });
});
