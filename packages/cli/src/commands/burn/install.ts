import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import path from 'node:path';

import chalk from 'chalk';
import { Command } from 'commander';

/**
 * Wire the HUD into `~/.claude/settings.json`, replacing the standalone
 * `claude-burn-hud` install.
 *
 * Deliberately additive and reversible: the file is backed up first, unrelated
 * hooks survive, and only entries that point at this HUD (old or new) are
 * touched. The old Python install stays on disk afterwards — a HUD that
 * silently deletes its own predecessor leaves no way back if the replacement
 * misreports.
 */

/** Absolute path to the hot-path binary shipped by @harness-engineering/burn. */
export function resolveHudBinary(): string {
  const require = createRequire(import.meta.url);
  const entry = require.resolve('@harness-engineering/burn');
  return path.join(path.dirname(entry), 'bin', 'burn-hud.mjs');
}

/**
 * `binary` as one word of a shell command. Claude Code runs `statusLine` and
 * hook commands through a shell, so a path holding a space (a home directory
 * like `/Users/Jane Doe`) or a Windows backslash would otherwise be split or
 * unescaped and the HUD would never start. A path of only safe characters is
 * left as it is, so an ordinary install writes the same command it always did.
 *
 * Windows: the quoting is POSIX, which is what Claude Code's Git Bash reads.
 * Under PowerShell (no Git Bash) a quoted path must be invoked as `& '…'`.
 */
