---
schemaVersion: 1
module: 'packages/core/tests/roadmap'
sourceHash: 'eb314dae37af554c7cff307df3295bfc63ac1c7cc8941a90cc0d8972d25118c1'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'assignee-lifecycle-waypoint.test.ts',
    'assignee-lifecycle.test.ts',
    'assignment-history-round-trip.test.ts',
    'bugfleet-crlf-roadmap-parse.test.ts',
    'bugfleet-milestone-backlog-prefix-roundtrip.test.ts',
    'bugfleet-plan-path-suffix-crosstalk.test.ts',
    'bugfleet-preservation-history-keys-leak.test.ts',
    'derive-repo.test.ts',
    'external-id-path-traversal.test.ts',
    'field-injection-2623.test.ts',
    'fixtures.ts',
    'github-issues-state-guard.test.ts',
    'github-issues.test.ts',
    'groups-write-paths.test.ts',
    'heading.test.ts',
    'health.test.ts',
    'initiative-field.test.ts',
    'load-mode.test.ts',
    'load-tracker-client-config.test.ts',
    'mode-public-surface.test.ts',
    'mode.test.ts',
    'parse-block.test.ts',
    'parse-extended.test.ts',
    'parse-groups.test.ts',
    'parse.test.ts',
    'pilot-scoring-blockers.test.ts',
    'pilot-scoring-file-less.test.ts',
    'pilot-scoring-inputs.test.ts',
    'pilot-scoring-mode-stub.test.ts',
    'pilot-scoring.test.ts',
    'preservation.test.ts',
    'promote.test.ts',
    'reconcile.test.ts',
    'referenced-issues.test.ts',
    'repro-1862-history-silent-deletion.test.ts',
    'repro-1961-history-parser-edges.test.ts',
    'repro-assignment-history-pipe.test.ts',
    'roundtrip-inverse-2166.test.ts',
    'serialize-extended.test.ts',
    'serialize-groups.test.ts',
    'serialize-list-field-comma.test.ts',
    'serialize-summary-multiline.test.ts',
    'serialize.test.ts',
    'sync-engine-guards.test.ts',
    'sync-engine.test.ts',
    'sync.test.ts',
    'tracker-config-diagnosis.test.ts',
    'tracker-sync.test.ts',
  ]
---

## Interface Contract

```ts
export EMPTY_BACKLOG
export EMPTY_BACKLOG_MD
export EXTENDED_FIELDS_MD
export EXTENDED_FIELDS_ROADMAP
export GROUPED_ROADMAP
export GROUPED_ROADMAP_MD
export HISTORY_MD
export HISTORY_ROADMAP
export INVALID_STATUS_MD
export MARKER_NAMES
export NO_FRONTMATTER_MD
export VALID_ROADMAP
export VALID_ROADMAP_MD
```

## Dependency Slice

