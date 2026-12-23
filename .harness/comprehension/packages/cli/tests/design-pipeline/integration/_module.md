---
schemaVersion: 1
module: 'packages/cli/tests/design-pipeline/integration'
sourceHash: 'e0d71da1405c35fd5dcd9989b2b31a3af41e3a11aa4b874487d942269509367e'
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
