---
schemaVersion: 1
module: 'packages/intelligence/src/skill-regression'
sourceHash: '3790a97b2a5e273a0f2fd4431f28d7b6ddf51cf2bbd19906a448c2a34630d181'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  ['authority.ts', 'evaluator.ts', 'fixture.ts', 'index.ts', 'prompts.ts', 'scorer.ts', 'types.ts']
---

## Interface Contract

```ts
export CriterionJudgment
export GoldenBaseline
export JudgeResponse
export RegressionAuthority
export RegressionConfidence
export RegressionVerdictKind
export RubricCriterion
export SKILL_REGRESSION_SYSTEM_PROMPT
export SkillRegressionEvaluator
export SkillRegressionEvaluatorOptions
export SkillRegressionFixture
export SkillRegressionInput
export SkillRegressionVerdict
export aggregateAtK
export buildUserPrompt
export computeBaselineScore
export criterionJudgmentSchema
export deriveRegressionAuthority
export deriveRegressionVerdict
export fixtureSchema
export judgeResponseSchema
export parseFixture
export regressionFloor
export serializeFixture
export weightedScore
```

## Dependency Slice

```
import { AnalysisProvider } from '../analysis-provider/interface.js'
import { deriveRegressionAuthority } from './authority.js'
import { JudgeResponse, SKILL_REGRESSION_SYSTEM_PROMPT, buildUserPrompt, judgeResponseSchema } from './prompts.js'
import { aggregateAtK, deriveRegressionVerdict, weightedScore } from './scorer.js'
import { Confidence, CriterionJudgment, GoldenBaseline, RegressionAuthority, RegressionVerdictKind, RubricCriterion, SkillRegressionFixture, SkillRegressionInput, SkillRegressionVerdict } from './types.js'
import { z } from 'zod'
```
