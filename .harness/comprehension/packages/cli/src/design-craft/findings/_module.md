---
schemaVersion: 1
module: 'packages/cli/src/design-craft/findings'
sourceHash: 'b1b5a0fb27a07847048e880e3cc32526320c49ec637156a1c68369402f7ab157'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['derived.ts', 'schema.ts']
---

## Interface Contract

```ts
export Confidence
export Impact
export Tier
export derivePriority
```

## Dependency Slice

```
import { ResponsiveGateResult } from '../../responsive/index.js'
import { Confidence, Impact, Tier } from '../../shared/craft/findings/axes.js'
import { CraftAbstention, CraftUnanalyzableFile } from '../../shared/craft/scope.js'
import { ClumpView } from '@harness-engineering/core'
```
