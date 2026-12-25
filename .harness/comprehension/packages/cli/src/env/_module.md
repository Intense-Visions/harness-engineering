---
schemaVersion: 1
module: 'packages/cli/src/env'
sourceHash: '42814c838e82b8448bea4774c493a179aa9045b04ad28a79e9fea3a27c737cbd'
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
import { isCodeLoadingEnvVar } from '@harness-engineering/types'
import { DotenvConfigOptions, config } from 'dotenv'
```
