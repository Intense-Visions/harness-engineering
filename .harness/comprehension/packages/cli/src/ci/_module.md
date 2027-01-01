---
schemaVersion: 1
module: 'packages/cli/src/ci'
sourceHash: '2576039173f7796826d77a59e36be1a83e8bfd4f197c3b43d3444cc95f11f1b0'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['attribute-failure.ts']
---

## Interface Contract

```ts
export AttributeFailureError
export attributePrFailure
export describeLogFailure
export execGh
```

## Dependency Slice

```
import { parsePrFiles, prFilesArgs } from '../github/pr-files'
import { AttributionResult, CorrelatedRun, FailingTest, FlakeVerdict, RunObservation, RunOrigin, attributeFailure, parseFailingTests, testKey } from '@harness-engineering/core'
import { execFile } from 'node:child_process'
```
