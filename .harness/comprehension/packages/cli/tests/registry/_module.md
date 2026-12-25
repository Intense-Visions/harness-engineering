---
schemaVersion: 1
module: 'packages/cli/tests/registry'
sourceHash: '123fe2ca82efc6320bbee6e97f50ccfc6adcbd7ec79b45b92a1bd14d3f167417'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'bundled-skills.test.ts',
    'freshness-checker-child-env.test.ts',
    'freshness-checker.test.ts',
    'install-uninstall-roundtrip.test.ts',
    'lockfile.test.ts',
    'npm-client.test.ts',
    'npmrc.test.ts',
    'resolver.test.ts',
    'tarball.test.ts',
    'validator.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { runInstall } from '../../src/commands/install'
import { runUninstall } from '../../src/commands/uninstall'
import { getBundledSkillNames } from '../../src/registry/bundled-skills'
import { FreshnessProvider, FreshnessState, MAX_PROVIDERS, buildProbeScript, evaluateEntry, getFreshnessNotification, isFreshnessCheckEnabled, readFreshnessState, shouldRunFreshnessCheck, spawnBackgroundFreshnessCheck, writeFreshnessState } from '../../src/registry/freshness-checker'
import { LockfileEntry, SkillSource, SkillsLockfile, readLockfile, removeLockfileEntry, updateLockfileEntry, writeLockfile } from '../../src/registry/lockfile'
import { NpmPackageMetadata, downloadTarball, fetchPackageMetadata, readNpmrcToken, resolvePackageName, searchNpmRegistry } from '../../src/registry/npm-client'
import { findDependentsOf, resolveVersion } from '../../src/registry/resolver'
import { cleanupTempDir, extractTarball, placeSkillContent } from '../../src/registry/tarball'
import { ValidationResult, validateForPublish } from '../../src/registry/validator'
import { SPAWN_BOUND } from '../e2e/support/spawn-bound'
import { ChildProcess, SpawnOptions, execFileSync, realSpawn } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { pathToFileURL } from 'url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
