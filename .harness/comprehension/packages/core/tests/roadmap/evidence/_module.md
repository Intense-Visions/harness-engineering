---
schemaVersion: 1
module: 'packages/core/tests/roadmap/evidence'
sourceHash: 'fbb49f8cf60fbc9af8f38c669a71d3307122c725c8c7c1d22b9781b938937351'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'config.test.ts',
    'diff.test.ts',
    'install.test.ts',
    'ivwork-credentials.test.ts',
    'ivwork-fake.ts',
    'ivwork-http.test.ts',
    'reporter.test.ts',
  ]
---

## Interface Contract

```ts
export FAKE_URL
export FEATURE_12
export FakeIvWork
export TEST_ACCESS
export TEST_ACCESS_2
export TEST_KEY
export TEST_REFRESH
export TEST_REFRESH_2
export WHOAMI_KEY
export WHOAMI_PERSON
export apiError
```

## Dependency Slice

```
import { loadEvidenceConfig } from '../../../src/roadmap/evidence/config'
import { linkedRowDiff } from '../../../src/roadmap/evidence/diff'
import { createIvWorkContext, ensureEvidenceReporter, resetEnsuredEvidenceForTests } from '../../../src/roadmap/evidence/install'
import { IvWorkAuth, IvWorkAuthError, IvWorkCredentialStore, resolveIvWorkKey } from '../../../src/roadmap/evidence/ivwork/credentials'
import { loginIvWork, logoutIvWork, runDeviceLogin } from '../../../src/roadmap/evidence/ivwork/device-login'
import { IvWorkClient, IvWorkHttpError } from '../../../src/roadmap/evidence/ivwork/http'
import { ivworkFeaturePath, ivworkLinkInput, ivworkRefOf } from '../../../src/roadmap/evidence/ivwork/ref'
import { EvidenceReporter, flushEvidence, getEvidenceReporter, installEvidenceReporter, noteRoadmapWrite, resetEvidenceReportersForTests } from '../../../src/roadmap/evidence/reporter'
import { buildEvidenceSnapshot, buildEvidenceSnapshotReport } from '../../../src/roadmap/evidence/snapshot'
import { EvidenceAnswer, EvidenceReport, EvidenceSink } from '../../../src/roadmap/evidence/types'
import { FAKE_URL, FEATURE_12, FakeIvWork, TEST_ACCESS, TEST_ACCESS_2, TEST_KEY, TEST_REFRESH, TEST_REFRESH_2, WHOAMI_KEY, WHOAMI_PERSON, apiError } from './ivwork-fake'
import { FeatureStatus, Roadmap, RoadmapFeature } from '@harness-engineering/types'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
