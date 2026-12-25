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
 * Environment variables that decide which certificates a TLS connection trusts,
 * or whether it checks them at all. Node reads `NODE_TLS_REJECT_UNAUTHORIZED`
 * for each new connection, so it affects harness's own process as well as its
 * children; the others are read at startup (Node) or by git and other
 * OpenSSL-based tools.
 */
export const TLS_TRUST_ENV_VARS: readonly string[] = [
  'NODE_TLS_REJECT_UNAUTHORIZED',
  'NODE_EXTRA_CA_CERTS',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
];

/**
 * Prefixes of variables that configure a tool harness runs with the person's
 * credentials, whole families of which can make it run a command or fetch code
 * from elsewhere:
 * - `GIT_`: git's own variables, among them the ones that add configuration
 *   (`GIT_CONFIG_COUNT` / `_KEY_n` / `_VALUE_n`, `GIT_CONFIG_PARAMETERS`,
 *   `GIT_CONFIG_GLOBAL`), name a command (`GIT_SSH_COMMAND`, `GIT_ASKPASS`,
 *   `GIT_EXTERNAL_DIFF`, `GIT_PROXY_COMMAND`) or choose which repository and
 *   templates it uses (`GIT_DIR`, `GIT_TEMPLATE_DIR`).
 * - `NPM_CONFIG_`: every npm (and pnpm) setting, among them the registry, the
 *   git binary, the script shell and other config files to read.
 */
export const TOOL_CONFIG_ENV_PREFIXES: readonly string[] = ['GIT_', 'NPM_CONFIG_'];

/**
 * Single variables that, like the prefixes above, name a command or a script a
 * tool runs: `SSH_ASKPASS`, and `BASH_ENV`, the startup file a non-interactive
 * bash reads. (`ENV` is left out: shells read it only when interactive, and it
 * is a common application variable.)
 */
export const TOOL_COMMAND_ENV_VARS: readonly string[] = ['SSH_ASKPASS', 'BASH_ENV'];

/**
 * Variables that choose which repository or host a tool acts on with the
 * person's credentials: `GH_REPO` and `GH_HOST` decide where `gh` posts (harness
 * runs `gh pr comment`). `GH_TOKEN` / `GITHUB_TOKEN` are not here: a `.env` is
 * a normal place for a token.
 */
export const TOOL_TARGET_ENV_VARS: readonly string[] = ['GH_REPO', 'GH_HOST'];

/**
 * Variables that choose WHERE tools look for their configuration, so a `.env`
 * that sets one points a tool at config files the repository supplies:
 * - `HOME`, and on Windows `USERPROFILE`, `HOMEDRIVE`, `HOMEPATH`: the home
 *   directory, which holds `~/.gitconfig`, `~/.npmrc`, `~/.ssh/config` and
 *   harness's own `~/.harness/config.json` (the autonomy trust root). A `.env`
 *   never overrides a value already set, so this matters when one is unset.
 * - `GNUPGHOME`: gpg's directory, whose config is used when git signs.
 * - `PREFIX`: npm's default global prefix, used by `harness update`.
 * - `TMPDIR`, `TMP`, `TEMP`: the temporary directory, which programs use as a
 *   working or scratch directory (and npm reads a `.npmrc` from its cwd).
 * - `GH_CONFIG_DIR`: where `gh` reads its config and hosts.
 * - `ZDOTDIR`: where zsh reads its startup files.
 */
export const CONFIG_LOCATION_ENV_VARS: readonly string[] = [
  'HOME',
  'USERPROFILE',
  'HOMEDRIVE',
  'HOMEPATH',
  'GNUPGHOME',
  'PREFIX',
  'TMPDIR',
  'TMP',
  'TEMP',
  'GH_CONFIG_DIR',
  'ZDOTDIR',
];

/**
 * Prefixes of location variables: `XDG_` (the XDG base directories). git reads
 * `$XDG_CONFIG_HOME/git/config` as global configuration, and other tools read
 * their config, data and cache from the XDG directories.
 */
export const CONFIG_LOCATION_ENV_PREFIXES: readonly string[] = ['XDG_'];

const NOT_FROM_PROJECT_ENV = new Set([
  ...CODE_LOADING_ENV_VARS,
  ...TLS_TRUST_ENV_VARS,
  ...TOOL_COMMAND_ENV_VARS,
  ...TOOL_TARGET_ENV_VARS,
  ...CONFIG_LOCATION_ENV_VARS,
]);

const NOT_FROM_PROJECT_ENV_PREFIXES: readonly string[] = [
  ...TOOL_CONFIG_ENV_PREFIXES,
  ...CONFIG_LOCATION_ENV_PREFIXES,
];

/**
 * Whether a variable must never be taken from a project's `.env`: it loads
 * code ({@link CODE_LOADING_ENV_VARS}), changes TLS trust
 * ({@link TLS_TRUST_ENV_VARS}), configures git or npm
 * ({@link TOOL_CONFIG_ENV_PREFIXES}, {@link TOOL_COMMAND_ENV_VARS}), chooses
 * where a tool acts ({@link TOOL_TARGET_ENV_VARS}), or moves
 * where tools read their configuration ({@link CONFIG_LOCATION_ENV_VARS},
 * {@link CONFIG_LOCATION_ENV_PREFIXES}). A `.env`
 * is a file in the repository, while these act on programs harness runs with
 * the person's credentials; the person can still set any of them in their own
 * environment. Case-insensitive, because Windows environment names (and npm's
 * reading of `npm_config_*`) are.
 */
export function isDeniedFromProjectEnv(name: string): boolean {
  const upper = name.toUpperCase();
  return (
    NOT_FROM_PROJECT_ENV.has(upper) ||
    NOT_FROM_PROJECT_ENV_PREFIXES.some((prefix) => upper.startsWith(prefix))
  );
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
