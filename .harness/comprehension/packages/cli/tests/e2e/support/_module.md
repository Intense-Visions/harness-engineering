---
schemaVersion: 1
module: 'packages/cli/tests/e2e/support'
sourceHash: '72dcfd5a5c9d668021e3582eceda76e2c7a29dddf965e3505c03dff31abb8124'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'fake-provider.ts',
    'fixtures.ts',
    'harness-cli.test.ts',
    'harness-cli.ts',
    'index.ts',
    'spawn-bound.ts',
    'spawn-bounds.test.ts',
    'temp-project.ts',
    'tiers.ts',
  ]
---

## Interface Contract

```ts
export *
```

## Dependency Slice

```
import { ClaudeEnvelope } from './fixtures'
import { HAS_HARNESS_BIN, runHarness } from './harness-cli'
import { SPAWN_BOUND } from './spawn-bound'
import { SpawnSyncReturns, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import * as os from 'node:os'
import path, * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
```
