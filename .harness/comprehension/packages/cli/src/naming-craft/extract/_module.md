---
schemaVersion: 1
module: 'packages/cli/src/naming-craft/extract'
sourceHash: 'b24c54b9cca6acb48292990e14f4acc9d195f683661ecaa029b1229a5b0290f6'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['convention.ts', 'identifiers.ts']
---

## Interface Contract

```ts
export classify
export extractIdentifiers
export isSupportedSourceFile
export sampleConventions
```

## Dependency Slice

```
import { parseCraftSourceFile } from '../../shared/craft/extract/parse-ts.js'
import { IdentifierKind, NamingConvention, ProjectConvention } from '../findings/schema.js'
import { ExtractedIdentifier } from './identifiers.js'
import { detectLanguage } from '@harness-engineering/core'
import ts from 'typescript'
```
