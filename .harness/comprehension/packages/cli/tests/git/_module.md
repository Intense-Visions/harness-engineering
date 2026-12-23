---
schemaVersion: 1
module: 'packages/cli/tests/git'
sourceHash: '8daf12a1f8f3e798e4bc8ff60080fb7a956c5fae868767c801c2b37c41f5a0ab'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['comprehension-merge-driver.e2e.test.ts']
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { SPAWN_BOUND } from '../e2e/support/spawn-bound'
import { GenerateSemantic, compileModule, serializeUnit } from '@harness-engineering/core'
import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
```
