---
schemaVersion: 1
module: 'packages/core/tests/update-checker'
sourceHash: '7a546d4073f6f446281c752dde3c3c3dc97835ed808020cae13e9f758e032261'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'update-checker-child-env.test.ts',
    'update-checker-edge-cases.test.ts',
    'update-checker.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { UpdateCheckState, backgroundChildCwd, getUpdateNotification, invalidateCheckState, isUpdateCheckEnabled, readCheckState, shouldRunCheck, spawnBackgroundCheck } from '../../src/update-checker'
import { ChildProcess, SpawnOptions, realSpawn } from 'child_process'
import { EventEmitter } from 'events'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { pathToFileURL } from 'url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
