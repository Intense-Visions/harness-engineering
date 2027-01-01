---
schemaVersion: 1
module: 'packages/eslint-plugin/src/utils'
sourceHash: 'be01cbc08b031f43f7caad75a26ee4b26c4492222ff4c8abd2981e7ca9f0e4ea'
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
import { parse } from 'yaml'
import { z } from 'zod'
```
