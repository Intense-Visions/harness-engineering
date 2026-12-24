---
schemaVersion: 1
module: 'packages/dashboard/tests/server'
sourceHash: '703a45455f59ba220dcfb4d1bd0ffcbaa613e9e2229897c88c6fc30d5288fc9e'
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
    'shutdown-live.test.ts',
    'shutdown-proxy-live.test.ts',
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
import { attachWsProxy, closeProxyConnections, formatProxyErrorMessage, openProxyConnectionCount, orchestratorProxyMiddleware } from '../../src/server/orchestrator-proxy'
import { buildHealthCheckRouter } from '../../src/server/routes/health-check'
import { buildSseRouter } from '../../src/server/routes/sse'
import '../../src/server/serve'
import { createDashboardShutdown } from '../../src/server/shutdown'
import { SSEManager } from '../../src/server/sse'
import { getBindHost } from '../../src/shared/constants'
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { execFile } from 'node:child_process'
import http from 'node:http'
import net from 'node:net'
import { Duplex } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
