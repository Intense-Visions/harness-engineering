---
schemaVersion: 1
module: 'packages/cli/src/bin'
sourceHash: 'f100f142c46169beea6e076e02f14ad90244da692eb115a8e8d4aa2d32403b02'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'blocking-stdio.ts',
    'command-telemetry.ts',
    'freshness-check-hooks.ts',
    'harness-mcp.ts',
    'harness.ts',
    'launch-env.ts',
    'load-project-env.ts',
    'update-check-hooks.ts',
  ]
---

## Interface Contract

```ts
export DEFAULT_INTERVAL_MS
export POSTHOG_API_KEY
export _findProjectRoot
export _flushTelemetryBackground
export _resetConfigCache
export _resetForTest
export _resolveCommandName
export _resolvePackagedReporter
export _writeCommandRecordSync
export installCommandTelemetry
export makeStdioPipesBlocking
export printFreshnessNotification
export printUpdateNotification
export readConfigInterval
export runFreshnessCheckAtStartup
export runUpdateCheckAtStartup
export truncateAdoptionFile
```

## Dependency Slice

```
import { findConfigFile, loadConfig } from '../config/loader'
import { loadProjectDotenv, skippedDotenvNotice } from '../env/project-dotenv'
import { createProgram, handleError } from '../index'
import { startServer } from '../mcp/index.js'
import { installErrorJsonSerialization } from '../output/error-json'
import { getFreshnessNotification, isFreshnessCheckEnabled, readFreshnessState, shouldRunFreshnessCheck, spawnBackgroundFreshnessCheck } from '../registry/freshness-checker'
import { SessionDispatchResult, formatDispatchBanner, sessionStartDispatch } from '../skill/dispatch-session'
import { printFirstRunWelcome } from '../utils/first-run'
import { resolveGlobalCommunityBaseDir, resolveGlobalSkillsDir } from '../utils/paths'
import { CLI_VERSION } from '../version'
import { makeStdioPipesBlocking } from './blocking-stdio'
import { installCommandTelemetry } from './command-telemetry'
import { printFreshnessNotification, runFreshnessCheckAtStartup } from './freshness-check-hooks'
import './launch-env'
import './load-project-env'
import { DEFAULT_INTERVAL_MS, printUpdateNotification, readConfigInterval, runUpdateCheckAtStartup } from './update-check-hooks'
import { flushEvidence, getUpdateNotification, isUpdateCheckEnabled, readCheckState, shouldRunCheck, spawnBackgroundCheck } from '@harness-engineering/core'
import { backgroundChildEnv } from '@harness-engineering/types'
import { Command } from 'commander'
import { DotenvConfigOptions } from 'dotenv'
import * as fs from 'fs'
import { spawn } from 'node:child_process'
import { closeSync, existsSync, fsConstants, lstatSync, mkdirSync, openSync, readFileSync, writeSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, parsePath, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as path from 'path'
```
