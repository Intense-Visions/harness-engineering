---
schemaVersion: 1
module: 'packages/eslint-plugin/src/utils'
sourceHash: '3eaa49f8cca6400e3a5005071cc8fe3a5e160163c144bd74d4ca48286e8d80b0'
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
import { SOURCE_EXTS, clearWorkspaceCache, findWorkspaceRoot, isFile, resolveWorkspaceImport, statFile } from './workspace-packages'
import { AST_NODE_TYPES, TSESTree } from '@typescript-eslint/utils'
import * as fs from 'fs'
import { minimatch } from 'minimatch'
import * as fs from 'node:fs'
import { createRequire } from 'node:module'
import * as path from 'node:path'
import * as path from 'path'
import * as ts from 'typescript'
import { z } from 'zod'
```
