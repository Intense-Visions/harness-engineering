---
schemaVersion: 1
module: 'packages/cli/tests/craft'
sourceHash: '6432368d9f1ed18853cb9de28c6bbe6e7b27df534cbe1576e91b10526f5cfcef'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'capability-subset-law.test.ts',
    'outline-unanalyzable.test.ts',
    'unanalyzable-files.test.ts',
    'unparseable-source-fails-closed.test.ts',
  ]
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
import { collectApiCraftPrompts, finalizeApiCraft, runApiCraft } from '../../src/api-craft'
import { collectCliErgonomicsCraftPrompts, finalizeCliErgonomicsCraft, runCliErgonomicsCraft } from '../../src/cli-ergonomics-craft'
import { collectCodeCraftPrompts, finalizeCodeCraft, runCodeCraft } from '../../src/code-craft'
import { extractCodeUnits, extractUnits } from '../../src/code-craft/extract/units'
import { collectCopyCraftPrompts, finalizeCopyCraft, runCopyCraft } from '../../src/copy-craft'
import { extractFromSource } from '../../src/copy-craft/extract/source'
import { DesignMockLlmProvider } from '../../src/design-craft/llm/provider.js'
import { collectDocsCraftPrompts, finalizeDocsCraft, runDocsCraft } from '../../src/docs-craft'
import { collectKnowledgeCraftPrompts, finalizeKnowledgeCraft, runKnowledgeCraft } from '../../src/knowledge-craft'
import { runDesignCraft } from '../../src/mcp/tools/design-craft'
import { collectNamingCraftPrompts, finalizeNamingCraft, runNamingCraft } from '../../src/naming-craft'
import { extractIdentifiers } from '../../src/naming-craft/extract/identifiers'
import { collectSecurityCraftPrompts, finalizeSecurityCraft, runSecurityCraft } from '../../src/security-craft'
import { detectSignals } from '../../src/security-craft/extract/signals'
import { extractOutlineUnits } from '../../src/shared/craft/extract/outline-units'
import { CraftSourceParseError } from '../../src/shared/craft/extract/parse-ts'
import { MockLlmProvider } from '../../src/shared/craft/llm/provider'
import { craftEmptyResultLine, extractCraftFileSync, formatCraftUnanalyzable, readCraftFile, withCraftAbstention } from '../../src/shared/craft/scope'
import { collectSpecCraftPrompts, finalizeSpecCraft, runSpecCraft } from '../../src/spec-craft'
import { collectTestCraftPrompts, finalizeTestCraft, runTestCraft } from '../../src/test-craft'
import { detectFramework } from '../../src/test-craft/extract/framework'
import { extractPythonTests } from '../../src/test-craft/extract/python-tests'
import { extractTests } from '../../src/test-craft/extract/tests'
import { CRAFT_ANY_LANGUAGE, CRAFT_REVIEW_DOMAINS, EXTENSION_MAP, SupportedLanguage } from '@harness-engineering/core'
import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
```
