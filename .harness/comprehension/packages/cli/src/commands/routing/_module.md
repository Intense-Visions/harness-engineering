---
schemaVersion: 1
module: 'packages/cli/src/commands/routing'
sourceHash: '7c8df61fa665c5ec22742b8d3d42e6228ef09d175ed116e838a1a38f99c14f84'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'config.ts',
    'decisions.ts',
    'failure.ts',
    'http-client.test.ts',
    'http-client.ts',
    'index.ts',
    'routing.test.ts',
    'status.ts',
    'telemetry.ts',
    'trace.ts',
  ]
---

## Interface Contract

```ts
export createRoutingCommand
```

## Dependency Slice

```
import { logger } from '../../output/logger'
import { ExitCode } from '../../utils/errors'
import { integerFlag } from '../../utils/flag-parsers'
import { createConfigCommand } from './config'
import { createDecisionsCommand } from './decisions'
import { failRoutingCall, routingFailureMessage } from './failure'
import { authHeader, getJson, orchestratorBase, postJson } from './http-client'
import { createStatusCommand } from './status'
import { createTelemetryCommand } from './telemetry'
import { createTraceCommand } from './trace'
import { CapabilityTier, RoutingDecision, RoutingStatus, RoutingTelemetry, RoutingUseCase } from '@harness-engineering/types'
import { Command } from 'commander'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
