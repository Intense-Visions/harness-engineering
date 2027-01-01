import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { readHookLaunchFailures } from '../hooks/launch-failures';
import { NODE_PATH_RECOVERY } from '../hooks/node-path';
import { isHarnessHookEntry } from '../hooks/owned-entries';
import { HOOK_SCRIPTS } from '../hooks/profiles';
import { HOOK_LAUNCHER_FILE } from '../hooks/support-files';
import { REQUIRED_NODE_MAJOR } from '../utils/node-version';
import type { CheckResult } from './doctor-types';
import { buildHookCommand, outdatedHookCommands, resolveHookSourceDir } from './hooks/init';
import { listHooks } from './hooks/list';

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
/** For all hook commands together. Security software can slow every process start. */
const BATCH_TIMEOUT_MS = 60_000;
const SPAWN_LIMITS = { timeout: 15_000, killSignal: 'SIGKILL', encoding: 'utf-8' } as const;

/** Overridable for tests: a test machine may have a Node.js in a system location. */
export interface HookLaunchOptions {
  homeDir?: string;
  searchPath?: string;
  /** Source of the shipped launcher. */
  launcher?: string;
  batchTimeoutMs?: number;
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
  if (!HOOK_SCRIPTS.some((h) => h.name === name)) return { name, command, state };
  if (command === buildHookCommand(name)) state = 'current';
  else if (outdatedHookCommands(name).includes(command)) state = 'outdated';
  return { name, command, state };
}

/** Every distinct harness command in `.claude/settings.json`; none when it cannot be read. */
function readInstalledCommands(cwd: string): InstalledCommand[] {
  let hooks: unknown;
  try {
    const file = path.join(cwd, '.claude', 'settings.json');
    if (!fs.statSync(file).isFile()) return [];
    hooks = (JSON.parse(fs.readFileSync(file, 'utf-8')) as { hooks?: unknown } | null)?.hooks;
  } catch {
    return [];
  }
  if (typeof hooks !== 'object' || hooks === null) return [];
  const entries = Object.values(hooks)
    .flat()
    .flatMap((group: { hooks?: unknown } | null) => group?.hooks ?? [])
    .filter(isHarnessHookEntry);
  return [...new Set(entries.map((e) => e.command))].map(classify);
}

/**
 * The checkout whose `.harness/` the commands use: the main one, also from a linked worktree.
 * Null outside a repository.
 */
function mainCheckout(cwd: string): string | null {
  const args = ['rev-parse', '--path-format=absolute', '--git-common-dir'];
  const res = spawnSync('git', args, { ...SPAWN_LIMITS, cwd });
  return res.status === 0 ? path.dirname(res.stdout.trim()) : null;
}

interface LaunchOutcome {
  /** Commands that ended without starting their script. */
  failing: string[];
  /** Commands still running at the time limit: slow, which is not the same as failing. */
  unfinished: string[];
}

/** Null when git does not work under the minimal PATH, so nothing could be tested. */
function runCommands(
  commands: InstalledCommand[],
  launcher: string | null,
  options: Required<Pick<HookLaunchOptions, 'homeDir' | 'searchPath' | 'batchTimeoutMs'>>
): LaunchOutcome | null {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-doctor-hooks-'));
  const env = { HOME: options.homeDir, PATH: options.searchPath };
  const sh = (command: string, timeout: number = SPAWN_LIMITS.timeout) => {
    const limits = { ...SPAWN_LIMITS, timeout };
    return spawnSync('/bin/sh', ['-c', command], { ...limits, cwd: repo, env, input: '{}' });
  };
  try {
    const probe = 'git init -q . && git rev-parse --path-format=absolute --git-common-dir';
    if (sh(probe).status !== 0) return null;
    const hooksDir = path.join(repo, '.harness', 'hooks');
    fs.mkdirSync(hooksDir, { recursive: true });
    if (launcher !== null) fs.writeFileSync(path.join(hooksDir, HOOK_LAUNCHER_FILE), launcher);
    const marker = (name: string) => `harness-hook-started:${name}`;
    for (const { name } of commands) {
      // An older Node.js may start a hook and then fail to run it, which guards nothing.
      const stub = `if (parseInt(process.versions.node, 10) >= ${REQUIRED_NODE_MAJOR}) console.log(${JSON.stringify(marker(name))});\n`;
      fs.writeFileSync(path.join(hooksDir, `${name}.js`), stub);
    }
    // All at once: each command is a chain of short processes, and doctor should stay quick.
    commands.forEach(({ command }, i) => fs.writeFileSync(path.join(repo, `${i}.cmd`), command));
    const run = '/bin/sh "$c" </dev/null >"$c.out" 2>/dev/null; : >"$c.done"';
    sh(`for c in *.cmd; do { ${run}; } & done; wait`, options.batchTimeoutMs);
    // `done` is read first: a command that ends in between counts as unfinished, not as failing.
    const ended = commands.map((_, i) => fs.existsSync(path.join(repo, `${i}.cmd.done`)));
    const started = commands.map(({ name }, i) => {
      const out = path.join(repo, `${i}.cmd.out`);
      return fs.existsSync(out) && fs.readFileSync(out, 'utf-8').includes(marker(name));
    });
    const names = (keep: (i: number) => boolean) =>
      commands.filter((_, i) => !started[i] && keep(i)).map((c) => c.name);
    return { failing: names((i) => ended[i]!), unfinished: names((i) => !ended[i]) };
  } finally {
    // Commands cut off by the limit may still be writing here.
    fs.rmSync(repo, { recursive: true, force: true, maxRetries: 5 });
  }
}

