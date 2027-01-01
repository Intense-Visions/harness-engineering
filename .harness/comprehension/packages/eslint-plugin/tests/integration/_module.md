---
schemaVersion: 1
module: 'packages/eslint-plugin/tests/integration'
sourceHash: '51ba544a57ebf9ec7293e66a3cfe273efeddf9bdac85767022c5cf470013d792'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['monorepo-path-anchor.test.ts', 'no-circular-deps.test.ts', 'plugin.test.ts']
---

## Interface Contract

```ts

```

## Dependency Slice

```
import plugin from '../../src/index'
import forbiddenImports from '../../src/rules/no-forbidden-imports'
import { clearConfigCache } from '../../src/utils/config-loader'
import { Files, createEngine, createWorkspace, messagesByFile, removeWorkspace } from '../helpers/lint-workspace'
import { RuleTester } from '@typescript-eslint/rule-tester'
import { readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as path from 'path'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
```
