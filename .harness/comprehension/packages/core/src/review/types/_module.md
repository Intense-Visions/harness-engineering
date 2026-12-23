---
schemaVersion: 1
module: 'packages/core/src/review/types'
sourceHash: '0df819b4356b7ce55ed009569b5ad384db086b94541216597a30f72570dc5202'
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
