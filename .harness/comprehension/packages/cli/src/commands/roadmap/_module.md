---
schemaVersion: 1
module: 'packages/cli/src/commands/roadmap'
sourceHash: 'bb3632a97ff9c848b86c0882cf68c6c6c80158fdfacd9ee523042de2742320a6'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'index.ts',
    'install-hook.test.ts',
    'install-hook.ts',
    'migrate-lock.ts',
    'migrate.ts',
    'reconcile.ts',
    'referenced-issues.ts',
    'regen.ts',
    'report.ts',
    'shard-io.ts',
    'shard.ts',
    'sync-deps.ts',
    'sync-report.ts',
    'sync-verdict.ts',
    'sync.ts',
    'triage-approve.test.ts',
    'triage-approve.ts',
    'triage-feature.ts',
    'triage-pool.test.ts',
    'triage-pool.ts',
    'triage-provider.test.ts',
    'triage-provider.ts',
    'triage.test.ts',
    'triage.ts',
    'unshard.ts',
  ]
---

## Interface Contract

```ts
export createRoadmapCommand
```

## Dependency Slice

```
import { resolveConfig, resolveProject } from '../../config/loader'
import { loadDotenvWithNotice } from '../../env/project-dotenv'
import { loadGraphStore } from '../../mcp/utils/graph-loader'
import { logger } from '../../output/logger'
import { envEnabled } from '../../utils/env-flag'
import { CLIError, ExitCode } from '../../utils/errors'
import { integerFlag, parseIntegerValue } from '../../utils/flag-parsers'
import { CLI_VERSION } from '../../version'
import { DEFAULT_REGEN_COMMAND, HOOK_BLOCK_BEGIN, HOOK_BLOCK_END, buildRegenBlock, createRoadmapInstallHookCommand, mergeHookContent, runRoadmapInstallHook } from './install-hook'
import { createRoadmapMigrateCommand } from './migrate'
import { acquireMigrateLock, isRefusal } from './migrate-lock'
import { createRoadmapReconcileCommand } from './reconcile'
import { createRoadmapReferencedIssuesCommand } from './referenced-issues'
import { createRoadmapRegenCommand } from './regen'
import { createRoadmapReportCommand } from './report'
import { createRoadmapShardCommand } from './shard'
import { NodeShardIO, createNodeShardIO } from './shard-io'
import { createRoadmapSyncCommand } from './sync'
import { resolveAdapter, resolveConfig } from './sync-deps'
import { RoadmapSyncReport, buildReport, logSyncReport } from './sync-report'
import { verdictFor } from './sync-verdict'
import { buildPrecedentLookup, buildShapeHistory, createRoadmapTriageCommand, featureToIssue, isActionable, renderBrainstormHuman, renderBrainstormJson, renderHuman, renderJson, runBrainstormReport, runTriageReport } from './triage'
import { ReadyCandidate, buildApprovalPlan, deriveReadyCandidates, resolveEffectiveStage } from './triage-approve.js'
import { BrainstormReportRow, featureToIssue, isActionable } from './triage-feature.js'
import { PoolSnapshotStore, resolvePreferredLocalModel } from './triage-pool.js'
import { TriageProviderConfig, resolveTriageProvider } from './triage-provider.js'
import { BrainstormReportRow, runApproveCommand } from './triage.js'
import { createRoadmapUnshardCommand } from './unshard'
import { DenominatedMetric, Err, EvidenceAnswer, EvidenceDeps, EvidenceObservation, EvidenceReport, EvidenceSkippedRow, ExternalSyncOptions, ExternalTicketState, GitHubIssuesSyncAdapter, IVWORK_NOT_SIGNED_IN, Ok, PnyonSyncAdapter, PnyonTrackerAdapter, Result, Roadmap, RoadmapFeature, RoadmapMeta, RoadmapStore, RoadmapTrackerClient, Shard, ShardIO, SuppressedInbound, SyncResult, TrackedFeature, TrackerSyncAdapter, TrackerSyncConfig, assertRegeneratedRoundTrip, assertSemanticRoundTrip, buildEvidenceSnapshotReport, buildExternalId, census, createIvWorkContext, createTrackerClient, diagnoseTrackerSyncConfig, ensureEvidenceReporter, eventSourcing, explainTrackerSyncConfig, fullSync, ivworkRefOf, loadProjectRoadmapMode, loadTrackerClientConfigFromProject, loadTrackerSyncConfig, migrate, parseReferencedIssues, parseRoadmap, reconcileDoneFromClosedIssues, regenerate, resolveRoadmapStore, resolveRoadmapStoreForFile, roadmapSourceExists, roadmapToShards, serializeMeta, serializeRoadmap, serializeShard, unknownPopulation, verdictForMetrics, writeRegeneratedRoadmap } from '@harness-engineering/core'
import { GraphNode, GraphStore } from '@harness-engineering/graph'
import { AnalysisProvider, AnthropicAnalysisProvider, ForkGenerator, OpenAICompatibleAnalysisProvider, PrecedentLookup, RatchetOutcome, RatchetStage, StagedGoNoGoCandidate, V1_MAX_STAGE, dispatchableShapeKey, resolveGoNoGoStaged, resolveStage, shapeKey } from '@harness-engineering/intelligence'
import { BrainstormWiringDeps, PoolState, PoolStateStore, RankProfile, RankableCandidate, TriageMarkItem, TriageVerdict, WiredBrainstormResult, artifactPresenceFromIssue, detectScopeTier, markApprovedForDispatch, poolStateToCandidates, precedentLookupFromStored, rankTriageCandidates, runBrainstormForIssue, triageIssue } from '@harness-engineering/orchestrator'
import { Issue, Roadmap, RoadmapFeature, ScopeTier, SkippedCreate } from '@harness-engineering/types'
import chalk from 'chalk'
import { Command } from 'commander'
import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as fsp from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
