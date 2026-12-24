---
schemaVersion: 1
module: 'packages/cli/tests/e2e'
sourceHash: 'd0ae192f2b58aefce2db5303de6256bcd2bc80c62ef062d7318909761629f7ad'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'autonomy-env-lower-only.e2e.test.ts',
    'cli-smoke.e2e.test.ts',
    'comprehend-boundary.e2e.test.ts',
    'init-minimal-first-commit.e2e.test.ts',
    'ivwork-evidence.live.test.ts',
    'json-output-contract.e2e.test.ts',
    'json-stdout-clean.e2e.test.ts',
    'json-stdout-pipe.e2e.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { runRoadmapReport } from '../../src/commands/roadmap/report'
import { HARNESS_BIN, cleanup, fakeProviderEnv, initGitRepo, loadClaudeEnvelope, removeFakeClaude, runHarness, scaffoldProject, skipTierB, skipUnlessBin, skipUnlessBinPosix, throwIfSpawnIncomplete, withFakeClaude } from './support'
import { SPAWN_BOUND, exitStatusOf, spawnSyncOrThrow } from './support/spawn-bound'
import { isTierBEnabled } from './support/tiers'
import { createIvWorkContext } from '@harness-engineering/core'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import * as os from 'node:os'
import path, * as path from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
```
