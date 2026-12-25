/**
 * Environment variables that make a starting process load extra code: Node's
 * preload and module-path settings, and the dynamic linker's preload and
 * library-path settings. Node and every program started through a dynamic
 * linker read these at startup, before any of the program's own code runs.
 */
export const CODE_LOADING_ENV_VARS: readonly string[] = [
  'NODE_OPTIONS',
  'NODE_PATH',
  'NODE_REPL_EXTERNAL_MODULE',
  'LD_PRELOAD',
  'LD_LIBRARY_PATH',
  'LD_AUDIT',
  'DYLD_INSERT_LIBRARIES',
  'DYLD_LIBRARY_PATH',
  'DYLD_FRAMEWORK_PATH',
  'DYLD_FALLBACK_LIBRARY_PATH',
  'DYLD_FALLBACK_FRAMEWORK_PATH',
];

const CODE_LOADING = new Set(CODE_LOADING_ENV_VARS);

/**
 * Whether `name` is one of {@link CODE_LOADING_ENV_VARS}. Case-insensitive,
 * because Windows environment names are.
 */
export function isCodeLoadingEnvVar(name: string): boolean {
  return CODE_LOADING.has(name.toUpperCase());
}

/**
 * The environment for a background child that runs harness's own code (the
 * update check, the skill-freshness probe, the telemetry reporter): `env`
 * without any `NODE_*` variable and without the other
 * {@link CODE_LOADING_ENV_VARS}. Such a child needs none of them, so it takes
 * none, whoever set them. Every other variable (PATH, HOME, SystemRoot, proxy
 * settings, opt-outs) is kept. Names are matched case-insensitively.
 */
export function backgroundChildEnv(
  env: Record<string, string | undefined>
): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(env)) {
    if (key.toUpperCase().startsWith('NODE_') || isCodeLoadingEnvVar(key)) continue;
    out[key] = value;
  }
  return out;
}
