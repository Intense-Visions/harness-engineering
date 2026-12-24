---
schemaVersion: 1
module: 'packages/core/src/review/types'
sourceHash: '243155aafadc233a8b217eb1b60f5a4728b769af2ea2e09da64729884e15cacf'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'context.ts',
    'fan-out.ts',
    'index.ts',
    'mechanical.ts',
    'meta-judge.ts',
    'output.ts',
    'parallel-groups.ts',
    'pipeline.ts',
  ]
---

## Interface Contract

```ts
export *
```

## Dependency Slice

```
import { ContextBundle, DiffInfo, GraphAdapter, ReviewDomain } from './context'
import { ReviewFinding } from './fan-out'
import { EvidenceCoverageReport, MechanicalCheckResult } from './mechanical'
import { Rubric } from './meta-judge'
import { ClumpedCommentReport, GitHubInlineComment, PrMetadata, ReviewAssessment, ReviewStrength } from './output'
import { EscapedFrom, FindingClass, SecurityExploit } from '@harness-engineering/types'
```
