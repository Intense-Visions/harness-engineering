import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { checkHookLaunch } from '../../src/commands/doctor-hook-launch';
import { initHooks } from '../../src/commands/hooks/init';
import { outdatedHookCommands } from '../../src/commands/hooks/init';
import { NODE_PATH_RECOVERY } from '../../src/hooks/node-path';
import { spawnSyncOrThrow } from '../e2e/support/spawn-bound';
import {
  createLaunchFixture,
  withoutSystemLocations,
  type LaunchFixture,
} from '../hooks/launch-fixture';

const SHIPPED = fs.readFileSync(path.resolve(__dirname, '../../src/hooks/launch-hook.sh'), 'utf-8');

describe.skipIf(process.platform === 'win32')('checkHookLaunch', () => {
  let fx: LaunchFixture;
  const launcherFile = () => path.join(fx.hooksDir, 'launch-hook.sh');
  const settingsFile = () => path.join(fx.repo, '.claude', 'settings.json');
  const check = () =>
    checkHookLaunch(fx.repo, {
      homeDir: fx.home,
      searchPath: fx.bin,
      launcher: withoutSystemLocations(SHIPPED),
    });
  const recordWorkingNode = () => {
    const node = path.join(fx.root, 'custom', 'node');
    fx.linkNode(node);
    fx.recordNode(node);
  };
  const writeCommands = (commands: string[]) =>
    fs.writeFileSync(
      settingsFile(),
      JSON.stringify({
        hooks: {
          PreToolUse: commands.map((command) => ({
            matcher: 'Bash',
            hooks: [{ type: 'command', command }],
          })),
        },
      })
    );

  beforeEach(() => {
    fx = createLaunchFixture('minimal');
  });
  afterEach(() => fx.cleanup());

  it('passes when every command starts', () => {
    recordWorkingNode();
    expect(check()).toEqual([
      {
        name: 'hook-launch',
        status: 'pass',
        message: 'All 2 hook commands start under a minimal PATH',
      },
    ]);
  });

  it('fails with the recovery command when no Node.js is found, and leaves no failure log', () => {
    const [result, ...rest] = check();
    expect(result).toMatchObject({ status: 'fail', fix: `Run: ${NODE_PATH_RECOVERY}` });
    expect(result!.message).toContain('block-no-verify, autonomy-guard');
    expect(rest).toEqual([]);
  });

  it.each(outdatedHookCommands('block-no-verify'))('outdated command: %s', (old) => {
    writeCommands([old]);
    expect(check()[0]).toMatchObject({
      status: 'fail',
      fix: 'Run: harness hooks init --profile minimal',
    });
    fx.linkNode(path.join(fx.bin, 'node'));
    expect(check()[0]).toMatchObject({
      status: 'warn',
      fix: 'Run: harness hooks init --profile minimal',
    });
    initHooks({ profile: 'minimal', projectDir: fx.repo, force: true });
    fs.writeFileSync(launcherFile(), withoutSystemLocations(SHIPPED));
    expect(check()[0]!.status).toBe('pass');
  });

  it.each([
    ['CRLF line endings', SHIPPED.replaceAll('\n', '\r\n')],
    ['a merge conflict', `<<<<<<< HEAD\n${SHIPPED}=======\n>>>>>>> theirs\n`],
    ['a cut-off end', SHIPPED.slice(0, SHIPPED.length / 2)],
    ['no content', ''],
  ])('fails for a launcher with %s', (_damage, text) => {
    recordWorkingNode();
    fs.writeFileSync(launcherFile(), text);
    expect(check()[0]).toMatchObject({
      status: 'fail',
      message: expect.stringContaining('is damaged'),
      fix: 'Run: harness hooks init --profile minimal --force',
    });
  });

  it('names the hooks whose script is missing', () => {
    recordWorkingNode();
    fs.rmSync(path.join(fx.hooksDir, 'block-no-verify.js'));
    expect(check()[0]!.message).toContain('does nothing: block-no-verify)');
  });

  it.each([
    ['differs', () => fs.writeFileSync(launcherFile(), `: > "$HOME/ran"\n${SHIPPED}`)],
    ['is missing', () => fs.rmSync(launcherFile())],
  ])('warns when the launcher %s, and does not run it', (what, change) => {
    recordWorkingNode();
    fx.linkNode(path.join(fx.bin, 'node'));
    change();
    expect(check()[0]).toMatchObject({ status: 'warn', message: expect.stringContaining(what) });
    expect(fs.existsSync(path.join(fx.home, 'ran'))).toBe(false);
  });

  it('names the re-init command when the launcher is missing and node is not on PATH', () => {
    recordWorkingNode(); // only the launcher reads the record, so recording again cannot help
    fs.rmSync(launcherFile());
    expect(check()[0]).toMatchObject({
      status: 'fail',
      fix: 'Run: harness hooks init --profile minimal',
    });
  });

  it('names the main checkout when that is where the launcher is missing', () => {
    const git = (...args: string[]) =>
      spawnSyncOrThrow('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
        cwd: fx.repo,
      });
    git('add', '.claude');
    git('-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'settings');
    const linked = path.join(fx.root, 'linked');
    git('worktree', 'add', '-q', linked);
    fs.rmSync(launcherFile());
    const [result] = checkHookLaunch(linked, { homeDir: fx.home, searchPath: fx.bin });
    expect(result).toMatchObject({
      status: 'fail',
      fix: `In ${fx.repo}, run: harness hooks init --profile minimal`,
    });
  });

  it('is info when the temporary directory cannot be used', () => {
    vi.stubEnv('TMPDIR', path.join(fx.root, 'gone'));
    try {
      expect(check()[0]).toMatchObject({
        status: 'info',
        message: expect.stringContaining('ENOENT'),
      });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('fails for an old command that starts on a Node.js too old for the hooks', () => {
    writeCommands([outdatedHookCommands('block-no-verify')[0]!]);
    const node = path.join(fx.bin, 'node');
    // A real Node.js that reports an old version to the stub.
    fs.writeFileSync(
      node,
      `#!/bin/sh\nexec "${process.execPath}" --import 'data:text/javascript,Object.defineProperty(process.versions,"node",{value:"14.21.3"})' "$@"\n`,
      { mode: 0o755 }
    );
    expect(check()[0]!.status).toBe('fail');
  });

  it('treats a script name harness does not ship as a custom command', () => {
    writeCommands(outdatedHookCommands('x'.repeat(300)));
    expect(check()[0]!.status).toBe('info');
  });

  it('never runs a custom command or a real hook script', () => {
    recordWorkingNode();
    const ran = path.join(fx.root, 'ran');
    for (const name of ['block-no-verify', 'autonomy-guard']) {
      fs.writeFileSync(
        path.join(fx.hooksDir, `${name}.js`),
        `import fs from 'node:fs'; fs.writeFileSync('${ran}', '');`
      );
    }
    const settings = JSON.parse(fs.readFileSync(settingsFile(), 'utf-8'));
    const command = `: > ${ran}; node .harness/hooks/custom.js`;
    settings.hooks.PreToolUse.push({ matcher: '*', hooks: [{ type: 'command', command }] });
    fs.writeFileSync(settingsFile(), JSON.stringify(settings));
    expect(check()[0]).toMatchObject({
      status: 'pass',
      message: expect.stringContaining('custom commands, not tested: custom'),
    });
    writeCommands([command]);
    expect(check()[0]!.status).toBe('info');
    expect(fs.existsSync(ran)).toBe(false);
  });

  it.each(['{}', '{ broken', '{"hooks":{"Stop":"x","PreToolUse":[null,{"hooks":"y"}]}}'])(
    'is info for settings without harness entries: %s',
    (text) => {
      fs.writeFileSync(settingsFile(), text);
      expect(check()).toEqual([expect.objectContaining({ status: 'info' })]);
    }
  );

  it('is info outside a git repository', () => {
    fs.rmSync(path.join(fx.repo, '.git'), { recursive: true });
    expect(check()).toEqual([
      expect.objectContaining({
        status: 'info',
        message: expect.stringContaining('outside a git'),
      }),
    ]);
  });

  it('does not call a hook that is only slow unable to start', () => {
    const slow = path.join(fx.root, 'slow', 'node');
    const real = JSON.stringify(process.execPath);
    fs.mkdirSync(path.dirname(slow));
    fs.writeFileSync(slow, `#!/bin/sh\n/bin/sleep 3\nexec ${real} "$@"\n`, { mode: 0o755 });
    fx.recordNode(slow);
    const launcher = withoutSystemLocations(SHIPPED);
    const options = { homeDir: fx.home, searchPath: fx.bin, launcher, batchTimeoutMs: 1500 };
    expect(checkHookLaunch(fx.repo, options)).toEqual([
      {
        name: 'hook-launch',
        status: 'info',
        message:
          'Hook launch not tested for hooks that did not finish in time: block-no-verify, autonomy-guard',
      },
    ]);
  });

  it('warns in a submodule, where the commands find no scripts', () => {
    const gitDir = path.join(fx.root, 'modules', 'sub');
    fs.mkdirSync(path.dirname(gitDir));
    spawnSyncOrThrow('git', ['init', '-q', '--separate-git-dir', gitDir], { cwd: fx.repo });
    expect(check()).toEqual([
      expect.objectContaining({
        status: 'warn',
        message: expect.stringContaining('do nothing in this checkout'),
      }),
    ]);
  });

  it('is info when git does not run under the minimal PATH', () => {
    fs.rmSync(path.join(fx.bin, 'git'));
    expect(check()[0]).toMatchObject({ status: 'info', message: expect.stringContaining('git') });
  });

  it('reports the recorded launch failures', () => {
    for (const command of Object.values(fx.commands())) fx.run(command);
    recordWorkingNode();
    expect(check()[1]).toMatchObject({
      name: 'hook-launch-failures',
      status: 'info',
      message: expect.stringMatching(/^2 recorded .* \d{4}-\d\d-\d\dT/),
    });
  });
});
