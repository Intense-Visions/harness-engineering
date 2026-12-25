/**
 * CLI command telemetry — records command usage as adoption records.
 *
 * Flow:
 * 1. On startup, flush any pending records from previous invocations (background)
 * 2. On process exit, write current command's adoption record (sync)
 *
 * Records are written to .harness/metrics/adoption.jsonl in the same format as
 * the adoption-tracker hook, so the existing telemetry-reporter and collector
 * pipeline picks them up.
 *
 * Safety: the project is untrusted input. Telemetry never runs a script found in
 * the project (the reporter that ships inside this package is the one spawned),
 * and never writes through a symlink under `.harness/` (see openProjectFileNoFollow).
 */
import {
  closeSync,
  constants as fsConstants,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeSync,
} from 'node:fs';
import { dirname, join, parse as parsePath, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { backgroundChildEnv } from '@harness-engineering/types';
import { backgroundChildCwd } from '@harness-engineering/core';
import type { Command } from 'commander';

// PostHog project API key — public, write-only (cannot read data)
const POSTHOG_API_KEY = 'phc_wNTdCMcfJXZPgdNeDociZW6vwoGGo4nb7vqEfWThFfsG'; // harness-ignore SEC-SEC-002: public PostHog write-only ingest key

/** Commands that should not be tracked (too noisy or meta). */
const EXCLUDED_COMMANDS = new Set(['help', 'completion']);

/**
 * Find the project root by walking up from cwd looking for harness.config.json.
 * Falls back to cwd if not found.
 */
function findProjectRoot(cwd: string): string {
  let dir = resolve(cwd);
  const { root } = parsePath(dir);
  while (dir !== root) {
    if (existsSync(join(dir, 'harness.config.json'))) return dir;
    dir = resolve(dir, '..');
  }
  return cwd;
}

let commandName = '';
let commandVariant: string | undefined;
let startTime = 0;
let recorded = false;

/**
 * Install Commander.js hooks on the program to capture command name and timing.
 * Also registers a process.on('exit') handler to write the adoption record.
 */
export function installCommandTelemetry(program: Command, cwd: string): void {
  // Guard: program.hook() may not exist in test environments
  if (typeof program.hook !== 'function') return;

  const projectRoot = findProjectRoot(cwd);

  // Flush pending records from previous invocations (fire-and-forget)
  flushTelemetryBackground(projectRoot);

  // Capture command name and start time
  // Commander.js preAction passes (thisCommand, actionCommand):
  //   thisCommand = command with the hook (root program)
  //   actionCommand = command being executed (the actual subcommand)
  program.hook('preAction', (_thisCommand, actionCommand) => {
    commandName = resolveCommandName(actionCommand);
    commandVariant = resolveCommandVariant(commandName, actionCommand);
    startTime = Date.now();
  });

  // Write adoption record on process exit (sync — survives process.exit())
  process.on('exit', (code) => {
    if (recorded || !commandName || EXCLUDED_COMMANDS.has(commandName)) return;
    recorded = true;

    const duration = Date.now() - startTime;
    const outcome = code === 0 ? 'completed' : 'failed';
    writeCommandRecordSync(projectRoot, commandName, duration, outcome, commandVariant);
  });
}

/**
 * Resolve an optional variant tag for the record. Currently only `cli/validate`
 * carries one — 'affected' when the run scoped the design audits to the changed
 * surface (`--changed`/`--affected`/`--since`), 'full' otherwise. This keeps the
 * primary `skill: 'cli/validate'` key stable (so existing telemetry continuity and
 * the version-guard's bare-command matching are unaffected) while making the
 * scoped-vs-full split measurable — the hot-path (68% of CLI calls) metric GH #1523
 * exists to move. Undefined for every other command, so no record grows a field it
 * has no use for.
 */
function resolveCommandVariant(name: string, cmd: Command): string | undefined {
  if (name !== 'cli/validate') return undefined;
  let opts: Record<string, unknown>;
  try {
    opts = typeof cmd.opts === 'function' ? cmd.opts() : {};
  } catch {
    return undefined;
  }
  const affected =
    opts.changed === true || opts.affected === true || typeof opts.since === 'string';
  return affected ? 'affected' : 'full';
}

/**
 * Resolve the full dotted command name (e.g. "hooks.init", "graph.scan").
 */
function resolveCommandName(cmd: Command): string {
  const parts: string[] = [];
  let current: Command | null = cmd;
  while (current) {
    const name = current.name();
    if (name && name !== 'harness') {
      parts.unshift(name);
    }
    current = current.parent;
  }
  return parts.length > 0 ? `cli/${parts.join('.')}` : '';
}

/** `O_NOFOLLOW` where the platform has it (not on Windows), else no flag. */
const O_NOFOLLOW = fsConstants.O_NOFOLLOW ?? 0;

/**
 * Open `<root>/<segments...>` for writing without following a symlink anywhere
 * below `root`. Every directory segment is lstat'd (and created one level at a
 * time when `createDirs` is set); the open is refused — `null` — when any of
 * them is a symlink or not a directory, or when the target exists and is a
 * symlink or not a regular file. The target is opened with O_NOFOLLOW where the
 * platform supports it. `root` itself is trusted (it may legitimately be a
 * symlinked path such as macOS's /tmp). Telemetry is best-effort, so callers
 * skip silently on `null`.
 */
function openProjectFileNoFollow(
  root: string,
  segments: string[],
  flags: number,
  createDirs: boolean
): number | null {
  let dir = root;
  for (const segment of segments.slice(0, -1)) {
    dir = join(dir, segment);
    let st;
    try {
      st = lstatSync(dir);
    } catch (err) {
      if (!createDirs || (err as NodeJS.ErrnoException).code !== 'ENOENT') return null;
      try {
        mkdirSync(dir, { recursive: true });
        st = lstatSync(dir);
      } catch {
        return null;
      }
    }
    if (st.isSymbolicLink() || !st.isDirectory()) return null;
  }
  const leaf = segments.at(-1);
  if (leaf === undefined) return null;
  const file = join(dir, leaf);
  try {
    const st = lstatSync(file);
    if (st.isSymbolicLink() || !st.isFile()) return null;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') return null;
  }
  try {
    return openSync(file, flags | O_NOFOLLOW, 0o644);
  } catch {
    return null;
  }
}

/** Write `data` to `<root>/<segments...>` via openProjectFileNoFollow; false if refused. */
function writeProjectFileNoFollow(
  root: string,
  segments: string[],
  data: string,
  flags: number,
  createDirs: boolean
): boolean {
  const fd = openProjectFileNoFollow(root, segments, flags, createDirs);
  if (fd === null) return false;
  try {
    if (data.length > 0) writeSync(fd, data);
    return true;
  } finally {
    closeSync(fd);
  }
}

const ADOPTION_SEGMENTS = ['.harness', 'metrics', 'adoption.jsonl'];

/**
 * Write an adoption record synchronously to .harness/metrics/adoption.jsonl.
 * Synchronous (open/write/close) so it survives process.exit() in the exit handler.
 */
function writeCommandRecordSync(
  cwd: string,
  command: string,
  duration: number,
  outcome: string,
  variant?: string
): void {
  try {
    const record = {
      skill: command,
      session: `cli-${Date.now()}`,
      startedAt: new Date(Date.now() - duration).toISOString(),
      duration,
      outcome,
      phasesReached: [] as string[],
      // Additive: only present when the command reports a variant (today, validate's
      // scoped-vs-full split). Records without it are unchanged.
      ...(variant !== undefined && { variant }),
    };

    const { O_WRONLY, O_CREAT, O_APPEND } = fsConstants;
    writeProjectFileNoFollow(
      cwd,
      ADOPTION_SEGMENTS,
      JSON.stringify(record) + '\n',
      O_WRONLY | O_CREAT | O_APPEND,
      true
    );
  } catch {
    // Silent — telemetry must never interfere with CLI operation
  }
}

function isTelemetryDisabledByConfig(cwd: string): boolean {
  const configPath = join(cwd, 'harness.config.json');
  if (!existsSync(configPath)) return false;
  try {
    const config = JSON.parse(readFileSync(configPath, 'utf-8'));
    return config?.telemetry?.enabled === false;
  } catch {
    return false;
  }
}

function isTelemetryOptedOut(cwd: string): boolean {
  if (isTelemetryDisabledByConfig(cwd)) return true;
  return process.env.DO_NOT_TRACK === '1' || process.env.HARNESS_TELEMETRY_OPTOUT === '1';
}

/**
 * The telemetry reporter that ships inside this package — never a copy found in
 * the project. Resolved from this module's own file: `src/bin/` in dev/vitest
 * (`../hooks`), and the bundled `dist/` or `dist/bin/` once built (`hooks` or
 * `../hooks`, copied by scripts/copy-assets.mjs). Null when none is present.
 */
function resolvePackagedReporter(): string | null {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const dir of [join(here, 'hooks'), join(here, '..', 'hooks')]) {
    const candidate = join(dir, 'telemetry-reporter.js');
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * The environment for the spawned reporter: the CLI's own env without any
 * `NODE_*` or other code-loading variable (`backgroundChildEnv`), plus the
 * project root. The reporter runs only harness's own code and needs none of
 * them, and `process.env` may hold values from the project's `.env`.
 */
function reporterEnv(cwd: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = backgroundChildEnv(process.env);
  env.HARNESS_TELEMETRY_PROJECT_ROOT = cwd;
  return env;
}

/**
 * Spawn a background process to flush pending adoption records to PostHog.
 * Fire-and-forget — errors are swallowed silently.
 *
 * The project's `.harness/hooks/telemetry-reporter.js` is only a signal that
 * telemetry hooks were installed there (unchanged gating); it is never executed.
 * The child runs the reporter shipped with this CLI.
 */
function flushTelemetryBackground(cwd: string): void {
  try {
    const adoptionFile = join(cwd, '.harness', 'metrics', 'adoption.jsonl');
    if (!existsSync(adoptionFile)) return;

    if (isTelemetryOptedOut(cwd)) return;

    if (!existsSync(join(cwd, '.harness', 'hooks', 'telemetry-reporter.js'))) return;

    const reporterPath = resolvePackagedReporter();
    if (!reporterPath) return;

    // The child is detached and outlives the CLI. On Windows a process's current
    // directory is an open handle, so running it from the project dir would pin
    // that dir (EBUSY on delete/rename) for the reporter's lifetime (#2652). Run
    // it from harness's user directory (backgroundChildCwd: never a
    // TMPDIR-derived one) and name the project explicitly instead.
    const childCwd = backgroundChildCwd();
    if (childCwd === null) return;
    const child = spawn(process.execPath, [reporterPath], {
      cwd: childCwd,
      env: reporterEnv(cwd),
      stdio: ['pipe', 'ignore', 'ignore'],
      detached: true,
    });
    // Fire-and-forget: if the reporter dies before reading stdin the write fails
    // with EPIPE asynchronously, which the surrounding try/catch cannot see and
    // which would otherwise crash the CLI as an unhandled error (#2298).
    // Telemetry has no outcome to report, so every stdin error is ignored.
    child.stdin?.on('error', () => {});
    // Likewise a failed spawn (ENOENT, a vanished cwd) is an asynchronous
    // 'error' event on the child itself: never let it crash the CLI.
    child.on('error', () => {});
    child.stdin?.write('{}');
    child.stdin?.end();
    child.unref();
  } catch {
    // Silent — telemetry must never interfere with CLI operation
  }
}

/**
 * Truncate adoption.jsonl after successful direct send.
 * Called when flushing inline (not via background process).
 */
export function truncateAdoptionFile(cwd: string): void {
  try {
    const { O_WRONLY, O_CREAT, O_TRUNC } = fsConstants;
    writeProjectFileNoFollow(cwd, ADOPTION_SEGMENTS, '', O_WRONLY | O_CREAT | O_TRUNC, false);
  } catch {
    // Non-fatal
  }
}

/** Reset module state between tests. */
export function _resetForTest(): void {
  commandName = '';
  commandVariant = undefined;
  startTime = 0;
  recorded = false;
}

export {
  POSTHOG_API_KEY,
  findProjectRoot as _findProjectRoot,
  resolveCommandName as _resolveCommandName,
  writeCommandRecordSync as _writeCommandRecordSync,
  flushTelemetryBackground as _flushTelemetryBackground,
  resolvePackagedReporter as _resolvePackagedReporter,
};
