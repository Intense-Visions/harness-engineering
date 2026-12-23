---
schemaVersion: 1
module: 'packages/cli/src/copy-craft/extract'
sourceHash: '04ac7c2a098dba8926801279c8c6d6c31329fccfd0a3dc03b49b6230b59d18a4'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['commits.ts', 'pr-descriptions.ts', 'source.ts']
---

## Interface Contract

```ts
export extractCommits
export extractFromSource
export extractPRDescriptions
```

## Dependency Slice

```
import { parseCraftSourceFile } from '../../shared/craft/extract/parse-ts.js'
import { CopySurface, ExtractedCopyItem } from '../findings/schema.js'
import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import ts from 'typescript'
```
