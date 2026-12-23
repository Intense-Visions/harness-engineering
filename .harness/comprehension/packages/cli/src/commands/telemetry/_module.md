---
schemaVersion: 1
module: 'packages/cli/src/commands/telemetry'
sourceHash: 'c42fc4162220a60d1dbc72585f39f1e41a92ddbebbfe2a60e23e376b6ce078c5'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['identify.ts', 'index.ts', 'status.ts', 'synthesize.ts', 'test.ts']
---

## Interface Contract

```ts
export createTelemetryCommand
```

## Dependency Slice

```
import { POSTHOG_API_KEY } from '../../bin/command-telemetry'
import '../../mcp/utils/graph-loader.js'
import { logger } from '../../output/logger'
import { resolveInsightsEntropyGatherer } from '../../shared/insights-entropy'
import { integerFlag } from '../../utils/flag-parsers'
import { createIdentifyCommand } from './identify'
import { createStatusCommand } from './status'
import { createSynthesizeCommand } from './synthesize'
import { createTestCommand } from './test'
import { getOrCreateInstallId, readIdentity, resolveConsent } from '@harness-engineering/core'
import '@harness-engineering/intelligence'
import { EffectivenessSection, InsightsReport, SkillInvocationRecord, TELEMETRY_SYNTHESIS_SECTIONS, TelemetrySynthesisSection, UsageRecord } from '@harness-engineering/types'
import { Command } from 'commander'
import * as fs from 'node:fs'
import * as path from 'node:path'
```
