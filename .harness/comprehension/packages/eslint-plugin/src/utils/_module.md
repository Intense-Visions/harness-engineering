---
schemaVersion: 1
module: 'packages/eslint-plugin/src/utils'
sourceHash: '9b34364b0332373b8bdd2cc24e33ac961f68a57cdcc487095cf32c7d937cbb67'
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
