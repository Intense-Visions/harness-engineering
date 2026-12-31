---
schemaVersion: 1
module: 'packages/intelligence/tests/analysis-provider'
sourceHash: '50a348106f7083d485067c80b45e6aa25af2ba913aec8b711cffb3a5ebc9790f'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'anthropic.test.ts',
    'child-stdin.real-spawn.test.ts',
    'claude-cli.test.ts',
    'generic-cli.test.ts',
    'openai-compatible.test.ts',
    'schema.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { AnthropicAnalysisProvider } from '../../src/analysis-provider/anthropic.js'
import { isClosedPipeError } from '../../src/analysis-provider/child-stdin.js'
import { ClaudeCliAnalysisProvider } from '../../src/analysis-provider/claude-cli.js'
import { GenericCliAnalysisProvider, buildCustomCliTemplate, codexCliTemplate, createCliAnalysisProvider, geminiCliTemplate, jsonEnvelopeParser, textSalvageParser } from '../../src/analysis-provider/generic-cli.js'
import { OpenAICompatibleAnalysisProvider } from '../../src/analysis-provider/openai-compatible.js'
import { zodToJsonSchema } from '../../src/analysis-provider/schema.js'
import { buildCorrectionPrompt, coerceStructuredContent, extractEmbeddedJson } from '../../src/analysis-provider/structured-output.js'
import { EventEmitter } from 'node:events'
import { execPath } from 'node:process'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
```
