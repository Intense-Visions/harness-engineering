---
schemaVersion: 1
module: 'packages/core/src/roadmap/evidence/ivwork'
sourceHash: 'ea0a92992c9853a892a69da926023c7b46c3cb5a63bd7b2e7f24a85ace4683d2'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['credentials.ts', 'device-login.ts', 'http.ts', 'ref.ts', 'sink.ts']
---

## Interface Contract

```ts
export IVWORK_INITIATIVE_RE
export IVWORK_KIND
export IVWORK_NOT_SIGNED_IN
export IvWorkAuth
export IvWorkAuthError
export IvWorkClient
export IvWorkCredentialStore
export IvWorkHttpError
export IvWorkSink
export isIvworkFeatureRef
export ivworkFeaturePath
export ivworkLinkInput
export ivworkRefOf
export loginIvWork
export logoutIvWork
export resolveIvWorkKey
export runDeviceLogin
export safeText
export storedFromTokens
```

## Dependency Slice

```
import { createUlidFactory } from '../../../waypoint/ulid'
import { EvidenceAnswer, EvidenceReport, EvidenceSink, IVWORK_ACCESS_TOKEN_RE, IVWORK_API_ERROR_CODES, IVWORK_DEVICE_GRANT_TYPE, IVWORK_FEATURE_REF_RE, IVWORK_KEY_EXPIRES_HEADER, IVWORK_KEY_RE, IVWORK_OAUTH_ERROR_CODES, IVWORK_PATH_REF_RE, IVWORK_REFRESH_GRANT_TYPE, IVWORK_REFRESH_TOKEN_RE, IVWORK_WORKSPACE_RE, IvWorkApiErrorCode, IvWorkDeviceCode, IvWorkFeatureRef, IvWorkOAuthErrorCode, IvWorkTokens, IvWorkWhoami, OBSERVATION_RESULTS } from '../types'
import { IvWorkAuth, IvWorkAuthError, IvWorkCredentialStore, storedFromTokens } from './credentials'
import { IvWorkClient, IvWorkHttpError, safeText } from './http'
import { IVWORK_KIND, ivworkFeaturePath, ivworkLinkInput } from './ref'
import { Err, Ok, Result } from '@harness-engineering/types'
import { randomBytes } from 'node:crypto'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
```
