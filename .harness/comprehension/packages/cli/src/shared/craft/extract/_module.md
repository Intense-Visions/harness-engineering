---
schemaVersion: 1
module: 'packages/cli/src/shared/craft/extract'
sourceHash: 'a610b914b376e61cdaf1ef8ef65b8f6637814bae46232008b3989c03c647bda2'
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
import { CodeSymbol, SupportedLanguage, detectLanguage, getOutlineFromSource } from '@harness-engineering/core'
import * as fs from 'node:fs'
import * as path from 'node:path'
import ts from 'typescript'
```
