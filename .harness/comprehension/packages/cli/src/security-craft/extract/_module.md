---
schemaVersion: 1
module: 'packages/cli/src/security-craft/extract'
sourceHash: 'bf0974cc342d5075012db0ad221bf721bcc3477b1ee041c1e3083e29226fd5da'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['discover.ts', 'signals.ts']
---

## Interface Contract

```ts
export detectSignals
export discoverSourceFiles
```

## Dependency Slice

```
import { parseCraftSourceFile } from '../../shared/craft/extract/parse-ts.js'
import { resolveSourceRoots } from '../../shared/craft/extract/source-roots.js'
import { SecuritySignal, SignalKind } from '../findings/schema.js'
import * as fs from 'node:fs'
import * as path from 'node:path'
import ts from 'typescript'
```
