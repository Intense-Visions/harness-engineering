---
schemaVersion: 1
module: 'packages/cli/src/env'
sourceHash: '02944d36e1de1e69207ddf3c005bd84f940606abcece6b292f5f744faccc9783'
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
