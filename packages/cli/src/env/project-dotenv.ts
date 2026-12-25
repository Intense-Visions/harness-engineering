/**
 * The one way harness loads a project's `.env` into `process.env`.
 *
 * A `.env` is a file in the repository, so it may come from anyone who can
 * commit to it. Most of its variables are what it is for (tokens, URLs,
 * NODE_ENV), but some act on the programs harness runs with the person's
 * credentials, or on harness itself: they load code (NODE_OPTIONS,
 * LD_PRELOAD, ...), change TLS trust (NODE_TLS_REJECT_UNAUTHORIZED,
 * NODE_EXTRA_CA_CERTS, ...), configure git or npm (GIT_*, npm_config_*,
 * SSH_ASKPASS, BASH_ENV), choose where gh acts (GH_REPO, GH_HOST), or move
 * where tools read their configuration (XDG_*, HOME, TMPDIR, GH_CONFIG_DIR,
 * ...). Those are never taken from a `.env`
 * (`isDeniedFromProjectEnv`): they apply only when the person set them in their
 * own environment. Every other variable loads as `dotenv` loads it (an existing
 * value wins unless `override` is set).
 *
 * Imports only `dotenv` and `@harness-engineering/types`, so the bins can run
 * it before the rest of the CLI (and core) is evaluated.
 */
import { config, type DotenvConfigOptions } from 'dotenv';
import { isDeniedFromProjectEnv } from '@harness-engineering/types';

export interface ProjectDotenvResult {
  /** Names read from the file but not loaded (see {@link isDeniedFromProjectEnv}). */
  readonly skipped: readonly string[];
}

/**
 * Load a `.env` (by default `./.env`, as `dotenv` resolves it) into
 * `target` (default `process.env`), leaving out every variable a project
 * `.env` may not set.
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
    if (isDeniedFromProjectEnv(key)) {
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
    'variables that load code, change TLS trust, configure git or npm, or move where tools ' +
    'read their configuration are taken only ' +
    'from your own environment.\n'
  );
}

/** {@link loadProjectDotenv} into `process.env`, writing its notice to stderr. */
export function loadDotenvWithNotice(options: Omit<DotenvConfigOptions, 'processEnv'>): void {
  const notice = skippedDotenvNotice(loadProjectDotenv(options).skipped);
  if (notice) process.stderr.write(notice);
}
