---
schemaVersion: 1
module: 'packages/cli/src/shared/craft'
sourceHash: 'f7cca79579919e4716a44b913c0e273290dc391bfb1ccaa368eb8f9c4b80d6fc'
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
import { CraftSourceParseError } from './extract/parse-ts.js'
import { extractFencedJsonPayload } from './fenced-json.js'
import { CraftLlmResolution } from './llm/provider.js'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { describe, expect, it } from 'vitest'
```
