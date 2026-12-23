---
schemaVersion: 1
module: 'packages/cli/tests/design-pipeline/integration'
sourceHash: 'fdc51a4ac3817225aaa428d79bf582524a10237fa7802286c4913a6ba1698cfa'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['end-to-end.test.ts']
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { runDesignPipeline } from '../../../src/design-pipeline'
import { newContext } from '../../../src/design-pipeline/context'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
