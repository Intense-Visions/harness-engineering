---
schemaVersion: 1
module: 'packages/cli/src/shared/craft'
sourceHash: 'd0377ead48b897bb72fbab5d6e9685dc2f700bbf7c6ce4ff20f6538c94d990b4'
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
