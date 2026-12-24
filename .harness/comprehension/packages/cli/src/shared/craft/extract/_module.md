---
schemaVersion: 1
module: 'packages/cli/src/shared/craft/extract'
sourceHash: '66829b29a418a718ccc584ae912b7ef9fdfc281d275d99364b6a661955342b5e'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['outline-units.ts', 'parse-ts.ts', 'scoped-files.ts', 'source-roots.ts']
---

## Interface Contract

```ts
export CraftSourceParseError
export FALLBACK_SOURCE_ROOTS
export extractOutlineUnits
export parseCraftSourceFile
export resolveScopedFile
export resolveScopedFiles
export resolveSourceRoots
export usesOutlineExtraction
```

## Dependency Slice

```
import { CraftSourceParseError } from './parse-ts.js'
import { CodeSymbol, SupportedLanguage, detectLanguage, getOutlineFromSource } from '@harness-engineering/core'
import * as fs from 'node:fs'
import * as path from 'node:path'
import ts from 'typescript'
```
