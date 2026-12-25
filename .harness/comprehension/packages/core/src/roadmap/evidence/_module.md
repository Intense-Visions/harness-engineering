---
schemaVersion: 1
module: 'packages/core/src/roadmap/evidence'
sourceHash: '5c9968679ad86f73131135eb2e229a804c41a5660497fca5ff6c84074c6d43cc'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'config.ts',
    'diff.ts',
    'index.ts',
    'install.ts',
    'launch-env.ts',
    'observe.ts',
    'reporter.ts',
    'snapshot.ts',
    'types.ts',
  ]
---

## Interface Contract

```ts
export DeviceLoginOptions
export EVIDENCE_FILE_LESS_REFUSAL
export EVIDENCE_LIMITS
export EVIDENCE_ROW_STATUSES
export EvidenceAnswer
export EvidenceDeps
export EvidenceObservation
export EvidenceObserveOptions
export EvidenceReport
export EvidenceReporter
export EvidenceReporterOptions
export EvidenceSink
export EvidenceSkippedRow
export EvidenceSnapshotReport
export IVWORK_API_ERROR_CODES
export IVWORK_DEFAULT_URL
export IVWORK_INITIATIVE_RE
export IVWORK_KEY_EXPIRES_HEADER
export IVWORK_KIND
export IVWORK_NOT_SIGNED_IN
export IVWORK_OAUTH_ERROR_CODES
export IVWORK_URL_ENV
export IvWorkApiErrorCode
export IvWorkAuth
export IvWorkAuthError
export IvWorkAuthErrorCode
export IvWorkClient
export IvWorkClientOptions
export IvWorkContext
export IvWorkCredentialStore
export IvWorkDeviceCode
export IvWorkFeatureRef
export IvWorkHttpError
export IvWorkOAuthErrorCode
export IvWorkScope
export IvWorkSink
export IvWorkTokens
export IvWorkWhoami
export LAUNCH_ENV_SLOT
export LaunchEnv
export LoadEvidenceConfigDeps
export LoginOptions
export LogoutOptions
export OBSERVATION_RESULTS
export ObservationResult
export ObservationSet
export ResolvedEvidenceConfig
export StoredDeviceLogin
export TokenOutcome
export buildEvidenceSnapshot
export buildEvidenceSnapshotReport
export createIvWorkContext
export ensureEvidenceReporter
export flushEvidence
export getEvidenceReporter
export installEvidenceReporter
export isIvWorkUrlConfirmed
export isIvworkFeatureRef
export ivworkKeyHostRefusal
export ivworkLinkInput
export ivworkRefOf
export ivworkSafeText
export launchEnv
export linkedRowDiff
export loadEvidenceConfig
export loginIvWork
export logoutIvWork
export noteRoadmapWrite
export recordLaunchEnv
export resetEnsuredEvidenceForTests
export resetEvidenceReportersForTests
export resolveIvWorkKey
export runDeviceLogin
export uninstallEvidenceReporter
```

## Dependency Slice

```
import { deriveRepoFromGitRemote } from '../derive-repo'
import { slugifyFeatureName } from '../store/monolith-store'
import { IVWORK_URL_ENV, LoadEvidenceConfigDeps, ResolvedEvidenceConfig, isIvWorkUrlConfirmed, loadEvidenceConfig } from './config'
import { linkedRowDiff } from './diff'
import { IvWorkAuth, IvWorkCredentialStore, resolveIvWorkKey } from './ivwork/credentials'
import { IvWorkClient } from './ivwork/http'
import { RefOutcome, ivworkRefOf } from './ivwork/ref'
import { IvWorkSink } from './ivwork/sink'
import { launchEnv } from './launch-env'
import { EvidenceObserveOptions, linkedRows, presentObservation, removedObservation } from './observe'
import { EvidenceReporter, getEvidenceReporter, installEvidenceReporter } from './reporter'
import { EVIDENCE_LIMITS, EVIDENCE_ROW_KEY_RE, EVIDENCE_SOURCE_RE, EvidenceAnswer, EvidenceObservation, EvidenceReport, EvidenceSink, EvidenceSkippedRow, IVWORK_DEFAULT_URL, IVWORK_WORKSPACE_RE, ObservationSet } from './types'
import { Err, FeatureStatus, Ok, Result, Roadmap, RoadmapFeature, normalizeEvidenceUrl } from '@harness-engineering/types'
import * as fs from 'node:fs'
import * as path from 'node:path'
```
