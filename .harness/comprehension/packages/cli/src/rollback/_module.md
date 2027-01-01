---
schemaVersion: 1
module: 'packages/cli/src/rollback'
sourceHash: '93e22558f3c511da2caffc25aaeb4f42026a1334af8412a903c1f02d4982787d'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['breadcrumb.ts', 'compose.ts', 'eval-gate.ts', 'io.ts', 'sweep.ts']
---

## Interface Contract

```ts
export ROLLBACK_EVENTS_FILE
export ROLLBACK_LABEL
export appendRollbackEvent
export buildRevertBody
export composeRevertPr
export computeRevertDryRun
export createNodeRollbackIO
export createPrResolver
export createTimelineReader
export detectCrossing
export isEvalArmEnabled
export linkRollbackEventToGraph
export parseWindow
export pointsInWindow
export runEvalTriggerIfEnabled
export runRollbackSweep
export windowStart
```

## Dependency Slice

```
import { HarnessConfig } from '../config/schema'
import { parsePrFiles, prFilesArgs } from '../github/pr-files'
import '../mcp/utils/graph-loader.js'
import { BoundedList, LaterMerge, ResolvedTarget, RollbackDecision, RollbackIO } from '@harness-engineering/core'
import { SignalId, SignalPoint, SignalTimelineStore } from '@harness-engineering/signals'
import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
```
