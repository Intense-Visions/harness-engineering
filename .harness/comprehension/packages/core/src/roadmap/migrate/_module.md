---
schemaVersion: 1
module: 'packages/core/src/roadmap/migrate'
sourceHash: '18958a9aed7cc33daa24120eed3d57cf25787a36ff7c2e608b63faf06820a46c'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['body-diff.ts', 'history-hash.ts', 'index.ts', 'plan-builder.ts', 'run.ts', 'types.ts']
---

## Interface Contract

```ts
export MigrationOptions
export MigrationPlan
export MigrationReport
export RunDeps
export bodyMetaMatches
export buildHistoryCommentBody
export buildMigrationPlan
export hashHistoryEvent
export parseHashFromCommentBody
export runMigrationPlan
```

## Dependency Slice

```
import { FeaturePatch, HistoryEvent, HistoryEventType, NewFeatureInput, RoadmapTrackerClient, TrackedFeature } from '../tracker'
import { BodyMeta, parseBodyBlock } from '../tracker/body-metadata'
import { bodyMetaMatches } from './body-diff'
import { hashHistoryEvent } from './history-hash'
import { MigrationOptions, MigrationPlan, MigrationReport } from './types'
import { Ok, Result, Roadmap, RoadmapFeature, RoadmapMilestone } from '@harness-engineering/types'
import { createHash } from 'node:crypto'
import * as path from 'node:path'
```
