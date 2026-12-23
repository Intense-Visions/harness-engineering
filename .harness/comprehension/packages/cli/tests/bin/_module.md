---
schemaVersion: 1
module: 'packages/cli/tests/bin'
sourceHash: '17bd171f08e45284e6deccc9659100cb9a87cceab0b5f20e53e4925a5af9734f'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'blocking-stdio.test.ts',
    'command-telemetry-flush-cwd.test.ts',
    'command-telemetry-safety.test.ts',
    'command-telemetry.test.ts',
    'first-run-integration.test.ts',
    'freshness-check-hooks.test.ts',
    'harness-update-check.test.ts',
    'update-check-hooks.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { makeStdioPipesBlocking } from '../../src/bin/blocking-stdio'
import { _findProjectRoot, _flushTelemetryBackground, _resetForTest, _resolveCommandName, _writeCommandRecordSync, installCommandTelemetry, truncateAdoptionFile } from '../../src/bin/command-telemetry'
import { printFreshnessNotification, runFreshnessCheckAtStartup } from '../../src/bin/freshness-check-hooks'
import '../../src/bin/harness'
import { _resetConfigCache, printUpdateNotification, runUpdateCheckAtStartup } from '../../src/bin/update-check-hooks'
import { findConfigFile, loadConfig } from '../../src/config/loader'
import { printFirstRunWelcome } from '../../src/utils/first-run'
import { CLI_VERSION } from '../../src/version'
import { getUpdateNotification, isUpdateCheckEnabled, readCheckState, shouldRunCheck, spawnBackgroundCheck } from '@harness-engineering/core'
import { Command } from 'commander'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
