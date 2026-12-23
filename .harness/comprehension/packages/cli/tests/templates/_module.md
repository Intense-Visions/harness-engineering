---
schemaVersion: 1
module: 'packages/cli/tests/templates'
sourceHash: '8a13137816cb6f557a4f39638c46267c2d78f400d70d9dc63faf0164453b50fb'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'agents-append.test.ts',
    'ci-pre-merge-brief.test.ts',
    'ci-required-review.test.ts',
    'ci-templates-placement.test.ts',
    'config-template-validates.test.ts',
    'engine-cov544.test.ts',
    'engine.test.ts',
    'eslint-plugin-pin.test.ts',
    'framework-entry-points.test.ts',
    'java-entry-class.test.ts',
    'merger.test.ts',
    'performance-entry-points.test.ts',
    'post-write.test.ts',
    'scaffolded-tooling-nesting.test.ts',
    'schema.test.ts',
    'snapshot.test.ts',
    'template-content.test.ts',
    'template-thresholds.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { runCleanup } from '../../src/commands/cleanup'
import { runInit } from '../../src/commands/init'
import { HarnessConfigSchema } from '../../src/config/schema'
import { collectStrippedKeys } from '../../src/config/stripped-keys'
import { appendFrameworkSection, buildFrameworkSection } from '../../src/templates/agents-append'
import { ResolvedTemplate, TemplateContext, TemplateEngine } from '../../src/templates/engine'
import { deepMergeJson, mergePackageJson } from '../../src/templates/merger'
import { applyEcosystemAfterCreate, ensureComprehensionSearchIgnore, ensureHarnessGitignore, persistToolingConfig } from '../../src/templates/post-write'
import { TemplateMetadataSchema } from '../../src/templates/schema'
import '../../tsup.config'
import { SPAWN_BOUND } from '../e2e/support/spawn-bound'
import { COMPREHENSION_ROOT, SECURITY_SCAN_EXTENSIONS } from '@harness-engineering/core'
import * as fs from 'fs'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import * as os from 'node:os'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as yaml from 'yaml'
```
