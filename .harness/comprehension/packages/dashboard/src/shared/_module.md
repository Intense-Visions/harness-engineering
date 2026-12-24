---
schemaVersion: 1
module: 'packages/dashboard/src/shared'
sourceHash: 'b0224959790c3ed033871ed1a0a4c9b5f4d0ed0aef5b2e91618d449ec847aa8b'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['constants.ts', 'roles.ts', 'typeGuards.ts', 'types.ts']
---

## Interface Contract

```ts
export API_PORT
export API_PREFIX
export AdoptionSnapshot
export CONFLICT_TOAST_TEMPLATE
export DASHBOARD_PORT
export DASHBOARD_ROLES
export DEFAULT_POLL_INTERVAL_MS
export DEFAULT_ROLE
export FeatureStatus
export GRAPH_DIR
export ORCHESTRATOR_PORT
export SSE_ENDPOINT
export SkillAdoptionSummary
export coerceRole
export getBindHost
export isAnomalyData
export isArchData
export isBlastRadiusData
export isDashboardRole
export isGraphData
export isHealthData
export isPerfData
export isRoadmapData
export isSecurityData
export isTrackerConflictBody
```

## Dependency Slice

```
import { DashboardRole } from './roles'
import { AnomalyData, ArchData, BlastRadiusData, GraphData, HealthData, PerfData, RoadmapData, SecurityData } from './types'
import { FeatureStatus } from '@harness-engineering/core'
import { AdoptionSnapshot, SkillAdoptionSummary } from '@harness-engineering/types'
```
