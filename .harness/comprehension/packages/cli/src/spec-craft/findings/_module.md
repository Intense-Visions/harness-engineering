---
schemaVersion: 1
module: 'packages/cli/src/spec-craft/findings'
sourceHash: '28616bb2803fa84c69031450b9e3cc38fc3b274fcd3e4b004bf14de489be38cc'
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
