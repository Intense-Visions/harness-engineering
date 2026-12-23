---
schemaVersion: 1
module: 'packages/cli/tests/copy-craft'
sourceHash: '428b17a7d7e3d7e01b7b35740bbd7e814a1f2169adec12916e7b4f2d4a97eaaa'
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
    'pr-limit-forwarding.test.ts',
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
import '../../src/copy-craft/extract/pr-descriptions.js'
import { extractFromSource } from '../../src/copy-craft/extract/source'
import { ExtractedCopyItem } from '../../src/copy-craft/findings/schema'
import { collectCopyCraftPrompts, critiqueCopyInFile, finalizeCopyCraft, runCopyCraft } from '../../src/copy-craft/index.js'
import { critiqueOne } from '../../src/copy-craft/phases/critique'
import '../../src/mcp/tools/copy-craft.js'
import { InSessionLlmProvider, MockLlmProvider } from '../../src/shared/craft/llm/provider'
import { InSessionLlmProvider, MockLlmProvider } from '../../src/shared/craft/llm/provider.js'
import { SPAWN_BOUND } from '../e2e/support/spawn-bound'
import { execSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
