// Fixture for the hook-launch tests: a temp repository with installed hooks whose scripts are
// stubs, a temp HOME, and a PATH that holds only the tools the launcher needs. No Node.js is
// reachable unless a test adds one.
import { spawn, spawnSync, type SpawnSyncReturns } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { initHooks } from '../../src/commands/hooks/init';
import { PROFILES, type HookProfile } from '../../src/hooks/profiles';
import { SPAWN_BOUND, spawnSyncOrThrow } from '../e2e/support/spawn-bound';

const TOOLS = ['git', 'dirname', 'cat', 'date', 'mkdir', 'wc'];
const SYSTEM_LOCATIONS = /(try_system_locations\(\) \{\n)[\s\S]*?\n\}/;

/** Prints `RAN:<name>:<stdin length>` and exits with $STUB_EXIT (0 when unset). */
const stub = (name: string) =>
  `let n = 0;
process.stdin.on('data', (d) => (n += d.length)).on('end', () => {
  console.log('RAN:${name}:' + n);
  process.exit(Number(process.env.STUB_EXIT ?? 0));
});
`;

/** The launcher without its system locations: a test machine may have a Node.js in one. */
export function withoutSystemLocations(launcher: string): string {
  const emptied = launcher.replace(SYSTEM_LOCATIONS, '$1  :\n}');
  if (emptied === launcher) throw new Error('launch-hook.sh has no try_system_locations body');
  return emptied;
}

function which(tool: string): string {
  const res = spawnSyncOrThrow('/bin/sh', ['-c', `command -v ${tool}`]);
  return res.stdout.trim();
}

interface Dirs {
  root: string;
  repo: string;
  home: string;
  /** The PATH of every command: the needed tools, and no node. */
  bin: string;
  hooksDir: string;
}

export interface LaunchFixture extends Dirs {
  /** Run a command the way the host does: `sh -c`, with only HOME, PATH and `env` set. */
  run(command: string, input?: string, env?: NodeJS.ProcessEnv): SpawnSyncReturns<string>;
  /** Run a command without waiting, for the parallel case. Resolves with its stdout. */
  start(command: string, input: string): Promise<string>;
  /** Make the real Node.js reachable at `file`. */
  linkNode(file: string): void;
  /** Put a version-manager shim that always exits 1 at `file`. */
  brokenNode(file: string): void;
  /** Put a Node.js at `file` that reports `version` and prints OLD for any script. */
  fakeNode(file: string, version: string): void;
  /** Write `file` as the recorded Node.js of the temp HOME. */
  recordNode(file: string): void;
  /** The installed commands, by hook name. */
  commands(): Record<string, string>;
  cleanup(): void;
}

function makeDirs(): Dirs {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hook-launch-')));
  const repo = path.join(root, 'repo');
  const home = path.join(root, 'home');
  const bin = path.join(root, 'bin');
  for (const dir of [repo, home, bin]) fs.mkdirSync(dir);
  for (const tool of TOOLS) fs.symlinkSync(which(tool), path.join(bin, tool));
  return { root, repo, home, bin, hooksDir: path.join(repo, '.harness', 'hooks') };
}

/** Install the profile's real commands and launcher, with stubs for the hook scripts. */
function installStubbedHooks({ repo, hooksDir }: Dirs, profile: HookProfile): void {
  spawnSyncOrThrow('git', ['init', '-q'], { cwd: repo });
  initHooks({ profile, projectDir: repo });
  for (const name of PROFILES[profile]) {
    fs.writeFileSync(path.join(hooksDir, `${name}.js`), stub(name));
  }
  const launcher = path.join(hooksDir, 'launch-hook.sh');
  if (!fs.existsSync(launcher)) return;
  fs.writeFileSync(launcher, withoutSystemLocations(fs.readFileSync(launcher, 'utf-8')));
}

/** Create `file` anew, with its parent directories. */
function replaceFile(file: string, write: (file: string) => void): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.rmSync(file, { force: true });
  write(file);
}

function startCommand(command: string, input: string, cwd: string, env: NodeJS.ProcessEnv) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn('/bin/sh', ['-c', command], { cwd, env });
    let out = '';
    child.stdout.on('data', (d: Buffer) => (out += d.toString()));
    child.on('error', reject).on('close', () => resolve(out));
    child.stdin.end(input);
  });
}

function installedCommands(repo: string): Record<string, string> {
  const settings = JSON.parse(
    fs.readFileSync(path.join(repo, '.claude', 'settings.json'), 'utf-8')
  ) as { hooks: Record<string, Array<{ hooks: Array<{ command: string }> }>> };
  const entries = Object.values(settings.hooks)
    .flat()
    .flatMap((group) => group.hooks);
  return Object.fromEntries(
    entries.map(({ command }) => [/hooks\/([\w-]+)\.js/.exec(command)![1]!, command])
  );
}

export function createLaunchFixture(profile: HookProfile = 'strict'): LaunchFixture {
  const dirs = makeDirs();
  installStubbedHooks(dirs, profile);
  const baseEnv = { HOME: dirs.home, PATH: dirs.bin };
  return {
    ...dirs,
    run: (command, input = '{"session_id":"s1"}', env = {}) =>
      spawnSync('/bin/sh', ['-c', command], {
        ...SPAWN_BOUND,
        cwd: dirs.repo,
        encoding: 'utf-8',
        input,
        env: { ...baseEnv, ...env },
      }),
    start: (command, input) => startCommand(command, input, dirs.repo, baseEnv),
    linkNode: (file) => replaceFile(file, (f) => fs.symlinkSync(process.execPath, f)),
    brokenNode: (file) =>
      replaceFile(file, (f) => fs.writeFileSync(f, '#!/bin/sh\nexit 1\n', { mode: 0o755 })),
    fakeNode: (file, version) =>
      replaceFile(file, (f) =>
        fs.writeFileSync(
          f,
          `#!/bin/sh\n[ "$1" = --version ] && { echo ${version}; exit 0; }\necho OLD\n`,
          { mode: 0o755 }
        )
      ),
    recordNode: (file) =>
      replaceFile(path.join(dirs.home, '.harness', 'node-path'), (f) =>
        fs.writeFileSync(f, `${file}\n`)
      ),
    commands: () => installedCommands(dirs.repo),
    cleanup: () => fs.rmSync(dirs.root, { recursive: true, force: true }),
  };
}
