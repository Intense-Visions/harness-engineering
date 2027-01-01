---
schemaVersion: 1
module: 'packages/eslint-plugin/tests/utils'
sourceHash: '48a8a5517efdb8c64692891e76847ffb31184172ced58ddb250bbee188f40509'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'ast-helpers.test.ts',
    'config-loader.test.ts',
    'import-graph.test.ts',
    'path-utils.test.ts',
    'schema.test.ts',
    'workspace-packages.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { hasJSDocComment, hasZodValidation, isTestModifierCall } from '../../src/utils/ast-helpers'
import { clearConfigCache, getConfig, getConfigRoot } from '../../src/utils/config-loader'
import { clearImportGraph, findImportCycle, resolveImport, toPosix } from '../../src/utils/import-graph'
import { getLayerForFile, matchesPattern, normalizePath, resolveImportPath } from '../../src/utils/path-utils'
import { HarnessConfigSchema, Layer } from '../../src/utils/schema'
import { clearWorkspaceCache, findWorkspaceRoot, loadWorkspacePackages, parsePnpmWorkspacePackages, resolveWorkspaceImport, resolveWorkspaceSpecifier, splitBareSpecifier } from '../../src/utils/workspace-packages'
import { Files, createWorkspace, removeWorkspace, writeFiles } from '../helpers/lint-workspace'
import { parse } from '@typescript-eslint/parser'
import { TSESTree } from '@typescript-eslint/utils'
import * as fs from 'fs'
import * as path from 'node:path'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
