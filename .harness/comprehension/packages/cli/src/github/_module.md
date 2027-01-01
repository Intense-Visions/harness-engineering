---
schemaVersion: 1
module: 'packages/cli/src/github'
sourceHash: '37ee1636379ba4fbde8b0c2b419a2a9b99037b572a4774b3e1324d4a1dc29310'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['pr-files.ts', 'pr.ts']
---

## Interface Contract

```ts
export commentsOf
export defaultPrReader
export listPrComments
export parsePrFiles
export prFilesArgs
export resolvePrNumber
```

## Dependency Slice

```
import { execFileSync } from 'node:child_process'
```
