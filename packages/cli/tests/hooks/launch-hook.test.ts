import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { checkNodeVersion } from '../../src/utils/node-version';
import { HOOK_SCRIPTS } from '../../src/hooks/profiles';
import { SPAWN_BOUND } from '../e2e/support/spawn-bound';
import { createLaunchFixture, type LaunchFixture } from './launch-fixture';

const RECOVERY = 'mkdir -p ~/.harness && node -p process.execPath > ~/.harness/node-path';
const GUARDS = HOOK_SCRIPTS.filter((h) => h.event === 'PreToolUse').map((h) => h.name);
const OTHERS = HOOK_SCRIPTS.filter((h) => h.event !== 'PreToolUse').map((h) => h.name);
const ALL = HOOK_SCRIPTS.map((h) => h.name);

// POSIX shell semantics: the generated commands need `sh`.
describe.skipIf(process.platform === 'win32')('hook launch', () => {
  let fx: LaunchFixture;
  let commands: Record<string, string>;

  beforeEach(() => {
    fx = createLaunchFixture();
    commands = fx.commands();
  });
  afterEach(() => fx.cleanup());

  it('installs a command for every hook of the strict profile', () => {
    expect(Object.keys(commands).sort()).toEqual([...ALL].sort());
  });

  it.each(ALL)('%s runs when node is not on PATH but ~/.harness/node-path names one', (name) => {
    const node = path.join(fx.root, 'custom', 'node');
    fx.linkNode(node);
    fx.recordNode(node);
    const res = fx.run(commands[name]!);
    expect({ status: res.status, stdout: res.stdout }).toEqual({
      status: 0,
      stdout: `RAN:${name}:19\n`,
    });
  });

  it.each(GUARDS)('%s blocks and says how to recover when there is no Node.js', (name) => {
    const res = fx.run(commands[name]!);
    expect(res.status, res.stderr).toBe(2);
    expect(res.stderr).toContain(RECOVERY);
    expect(res.stderr).toContain(name);
  });

  it.each(OTHERS)('%s lets the work continue when there is no Node.js', (name) => {
    const res = fx.run(commands[name]!);
    expect(res.status, res.stderr).toBe(0);
  });

  describe('finding Node.js', () => {
    const payload = `{"session_id":"s1","pad":"${'x'.repeat(200_000)}"}`;
    const ran = `RAN:block-no-verify:${payload.length}\n`;

    it.each([
      ['nvm', '.nvm/versions/node/v22.1.0/bin/node'],
      ['fnm', '.local/share/fnm/node-versions/v22.1.0/installation/bin/node'],
      ['asdf', '.asdf/installs/nodejs/22.1.0/bin/node'],
      ['mise', '.local/share/mise/installs/node/22.1.0/bin/node'],
      ['nodenv', '.nodenv/versions/22.1.0/bin/node'],
      ['volta', '.volta/bin/node'],
    ])('uses a Node.js that only %s provides', (_manager, file) => {
      fx.linkNode(path.join(fx.home, file));
      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
    });

    it('prefers the highest major version, comparing numbers', () => {
      const nvm = path.join(fx.home, '.nvm/versions/node');
      fx.fakeNode(path.join(nvm, 'v22.1.0/bin/node'), 'v22.1.0');
      fx.fakeNode(path.join(nvm, 'v99.1.0/bin/node'), 'v99.1.0');
      fx.linkNode(path.join(nvm, 'v100.1.0/bin/node'));
      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
    });

    it('tries an older major when the highest one is broken', () => {
      const nvm = path.join(fx.home, '.nvm/versions/node');
      fx.brokenNode(path.join(nvm, 'v24.0.0/bin/node'));
      fx.linkNode(path.join(nvm, 'v22.1.0/bin/node'));
      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
    });

    it('tries the other versions of a major when one is broken', () => {
      const nvm = path.join(fx.home, '.nvm/versions/node');
      fx.brokenNode(path.join(nvm, 'v22.1.0/bin/node'));
      fx.linkNode(path.join(nvm, 'v22.9.0/bin/node'));
      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
    });

    it('accepts a recorded binary with its version in the name', () => {
      const node = path.join(fx.root, 'custom', 'node-22');
      fx.linkNode(node);
      fx.recordNode(node);
      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
    });

    it('skips a recorded path that is gone', () => {
      fx.recordNode(path.join(fx.root, 'gone', 'node'));
      fx.linkNode(path.join(fx.bin, 'node'));
      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
    });

    it('skips shims that exit 1, and the script still gets its full stdin', () => {
      const shim = path.join(fx.root, 'shims', 'node');
      fx.brokenNode(shim);
      fx.recordNode(shim);
      fx.brokenNode(path.join(fx.bin, 'node'));
      fx.linkNode(path.join(fx.home, '.nvm/versions/node/v22.1.0/bin/node'));
      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
    });

    it('does not run a recorded program that is not named node', () => {
      const other = path.join(fx.root, 'node22', 'other');
      fx.fakeNode(other, 'v22.0.0');
      fx.recordNode(other);
      const res = fx.run(commands['block-no-verify']!);
      expect(res.status).toBe(2);
      expect(res.stdout).toBe('');
    });

    it.each(['2', '7'])('keeps exit code %s of a hook that ran', (code) => {
      fx.linkNode(path.join(fx.bin, 'node'));
      const res = fx.run(commands['block-no-verify']!, '{}', { STUB_EXIT: code });
      expect(res.status).toBe(Number(code));
      expect(res.stdout).toBe('RAN:block-no-verify:2\n');
    });

    it('prefers the recorded Node.js to the one on PATH', () => {
      const recorded = path.join(fx.root, 'custom', 'node');
      fx.linkNode(recorded);
      fx.recordNode(recorded);
      fx.fakeNode(path.join(fx.bin, 'node'), 'v22.0.0');
      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
    });

    it('reads a recorded path that ends in CRLF', () => {
      const recorded = path.join(fx.root, 'custom', 'node');
      fx.linkNode(recorded);
      fx.recordNode(`${recorded}\r`);
      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
    });

    it('looks for nvm in NVM_DIR', () => {
      const dir = path.join(fx.root, 'my-nvm');
      fx.linkNode(path.join(dir, 'versions/node/v22.1.0/bin/node'));
      const res = fx.run(commands['block-no-verify']!, payload, { NVM_DIR: dir });
      expect(res.stdout).toBe(ran);
    });

    it('skips a Node.js that is too old for the hooks', () => {
      fx.fakeNode(path.join(fx.bin, 'node'), 'v21.9.9');
      const blocked = fx.run(commands['block-no-verify']!, payload);
      expect({ status: blocked.status, stdout: blocked.stdout }).toEqual({ status: 2, stdout: '' });
      fx.linkNode(path.join(fx.home, '.nvm/versions/node/v22.1.0/bin/node'));
      expect(fx.run(commands['block-no-verify']!, payload).stdout).toBe(ran);
    });

    it('uses a later node on PATH when the first is too old', () => {
      const old = path.join(fx.root, 'old');
      fx.fakeNode(path.join(old, 'node'), 'v20.1.0');
      fx.linkNode(path.join(fx.bin, 'node'));
      const res = fx.run(commands['block-no-verify']!, payload, { PATH: `${old}:${fx.bin}` });
      expect(res.stdout).toBe(ran);
    });

    it('ignores a NODE_OPTIONS that would stop every Node.js', () => {
      fx.linkNode(path.join(fx.bin, 'node'));
      const env = { NODE_OPTIONS: '--require /nonexistent/preload.js' };
      expect(fx.run(commands['block-no-verify']!, payload, env).stdout).toBe(ran);
    });

    it('ignores shell options exported by the host', () => {
      fx.linkNode(path.join(fx.home, '.nvm/versions/node/v22.1.0/bin/node'));
      const env = { SHELLOPTS: 'errexit:noglob:nounset' };
      expect(fx.run(commands['block-no-verify']!, payload, env).stdout).toBe(ran);
    });

    it('lets the hook find the tools beside the Node.js it runs on', () => {
      const node = path.join(fx.home, '.nvm/versions/node/v22.1.0/bin/node');
      fx.linkNode(node);
      fs.writeFileSync(path.join(path.dirname(node), 'npx'), '#!/bin/sh\necho NPX\n', {
        mode: 0o755,
      });
      fs.writeFileSync(
        path.join(fx.hooksDir, 'strict-quality-gate.js'),
        "import { execFileSync } from 'node:child_process';\nprocess.stdout.write(execFileSync('npx'));\n"
      );
      expect(fx.run(commands['strict-quality-gate']!).stdout).toBe('NPX\n');
      // The project's own tool still comes first.
      fs.writeFileSync(path.join(fx.bin, 'npx'), '#!/bin/sh\necho OURS\n', { mode: 0o755 });
      expect(fx.run(commands['strict-quality-gate']!).stdout).toBe('OURS\n');
    });

    it('runs again on the next call once the recovery command was followed', () => {
      expect(fx.run(commands['block-no-verify']!).status).toBe(2);
      const recovery = /^ {2}(mkdir .*)$/m.exec(fx.run(commands['block-no-verify']!).stderr)![1]!;
      const terminal = path.join(fx.root, 'terminal');
      fx.linkNode(path.join(terminal, 'node'));
      const fixed = fx.run(recovery, '', { PATH: `${terminal}:${fx.bin}` });
      expect(fixed.status, fixed.stderr).toBe(0);
      expect(fx.run(commands['block-no-verify']!).status).toBe(0);
    });
  });

  describe('when no Node.js works', () => {
    const log = () => path.join(fx.repo, '.harness', 'metrics', 'hook-launch-failures.jsonl');
    const records = () =>
      fs
        .readFileSync(log(), 'utf-8')
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l) as Record<string, string>);

    it('tells the user once per session, also when hooks run in parallel', async () => {
      const notify = ['quality-warner', 'sentinel-post', 'adoption-tracker', 'cost-tracker'];
      const fire = async (session: string) => {
        const input = JSON.stringify({ session_id: session });
        const out = await Promise.all(notify.map((n) => fx.start(commands[n]!, input)));
        return out.filter((o) => o !== '');
      };
      const first = await fire('one');
      expect(first).toHaveLength(1);
      expect((JSON.parse(first[0]!) as { systemMessage: string }).systemMessage).toContain(
        RECOVERY
      );
      expect(await fire('one')).toHaveLength(0);
      expect(await fire('two')).toHaveLength(1);
    });

    it('a PreCompact hook prints nothing and leaves the notice to the next hook', () => {
      expect(fx.run(commands['pre-compact-state']!).stdout).toBe('');
      expect(fx.run(commands['quality-warner']!).stdout).toContain('systemMessage');
    });

    it('records every failure as one parseable line with a reduced session id', () => {
      fx.run(commands['block-no-verify']!, '{"session_id":"../a\\"b$(x)"}');
      fx.run(commands['quality-warner']!, `{"session_id": "${'y'.repeat(100)}"}`);
      fx.run(commands['pre-compact-state']!, 'not json');
      const at = expect.stringMatching(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/) as string;
      expect(records()).toEqual([
        { at, hook: 'block-no-verify', kind: 'block', session: 'a' },
        { at, hook: 'quality-warner', kind: 'notify', session: 'y'.repeat(64) },
        { at, hook: 'pre-compact-state', kind: 'record', session: '' },
      ]);
    });

    it('does not write through a symbolic link, and the exit code stays the same', () => {
      const outside = path.join(fx.root, 'outside');
      fs.mkdirSync(outside);
      fs.symlinkSync(outside, path.join(fx.repo, '.harness', 'metrics'));
      fs.symlinkSync(outside, path.join(fx.repo, '.harness', 'cache'));
      expect(fx.run(commands['block-no-verify']!).status).toBe(2);
      expect(fx.run(commands['quality-warner']!).status).toBe(0);
      expect(fs.readdirSync(outside)).toEqual([]);
    });

    it('does not write through a symbolic link at the log itself', () => {
      const outside = path.join(fx.root, 'outside.txt');
      fs.writeFileSync(outside, '');
      fs.mkdirSync(path.dirname(log()));
      fs.symlinkSync(outside, log());
      expect(fx.run(commands['block-no-verify']!).status).toBe(2);
      expect(fs.readFileSync(outside, 'utf-8')).toBe('');
    });

    it('stops appending when the log is over 1 MB', () => {
      fs.mkdirSync(path.dirname(log()));
      fs.writeFileSync(log(), 'x'.repeat(1_048_577));
      expect(fx.run(commands['block-no-verify']!).status).toBe(2);
      expect(fs.statSync(log()).size).toBe(1_048_577);
    });

    const conflict = (text: string) => `<<<<<<< HEAD\n${text}=======\n>>>>>>> theirs\n`;
    it.each([
      ['missing', null],
      ['empty', () => ''],
      ['in a merge conflict', conflict],
      ['converted to CRLF', (text: string) => text.replaceAll('\n', '\r\n')],
    ])('a launcher that is %s: a guard needs a usable node on PATH', (_state, damage) => {
      const launcher = path.join(fx.hooksDir, 'launch-hook.sh');
      const text = fs.readFileSync(launcher, 'utf-8');
      if (damage === null) fs.rmSync(launcher);
      else fs.writeFileSync(launcher, damage(text));
      const node = path.join(fx.bin, 'node');
      fx.brokenNode(node);
      expect(fx.run(commands['block-no-verify']!).status).toBe(2);
      fx.linkNode(node);
      expect(fx.run(commands['block-no-verify']!).stdout).toBe('RAN:block-no-verify:19\n');
      fs.rmSync(node);
      const res = fx.run(commands['block-no-verify']!);
      expect(res.status).toBe(2);
      expect(res.stderr).toContain('run harness hooks init');
      expect(res.stderr).toContain(` in ${fx.repo}, in your own terminal`);
    });
  });
});

