---
schemaVersion: 1
module: 'packages/cli/src/registry'
sourceHash: '4f90b55b7d9dd773937341c2486b49b5447ed0e8d9403debc652eb493f97c20b'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'bundled-skills.ts',
    'freshness-checker.ts',
    'lockfile.ts',
    'npm-client.ts',
    'resolver.ts',
    'tarball.ts',
    'validator.ts',
  ]
---

## Interface Contract

```ts
export MAX_PROVIDERS
export PROBE_BUDGET_MS
export buildProbeScript
export cleanupTempDir
export downloadTarball
export evaluateEntry
export extractSkillName
export extractTarball
export fetchPackageMetadata
export findDependentsOf
export getBundledSkillNames
export getFreshnessNotification
export invalidateFreshnessState
export isFreshnessCheckEnabled
export placeSkillContent
export readFreshnessState
export readLockfile
export readNpmrcToken
export removeLockfileEntry
export removeSkillContent
export resolvePackageName
export resolveVersion
export searchNpmRegistry
export shouldRunFreshnessCheck
export spawnBackgroundFreshnessCheck
export updateLockfileEntry
export validateForPublish
export writeFreshnessState
export writeLockfile
```

## Dependency Slice

```
import { SkillMetadataSchema } from '../skill/schema'
import { resolveGlobalSkillsDir } from '../utils/paths'
import { getBundledSkillNames } from './bundled-skills'
import { SkillSource, SkillsLockfile } from './lockfile'
import { NpmPackageMetadata, NpmVersionInfo, fetchPackageMetadata, resolvePackageName } from './npm-client'
import { backgroundChildCwd, isUpdateCheckEnabled } from '@harness-engineering/core'
import { backgroundChildEnv } from '@harness-engineering/types'
import { execFileSync, spawn } from 'child_process'
import * as crypto from 'crypto'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import semver from 'semver'
import { parse } from 'yaml'
```
