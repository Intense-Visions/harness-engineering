---
schemaVersion: 1
module: 'packages/eslint-plugin/tests/helpers'
sourceHash: '5e7f7d006410ad2457410097510eee34b9aa6608414604dc7ba31dbee8cb73c9'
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
