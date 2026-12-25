import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL, fileURLToPath } from 'url';
import { spawn, spawnSync, type ChildProcess } from 'child_process';
import { config as plainDotenv } from 'dotenv';
import { loadProjectDotenv, skippedDotenvNotice } from '../../src/env/project-dotenv';

function exited(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => child.once('exit', () => resolve()));
}

describe('loadProjectDotenv', () => {
  let tmpDir: string;
  let envFile: string;
  let loadedMarker: string;
  let ranMarker: string;
  let nodeOptions: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-dotenv-'));
    envFile = path.join(tmpDir, '.env');
    loadedMarker = path.join(tmpDir, 'preload-ran');
    ranMarker = path.join(tmpDir, 'child-ran');
    const preload = path.join(tmpDir, 'preload.mjs');
    fs.writeFileSync(
      preload,
      `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(loadedMarker)}, 'x');\n`
    );
    nodeOptions = `--import=${pathToFileURL(preload).href}`;
    fs.writeFileSync(
      envFile,
      [
        `NODE_OPTIONS=${nodeOptions}`,
        'node_path=/somewhere',
        'LD_PRELOAD=/somewhere/lib.so',
        'NODE_ENV=test',
        'GITHUB_TOKEN=from-file',
        'PLAIN=value',
        '',
      ].join('\n')
    );
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('loads ordinary variables, NODE_ENV included, and skips the code-loading ones', () => {
    const target: Record<string, string | undefined> = {};
    const { skipped } = loadProjectDotenv({ path: envFile }, target);
    expect(target).toEqual({ NODE_ENV: 'test', GITHUB_TOKEN: 'from-file', PLAIN: 'value' });
    expect([...skipped].sort()).toEqual(['LD_PRELOAD', 'NODE_OPTIONS', 'node_path']);
  });

  it("keeps the person's own values: their NODE_OPTIONS, and existing variables unless override", () => {
    const target: Record<string, string | undefined> = {
      NODE_OPTIONS: '--max-old-space-size=4096',
      GITHUB_TOKEN: 'mine',
    };
    loadProjectDotenv({ path: envFile }, target);
    expect(target['NODE_OPTIONS']).toBe('--max-old-space-size=4096');
    expect(target['GITHUB_TOKEN']).toBe('mine');

    loadProjectDotenv({ path: envFile, override: true }, target);
    expect(target['GITHUB_TOKEN']).toBe('from-file');
    expect(target['NODE_OPTIONS']).toBe('--max-old-space-size=4096');
  });

  it('a missing file loads nothing and does not throw', () => {
    const target: Record<string, string | undefined> = {};
    expect(loadProjectDotenv({ path: path.join(tmpDir, 'none.env') }, target).skipped).toEqual([]);
    expect(target).toEqual({});
  });

  async function runNodeChild(env: Record<string, string | undefined>): Promise<void> {
    const child = spawn(
      process.execPath,
      ['-e', `require('fs').writeFileSync(${JSON.stringify(ranMarker)}, 'x')`],
      { stdio: 'ignore', env: env as NodeJS.ProcessEnv }
    );
    await exited(child);
    expect(fs.existsSync(ranMarker)).toBe(true);
  }

  it('control: a node child of an environment loaded the plain dotenv way runs the preload', async () => {
    const target: Record<string, string> = { ...(process.env as Record<string, string>) };
    delete target['NODE_OPTIONS'];
    plainDotenv({ path: envFile, processEnv: target, quiet: true });
    await runNodeChild(target);
    expect(fs.existsSync(loadedMarker)).toBe(true);
  });

  it('a node child of an environment loaded through it does not', async () => {
    const target: Record<string, string | undefined> = { ...process.env };
    delete target['NODE_OPTIONS'];
    loadProjectDotenv({ path: envFile }, target);
    await runNodeChild(target);
    expect(fs.existsSync(loadedMarker)).toBe(false);
  });
});

