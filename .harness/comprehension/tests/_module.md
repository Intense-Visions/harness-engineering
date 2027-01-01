---
schemaVersion: 1
module: 'tests'
sourceHash: '591bcaf8c246e3e5e146fe0a2ea3c2517d6d93fc1fd5b7f0925fc56342718d0e'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['platform-parity.test.ts', 'type-tests-coverage.test.ts']
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { existsSync, globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
```
