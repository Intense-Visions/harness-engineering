/**
 * The environment a person launched harness with, as far as the IV Work host
 * confirmation needs it (`IVWORK_URL`), captured before anything loads a
 * repository's `.env` into `process.env`.
 *
 * `IVWORK_URL` confirms that a credential may go to a non-default host. A
 * repository must never be able to give that confirmation, but the CLI bins
 * load the project's `.env` (`load-project-env`) and roadmap auto-sync loads it
 * again at runtime, so `process.env.IVWORK_URL` may have been written by the
 * repository. The bins record this snapshot first (`bin/launch-env.ts` in the
 * CLI, before `load-project-env`); any other host records it when this module
 * loads, which is before it could load a `.env` through harness.
 */

/** Shared with the CLI's `bin/launch-env.ts`, which writes it before core loads. */
export const LAUNCH_ENV_SLOT = Symbol.for('harness-engineering.launch-env');

export type LaunchEnv = Readonly<{ IVWORK_URL: string | undefined }>;

type Holder = { [LAUNCH_ENV_SLOT]?: LaunchEnv };

/** Record the launch environment once; later calls (after a `.env` load) change nothing. */
export function recordLaunchEnv(env: Record<string, string | undefined> = process.env): void {
  const holder = globalThis as Holder;
  if (holder[LAUNCH_ENV_SLOT] !== undefined) return;
  holder[LAUNCH_ENV_SLOT] = Object.freeze({ IVWORK_URL: env['IVWORK_URL'] });
}

/** The recorded launch environment (recording it now if nothing has yet). */
export function launchEnv(): LaunchEnv {
  recordLaunchEnv();
  return (globalThis as Holder)[LAUNCH_ENV_SLOT] as LaunchEnv;
}

recordLaunchEnv();
