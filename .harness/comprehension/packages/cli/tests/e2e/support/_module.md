---
schemaVersion: 1
module: 'packages/cli/tests/e2e/support'
sourceHash: 'a938da7553edef6ee664c227e8f5cb062f0ca8e6c967fbafc89ac00a7d88637a'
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
    'spawn-bound.test.ts',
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
import { commandSucceeds, exitStatusOf, probeOutcome, spawnSyncOrThrow } from './spawn-bound'
import { cleanup, initGitRepo } from './temp-project'
import { SpawnSyncOptions, SpawnSyncReturns, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import * as os from 'node:os'
import path, * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
```
