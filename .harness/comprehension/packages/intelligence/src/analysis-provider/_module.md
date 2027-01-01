---
schemaVersion: 1
module: 'packages/intelligence/src/analysis-provider'
sourceHash: 'db940814e992797d44b8a3088c14bbdef006f1ab766b6efae192d616bf2fdadd'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'anthropic.ts',
    'child-stdin.ts',
    'claude-cli.ts',
    'generic-cli.ts',
    'interface.ts',
    'openai-compatible.ts',
    'schema.ts',
    'structured-output.ts',
  ]
---

## Interface Contract

```ts
export AnthropicAnalysisProvider
export ClaudeCliAnalysisProvider
export GenericCliAnalysisProvider
export OpenAICompatibleAnalysisProvider
export buildCorrectionPrompt
export buildCustomCliTemplate
export codexCliTemplate
export coerceStructuredContent
export createCliAnalysisProvider
export extractEmbeddedJson
export geminiCliTemplate
export guardChildStdin
export isClosedPipeError
export jsonEnvelopeParser
export textSalvageParser
export zodToJsonSchema
```

## Dependency Slice

```
import { guardChildStdin } from './child-stdin.js'
import { AnalysisImage, AnalysisProvider, AnalysisRequest, AnalysisResponse } from './interface.js'
import { zodToJsonSchema } from './schema.js'
import { buildCorrectionPrompt, coerceStructuredContent, extractEmbeddedJson } from './structured-output.js'
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { spawn } from 'node:child_process'
import { Writable } from 'node:stream'
import OpenAI from 'openai'
import { z } from 'zod'
```
