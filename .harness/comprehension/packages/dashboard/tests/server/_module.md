---
schemaVersion: 1
module: 'packages/dashboard/tests/server'
sourceHash: '12e2b9f78b8348a4ac0676e8342feea4034a5fbfd91830e85b9e5224cb2be217'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'cache.test.ts',
    'gather-cache.test.ts',
    'health-check.test.ts',
    'identity-role.test.ts',
    'identity.test.ts',
    'orchestrator-proxy.test.ts',
    'serve-bind-host.test.ts',
    'serve-shutdown.test.ts',
    'shutdown.test.ts',
    'sse-manager-checks.test.ts',
    'sse-manager-tick-rejection.test.ts',
    'sse-manager.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { DataCache } from '../../src/server/cache'
import { ServerContext } from '../../src/server/context'
import { GatherCache } from '../../src/server/gather-cache'
import { gatherRoadmap } from '../../src/server/gather/roadmap'
import '../../src/server/gather/security'
import { clearIdentityCache, resolveIdentity, resolveRole } from '../../src/server/identity'
import { app } from '../../src/server/index'
import { formatProxyErrorMessage } from '../../src/server/orchestrator-proxy'
import '../../src/server/serve'
import { createDashboardShutdown } from '../../src/server/shutdown'
import { SSEManager } from '../../src/server/sse'
import { getBindHost } from '../../src/shared/constants'
import { execFile } from 'node:child_process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
