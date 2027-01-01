---
schemaVersion: 1
module: 'packages/eslint-plugin/tests/integration'
sourceHash: '1deb4a888a48162c533329fbe29a48919466799988b803357fb057c5e4b73a9a'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'monorepo-path-anchor.test.ts',
    'no-circular-deps-graph-state.test.ts',
    'no-circular-deps-without-typescript.test.ts',
    'no-circular-deps.test.ts',
    'plugin.test.ts',
    'require-boundary-schema.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import plugin from '../../src/index'
import forbiddenImports from '../../src/rules/no-forbidden-imports'
import { clearConfigCache } from '../../src/utils/config-loader'
import { SNAPSHOT_TTL_MS, clearImportGraph } from '../../src/utils/import-graph'
import { Files, createEngine, createWorkspace, messagesByFile, removeWorkspace, writeFiles } from '../helpers/lint-workspace'
import { RuleTester } from '@typescript-eslint/rule-tester'
import { ESLint } from 'eslint'
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as path from 'path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
