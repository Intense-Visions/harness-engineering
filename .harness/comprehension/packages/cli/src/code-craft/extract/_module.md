---
schemaVersion: 1
module: 'packages/cli/src/code-craft/extract'
sourceHash: '0a65c8193ede3a20538f9c98393ed9b04636fa19645e9321e554b5514f2d9eea'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['discover.ts', 'siblings.ts', 'units.ts']
---

## Interface Contract

```ts
export buildCodeCraftCloneIndex
export buildCodeCraftCloneIndexOutcome
export discoverSourceFiles
export extractCodeUnits
export extractUnits
export resolveSiblingEvidence
export unitSource
export usesTsCompilerExtraction
```

## Dependency Slice

```
import { extractOutlineUnits, usesOutlineExtraction } from '../../shared/craft/extract/outline-units.js'
import { parseCraftSourceFile } from '../../shared/craft/extract/parse-ts.js'
import { resolveSourceRoots } from '../../shared/craft/extract/source-roots.js'
import { CodeUnit, UnitKind } from '../findings/schema.js'
import { discoverSourceFiles } from './discover.js'
import { CloneClass, CloneIndex, CloneMember, EXTENSION_MAP, buildCloneIndex, detectLanguage } from '@harness-engineering/core'
import * as fs from 'node:fs'
import * as path from 'node:path'
import ts from 'typescript'
```
