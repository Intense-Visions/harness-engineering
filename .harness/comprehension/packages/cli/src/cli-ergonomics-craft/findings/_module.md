---
schemaVersion: 1
module: 'packages/cli/src/cli-ergonomics-craft/findings'
sourceHash: '66bb375895d2c3ab6b4d1b8df697dbee2884e4e00423b752f125f48ac6e87834'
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
import { CommandKind } from '../catalog/rubrics/types.js'
import { ClumpView } from '@harness-engineering/core'
```
