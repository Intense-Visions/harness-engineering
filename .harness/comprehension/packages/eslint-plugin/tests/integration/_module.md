---
schemaVersion: 1
module: 'packages/eslint-plugin/tests/integration'
sourceHash: '57f3268b4f646d56c37833765a63254c72693f7db947e3699749755a4b1cd99f'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'can-fire.fixtures.ts',
    'can-fire.test.ts',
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
export BASE_WORKSPACE
export DEFAULT_FILE
export canFireFixtures
```

## Dependency Slice

```
import plugin from '../../src/index'
import forbiddenImports from '../../src/rules/no-forbidden-imports'
import { clearConfigCache } from '../../src/utils/config-loader'
import { clearImportGraph } from '../../src/utils/import-graph'
import { Files, Rules, createEngine, createWorkspace, messagesByFile, removeWorkspace, writeFiles } from '../helpers/lint-workspace'
import { BASE_WORKSPACE, CanFireFixture, DEFAULT_FILE, FixtureCase, canFireFixtures } from './can-fire.fixtures'
import { RuleTester } from '@typescript-eslint/rule-tester'
import { ESLint, Rule } from 'eslint'
import { readdirSync } from 'node:fs'
import * as fs from 'node:fs'
import { dirname, join } from 'node:path'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as path from 'path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
