import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { readHookLaunchFailures } from '../hooks/launch-failures';
import { NODE_PATH_RECOVERY } from '../hooks/node-path';
import { HOOK_LAUNCHER_FILE } from '../hooks/support-files';
import type { CheckResult } from './doctor-types';
import { buildHookCommand, outdatedHookCommands, resolveHookSourceDir } from './hooks/init';
import { listHooks } from './hooks/list';
import { isHarnessHookEntry } from './hooks/owned-entries';

/**
 * The `hook-launch` check: does each installed hook command start its script when
 * the host gives it a minimal PATH?
 *
 * The commands run in a throwaway repository whose hook scripts are stubs, so no
 * real hook runs. Only commands and launchers identical to ones this CLI
 * generates are run: the settings file belongs to the project being inspected,
 * and doctor must not execute text from it.
 */

const NAME = 'hook-launch';
const MINIMAL_PATH = '/usr/bin:/bin:/usr/sbin:/sbin';
const SPAWN_LIMITS = { timeout: 15_000, killSignal: 'SIGKILL', encoding: 'utf-8' } as const;

/** Overridable for tests: a test machine may have a Node.js in a system location. */
export interface HookLaunchOptions {
  homeDir?: string;
  searchPath?: string;
  /** Source of the shipped launcher. */
  launcher?: string;
}

type CommandState = 'current' | 'outdated' | 'custom';

interface InstalledCommand {
  name: string;
  command: string;
  state: CommandState;
}

function classify(command: string): InstalledCommand {
  const name = /\.harness\/hooks\/([\w.-]+)\.js/.exec(command)?.[1] ?? 'unknown';
  let state: CommandState = 'custom';
  if (command === buildHookCommand(name)) state = 'current';
  else if (outdatedHookCommands(name).includes(command)) state = 'outdated';
  return { name, command, state };
}

/** Every distinct harness command in `.claude/settings.json`; none when it cannot be read. */
function readInstalledCommands(cwd: string): InstalledCommand[] {
  let hooks: unknown;
  try {
    const file = path.join(cwd, '.claude', 'settings.json');
    hooks = (JSON.parse(fs.readFileSync(file, 'utf-8')) as { hooks?: unknown } | null)?.hooks;
  } catch {
    return [];
  }
  if (typeof hooks !== 'object' || hooks === null) return [];
  const entries = Object.values(hooks)
    .flat()
    .flatMap((group: { hooks?: unknown } | null) => group?.hooks ?? [])
    .filter(isHarnessHookEntry) as Array<{ command: string }>;
  return [...new Set(entries.map((e) => e.command))].map(classify);
}

/** The checkout whose `.harness/` the commands use: the main one, also from a linked worktree. */
function mainCheckout(cwd: string): string {
  const args = ['rev-parse', '--path-format=absolute', '--git-common-dir'];
  const res = spawnSync('git', args, { ...SPAWN_LIMITS, cwd });
  return res.status === 0 ? path.dirname(res.stdout.trim()) : cwd;
}

/**
 * Names of the commands that did not start their script, or null when git does
 * not work under the minimal PATH, so nothing could be tested.
 */
