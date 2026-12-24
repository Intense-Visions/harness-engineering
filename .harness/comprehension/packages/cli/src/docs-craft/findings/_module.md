---
schemaVersion: 1
module: 'packages/cli/src/docs-craft/findings'
sourceHash: 'd6dacb754ab287109245b9ad7d0bf55f7e63a65959200abcac8b3d200ed5c86f'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['schema.ts']
---

## Interface Contract

```ts
export Confidence
export Impact
export Tier
```

## Dependency Slice

```
import { Confidence, Impact, Tier } from '../../shared/craft/findings/axes.js'
import { CraftAbstention, CraftUnanalyzableFile } from '../../shared/craft/scope.js'
import { DocKind } from '../catalog/rubrics/types.js'
import { ClumpView } from '@harness-engineering/core'
```
