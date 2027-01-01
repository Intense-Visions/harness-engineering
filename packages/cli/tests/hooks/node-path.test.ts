import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { NODE_PATH_RECOVERY, recordNodePath } from '../../src/hooks/node-path';

describe('recordNodePath', () => {
  let home: string;
  const record = () => path.join(home, '.harness', 'node-path');

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'node-path-'));
  });
  afterEach(() => fs.rmSync(home, { recursive: true, force: true }));

  it('writes the running Node.js and replaces an older record', () => {
    fs.mkdirSync(path.join(home, '.harness'));
    fs.writeFileSync(record(), '/old/node\n');
    expect(recordNodePath(home)).toBe(true);
    expect(fs.readFileSync(record(), 'utf-8')).toBe(`${process.execPath}\n`);
  });

  it('ignores a home it cannot write to', () => {
    fs.writeFileSync(path.join(home, '.harness'), 'a file');
    expect(recordNodePath(home)).toBe(false);
  });

  it.each(['/opt/other/bun', '/repo/node_modules/node/bin/node'])(
    'does not record %s',
    (program) => {
      const original = process.execPath;
      process.execPath = program;
      try {
        expect(recordNodePath(home)).toBe(false);
      } finally {
        process.execPath = original;
      }
      expect(fs.existsSync(record())).toBe(false);
    }
  );

  it('keeps the record when the running Node.js is too old for the launcher', () => {
    const original = Object.getOwnPropertyDescriptor(process.versions, 'node')!;
    Object.defineProperty(process.versions, 'node', { ...original, value: '20.15.1' });
    try {
      expect(recordNodePath(home)).toBe(false);
    } finally {
      Object.defineProperty(process.versions, 'node', original);
    }
    expect(fs.existsSync(record())).toBe(false);
  });

  it('the launcher prints the same recovery command', () => {
    const launcher = path.resolve(__dirname, '../../src/hooks/launch-hook.sh');
    expect(fs.readFileSync(launcher, 'utf-8')).toContain(`recover='${NODE_PATH_RECOVERY}'`);
  });
});
