---
schemaVersion: 1
module: 'packages/cli/src/copy-craft/findings'
sourceHash: '6a0b0a516396dbb65322b1a36e24ab44779a7cace9fd990d4ab233bd7174bf76'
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
import { ClumpView } from '@harness-engineering/core'
```
