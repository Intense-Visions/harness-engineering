import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { checkHookLaunch } from '../../src/commands/doctor-hook-launch';
import { initHooks, outdatedHookCommands } from '../../src/commands/hooks/init';
import { NODE_PATH_RECOVERY } from '../../src/hooks/node-path';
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

  it('fails for a launcher with carriage returns', () => {
    recordWorkingNode();
    fs.writeFileSync(launcherFile(), SHIPPED.replaceAll('\n', '\r\n'));
    expect(check()[0]).toMatchObject({ status: 'fail', message: expect.stringContaining('CRLF') });
  });

  it.each([
    ['differs', () => fs.appendFileSync(launcherFile(), 'touch "$HOME/ran"\n')],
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

  it('never runs a custom command or a real hook script', () => {
    recordWorkingNode();
    const ran = path.join(fx.root, 'ran');
    for (const name of ['block-no-verify', 'autonomy-guard']) {
      fs.writeFileSync(
        path.join(fx.hooksDir, `${name}.js`),
        `require('fs').writeFileSync('${ran}','')`
      );
    }
    const settings = JSON.parse(fs.readFileSync(settingsFile(), 'utf-8'));
    const command = `touch ${ran}; node .harness/hooks/custom.js`;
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
