---
schemaVersion: 1
module: 'packages/core/src/rollback'
sourceHash: 'a02cae1ba025e85028ca96b33d233f337d1e34bce45e6dca0dc28c4ab85fe622'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['classify.test.ts', 'classify.ts', 'index.ts', 'io.ts', 'types.ts']
---

## Interface Contract

```ts
export BoundedList
export ClassifyInput
export LaterMerge
export ResolvedTarget
export RollbackDecision
export RollbackIO
export classifyRevert
```

## Dependency Slice

```
import { classifyRevert } from './classify'
import { RollbackIO } from './io'
import { BoundedList, ClassifyInput, LaterMerge, RollbackDecision } from './types'
import { describe, expect, it } from 'vitest'
```
