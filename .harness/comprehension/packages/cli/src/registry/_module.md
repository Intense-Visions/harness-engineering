---
schemaVersion: 1
module: 'packages/cli/src/registry'
sourceHash: '98bd8dd70b778e2641f578836ca2cac8031138dd53797a2184475be38a1a1cd3'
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
import { isUpdateCheckEnabled } from '@harness-engineering/core'
import { backgroundChildEnv } from '@harness-engineering/types'
import { execFileSync, spawn } from 'child_process'
import * as crypto from 'crypto'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import semver from 'semver'
import { parse } from 'yaml'
```
