---
schemaVersion: 1
module: 'packages/cli/tests/env'
sourceHash: 'ed89a1eaf7a4c0410f8d599ab9f5a5d64a000f63d2d981dc7aeacf44a0613b51'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['project-dotenv.test.ts']
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { loadProjectDotenv, skippedDotenvNotice } from '../../src/env/project-dotenv'
import { ChildProcess, spawn, spawnSync } from 'child_process'
import { plainDotenv } from 'dotenv'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
```
