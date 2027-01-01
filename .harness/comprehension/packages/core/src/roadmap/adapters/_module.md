---
schemaVersion: 1
module: 'packages/core/src/roadmap/adapters'
sourceHash: 'ff3837e6ab12123335bdf098cd88b88a96370d999be31facaeb0be2d0ed07491'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['github-issues.ts', 'pnyon-sync.ts']
---

## Interface Contract

```ts
export GitHubIssuesSyncAdapter
export PnyonSyncAdapter
export buildExternalId
export githubRepoPath
export parseExternalId
```

## Dependency Slice

```
import { pushAssigneeToExternal } from '../assignee-lifecycle'
import { buildExternalId, githubRepoPath, parseExternalId } from '../external-id'
import { TicketWriteOptions, TrackerSyncAdapter } from '../tracker-sync'
import { PnyonTrackerAdapter, waypointItemUrl } from '../tracker/adapters/pnyon'
import { HistoryEvent } from '../tracker/client'
import { Err, ExternalTicket, ExternalTicketState, GitHubTrackerSyncConfig, Ok, Result, RoadmapFeature, TrackerComment } from '@harness-engineering/types'
```
