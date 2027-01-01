// src/rules/no-circular-deps.ts
import { ESLintUtils, type TSESTree } from '@typescript-eslint/utils';
import * as path from 'path';
import { findImportCycle, resolveImport, toPosix } from '../utils/import-graph';

const createRule = ESLintUtils.RuleCreator(
  (name) => `https://github.com/harness-engineering/eslint-plugin/blob/main/docs/rules/${name}.md`
);

type MessageIds = 'circularDep';

/** `import { type A, type B } from './x'` is erased, like `import type`. */
function isErasedImport(node: TSESTree.ImportDeclaration): boolean {
  if (node.importKind === 'type') return true;
  return (
    node.specifiers.length > 0 &&
    node.specifiers.every((s) => s.type === 'ImportSpecifier' && s.importKind === 'type')
  );
}

function isErasedExport(node: TSESTree.ExportNamedDeclaration): boolean {
  if (node.exportKind === 'type') return true;
  return node.specifiers.length > 0 && node.specifiers.every((s) => s.exportKind === 'type');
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
    const currentFile = toPosix(context.filename);

    function check(node: TSESTree.Node, source: TSESTree.Node | null): void {
      if (source?.type !== 'Literal' || typeof source.value !== 'string') return;
      if (!isTopLevel(node)) return;
      const target = resolveImport(source.value, context.filename);
      const cycle = target && findImportCycle(currentFile, target);
      if (!cycle) return;
      const names = cycle.map((file) => path.relative(context.cwd, file).replaceAll('\\', '/'));
      context.report({ node, messageId: 'circularDep', data: { cycle: names.join(' → ') } });
    }

    return {
      ImportDeclaration(node) {
        if (!isErasedImport(node)) check(node, node.source);
      },
      ExportNamedDeclaration(node) {
        if (!isErasedExport(node)) check(node, node.source);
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
