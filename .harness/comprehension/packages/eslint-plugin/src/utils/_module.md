---
schemaVersion: 1
module: 'packages/eslint-plugin/src/utils'
sourceHash: '0c45d98360129329522d7bbc1314f3785841c1aeed6e8044c604a547a6ea3db7'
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
import { clearWorkspaceCache, findWorkspaceRoots, resolveWorkspaceImport } from './workspace-packages'
import { AST_NODE_TYPES, TSESTree } from '@typescript-eslint/utils'
import * as fs from 'fs'
import { minimatch } from 'minimatch'
import * as fs from 'node:fs'
import { createRequire, isBuiltin } from 'node:module'
import * as path from 'node:path'
import * as path from 'path'
import * as ts from 'typescript'
import { parse } from 'yaml'
import { z } from 'zod'
```