type LauncherState = 'missing' | 'damaged' | 'differs' | 'shipped';

function launcherState(root: string, shipped: string): LauncherState {
  let installed: string;
  try {
    const file = path.join(root, '.harness', 'hooks', HOOK_LAUNCHER_FILE);
    if (!fs.statSync(file).isFile()) return 'missing';
    installed = fs.readFileSync(file, 'utf-8');
  } catch {
    return 'missing';
  }
  if (installed === shipped) return 'shipped';
  // `-n` only parses: nothing in the file is run. The commands ask the same question.
  const { status } = spawnSync('/bin/sh', ['-n'], { ...SPAWN_LIMITS, input: installed });
  // A null status means no answer in time, which is not a parse error.
  return installed === '' || (status !== null && status !== 0) ? 'damaged' : 'differs';
}

function realPath(dir: string): string {
  try {
    return fs.realpathSync(dir);
  } catch {
    return dir;
  }
}

/** The fix that re-installs the hooks of `dir`, which may not be the directory doctor runs in. */
function reinitCommand(dir: string, cwd: string, profile: string): string {
  const where = realPath(dir) === realPath(cwd) ? 'Run' : `In ${dir}, run`;
  return `${where}: harness hooks init --profile ${profile}`;
}

const scriptPath = (root: string, name: string) =>
  path.join(root, '.harness', 'hooks', `${name}.js`);

const info = (message: string): CheckResult => ({ name: NAME, status: 'info', message });

function checkCommands(
  commands: InstalledCommand[],
  cwd: string,
  root: string,
  options: HookLaunchOptions
): CheckResult {
  const custom = commands.filter((c) => c.state === 'custom').map((c) => c.name);
  const tested = commands.filter((c) => c.state !== 'custom');
  const absent = tested.filter((c) => !fs.existsSync(scriptPath(root, c.name))).map((c) => c.name);
  const note =
    (custom.length > 0 ? ` (custom commands, not tested: ${custom.join(', ')})` : '') +
    (absent.length > 0 ? ` (script missing, so the hook does nothing: ${absent.join(', ')})` : '');
  if (tested.length === 0) return info(`Hook launch not tested${note}`);

  // The commands live in the settings of `cwd`, the launcher in the main checkout.
  const profile = listHooks(root).profile ?? listHooks(cwd).profile ?? 'standard';
  const reinit = reinitCommand(cwd, cwd, profile);
  const reinitRoot = reinitCommand(root, cwd, profile);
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

  if (launcher === 'damaged' && outdated.length < tested.length) {
    const message = `.harness/hooks/${HOOK_LAUNCHER_FILE} is damaged (for example by CRLF line endings or a merge conflict): sh cannot run it, so hooks start only when node is on the host's PATH`;
    return result('fail', message, `${reinitRoot} --force`);
  }

  const outcome = runCommands(tested, launcher === 'missing' ? null : shipped, {
    homeDir: options.homeDir ?? os.homedir(),
    searchPath: options.searchPath ?? MINIMAL_PATH,
    batchTimeoutMs: options.batchTimeoutMs ?? BATCH_TIMEOUT_MS,
  });
  if (outcome === null) return info('Hook launch not tested: git did not run under a minimal PATH');
  const { failing, unfinished } = outcome;
  if (failing.length > 0) {
    const message = `Hooks that cannot start with Node.js ${REQUIRED_NODE_MAJOR} or later under a minimal PATH: ${failing.join(', ')}`;
    // Only the launcher reads the recorded path, so without it recording one does not help.
    if (failing.every((name) => outdated.includes(name))) return result('fail', message, reinit);
    const fix = launcher === 'missing' ? reinitRoot : `Run: ${NODE_PATH_RECOVERY}`;
    return result('fail', message, fix);
  }
  if (launcher !== 'shipped' && outdated.length < tested.length) {
    const what = launcher === 'missing' ? 'is missing' : 'differs from the one this CLI ships';
    const message = `.harness/hooks/${HOOK_LAUNCHER_FILE} ${what}`;
    return result('warn', message, `${reinitRoot} (add --force if the file was edited by hand)`);
  }
  if (outdated.length > 0) {
    const message = `Hook commands from an earlier CLI version: ${outdated.join(', ')}`;
    return result('warn', message, reinit);
  }
  if (unfinished.length > 0) {
    const names = unfinished.join(', ');
    return info(`Hook launch not tested for hooks that did not finish in time: ${names}${note}`);
  }
  return {
    name: NAME,
    status: 'pass',
    message: `All ${tested.length} hook commands start under a minimal PATH${note}`,
  };
}

/** A temporary directory that cannot be used must not end the whole doctor run. */
function checkCommandsOrExplain(...args: Parameters<typeof checkCommands>): CheckResult {
  try {
    return checkCommands(...args);
  } catch (err: unknown) {
    return info(`Hook launch not tested: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function checkHookLaunch(cwd: string, options: HookLaunchOptions = {}): CheckResult[] {
  const commands = readInstalledCommands(cwd);
  if (commands.length === 0) return [info('Hook launch not tested: no harness hooks installed')];
  if (process.platform === 'win32') return [info('Hook launch not tested on Windows')];

  const root = mainCheckout(cwd);
  if (root === null) {
    return [info('Hook launch not tested: the hooks do nothing outside a git repository')];
  }
  if (!fs.existsSync(path.join(root, '.git'))) {
    const message = `Hooks do nothing in this checkout: they look for their scripts beside the repository's .git directory, and a submodule or a worktree of a bare repository has none`;
    return [{ name: NAME, status: 'warn', message }];
  }
  const results = [checkCommandsOrExplain(commands, cwd, root, options)];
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
