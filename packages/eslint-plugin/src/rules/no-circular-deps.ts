// src/rules/no-circular-deps.ts
import { ESLintUtils, type TSESLint, type TSESTree } from '@typescript-eslint/utils';
import * as path from 'path';
import {
  findImportCycle,
  isDeclarationFile,
  isJavaScript,
  resolveImport,
} from '../utils/import-graph';
import { realPath } from '../utils/source-files';

const createRule = ESLintUtils.RuleCreator(
  (name) => `https://github.com/harness-engineering/eslint-plugin/blob/main/docs/rules/${name}.md`
);

type MessageIds = 'circularDep';
type LintContext = Readonly<TSESLint.RuleContext<MessageIds, []>>;

/**
 * Forms the compiler erases: `import type`, `import { type A, type B } from './x'` and
 * `import {} from './x'`, but not `import './x'`. With `verbatimModuleSyntax` the
 * second and third still load `./x`, so a cycle through them is missed there: the
 * rule does not read tsconfig, and reporting them would be false in every project
 * without that option.
 */
function isErasedImport(node: TSESTree.ImportDeclaration, context: LintContext): boolean {
  if (node.importKind === 'type') return true;
  if (node.specifiers.length === 0) {
    // The syntax tree is the same for `import {} from './x'` and `import './x'`.
    const hasList = context.sourceCode.getFirstToken(node, 1)?.value === '{';
    return hasList && !isJavaScript(context.filename);
  }
  return node.specifiers.every((s) => s.type === 'ImportSpecifier' && s.importKind === 'type');
}

function isErasedExport(node: TSESTree.ExportNamedDeclaration, context: LintContext): boolean {
  if (node.exportKind === 'type') return true;
  if (node.specifiers.length === 0) return !isJavaScript(context.filename);
  return node.specifiers.every((s) => s.exportKind === 'type');
}

/** What `import x = require('./x')` loads; `null` for a type-only or namespace alias. */
function importEqualsSource(node: TSESTree.TSImportEqualsDeclaration): TSESTree.Node | null {
  const reference = node.moduleReference;
  if (node.importKind === 'type' || reference.type !== 'TSExternalModuleReference') return null;
  return reference.expression;
}

/**
 * Whether a statement stands at the top of its file. An import nested in
 * `declare module` or a namespace is erased, and the graph does not hold it.
 */
function isTopLevel(node: TSESTree.Node): boolean {
  // `export import x = require('./x')` is wrapped in an export.
  const statement = node.parent?.type === 'ExportNamedDeclaration' ? node.parent : node;
  return statement.parent?.type === 'Program';
}

/** A cycle can hold thousands of files; the message names at most this many. */
const MAX_NAMES = 10;
const FIRST_NAMES = 5;
const LAST_NAMES = 4;

/** `a → b → a`; a long cycle keeps both ends, so it still ends at the importing file. */
function formatCycle(files: string[]): string {
  // A file name must not start a new line in a CI log, or change how one reads.
  const names = files.map((file) => file.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '?'));
  if (names.length <= MAX_NAMES) return names.join(' → ');
  const hidden = names.length - FIRST_NAMES - LAST_NAMES;
  const shown = [
    ...names.slice(0, FIRST_NAMES),
    `… (${hidden} more) …`,
    ...names.slice(-LAST_NAMES),
  ];
  return shown.join(' → ');
}

export default createRule<[], MessageIds>({
  name: 'no-circular-deps',
  meta: {
    type: 'problem',
    docs: {
      description: 'Detect circular import dependencies',
    },
    messages: {
      circularDep: 'Circular dependency detected: {{cycle}}',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    if (!path.isAbsolute(context.filename)) return {}; // text linted without a file name
    if (isDeclarationFile(context.filename)) return {};
    const currentFile = realPath(context.filename);
    const cwd = realPath(context.cwd);

    function check(node: TSESTree.Node, source: TSESTree.Node | null): void {
      if (source?.type !== 'Literal' || typeof source.value !== 'string') return;
      if (!isTopLevel(node)) return;
      const target = resolveImport(source.value, currentFile);
      const cycle = target && findImportCycle(currentFile, target);
      if (!cycle) return;
      const names = cycle.map((file) => path.relative(cwd, file).replaceAll('\\', '/'));
      context.report({ node, messageId: 'circularDep', data: { cycle: formatCycle(names) } });
    }

    return {
      ImportDeclaration(node) {
        if (!isErasedImport(node, context)) check(node, node.source);
      },
      ExportNamedDeclaration(node) {
        if (!isErasedExport(node, context)) check(node, node.source);
      },
      ExportAllDeclaration(node) {
        if (node.exportKind !== 'type') check(node, node.source);
      },
      TSImportEqualsDeclaration(node) {
        check(node, importEqualsSource(node));
      },
    };
  },
});
