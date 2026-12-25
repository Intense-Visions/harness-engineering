import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL, fileURLToPath } from 'url';
import { spawn, type ChildProcess } from 'child_process';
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

  it('no source file but the loader itself imports or requires dotenv at runtime', () => {
    const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
    const loader = path.join(srcRoot, 'env', 'project-dotenv.ts');
    const offenders = sourceFiles(srcRoot)
      .filter((file) => file !== loader)
      .filter((file) => {
        const text = fs.readFileSync(file, 'utf-8');
        return RUNTIME_DOTENV.some((re) => re.test(text));
      })
      .map((file) => path.relative(srcRoot, file));
    expect(offenders).toEqual([]);
  });
});
