---
schemaVersion: 1
module: 'packages/cli/src/copy-craft/extract'
sourceHash: '57316ad7a0d43380d58e9d282c35b9f61947f93cd0327f00e60f8f6e036b8b9c'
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