export function shellWord(binary: string): string {
  if (/^[\w@%+=:,./-]+$/.test(binary)) return binary;
  return `'${binary.replace(/'/g, `'\\''`)}'`;
}

/** The two hook events this HUD writes to, with the subcommand each runs. */
const HUD_EVENTS = [
  ['SessionStart', 'session-start'],
  ['Stop', 'stop'],
] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** True for one hook entry (`{ type, command }`) that runs either HUD generation. */
function isBurnHudEntry(entry: unknown): boolean {
  return (
    isPlainObject(entry) && typeof entry.command === 'string' && isBurnHudCommand(entry.command)
  );
}

/** The HUD's own entries inside one event's matcher groups, whatever else they hold. */
function burnHudEntries(groups: unknown): { command?: unknown }[] {
  if (!Array.isArray(groups)) return [];
  return groups.flatMap((group) =>
    isPlainObject(group) && Array.isArray(group.hooks)
      ? (group.hooks as unknown[]).filter(isBurnHudEntry).map((h) => h as { command?: unknown })
      : []
  );
}

/**
 * Strip this HUD's entries from one event's matcher groups.
 *
 * The file is the user's global Claude Code configuration, so this HUD owns
 * only the entries it (or its predecessor) wrote. A group is dropped only when
 * stripping emptied it; a group the user left empty (`{ "hooks": [] }`), and a
 * group whose shape is not understood (no `hooks` array, not an object), holds
 * no entry we can prove is ours and is kept exactly as it was.
 */
function stripBurnHudGroups(groups: unknown[]): unknown[] {
  const kept: unknown[] = [];
  for (const group of groups) {
    if (!isPlainObject(group) || !Array.isArray(group.hooks)) {
      kept.push(group);
      continue;
    }
    const entries = group.hooks as unknown[];
    const others = entries.filter((h) => !isBurnHudEntry(h));
    if (others.length === entries.length) kept.push(group);
    else if (others.length > 0) kept.push({ ...group, hooks: others });
  }
  return kept;
}

/**
 * Why `settings` cannot be merged into without discarding something of the
 * user's, or null when it can. A `hooks` value that is not an object, or an
 * event this HUD writes to whose value is not a list, has nowhere to put the
 * HUD's entry: writing one would replace the user's value, so install refuses.
 */
export function unmergeableHooks(settings: Record<string, unknown>): string | null {
  // null is "nothing here", as it was before this check existed: it is
  // replaced by the HUD's entries rather than refused.
  const hooks = settings.hooks;
  if (hooks === undefined || hooks === null) return null;
  if (!isPlainObject(hooks)) return '"hooks" is not an object';
  for (const [event] of HUD_EVENTS) {
    const groups = hooks[event];
    if (groups !== undefined && groups !== null && !Array.isArray(groups)) {
      return `"hooks.${event}" is not a list`;
    }
  }
  return null;
}

/**
 * True for a hook/statusline command belonging to either HUD generation.
 *
 * These are substrings of a shell command already written into settings.json,
 * not paths being constructed — the separator is whatever the user's shell
 * recorded, so `path.join` has nothing to contribute here.
 *
 * Known limit: the match is broad. Any command containing `burn-hud`,
 * `claude-burn` or `.claude/hud/` counts as the HUD's, so a user's own script
 * under `~/.claude/hud/` is treated as the predecessor's and removed. Its only
 * copy is then the `settings.json.bak` written by that install, and the next
 * install overwrites `.bak` with the already-stripped file. It is kept broad because the predecessor's exact
 * file set is not pinned here, and missing one would leave both HUDs running.
 */
function isBurnHudCommand(command: string | undefined): boolean {
  if (!command) return false;
  return (
    // Matches both the bin name (`harness-burn-hud`) and the path it resolves
    // to (`.../bin/burn-hud.mjs`). Matching only the bin name meant a repeat
    // install did not recognise its own entry and stacked a second Stop hook
    // on every run.
    command.includes('burn-hud') ||
    // eslint-disable-next-line @harness-engineering/no-hardcoded-path-separator -- matching a recorded command string, not building a path
    command.includes('.claude/hud/') ||
    command.includes('claude-burn')
  );
}

export interface InstallPlan {
  statusLine: string;
  replaced: string[];
  added: string[];
  /** A statusline belonging to something else, which installing will take over. */
  clobbered: string | null;
}

/**
 * Describe exactly what `install` will do, so the printed plan and the write
 * cannot disagree. A statusline is single-valued: installing one necessarily
 * takes it over, so an unrelated existing command is reported as a clobber
 * rather than quietly overwritten.
 */
export function buildPlan(settings: Record<string, unknown>, binary: string): InstallPlan {
  const replaced: string[] = [];
  const added: string[] = [];
  let clobbered: string | null = null;

  const existingStatus = (settings.statusLine ?? {}) as { command?: string };
  if (isBurnHudCommand(existingStatus.command)) {
    replaced.push(`statusLine: ${existingStatus.command}`);
  } else if (existingStatus.command) {
    clobbered = existingStatus.command;
  } else {
    added.push('statusLine');
  }

  const hooks = isPlainObject(settings.hooks) ? settings.hooks : {};
  for (const [event] of HUD_EVENTS) {
    const mine = burnHudEntries(hooks[event]);
    if (mine.length) replaced.push(`${event}: ${mine.map((h) => String(h.command)).join(', ')}`);
    else added.push(event);
  }

  return { statusLine: `${shellWord(binary)} line`, replaced, added, clobbered };
}

/**
 * Return `settings` with this HUD wired in.
 *
 * Pure and idempotent: every burn-HUD entry (this generation or the previous
 * one) is dropped first and exactly one fresh entry appended, so running the
 * install twice leaves one hook rather than two firing on every turn. Every
 * other group and entry is kept exactly as it was (see `stripBurnHudGroups`).
 * Throws when `unmergeableHooks` reports a reason: there is no way to add the
 * HUD's entry there without discarding the user's value.
 */
export function applySettings(
  settings: Record<string, unknown>,
  binary: string
): Record<string, unknown> {
  const reason = unmergeableHooks(settings);
  if (reason) throw new Error(`cannot merge into settings: ${reason}`);

  const updated: Record<string, unknown> = { ...settings };
  updated.statusLine = { type: 'command', command: `${shellWord(binary)} line` };

  const existing = isPlainObject(settings.hooks) ? settings.hooks : {};
  const hooks: Record<string, unknown> = { ...existing };
  for (const [event, sub] of HUD_EVENTS) {
    const groups = existing[event];
    const kept = Array.isArray(groups) ? stripBurnHudGroups(groups) : [];
    kept.push({ hooks: [{ type: 'command', command: `${shellWord(binary)} ${sub}` }] });
    hooks[event] = kept;
  }
  updated.hooks = hooks;
  return updated;
}

/** `~/.claude/settings.json`, the file `install` writes unless told otherwise. */
function defaultSettingsPath(): string {
  return path.join(homedir(), '.claude', 'settings.json');
}

export function install(dryRun: boolean, settingsPath: string = defaultSettingsPath()): number {
  const binary = resolveHudBinary();
  if (!existsSync(binary)) {
    console.log(chalk.red(`HUD binary not found at ${binary}`));
    console.log(chalk.dim('Run `pnpm build` (from a source checkout) or reinstall the CLI.'));
    return 1;
  }

  let settings: Record<string, unknown> = {};
  if (existsSync(settingsPath)) {
    try {
      settings = JSON.parse(readFileSync(settingsPath, 'utf8')) as Record<string, unknown>;
    } catch {
      // Refuse rather than overwrite: this file holds the user's whole Claude
      // Code configuration, and a parse failure here means we cannot merge
      // safely, not that there is nothing to preserve.
      console.log(chalk.red(`${settingsPath} is not valid JSON — fix it before installing.`));
      return 1;
    }
  }

  const unmergeable = unmergeableHooks(settings);
  if (unmergeable) {
    // Same reason as the parse failure above: writing the HUD's entry here
    // would replace a value of the user's rather than merge into it.
    console.log(chalk.red(`${settingsPath}: ${unmergeable} — fix it before installing.`));
    return 1;
  }

  const plan = buildPlan(settings, binary);
  console.log('');
  console.log(`  ${chalk.bold('burn HUD install')} ${chalk.dim(`→ ${settingsPath}`)}`);
  console.log(`  ${chalk.dim('binary:')} ${binary}`);
  for (const r of plan.replaced) console.log(`  ${chalk.yellow('replace')} ${r}`);
  for (const a of plan.added) console.log(`  ${chalk.green('add')}     ${a}`);
  if (plan.clobbered) {
    console.log(
      `  ${chalk.red('TAKE OVER')} statusLine currently runs something else: ${plan.clobbered}`
    );
    console.log(
      chalk.dim('            a statusline is single-valued; the old command is kept in the backup.')
    );
  }
  if (dryRun) {
    console.log('');
    console.log(chalk.dim('  --dry-run: nothing written.'));
    return 0;
  }

  const updated = applySettings(settings, binary);

  const backupPath = `${settingsPath}.bak`;
  if (existsSync(settingsPath)) copyFileSync(settingsPath, backupPath);
  writeFileSync(settingsPath, JSON.stringify(updated, null, 2) + '\n');

  console.log('');
  console.log(chalk.green('  Installed.') + chalk.dim(` Backup: ${backupPath}`));
  console.log(chalk.dim('  Restart Claude Code to pick up the statusline.'));
  console.log(
    chalk.dim('  The previous ~/.claude/hud install is untouched — remove it once satisfied.')
  );
  console.log('');
  return 0;
}

export function createInstallCommand(): Command {
  return new Command('install')
    .description('Wire the burn HUD statusline and hooks into ~/.claude/settings.json')
    .option('--dry-run', 'show what would change without writing')
    .action((opts: { dryRun?: boolean }) => {
      process.exitCode = install(opts.dryRun === true);
    });
}
