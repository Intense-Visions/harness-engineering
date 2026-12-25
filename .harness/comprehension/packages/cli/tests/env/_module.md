---
schemaVersion: 1
module: 'packages/cli/tests/env'
sourceHash: '3c73ecaa933e868b9a60589751d7d72141fae7e0072bae4f3cfcbc00752731ed'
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
import { ChildProcess, spawn } from 'child_process'
import { plainDotenv } from 'dotenv'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { fileURLToPath, pathToFileURL } from 'url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
```
