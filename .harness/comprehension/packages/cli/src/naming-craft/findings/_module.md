---
schemaVersion: 1
module: 'packages/cli/src/naming-craft/findings'
sourceHash: 'ed8f4d7735a66ceac4aa9b5aa25ee578be1867bdab44a2adb275078c812316ec'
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
import { Confidence, Impact, Tier } from '../../shared/craft/findings/axes.js'
import { CraftAbstention, CraftUnanalyzableFile } from '../../shared/craft/scope.js'
import { ClumpView } from '@harness-engineering/core'
```
