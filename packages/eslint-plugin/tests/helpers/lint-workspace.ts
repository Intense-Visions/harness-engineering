// tests/helpers/lint-workspace.ts
//
// Lint real files in a throwaway workspace with the real ESLint engine and
// parser. RuleTester lints text under an invented file name, so it cannot show
// whether a rule that reads other files works.
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as parser from '@typescript-eslint/parser';
import { ESLint, type Linter } from 'eslint';
import plugin from '../../src/index';

/** Workspace-relative path (always with `/`) to file content. */
export type Files = Record<string, string>;

export type Rules = Record<string, unknown>;

export function writeFiles(root: string, files: Files): void {
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(root, ...name.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
}

export function createWorkspace(files: Files): string {
  // realpath: the macOS temporary directory is a symbolic link.
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'harness-eslint-')));
  writeFiles(root, files);
  return root;
}

export function removeWorkspace(root: string): void {
  fs.rmSync(root, { recursive: true, force: true });
}

/** An engine that runs one rule, or several, over the TypeScript and `.js` files below `root`. */
export function createEngine(
  root: string,
  ruleConfig: Linter.RulesRecord,
  rules: Rules = plugin.rules as Rules
): ESLint {
  return new ESLint({
    cwd: root,
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ['**/*.{ts,tsx,mts,cts,js}'],
        languageOptions: { parser: parser as Linter.Parser },
        plugins: { '@harness-engineering': { rules } as unknown as ESLint.Plugin },
        rules: ruleConfig,
      },
    ],
  });
}

/** Messages per workspace-relative path (always with `/`), for every linted file. */
export function messagesByFile(
  root: string,
  results: ESLint.LintResult[]
): Record<string, string[]> {
  return Object.fromEntries(
    results.map((result) => [
      path.relative(root, result.filePath).replaceAll('\\', '/'),
      result.messages.map((message) => message.message),
    ])
  );
}
