---
schemaVersion: 1
module: 'packages/eslint-plugin/tests/helpers'
sourceHash: 'bede7b92ebca5cba9e2f4713e0a5a1372c9b72bf980611a6cf7dd55d6c4be0c8'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['lint-workspace.ts']
---

## Interface Contract

```ts
export createEngine
export createWorkspace
export messagesByFile
export removeWorkspace
export writeFiles
```

## Dependency Slice

```
import plugin from '../../src/index'
import * as parser from '@typescript-eslint/parser'
import { ESLint, Linter } from 'eslint'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
```