describe('launch-hook.sh source', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../src/hooks/launch-hook.sh'),
    'utf-8'
  );

  it('has LF line endings', () => {
    expect(source).not.toContain('\r');
  });

  it('accepts the Node.js versions the CLI accepts', () => {
    expect(`>=${/^min_major=(\d+)$/m.exec(source)![1]}`).toBe(checkNodeVersion().required);
  });

  // dash and bash 3.2 are the usual /bin/sh; macOS can be set to use zsh.
  const shells: Array<[string, string[]]> = [
    ['/bin/dash', []],
    ['/bin/bash', []],
    ['/bin/zsh', ['--emulate', 'sh']],
  ];
  const present = shells.filter(([sh]) => fs.existsSync(sh));
  it.each(present)('parses in %s', (sh, args) => {
    const res = spawnSync(sh, [...args, '-n'], {
      ...SPAWN_BOUND,
      input: source,
      encoding: 'utf-8',
    });
    expect({ status: res.status, stderr: res.stderr }).toEqual({ status: 0, stderr: '' });
  });

  it.each(present)('%s rejects the file when it is cut off at any line', (sh, args) => {
    const lines = source.split('\n');
    const parsed = [2, 20, 30, 80, 130, 180, lines.length - 2].filter((n) => {
      const input = `${lines.slice(0, n).join('\n')}\n`;
      return spawnSync(sh, [...args, '-n'], { ...SPAWN_BOUND, input }).status === 0;
    });
    expect(parsed).toEqual([]);
  });
});
