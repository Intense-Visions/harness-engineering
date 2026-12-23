---
schemaVersion: 1
module: 'packages/cli/tests/craft'
sourceHash: '2686ac4745a93d6e2a653d96a54ecfdc69cc3aa7c40a1c6478f152ee0c7a2eeb'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['capability-subset-law.test.ts', 'unparseable-source-fails-closed.test.ts']
---

## Interface Contract

```ts
export CORPUS
export GATED
export PROBES
export declaredExtensions
export expectedSymbol
export isTsJsExt
```

## Dependency Slice

```
import { extractCodeUnits, extractUnits } from '../../src/code-craft/extract/units'
import { extractFromSource } from '../../src/copy-craft/extract/source'
import { extractIdentifiers } from '../../src/naming-craft/extract/identifiers'
import { detectSignals } from '../../src/security-craft/extract/signals'
import { CraftSourceParseError } from '../../src/shared/craft/extract/parse-ts'
import { detectFramework } from '../../src/test-craft/extract/framework'
import { extractPythonTests } from '../../src/test-craft/extract/python-tests'
import { extractTests } from '../../src/test-craft/extract/tests'
import { CRAFT_ANY_LANGUAGE, CRAFT_REVIEW_DOMAINS, EXTENSION_MAP, SupportedLanguage } from '@harness-engineering/core'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { describe, expect, it } from 'vitest'
```
