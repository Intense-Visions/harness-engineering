---
schemaVersion: 1
module: 'packages/intelligence/src/sel'
sourceHash: '99169fd65fdc70175a0277d2a87c839c8623973ad18d5f4047289bac4731161d'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['enricher.ts', 'graph-validator.ts', 'prompts.ts']
---

## Interface Contract

```ts
export GraphValidator
export SEL_SYSTEM_PROMPT
export buildUserPrompt
export enrich
export selResponseSchema
```

## Dependency Slice

```
import { AnalysisProvider } from '../analysis-provider/interface.js'
import { AffectedSystem, EnrichedSpec, RawWorkItem } from '../types.js'
import { GraphValidator } from './graph-validator.js'
import { SELResponse, SEL_SYSTEM_PROMPT, buildUserPrompt, selResponseSchema } from './prompts.js'
import { CascadeSimulator, GraphStore } from '@harness-engineering/graph'
import { z } from 'zod'
```
