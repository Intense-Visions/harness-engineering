---
schemaVersion: 1
module: 'packages/cli/src/api-craft/findings'
sourceHash: '2fcd3a80ed06bb507b248b28bd3506be62c4cbcc2a166fd250b62f83d1b156e4'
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
import { ApiSurfaceKind } from '../catalog/rubrics/types.js'
import { ClumpView } from '@harness-engineering/core'
```
