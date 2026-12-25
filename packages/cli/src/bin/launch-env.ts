/**
 * Imported by the bins BEFORE `./load-project-env` (the `.env` load): records the environment the
 * person launched harness with, so a repository's `.env` can never confirm the
 * IV Work host a credential is sent to (core's `launchEnv()` reads this slot).
 * No imports on purpose: nothing may run before it that could load a `.env`.
 */
const SLOT = Symbol.for('harness-engineering.launch-env');
const holder = globalThis as { [SLOT]?: { readonly IVWORK_URL: string | undefined } };
if (holder[SLOT] === undefined) {
  holder[SLOT] = Object.freeze({ IVWORK_URL: process.env['IVWORK_URL'] });
}

export {};
