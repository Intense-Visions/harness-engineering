---
schemaVersion: 1
module: 'packages/cli/src/test-craft/extract'
sourceHash: 'c31b5b98a3f93383a9bd3d4c891d69a41d7c015da5fc2f110fae36f4c11e920b'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['framework.ts', 'python-tests.ts', 'source-pair.ts', 'test-file-exts.ts', 'tests.ts']
---

## Interface Contract

```ts
export detectFramework
export extractPythonTests
export extractTests
export isPythonTestFile
export isTsJsTestFileName
export resolveSourceFile
```

## Dependency Slice

```
import { parseCraftSourceFile } from '../../shared/craft/extract/parse-ts.js'
import { ExtractedTest, TestFramework } from '../findings/schema.js'
import { isTsJsTestFileName } from './test-file-exts.js'
import * as fs from 'node:fs'
import * as path from 'node:path'
import ts from 'typescript'
```
