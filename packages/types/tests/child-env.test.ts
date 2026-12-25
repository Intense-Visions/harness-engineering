import { describe, it, expect } from 'vitest';
import {
  backgroundChildEnv,
  isCodeLoadingEnvVar,
  isDeniedFromProjectEnv,
  CODE_LOADING_ENV_VARS,
} from '../src/index';

describe('isCodeLoadingEnvVar', () => {
  it('names the Node and dynamic-linker loader variables, in any case', () => {
    for (const name of [
      'NODE_OPTIONS',
      'node_options',
      'Node_Path',
      'LD_PRELOAD',
      'dyld_insert_libraries',
    ]) {
      expect(isCodeLoadingEnvVar(name)).toBe(true);
    }
  });

  it('leaves ordinary variables, NODE_ENV included, alone', () => {
    for (const name of ['NODE_ENV', 'PATH', 'HOME', 'GITHUB_TOKEN', 'NODE_EXTRA_CA_CERTS']) {
      expect(isCodeLoadingEnvVar(name)).toBe(false);
    }
  });

  it('lists every name in upper case', () => {
    for (const name of CODE_LOADING_ENV_VARS) expect(name).toBe(name.toUpperCase());
  });
});

describe('backgroundChildEnv', () => {
  it('drops every NODE_* and loader variable and keeps the rest', () => {
    const env = backgroundChildEnv({
      NODE_OPTIONS: '--import=x',
      node_path: '/x',
      NODE_ENV: 'production',
      LD_PRELOAD: '/x.so',
      DYLD_INSERT_LIBRARIES: '/x.dylib',
      PATH: '/usr/bin',
      HOME: '/home/me',
      HTTPS_PROXY: 'http://proxy',
    });
    expect(env).toEqual({ PATH: '/usr/bin', HOME: '/home/me', HTTPS_PROXY: 'http://proxy' });
  });

  it('matches the NODE_ prefix in any case (Windows names are case-insensitive)', () => {
    const env = backgroundChildEnv({
      node_debug: 'x',
      Node_Compile_Cache: '/x',
      nOdE_tLs_ReJeCt_UnAuThOrIzEd: '0',
      PATH: '/usr/bin',
    });
    expect(env).toEqual({ PATH: '/usr/bin' });
  });

  it('does not change the environment it is given', () => {
    const input = { NODE_OPTIONS: '--x', PATH: '/bin' };
    backgroundChildEnv(input);
    expect(input).toEqual({ NODE_OPTIONS: '--x', PATH: '/bin' });
  });
});

describe('isDeniedFromProjectEnv', () => {
  it('denies loader, TLS-trust, git, npm, gh-target and config-location variables, in any case', () => {
    for (const name of [
      'NODE_OPTIONS',
      'ld_preload',
      'NODE_TLS_REJECT_UNAUTHORIZED',
      'node_extra_ca_certs',
      'SSL_CERT_FILE',
      'SSL_CERT_DIR',
      'GIT_CONFIG_COUNT',
      'GIT_CONFIG_KEY_0',
      'GIT_CONFIG_PARAMETERS',
      'GIT_SSH_COMMAND',
      'git_dir',
      'SSH_ASKPASS',
      'npm_config_registry',
      'NPM_CONFIG_USERCONFIG',
      'XDG_CONFIG_HOME',
      'xdg_data_home',
      'XDG_CACHE_HOME',
      'XDG_STATE_HOME',
      'HOME',
      'UserProfile',
      'HOMEDRIVE',
      'HOMEPATH',
      'GNUPGHOME',
      'PREFIX',
      'TMPDIR',
      'tmp',
      'Temp',
      'GH_REPO',
      'gh_host',
      'GH_CONFIG_DIR',
      'BASH_ENV',
      'ZDOTDIR',
    ]) {
      expect(isDeniedFromProjectEnv(name), name).toBe(true);
    }
  });

  it('allows ordinary variables', () => {
    for (const name of [
      'NODE_ENV',
      'GITHUB_TOKEN',
      'IVWORK_KEY',
      'PATH',
      'GITHUB_REPOSITORY',
      'NPM_TOKEN',
      'HOMEBREW_NO_ANALYTICS',
      'HTTPS_PROXY',
      'GH_TOKEN',
      'GH_ENTERPRISE_TOKEN',
      'ENV',
    ]) {
      expect(isDeniedFromProjectEnv(name), name).toBe(false);
    }
  });
});
