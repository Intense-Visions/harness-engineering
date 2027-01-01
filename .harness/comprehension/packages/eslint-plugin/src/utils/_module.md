---
schemaVersion: 1
module: 'packages/eslint-plugin/src/utils'
sourceHash: 'c12aeb4852b235f8227b178436777d814dc80478be3ab8fe59cea71b14b442d3'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'ast-helpers.ts',
    'config-loader.ts',
    'import-graph.ts',
    'index.ts',
    'path-utils.ts',
    'schema.ts',
    'source-files.ts',
    'workspace-packages.ts',
  ]
---

## Interface Contract

```ts
export *
```

## Dependency Slice

```
import { HarnessConfig, HarnessConfigSchema, Layer } from './schema'
import { SOURCE_EXTS, isFile, readText, realPath, statFile } from './source-files'
import { clearWorkspaceCache, findWorkspaceRoot, resolveWorkspaceImport } from './workspace-packages'
import { AST_NODE_TYPES, TSESTree } from '@typescript-eslint/utils'
import * as fs from 'fs'
import { minimatch } from 'minimatch'
import * as fs from 'node:fs'
import { createRequire, isBuiltin } from 'node:module'
import * as path from 'node:path'
import * as path from 'path'
import * as ts from 'typescript'
import { z } from 'zod'
```
