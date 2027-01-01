---
schemaVersion: 1
module: 'packages/intelligence/src/acceptance-eval'
sourceHash: '088bb4ac9918873fdddce241e4bf0063353b019b4d61b919828383a25d58c50b'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['authority.ts', 'evaluator.ts', 'index.ts', 'prompts.ts', 'types.ts']
---

## Interface Contract

```ts
export ACCEPTANCE_EVAL_SYSTEM_PROMPT
export AcceptanceEvalInput
export AcceptanceEvaluator
export AcceptanceEvaluatorOptions
export AcceptanceVerdict
export Authority
export Confidence
export Finding
export JudgedAgainst
export LlmAcceptanceVerdict
export Measurability
export acceptanceVerdictSchema
export buildUserPrompt
export deriveAcceptanceAuthority
export findingSchema
```

## Dependency Slice

```
import { AnalysisProvider } from '../analysis-provider/interface.js'
import { resolveSection } from '../outcome-eval/section-resolver.js'
import { Authority, Confidence, JudgedAgainst } from '../outcome-eval/types.js'
import { deriveAcceptanceAuthority } from './authority.js'
import { ACCEPTANCE_EVAL_SYSTEM_PROMPT, LlmAcceptanceVerdict, acceptanceVerdictSchema, buildUserPrompt } from './prompts.js'
import { AcceptanceEvalInput, AcceptanceVerdict, Authority, Confidence, JudgedAgainst, Measurability } from './types.js'
import { readFile } from 'node:fs/promises'
import { z } from 'zod'
```
