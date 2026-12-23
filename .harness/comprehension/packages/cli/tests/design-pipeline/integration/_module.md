---
schemaVersion: 1
module: 'packages/cli/tests/design-pipeline/integration'
sourceHash: '0f5a0987afeca9c41060d08568eafa078653ed090a02cac13941b7f9fcc7cbb3'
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
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
