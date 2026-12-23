---
schemaVersion: 1
module: 'packages/cli/src/commands/ci'
sourceHash: '50e90e54776b69fa52c63436fed4f80bb94566079c851616722046af02aa34d9'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['attribute-failure.ts', 'check.ts', 'index.ts', 'init.ts', 'notify.test.ts', 'notify.ts']
---

## Interface Contract

```ts
export createCICommand
```

## Dependency Slice

```
import { AttributeFailureError, AttributeFailureReport, GhRunner, JobAttribution, attributePrFailure, execGh } from '../../ci/attribute-failure'
import { resolveConfig, resolveProject } from '../../config/loader'
import { OutputMode } from '../../output/formatter'
import { logger } from '../../output/logger'
import { CLIError, ExitCode } from '../../utils/errors'
import { integerFlag } from '../../utils/flag-parsers'
import { resolveOutputMode } from '../../utils/output'
import { createAttributeFailureCommand } from './attribute-failure'
import { createCheckCommand } from './check'
import { createInitCommand } from './init'
import { createNotifyCommand } from './notify'
import { CICheckName, CICheckReport, CIFailOnSeverity, CINotifier, CINotifyTarget, CIPlatform, ConstraintStage, Err, GitHubIssuesSyncAdapter, Ok, Result, TrackerSyncConfig, runCIChecks } from '@harness-engineering/core'
import { Command } from 'commander'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
