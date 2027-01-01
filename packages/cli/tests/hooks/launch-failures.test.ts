import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { readHookLaunchFailures } from '../../src/hooks/launch-failures';
import { createLaunchFixture } from './launch-fixture';

describe('readHookLaunchFailures', () => {
  let root: string;
  const log = () => path.join(root, '.harness', 'metrics', 'hook-launch-failures.jsonl');

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'launch-failures-'));
    fs.mkdirSync(path.dirname(log()), { recursive: true });
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('is zero without a log', () => {
    expect(readHookLaunchFailures(root)).toEqual({ count: 0, lastAt: null });
  });

  it('does not read a file too large to be the log', () => {
    fs.writeFileSync(log(), '');
    fs.truncateSync(log(), 3 * 1024 * 1024);
    fs.appendFileSync(log(), '\n{"at":"2026-01-01T00:00:00Z"}\n');
    expect(readHookLaunchFailures(root)).toEqual({ count: 0, lastAt: null });
  });

  it('counts records and skips lines that are not records', () => {
    const line = (at: string) => JSON.stringify({ at, hook: 'x', kind: 'block', session: '' });
    fs.writeFileSync(
      log(),
      [line('2026-01-01T00:00:00Z'), 'broken', 'null', line('2026-01-02T00:00:00Z'), ''].join('\n')
    );
    expect(readHookLaunchFailures(root)).toEqual({ count: 2, lastAt: '2026-01-02T00:00:00Z' });
  });

  it.skipIf(process.platform === 'win32')('counts what the launcher wrote', () => {
    const fx = createLaunchFixture('minimal');
    try {
      for (const command of Object.values(fx.commands())) fx.run(command);
      expect(readHookLaunchFailures(fx.repo).count).toBe(2);
    } finally {
      fx.cleanup();
    }
  });
});
