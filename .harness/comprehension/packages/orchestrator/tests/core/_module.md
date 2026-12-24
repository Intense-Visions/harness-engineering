---
schemaVersion: 1
module: 'packages/orchestrator/tests/core'
sourceHash: '09a4e5f464e17343d49ec5d61c2aa2fc961f5e819e5d41685a95b13a610e14de'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'analysis-archive.test.ts',
    'analysis-comment.test.ts',
    'auto-publish.test.ts',
    'budget-governor.behavior.test.ts',
    'budget-governor.wired.test.ts',
    'bugfleet-analysis-archive-list-swallows.test.ts',
    'bugfleet-interaction-queue-list-swallows.test.ts',
    'bugfleet-stop-rearms-poll-timer.test.ts',
    'candidate-selection.test.ts',
    'circuit-breaker.test.ts',
    'claim-manager.test.ts',
    'concurrency.test.ts',
    'heartbeat.test.ts',
    'highlight-extractor.test.ts',
    'interaction-queue.test.ts',
    'lane-effect-persistence.test.ts',
    'lane-persistence.test.ts',
    'lane-readback.test.ts',
    'model-router.test.ts',
    'naming-aliases.test.ts',
    'orchestrator-identity.test.ts',
    'orchestrator-teardown.test.ts',
    'published-index.test.ts',
    'rate-limit.test.ts',
    'rate-limiter.test.ts',
    'reconciliation.test.ts',
    'retry.test.ts',
    'stale-claim.test.ts',
    'stall-detector.test.ts',
    'start-floating-promises.test.ts',
    'startup-reconciliation.test.ts',
    'state-machine.diagnostic-stall-budget.test.ts',
    'state-machine.prune-completed.test.ts',
    'state-machine.test.ts',
    'stop-drains-in-flight-tick.test.ts',
    'stop-during-start.test.ts',
    'stream-recorder.test.ts',
    'tick-jitter.test.ts',
    'triage-router.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { MockBackend } from '../../src/agent/backends/mock'
import { AnalysisArchive, AnalysisRecord } from '../../src/core/analysis-archive'
import { renderAnalysisComment } from '../../src/core/analysis-comment'
import { canAffordDispatch, createBudgetState, fleetKeyForIssue, getBudgetStatus, recordBudgetSpend, resolvePeriodLengthMs, rollBudgetPeriod } from '../../src/core/budget-governor'
import { isEligible, selectCandidates, sortCandidates } from '../../src/core/candidate-selection'
import { ClaimManager } from '../../src/core/claim-manager'
import { canDispatch, getAvailableSlots, getPerStateCount } from '../../src/core/concurrency'
import { extractHighlights, renderPRComment } from '../../src/core/highlight-extractor'
import { loadPublishedIndex, renderAnalysisComment, savePublishedIndex } from '../../src/core/index'
import { InteractionQueue, PendingInteraction, isTransientRenameError } from '../../src/core/interaction-queue'
import { OrchestratorLaneSignal, mapOrchestratorLane, persistLane } from '../../src/core/lane-persistence'
import { detectScopeTier, routeIssue } from '../../src/core/model-router'
import '../../src/core/orchestrator-identity'
import { loadPublishedIndex, savePublishedIndex } from '../../src/core/published-index'
import { computeRateLimitDelay } from '../../src/core/rate-limiter'
import { reconcileRunningIssues } from '../../src/core/reconciliation'
import { calculateRetryDelayMs } from '../../src/core/retry'
import { detectStalledIssues } from '../../src/core/stall-detector'
import { createEmptyState } from '../../src/core/state-helpers'
import { applyEvent } from '../../src/core/state-machine'
import { StreamRecorder } from '../../src/core/stream-recorder'
import { extractTitlePrefix, triageIssue } from '../../src/core/triage-router'
import * as orch from '../../src/index'
import { MaintenanceReporter } from '../../src/maintenance/reporter'
import { MaintenanceScheduler } from '../../src/maintenance/scheduler'
import { Orchestrator } from '../../src/orchestrator'
import { OrchestratorServer } from '../../src/server/http'
import { ClaimEffect, DispatchEffect, EscalateEffect, OrchestratorEvent, ScheduleRetryEffect, SideEffect } from '../../src/types/events'
import { LiveSession, OrchestratorState, RunningEntry } from '../../src/types/internal'
import { WorkspaceManager } from '../../src/workspace/manager'
import { noopExecFile } from '../helpers/noop-exec-file'
import { eventSourcing, loadTrackerSyncConfig } from '@harness-engineering/core'
import { ComplexityScore, EnrichedSpec, SimulationResult } from '@harness-engineering/intelligence'
import { AgentBudgetConfig, ConcernSignal, Err, EscalationConfig, Issue, IssueTrackerClient, Ok, WorkflowConfig } from '@harness-engineering/types'
import { execSync } from 'node:child_process'
import { EventEmitter } from 'node:events'
import fs, * as fs from 'node:fs'
import * as fs from 'node:fs/promises'
import { AddressInfo } from 'node:net'
import * as net from 'node:net'
import os, * as os from 'node:os'
import path, * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
