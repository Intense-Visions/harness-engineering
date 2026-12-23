---
schemaVersion: 1
module: 'packages/cli/src/shared/craft'
sourceHash: '0c2dde5b15a9486d57202fa8a9111105cf5080ed5bb6227bb73ede263bfe85aa'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['diagnostics.ts', 'fenced-json.test.ts', 'fenced-json.ts', 'scope.ts']
---

## Interface Contract

```ts
export CRAFT_INTEGER_INPUT_MINIMUMS
export craftEmptyResultLine
export craftInputError
export craftIntegerInputError
export craftPathError
export describeCraftResolution
export extractCraftFile
export extractCraftFileSync
export extractFencedJsonPayload
export formatCraftDiagnostic
export formatCraftUnanalyzable
export readCraftFile
export withCraftAbstention
```

## Dependency Slice

```
import { extractFencedJsonPayload } from './fenced-json.js'
import { CraftLlmResolution } from './llm/provider.js'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { describe, expect, it } from 'vitest'
```
