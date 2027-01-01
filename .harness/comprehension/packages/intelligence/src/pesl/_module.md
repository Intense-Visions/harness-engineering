---
schemaVersion: 1
module: 'packages/intelligence/src/pesl'
sourceHash: '52aacbe54b6d547e1234b946de72c51df7dad8b3e0f36d6239ad530fc4fec0fc'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['graph-checks.ts', 'llm-simulation.ts', 'prompts.ts', 'simulator.ts']
---

## Interface Contract

```ts
export PESL_SYSTEM_PROMPT
export PeslSimulator
export buildPeslPrompt
export peslResponseSchema
export runGraphOnlyChecks
export runLlmSimulation
```

## Dependency Slice

```
import { AnalysisProvider } from '../analysis-provider/interface.js'
import { ComplexityScore, EnrichedSpec, SimulationResult } from '../types.js'
import { runGraphOnlyChecks } from './graph-checks.js'
import { runLlmSimulation } from './llm-simulation.js'
import { PESLResponse, PESL_SYSTEM_PROMPT, buildPeslPrompt, peslResponseSchema } from './prompts.js'
import { CascadeSimulator, GraphStore, groupNodesByImpact } from '@harness-engineering/graph'
import { ScopeTier } from '@harness-engineering/types'
import { z } from 'zod'
```
