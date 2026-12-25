---
schemaVersion: 1
module: 'packages/cli/tests/env'
sourceHash: '6881f860f84f31bcf7bf0725dd8ba749b898754419774bc66a49b456a5e5a912'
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