function findFailing(
  commands: InstalledCommand[],
  launcher: string | null,
  options: Required<Pick<HookLaunchOptions, 'homeDir' | 'searchPath'>>
): string[] | null {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-doctor-hooks-'));
  const env = { HOME: options.homeDir, PATH: options.searchPath };
  const sh = (command: string) =>
    spawnSync('/bin/sh', ['-c', command], { ...SPAWN_LIMITS, cwd: repo, env, input: '{}' });
  try {
    const probe = 'git init -q . && git rev-parse --path-format=absolute --git-common-dir';
    if (sh(probe).status !== 0) return null;
    const hooksDir = path.join(repo, '.harness', 'hooks');
    fs.mkdirSync(hooksDir, { recursive: true });
    if (launcher !== null) fs.writeFileSync(path.join(hooksDir, HOOK_LAUNCHER_FILE), launcher);
    const marker = (name: string) => `harness-hook-started:${name}`;
    for (const { name } of commands) {
      const stub = `console.log(${JSON.stringify(marker(name))});\n`;
      fs.writeFileSync(path.join(hooksDir, `${name}.js`), stub);
    }
    return commands
      .filter(({ name, command }) => !(sh(command).stdout ?? '').includes(marker(name)))
      .map(({ name }) => name);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
}

type LauncherState = 'missing' | 'crlf' | 'differs' | 'shipped';

function launcherState(root: string, shipped: string): LauncherState {
  let installed: string;
  try {
    installed = fs.readFileSync(path.join(root, '.harness', 'hooks', HOOK_LAUNCHER_FILE), 'utf-8');
  } catch {
    return 'missing';
  }
  if (installed.includes('\r')) return 'crlf';
  return installed === shipped ? 'shipped' : 'differs';
}

const info = (message: string): CheckResult => ({ name: NAME, status: 'info', message });

function checkCommands(
  commands: InstalledCommand[],
  root: string,
  options: HookLaunchOptions
): CheckResult {
  const custom = commands.filter((c) => c.state === 'custom').map((c) => c.name);
  const note = custom.length > 0 ? ` (custom commands, not tested: ${custom.join(', ')})` : '';
  const tested = commands.filter((c) => c.state !== 'custom');
  if (tested.length === 0) return info(`Hook launch not tested${note}`);

  const reinit = `Run: harness hooks init --profile ${listHooks(root).profile ?? 'standard'}`;
  const shipped =
    options.launcher ??
    fs.readFileSync(path.join(resolveHookSourceDir(), HOOK_LAUNCHER_FILE), 'utf-8');
  const launcher = launcherState(root, shipped);
  const outdated = tested.filter((c) => c.state === 'outdated').map((c) => c.name);
  const result = (status: 'fail' | 'warn', message: string, fix: string): CheckResult => ({
    name: NAME,
    status,
    message: message + note,
    fix,
  });

  const failing = findFailing(tested, launcher === 'missing' ? null : shipped, {
    homeDir: options.homeDir ?? os.homedir(),
    searchPath: options.searchPath ?? MINIMAL_PATH,
  });
  if (failing === null) return info('Hook launch not tested: git did not run under a minimal PATH');
  if (failing.length > 0) {
    const message = `Hooks that cannot start when node is not on the host's PATH: ${failing.join(', ')}`;
    // Only the launcher reads the recorded path, so without it recording one does not help.
    const needsInit = launcher === 'missing' || failing.every((name) => outdated.includes(name));
    return result('fail', message, needsInit ? reinit : `Run: ${NODE_PATH_RECOVERY}`);
  }
  if (launcher === 'crlf') {
    const message = `.harness/hooks/${HOOK_LAUNCHER_FILE} has CRLF line endings: sh cannot run it, and every guard blocks every call`;
    return result('fail', message, reinit);
  }
  if (launcher !== 'shipped' && outdated.length < tested.length) {
    const what = launcher === 'missing' ? 'is missing' : 'differs from the one this CLI ships';
    const message = `.harness/hooks/${HOOK_LAUNCHER_FILE} ${what}`;
    return result('warn', message, `${reinit} (add --force if the file was edited by hand)`);
  }
  if (outdated.length > 0) {
    const message = `Hook commands from an earlier CLI version: ${outdated.join(', ')}`;
    return result('warn', message, reinit);
  }
  return {
    name: NAME,
    status: 'pass',
    message: `All ${tested.length} hook commands start under a minimal PATH${note}`,
  };
}

export function checkHookLaunch(cwd: string, options: HookLaunchOptions = {}): CheckResult[] {
  const commands = readInstalledCommands(cwd);
  if (commands.length === 0) return [info('Hook launch not tested: no harness hooks installed')];
  if (process.platform === 'win32') return [info('Hook launch not tested on Windows')];

  const root = mainCheckout(cwd);
  const results = [checkCommands(commands, root, options)];
  const { count, lastAt } = readHookLaunchFailures(root);
  if (count > 0) {
    results.push({
      name: 'hook-launch-failures',
      status: 'info',
      message: `${count} recorded hook launch failure(s), the last at ${lastAt}`,
    });
  }
  return results;
}
