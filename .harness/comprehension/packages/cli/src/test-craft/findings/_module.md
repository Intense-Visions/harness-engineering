---
schemaVersion: 1
module: 'packages/cli/src/test-craft/findings'
sourceHash: '18e8822e6c9d388148e52ab040a9e7ffbbcf6b9d027a360b671f7445a8d65769'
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
