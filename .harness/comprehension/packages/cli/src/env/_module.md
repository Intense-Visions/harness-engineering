---
schemaVersion: 1
module: 'packages/cli/src/env'
sourceHash: 'afb27e918ec6d96d102340c2ed9fadd452b025b086a3b9ba65bc08e98f14eb33'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['project-dotenv.ts']
---

## Interface Contract

```ts
export loadDotenvWithNotice
export loadProjectDotenv
export skippedDotenvNotice
```

## Dependency Slice

```
import { isDeniedFromProjectEnv } from '@harness-engineering/types'
import { DotenvConfigOptions, config } from 'dotenv'
```
