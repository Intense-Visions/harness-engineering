import { Command } from 'commander';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { logger } from '../../output/logger';
import { stripHarnessHooks } from '../../hooks/owned-entries';

export interface RemoveResult {
  removed: boolean;
  hooksDir: string;
  settingsCleaned: boolean;
}

/**
 * Core remove logic, extracted for testing.
 */
export function removeHooks(projectDir: string): RemoveResult {
  const hooksDir = path.join(projectDir, '.harness', 'hooks');
  const settingsPath = path.join(projectDir, '.claude', 'settings.json');
  let removed = false;
  let settingsCleaned = false;

  // 1. Remove .harness/hooks/ directory
  if (fs.existsSync(hooksDir)) {
    fs.rmSync(hooksDir, { recursive: true, force: true });
    removed = true;
  }

  // 2. Remove harness-owned hook entries from .claude/settings.json.
  //    The user edits this file too (#1931): their own hook entries, their
  //    other keys and the file itself are not ours to delete.
  if (fs.existsSync(settingsPath)) {
    try {
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'));
      if (
        settings !== null &&
        typeof settings === 'object' &&
        settings.hooks !== null &&
        typeof settings.hooks === 'object' &&
        !Array.isArray(settings.hooks)
      ) {
        const before = JSON.stringify(settings.hooks);
        const userHooks = stripHarnessHooks(settings.hooks);
        if (JSON.stringify(userHooks) !== before) {
          if (Object.keys(userHooks).length === 0) {
            delete settings.hooks;
          } else {
            settings.hooks = userHooks;
          }
          fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + '\n');
          settingsCleaned = true;
        }
      }
    } catch {
      // Malformed settings.json -- leave it alone
    }
  }

  return { removed, hooksDir, settingsCleaned };
}

export function createRemoveCommand(): Command {
  return new Command('remove')
    .description('Remove harness-managed hooks from the current project')
    .action(async (_opts, cmd) => {
      const globalOpts = cmd.optsWithGlobals();
      const projectDir = process.cwd();
      const result = removeHooks(projectDir);

      if (globalOpts.json) {
        console.log(JSON.stringify(result));
        return;
      }

      if (!result.removed && !result.settingsCleaned) {
        logger.info('No harness hooks found to remove.');
        return;
      }

      if (result.removed) {
        logger.success('Removed .harness/hooks/ directory');
      }
      if (result.settingsCleaned) {
        logger.success('Cleaned hook entries from .claude/settings.json');
      }
    });
}
