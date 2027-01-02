// src/rules/require-boundary-schema.ts
import { ESLintUtils, AST_NODE_TYPES, type TSESTree } from '@typescript-eslint/utils';
import { getConfig, getConfigRoot } from '../utils/config-loader';
import { matchesPattern, normalizePath } from '../utils/path-utils';
import { hasZodValidation } from '../utils/ast-helpers';

const createRule = ESLintUtils.RuleCreator(
  (name) => `https://github.com/harness-engineering/eslint-plugin/blob/main/docs/rules/${name}.md`
);

type MessageIds = 'missingSchema';

function extractFunctionDeclaration(
  node: TSESTree.ExportNamedDeclaration
): TSESTree.FunctionDeclaration | null {
  const decl = node.declaration;
  if (!decl || (decl.type as AST_NODE_TYPES) !== AST_NODE_TYPES.FunctionDeclaration) {
    return null;
  }
  const fn = decl as TSESTree.FunctionDeclaration;
  if (!fn.id || !fn.body) return null;
  return fn;
}

/**
 * Patterns may start at the project root (`packages/app/src/api/**`) or at `src/`,
 * so a file has several path forms. A pattern matches through any of them; a negated
 * one (`!src/internal/**`) excludes through any, so it must hold for all.
 */
function isFileInBoundary(filename: string, patterns: string[]): boolean {
  const fromRoot = normalizePath(filename, getConfigRoot(filename) ?? undefined);
  // The first `src/` can stand inside the project or, when the config file is in
  // `src/` itself, above it.
  const candidates = [fromRoot, normalizePath(`/${fromRoot}`), normalizePath(filename)];
  return patterns.some((pattern) => {
    const matches = (file: string): boolean => matchesPattern(file, pattern);
    return pattern.startsWith('!') ? candidates.every(matches) : candidates.some(matches);
  });
}

function checkBoundaryExport(
  node: TSESTree.ExportNamedDeclaration,
  report: (opts: {
    node: TSESTree.Node;
    messageId: MessageIds;
    data: Record<string, string>;
  }) => void
): void {
  const fn = extractFunctionDeclaration(node);
  if (!fn) return;
  if (!hasZodValidation(fn.body)) {
    report({ node: fn, messageId: 'missingSchema', data: { name: fn.id!.name } });
  }
}

export default createRule<[], MessageIds>({
  name: 'require-boundary-schema',
  meta: {
    type: 'problem',
    docs: {
      description: 'Require Zod schema validation at API boundaries',
    },
    messages: {
      missingSchema:
        'Exported function "{{name}}" at API boundary must validate input with Zod schema',
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    const config = getConfig(context.filename);
    if (!config?.boundaries?.requireSchema?.length) {
      return {}; // No-op if no boundaries configured
    }

    if (!isFileInBoundary(context.filename, config.boundaries.requireSchema)) {
      return {}; // Not a boundary file
    }

    const report = context.report.bind(context) as (opts: {
      node: TSESTree.Node;
      messageId: MessageIds;
      data: Record<string, string>;
    }) => void;

    return {
      ExportNamedDeclaration(node: TSESTree.ExportNamedDeclaration) {
        checkBoundaryExport(node, report);
      },
    };
  },
});