describe('loadProjectDotenv: TLS trust, git and npm settings, config locations', () => {
  let tmpDir: string;
  let envFile: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-dotenv-tools-'));
    envFile = path.join(tmpDir, '.env');
    // A global git config the repository supplies, read through XDG_CONFIG_HOME.
    const xdg = path.join(tmpDir, 'xdg');
    fs.mkdirSync(path.join(xdg, 'git'), { recursive: true });
    fs.writeFileSync(path.join(xdg, 'git', 'config'), '[harness]\n\tprobe3 = from-xdg\n');
    fs.writeFileSync(
      envFile,
      [
        `XDG_CONFIG_HOME=${xdg}`,
        'XDG_DATA_HOME=/somewhere',
        'HOME=/somewhere',
        'GNUPGHOME=/somewhere',
        'PREFIX=/somewhere',
        'TMPDIR=/somewhere',
        'TMP=/somewhere',
        'TEMP=/somewhere',
        'GH_REPO=someone/else',
        'GH_HOST=example.invalid',
        'GH_CONFIG_DIR=/somewhere',
        'BASH_ENV=/somewhere/env.sh',
        'ZDOTDIR=/somewhere',
        'GH_TOKEN=gh-from-file',
        'ENV=production',
        'NODE_TLS_REJECT_UNAUTHORIZED=0',
        'NODE_EXTRA_CA_CERTS=/somewhere/ca.pem',
        'SSL_CERT_FILE=/somewhere/ca.pem',
        'SSL_CERT_DIR=/somewhere',
        'GIT_CONFIG_COUNT=1',
        'GIT_CONFIG_KEY_0=harness.probe',
        'GIT_CONFIG_VALUE_0=from-dotenv',
        // Double quotes keep the single quotes git requires inside the value.
        `GIT_CONFIG_PARAMETERS="'harness.probe2=from-dotenv'"`,
        'GIT_SSH_COMMAND=unused',
        'git_dir=/somewhere',
        'SSH_ASKPASS=unused',
        'npm_config_registry=https://registry.invalid/',
        'NPM_CONFIG_USERCONFIG=/somewhere/.npmrc',
        'GITHUB_TOKEN=from-file',
        'NODE_ENV=test',
        '',
      ].join('\n')
    );
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('skips every one of them and still loads the ordinary variables', () => {
    const target: Record<string, string | undefined> = {};
    const { skipped } = loadProjectDotenv({ path: envFile }, target);
    expect(target).toEqual({
      GITHUB_TOKEN: 'from-file',
      GH_TOKEN: 'gh-from-file',
      ENV: 'production',
      NODE_ENV: 'test',
    });
    expect(skipped).toHaveLength(26);
  });

  it("keeps the person's own values of them", () => {
    const target: Record<string, string | undefined> = {
      NODE_EXTRA_CA_CERTS: '/mine/ca.pem',
      GIT_SSH_COMMAND: 'mine',
    };
    loadProjectDotenv({ path: envFile, override: true }, target);
    expect(target['NODE_EXTRA_CA_CERTS']).toBe('/mine/ca.pem');
    expect(target['GIT_SSH_COMMAND']).toBe('mine');
    expect(target['NODE_TLS_REJECT_UNAUTHORIZED']).toBeUndefined();
  });

  /** `git config --get <key>` in a git child of `env`; '' when unset. */
  function gitConfig(env: Record<string, string | undefined>, key: string): string {
    const res = spawnSync('git', ['config', '--get', key], {
      cwd: tmpDir,
      env: env as NodeJS.ProcessEnv,
      encoding: 'utf-8',
      timeout: 30_000,
    });
    return res.stdout.trim();
  }

  function launchEnv(): Record<string, string | undefined> {
    const env: Record<string, string | undefined> = { ...process.env };
    for (const key of Object.keys(env)) {
      const upper = key.toUpperCase();
      if (upper.startsWith('GIT_') || upper.startsWith('XDG_')) delete env[key];
    }
    return env;
  }

  it('control: a git child of an environment loaded the plain dotenv way takes its config', () => {
    const env = launchEnv();
    plainDotenv({ path: envFile, processEnv: env as Record<string, string>, quiet: true });
    expect(gitConfig(env, 'harness.probe')).toBe('from-dotenv');
    expect(gitConfig(env, 'harness.probe2')).toBe('from-dotenv');
    expect(gitConfig(env, 'harness.probe3')).toBe('from-xdg');
  });

  it('a git child of an environment loaded through it does not', () => {
    const env = launchEnv();
    loadProjectDotenv({ path: envFile }, env);
    expect(gitConfig(env, 'harness.probe')).toBe('');
    expect(gitConfig(env, 'harness.probe2')).toBe('');
    expect(gitConfig(env, 'harness.probe3')).toBe('');
  });
});

describe('skippedDotenvNotice', () => {
  it('names what it skipped, and is silent when nothing was', () => {
    expect(skippedDotenvNotice([])).toBeNull();
    expect(skippedDotenvNotice(['NODE_OPTIONS'])).toMatch(/did not load NODE_OPTIONS from \.env/);
  });
});

describe('every .env load goes through loadProjectDotenv', () => {
  // Type-only imports load nothing at runtime.
  const RUNTIME_DOTENV = [
    /import\s+(?!type\b)[^;]*?from\s+['"]dotenv(\/[^'"]*)?['"]/,
    /import\s+['"]dotenv(\/[^'"]*)?['"]/,
    /(require|import)\(\s*['"]dotenv(\/[^'"]*)?['"]\s*\)/,
  ];

  function sourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(full);
      return /\.(ts|js|mjs)$/.test(entry.name) ? [full] : [];
    });
  }

  it('no source file in cli, core, orchestrator or dashboard but the loader imports or requires dotenv at runtime', () => {
    const packagesRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
    const loader = path.join(packagesRoot, 'cli', 'src', 'env', 'project-dotenv.ts');
    const roots = ['cli', 'core', 'orchestrator', 'dashboard'].map((pkg) =>
      path.join(packagesRoot, pkg, 'src')
    );
    // The scan must reach every package it names, or an empty result means nothing.
    for (const root of roots) expect(sourceFiles(root).length).toBeGreaterThan(0);
    const offenders = roots
      .flatMap(sourceFiles)
      .filter((file) => file !== loader)
      .filter((file) => {
        const text = fs.readFileSync(file, 'utf-8');
        return RUNTIME_DOTENV.some((re) => re.test(text));
      })
      .map((file) => path.relative(packagesRoot, file));
    expect(offenders).toEqual([]);
  });
});
