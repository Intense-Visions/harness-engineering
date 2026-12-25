/**
 * Imported by the bins in place of `dotenv/config`, right after
 * `./launch-env`: loads the project's `.env` through {@link loadProjectDotenv},
 * which never loads a variable that loads code, changes TLS trust or configures
 * git or npm from it. Takes the same `DOTENV_CONFIG_*` options `dotenv/config` does.
 */
import type { DotenvConfigOptions } from 'dotenv';
import { loadProjectDotenv, skippedDotenvNotice } from '../env/project-dotenv';

/** The options `dotenv/config` reads from the environment, passed as it passes them (strings). */
function envOptions(env: NodeJS.ProcessEnv): Omit<DotenvConfigOptions, 'processEnv'> {
  const names = {
    DOTENV_CONFIG_ENCODING: 'encoding',
    DOTENV_CONFIG_PATH: 'path',
    DOTENV_CONFIG_QUIET: 'quiet',
    DOTENV_CONFIG_DEBUG: 'debug',
    DOTENV_CONFIG_OVERRIDE: 'override',
    DOTENV_CONFIG_DOTENV_KEY: 'DOTENV_KEY',
  } as const;
  const options: Record<string, string> = {};
  for (const [variable, option] of Object.entries(names)) {
    const value = env[variable];
    if (value != null) options[option] = value;
  }
  return options as Omit<DotenvConfigOptions, 'processEnv'>;
}

const notice = skippedDotenvNotice(loadProjectDotenv(envOptions(process.env)).skipped);
if (notice) process.stderr.write(notice);

export {};
