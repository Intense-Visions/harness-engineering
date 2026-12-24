---
schemaVersion: 1
module: 'packages/core/tests/roadmap/tracker'
sourceHash: '7fb2f161f1e312999d1ead54e7e5b36c3b9d876a19e046f89be675f486d3310a'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'body-metadata.test.ts',
    'conflict.test.ts',
    'etag-store.test.ts',
    'factory.test.ts',
    'index.test.ts',
    'initiative-file-less.test.ts',
    'public-surface.test.ts',
    'registry.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { loadTrackerClientConfigFromProject } from '../../../src/roadmap/load-tracker-client-config'
import { bodyMetaMatches } from '../../../src/roadmap/migrate/body-diff'
import { buildMigrationPlan } from '../../../src/roadmap/migrate/plan-builder'
import { GitHubIssuesTrackerAdapter } from '../../../src/roadmap/tracker/adapters/github-issues'
import { LinearTrackerAdapter } from '../../../src/roadmap/tracker/adapters/linear'
import { PnyonTrackerAdapter } from '../../../src/roadmap/tracker/adapters/pnyon'
import { BodyMeta, parseBodyBlock, serializeBodyBlock } from '../../../src/roadmap/tracker/body-metadata'
import { ConflictError, FeaturePatch, TrackedFeature } from '../../../src/roadmap/tracker/client'
import { refetchAndCompare, withBackoff } from '../../../src/roadmap/tracker/conflict'
import { ETagStore } from '../../../src/roadmap/tracker/etag-store'
import { createTrackerClient } from '../../../src/roadmap/tracker/factory'
import { getTrackerKindRegistration, listRegisteredTrackerKinds, registerTrackerKind } from '../../../src/roadmap/tracker/registry'
import { BlockerRef, ConflictError, FeaturePatch, HistoryEvent, Issue, IssueTrackerClient, NewFeatureInput, RoadmapTrackerClient, TrackedFeature, TrackerConfig, createTrackerClient } from '@harness-engineering/core'
import { Ok, RoadmapFeature, RoadmapMilestone } from '@harness-engineering/types'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
```
