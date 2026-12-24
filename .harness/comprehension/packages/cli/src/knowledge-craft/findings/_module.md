---
schemaVersion: 1
module: 'packages/cli/src/knowledge-craft/findings'
sourceHash: 'cce978a5f36c1d8ce08527453a2289490108eec5db6593faeeec69022044b7b5'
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
