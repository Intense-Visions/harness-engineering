---
schemaVersion: 1
module: 'packages/cli/src/copy-craft/extract'
sourceHash: '46ee6b05d480a0c229d45260094050255ac046614d5a3975a73c5e20224f0722'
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
import { CopySurface, ExtractedCopyItem } from '../findings/schema.js'
import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
import ts from 'typescript'
```
