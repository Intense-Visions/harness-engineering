/**
 * The one way harness loads a project's `.env` into `process.env`.
 *
 * A `.env` is a file in the repository, so it may come from anyone who can
 * commit to it. Most of its variables are what it is for (tokens, URLs,
 * NODE_ENV), but a few make every program harness starts load extra code:
 * NODE_OPTIONS and NODE_PATH for each `node` child, LD_PRELOAD and the like for
 * any child at all ({@link CODE_LOADING_ENV_VARS}). Those are never taken from a
 * `.env`: a child gets them only when the person set them in their own
 * environment. Every other variable loads as `dotenv` loads it (an existing
 * value wins unless `override` is set).
 *
 * Imports only `dotenv` and `@harness-engineering/types`, so the bins can run
 * it before the rest of the CLI (and core) is evaluated.
 */
import { config, type DotenvConfigOptions } from 'dotenv';
import { isCodeLoadingEnvVar } from '@harness-engineering/types';

export interface ProjectDotenvResult {
  /** Names read from the file but not loaded because they load code. */
  readonly skipped: readonly string[];
}

/**
 * Load a `.env` (by default `./.env`, as `dotenv` resolves it) into
 * `target` (default `process.env`), leaving out every code-loading variable.
 */
export function loadProjectDotenv(
  options: Omit<DotenvConfigOptions, 'processEnv'> = {},
  target: Record<string, string | undefined> = process.env
): ProjectDotenvResult {
  // dotenv fills this scratch object instead of the real environment; we copy
  // across what is allowed.
  const parsed: Record<string, string> = {};
  config({ ...options, processEnv: parsed });
  const skipped: string[] = [];
  for (const [key, value] of Object.entries(parsed)) {
    if (isCodeLoadingEnvVar(key)) {
      skipped.push(key);
      continue;
    }
    // As dotenv decides it: any truthy `override` (dotenv/config passes a string).
    if (!options.override && Object.prototype.hasOwnProperty.call(target, key)) continue;
    target[key] = value;
  }
  return { skipped };
}

/** The stderr note for variables {@link loadProjectDotenv} left out, or null. */
export function skippedDotenvNotice(skipped: readonly string[]): string | null {
  if (skipped.length === 0) return null;
  return (
    `harness: did not load ${skipped.join(', ')} from .env; ` +
    'variables that make programs load code are taken only from your own environment.\n'
  );
}

/** {@link loadProjectDotenv} into `process.env`, writing its notice to stderr. */
export function loadDotenvWithNotice(options: Omit<DotenvConfigOptions, 'processEnv'>): void {
  const notice = skippedDotenvNotice(loadProjectDotenv(options).skipped);
  if (notice) process.stderr.write(notice);
}
