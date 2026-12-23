---
schemaVersion: 1
module: 'packages/cli/tests/ci'
sourceHash: '29a71ffbd124733a23284ee221ef8aca30c82c1ed12a1c8d24648080e3e845d8'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'attribute-failure-exec.test.ts',
    'attribute-failure.test.ts',
    'baseline-diff-guard.test.ts',
    'check.test.ts',
    'diff-scope-guard.test.ts',
    'harness-cache-ignore.test.ts',
    'harness-metrics-ignore.test.ts',
    'harness-reviews-ignore.test.ts',
    'init.test.ts',
    'notify.test.ts',
    'roadmap-auto-done-workflow.test.ts',
    'summarize-test-failures.test.ts',
    'vitest-prepush-reporter.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { assertBaselineOnly } from '../../../../scripts/lib/baseline-diff-guard.mjs'
import { assertDiffScope } from '../../../../scripts/lib/diff-scope-guard.mjs'
import { extractFailures, findReportPaths, formatSummary } from '../../../../scripts/summarize-test-failures.mjs'
import { prepushTestOptions } from '../../../../scripts/vitest-prepush-reporter.mjs'
import { GhRunner, attributePrFailure, describeLogFailure } from '../../src/ci/attribute-failure'
import { formatAttributionReport, runAttributeFailure } from '../../src/commands/ci/attribute-failure'
import { createCheckCommand, runCICheck } from '../../src/commands/ci/check'
import { createInitCommand, generateCIConfig } from '../../src/commands/ci/init'
import { createNotifyCommand } from '../../src/commands/ci/notify'
import { resolveConfig } from '../../src/config/loader'
import { ExitCode } from '../../src/utils/errors'
import { SPAWN_BOUND } from '../e2e/support/spawn-bound'
import { resolveProjectFrom } from '../helpers/resolve-project-mock'
import { runCIChecks } from '@harness-engineering/core'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import * as fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import YAML, { parse } from 'yaml'
```
