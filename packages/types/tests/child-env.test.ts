import { describe, it, expect } from 'vitest';
import { backgroundChildEnv, isCodeLoadingEnvVar, CODE_LOADING_ENV_VARS } from '../src/index';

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

  it('does not change the environment it is given', () => {
    const input = { NODE_OPTIONS: '--x', PATH: '/bin' };
    backgroundChildEnv(input);
    expect(input).toEqual({ NODE_OPTIONS: '--x', PATH: '/bin' });
  });
});
