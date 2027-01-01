import { Command } from 'commander';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { recordNodePath } from '../../hooks/node-path';
import { replaceHookCommand } from '../../hooks/owned-entries';
import { HOOK_SCRIPTS } from '../../hooks/profiles';
import { HOOK_LAUNCHER_FILE, supportFilesFor } from '../../hooks/support-files';
import { writeHookFile } from '../../hooks/write-hook-file';
import { logger } from '../../output/logger';
import {
  buildHookCommand,
  hashHookContent,
  isLocallyModified,
  outdatedHookCommands,
  readRecordedHashes,
  resolveHookSourceDir,
  writeHooksGitattributes,
  writeHooksModuleMarker,
} from './init';

const ALIASES: Record<string, string[]> = {
  sentinel: ['sentinel-pre', 'sentinel-post'],
};

export interface AddResult {
  added: string[];
  alreadyInstalled: string[];
  notFound: string[];
  /** The launcher was edited by hand, so it was not refreshed. */
  keptLauncher: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- dynamic JSON settings structure
type JsonObject = Record<string, any>;

function readJson(p: string): JsonObject {
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf-8')) : {};
}

function registerHook(s: JsonObject, ev: string, matcher: string, name: string): void {
  if (!s.hooks[ev]) s.hooks[ev] = [];
  const cmd = buildHookCommand(name);
  if (replaceHookCommand(s.hooks[ev], name, cmd, outdatedHookCommands(name)) === 'absent') {
    s.hooks[ev].push({ matcher, hooks: [{ type: 'command', command: cmd }] });
  }
}

/**
 * Refuse a settings file whose `hooks` value, or the list of an event this
 * call writes to, has a shape there is no way to add an entry to without
 * replacing the user's value. Checked before anything is copied or written.
 */
function assertMergeable(settings: JsonObject, events: string[]): void {
  const hooks = settings.hooks;
  if (hooks === undefined || hooks === null) return;
  if (typeof hooks !== 'object' || Array.isArray(hooks)) {
    throw new Error('.claude/settings.json "hooks" is not an object; fix it before adding a hook');
  }
  for (const ev of events) {
    if (hooks[ev] !== undefined && hooks[ev] !== null && !Array.isArray(hooks[ev])) {
      throw new Error(
        `.claude/settings.json "hooks.${ev}" is not a list; fix it before adding a hook`
      );
    }
  }
}

/**
 * Install or refresh the launcher the generated commands start hooks through,
 * keeping one the adopter edited by hand. Returns true when it was kept.
 */
function installLauncher(srcDir: string, destDir: string): boolean {
  const dest = path.join(destDir, HOOK_LAUNCHER_FILE);
  const profilePath = path.join(destDir, 'profile.json');
  const hashes = readRecordedHashes(profilePath);
  if (fs.existsSync(dest) && isLocallyModified(HOOK_LAUNCHER_FILE, dest, hashes)) return true;
  const content = fs.readFileSync(path.join(srcDir, HOOK_LAUNCHER_FILE));
  writeHookFile(dest, content);
  // Record the hash only beside the others: without them this is not a profile install.
  if (Object.keys(hashes).length === 0) return false;
  const fileHashes = { ...hashes, [HOOK_LAUNCHER_FILE]: hashHookContent(content) };
  const profile = readJson(profilePath);
  writeHookFile(profilePath, JSON.stringify({ ...profile, fileHashes }, null, 2) + '\n');
  return false;
}

export function addHooks(hookName: string, projectDir: string): AddResult {
  const names = ALIASES[hookName] ?? [hookName];
  const result: AddResult = { added: [], alreadyInstalled: [], notFound: [], keptLauncher: false };
  const srcDir = resolveHookSourceDir();
  const destDir = path.join(projectDir, '.harness', 'hooks');

  const claudeDir = path.join(projectDir, '.claude');
  const settingsPath = path.join(claudeDir, 'settings.json');
  const settings = readJson(settingsPath);
  assertMergeable(
    settings,
    names.flatMap((n) => HOOK_SCRIPTS.filter((h) => h.name === n).map((h) => h.event))
  );
  if (!settings.hooks) settings.hooks = {};

  fs.mkdirSync(destDir, { recursive: true });
  // Declare the hooks dir as ESM so Node doesn't reparse each copied .js hook
  // and warn (MODULE_TYPELESS_PACKAGE_JSON) in CommonJS-default adopters.
  writeHooksModuleMarker(destDir);
  writeHooksGitattributes(destDir);
  result.keptLauncher = installLauncher(srcDir, destDir);
  fs.mkdirSync(claudeDir, { recursive: true });

  for (const name of names) {
    const def = HOOK_SCRIPTS.find((h) => h.name === name);
    if (!def) {
      result.notFound.push(name);
      continue;
    }
    const src = path.join(srcDir, `${name}.js`);
    const dest = path.join(destDir, `${name}.js`);

    if (fs.existsSync(dest)) {
      result.alreadyInstalled.push(name);
    } else if (!fs.existsSync(src)) {
      result.notFound.push(name);
      continue;
    } else {
      writeHookFile(dest, fs.readFileSync(src));
      result.added.push(name);
    }
    registerHook(settings, def.event, def.matcher, name);
  }

  // Ship shared support modules (e.g. format-check.js) for any added hook that
  // imports a sibling. Always (re)copy so a freshly added hook resolves even if
  // a prior partial install left the support file missing.
  for (const supportFile of supportFilesFor(names)) {
    const src = path.join(srcDir, supportFile);
    const dest = path.join(destDir, supportFile);
    if (fs.existsSync(src)) {
      writeHookFile(dest, fs.readFileSync(src));
    }
  }

  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n');
  return result;
}

export function createAddCommand(): Command {
  return new Command('add')
    .argument('<hook-name>', 'Hook name or alias (e.g., sentinel)')
    .description('Add a hook without changing the profile')
    .action(async (hookName: string, _opts: unknown, cmd: Command) => {
      const projectDir = process.cwd();
      try {
        const res = addHooks(hookName, projectDir);
        recordNodePath();
        if (cmd.optsWithGlobals().json) {
          console.log(JSON.stringify(res));
          return;
        }
        if (res.notFound.length > 0) {
          logger.error(`Unknown hook(s): ${res.notFound.join(', ')}`);
          logger.info(`Available: ${HOOK_SCRIPTS.map((h) => h.name).join(', ')}`);
          logger.info(`Aliases: ${Object.keys(ALIASES).join(', ')}`);
          process.exit(2);
        }
        if (res.keptLauncher) {
          logger.warn(
            `Preserved a locally modified ${HOOK_LAUNCHER_FILE}. To replace it, run: harness hooks init --force --profile <profile>`
          );
        }
        for (const n of res.added) logger.success(`Added hook: ${n}`);
        for (const n of res.alreadyInstalled) logger.info(`Already installed: ${n}`);
      } catch (err: unknown) {
        logger.error(`Failed to add hook: ${err instanceof Error ? err.message : String(err)}`);
        process.exit(2);
      }
    });
}