```
import * as core from '../../src/index'
import { GitHubIssuesSyncAdapter, parseExternalId } from '../../src/roadmap/adapters/github-issues'
import { assigneeInvariantHolds, claim, isClaimableBy, isMachineAssignee, pushAssigneeToExternal, release, setStatus } from '../../src/roadmap/assignee-lifecycle'
import { UnreadableAssignmentHistoryError, parseAssignmentHistory, serializeAssignmentHistory } from '../../src/roadmap/assignment-history'
import { findBlockedRoadmapCandidates, shardSlugAliases } from '../../src/roadmap/blocker-resolution'
import { deriveRepoFromGitRemote, parseOwnerRepoFromRemoteUrl } from '../../src/roadmap/derive-repo'
import { githubRepoPath, parseExternalId } from '../../src/roadmap/external-id'
import { validateRoadmapFeatureFields } from '../../src/roadmap/field-guard'
import { FEATURE_PREFIX, GROUP_PREFIX, matchFeatureHeadings, parseFeatureHeading, serializeFeatureHeading } from '../../src/roadmap/heading'
import { checkRoadmapHealth, defaultIsArchive, groomRoadmap, isUnactionablePlanned } from '../../src/roadmap/health'
import { INITIATIVE_PATTERN, isValidInitiative } from '../../src/roadmap/initiative'
import { decodeListField, encodeListField, encodeListItem } from '../../src/roadmap/list-field'
import { loadProjectRoadmapMode } from '../../src/roadmap/load-mode'
import { loadTrackerClientConfigFromProject } from '../../src/roadmap/load-tracker-client-config'
import { RoadmapMode, getRoadmapMode } from '../../src/roadmap/mode'
import { parseFeatureBlock, parseRoadmap } from '../../src/roadmap/parse'
import { PilotScoringOptions, ScoredCandidate, assignFeature, scoreRoadmapCandidates, scoreRoadmapCandidatesForMode } from '../../src/roadmap/pilot-scoring'
import { scoreRoadmapCandidatesFileLess } from '../../src/roadmap/pilot-scoring-file-less'
import { findUnpreservedLines } from '../../src/roadmap/preservation'
import { decidePromotionForRow, promoteFeature } from '../../src/roadmap/promote'
import { reconcileDoneFromClosedIssues } from '../../src/roadmap/reconcile'
import { parseReferencedIssues } from '../../src/roadmap/referenced-issues'
import { serializeFeature, serializeRoadmap } from '../../src/roadmap/serialize'
import { resolveRoadmapStoreForFile } from '../../src/roadmap/store/factory'
import { parseMeta, serializeMeta } from '../../src/roadmap/store/meta'
import { assertSemanticRoundTrip, roadmapToShards } from '../../src/roadmap/store/migration'
import { slugifyFeatureName } from '../../src/roadmap/store/monolith-store'
import { regenerate, writeRegeneratedRoadmap } from '../../src/roadmap/store/regenerator'
import { RoadmapStore, Shard } from '../../src/roadmap/store/roadmap-store'
import { parseShard, serializeShard } from '../../src/roadmap/store/shard'
import { ShardIO } from '../../src/roadmap/store/shard-store'
import { decodeSummaryField, encodeSummaryField } from '../../src/roadmap/summary-field'
import { syncRoadmap } from '../../src/roadmap/sync'
import { _resetSyncMutex, fullSync, syncFromExternal, syncRowToExternal, syncToExternal } from '../../src/roadmap/sync-engine'
import { TrackedFeature } from '../../src/roadmap/tracker'
import { SYNC_SUPPORTED_TRACKER_KINDS, diagnoseTrackerSyncConfig, explainTrackerSyncConfig, loadTrackerSyncConfig } from '../../src/roadmap/tracker-config'
import { ExternalSyncOptions, TrackerSyncAdapter, resolveReverseStatus } from '../../src/roadmap/tracker-sync'
import { GitHubIssuesTrackerAdapter } from '../../src/roadmap/tracker/adapters/github-issues'
import { emitEvent } from '../../src/state/event-sourcing'
import { initWaypointEmitter, resetWaypointEmitterForTests } from '../../src/waypoint/emitter'
import { EMPTY_BACKLOG, EMPTY_BACKLOG_MD, EXTENDED_FIELDS_MD, EXTENDED_FIELDS_ROADMAP, GROUPED_ROADMAP, GROUPED_ROADMAP_MD, HISTORY_MD, HISTORY_ROADMAP, INVALID_STATUS_MD, MARKER_NAMES, NO_FRONTMATTER_MD, VALID_ROADMAP, VALID_ROADMAP_MD } from './fixtures'
import { META_WITH_HISTORY, MIGRATION_ROADMAP, MONOLITH_ROADMAP, OLD_ROADMAP_MD } from './store/fixtures'
import { getRoadmapMode } from '@harness-engineering/core'
import { AssignmentRecord, Err, ExternalTicket, ExternalTicketState, FeatureStatus, Ok, Result, Roadmap, RoadmapFeature, RoadmapMilestone, SdlcEvent, TrackerSyncConfig } from '@harness-engineering/types'
import * as fs from 'fs'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import * as os from 'node:os'
import { join } from 'node:path'
import * as path from 'node:path'
import * as os from 'os'
import * as path from 'path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
```
