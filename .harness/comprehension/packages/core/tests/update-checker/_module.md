---
schemaVersion: 1
module: 'packages/core/tests/update-checker'
sourceHash: '3f638fb20a4f5a4fe0abf562f016c3853c64c336556478c1b2b4543cec4a4b03'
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
import { UpdateCheckState, getUpdateNotification, invalidateCheckState, isUpdateCheckEnabled, readCheckState, shouldRunCheck, spawnBackgroundCheck } from '../../src/update-checker'
import { ChildProcess, SpawnOptions, realSpawn } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { pathToFileURL } from 'url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
