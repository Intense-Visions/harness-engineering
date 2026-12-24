---
schemaVersion: 1
module: 'packages/dashboard/src/server'
sourceHash: 'aebe6f02cb8e859d6feff942162ff420e81ffa98309e426deee1fb1dfaf5c5c1'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'cache.ts',
    'context.ts',
    'failure-streak.ts',
    'gather-cache.ts',
    'identity.ts',
    'index.ts',
    'orchestrator-proxy.ts',
    'serve.ts',
    'shutdown.ts',
    'sse.ts',
  ]
---

## Interface Contract

```ts
export app
export buildApp
export sseManager
```

## Dependency Slice

```
import { API_PORT, DASHBOARD_PORT, DEFAULT_POLL_INTERVAL_MS, ORCHESTRATOR_PORT, getBindHost } from '../shared/constants'
import { DashboardRole, coerceRole } from '../shared/roles'
import { CacheEntry, ChecksData, OverviewData, ResolvedIdentity, SSEEvent } from '../shared/types'
import { DataCache } from './cache'
import { ServerContext, buildContext } from './context'
import { FailureStreak } from './failure-streak'
import { GatherCache } from './gather-cache'
import { gatherAnomalies } from './gather/anomalies'
import { gatherArch } from './gather/arch'
import { gatherGraph } from './gather/graph'
import { gatherHealth } from './gather/health'
import { gatherPerf } from './gather/perf'
import { gatherRoadmap } from './gather/roadmap'
import { gatherSecurity } from './gather/security'
import './index'
import { attachWsProxy, closeProxyConnections, getOrchestratorTarget, orchestratorProxyMiddleware } from './orchestrator-proxy'
import { buildActionsRouter } from './routes/actions'
import { buildAdoptionRouter } from './routes/adoption'
import { buildCIRouter } from './routes/ci'
import { buildDecayTrendsRouter } from './routes/decay-trends'
import { buildGraphRouter } from './routes/graph'
import { buildHealthRouter } from './routes/health'
import { buildHealthCheckRouter } from './routes/health-check'
import { buildImpactRouter } from './routes/impact'
import { buildOverviewRouter } from './routes/overview'
import { buildRoadmapRouter } from './routes/roadmap'
import { buildSignalsRouter } from './routes/signals'
import { buildSignoffRouter } from './routes/signoff'
import { buildSseRouter } from './routes/sse'
import { buildTraceabilityRouter } from './routes/traceability'
import { createDashboardShutdown } from './shutdown'
import { SSEContext, SSEManager } from './sse'
import { assertPortUsable, isBadPort, roadmapAggregatePath } from '@harness-engineering/core'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Context, Hono, Next } from 'hono'
import { cors } from 'hono/cors'
import { logger } from 'hono/logger'
import { SSEStreamingApi } from 'hono/streaming'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import http from 'node:http'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
```
