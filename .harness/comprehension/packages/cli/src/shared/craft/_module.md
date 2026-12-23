---
schemaVersion: 1
module: 'packages/cli/src/shared/craft'
sourceHash: 'ce513fe55efb5852b0876f3fe660d24e677223fa27d3797b630dbf34db75b8a8'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['diagnostics.ts', 'fenced-json.test.ts', 'fenced-json.ts', 'scope.ts']
---

## Interface Contract

```ts
export CRAFT_INTEGER_INPUT_MINIMUMS
export craftInputError
export craftIntegerInputError
export craftPathError
export describeCraftResolution
export extractFencedJsonPayload
export formatCraftDiagnostic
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
