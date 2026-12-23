---
schemaVersion: 1
module: 'packages/cli/tests/copy-craft'
sourceHash: '997de4e1376f10fb1c939ecf9ffe239f6c7dd78be2d7183a0c1ff2a4c01e8c09'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'critique.test.ts',
    'extract-commits.test.ts',
    'extract-pr.test.ts',
    'extract-source.test.ts',
    'in-session.test.ts',
    'index-cov544.test.ts',
    'integration.test.ts',
    'rubric-mapping.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { collectCopyCraftPrompts, critiqueCopyInFile, finalizeCopyCraft, runCopyCraft } from '../../src/copy-craft'
import { SEED_RUBRICS, rubricApplies } from '../../src/copy-craft/catalog/rubrics/index'
import { whatWhyHowToFixRubric } from '../../src/copy-craft/catalog/rubrics/what-why-how-to-fix'
import { extractCommits } from '../../src/copy-craft/extract/commits'
import { extractPRDescriptions } from '../../src/copy-craft/extract/pr-descriptions'
import { extractFromSource } from '../../src/copy-craft/extract/source'
import { ExtractedCopyItem } from '../../src/copy-craft/findings/schema'
import { collectCopyCraftPrompts, critiqueCopyInFile, finalizeCopyCraft, runCopyCraft } from '../../src/copy-craft/index.js'
import { critiqueOne } from '../../src/copy-craft/phases/critique'
import { InSessionLlmProvider, MockLlmProvider } from '../../src/shared/craft/llm/provider'
import { InSessionLlmProvider, MockLlmProvider } from '../../src/shared/craft/llm/provider.js'
import { SPAWN_BOUND } from '../e2e/support/spawn-bound'
import { execSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
```
