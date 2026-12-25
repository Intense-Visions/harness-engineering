---
schemaVersion: 1
module: 'packages/cli/src/env'
sourceHash: '558013deedfcb8513df9e844c33f172786449a068f417634a161619c7b9c238e'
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
