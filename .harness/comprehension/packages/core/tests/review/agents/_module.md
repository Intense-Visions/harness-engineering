---
schemaVersion: 1
module: 'packages/core/tests/review/agents'
sourceHash: 'de0186838be9a74765d63bd281eb178cc92a0cb7f7b8f092b5108e75fd39db6b'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'architecture-agent.test.ts',
    'bug-agent.test.ts',
    'compliance-agent.test.ts',
    'conditional-subagents.test.ts',
    'security-agent.test.ts',
  ]
---

## Interface Contract

```ts

```

## Dependency Slice

```
import { runAdversarialAgent } from '../../../src/review/agents/adversarial-agent'
import { ARCHITECTURE_DESCRIPTOR, runArchitectureAgent } from '../../../src/review/agents/architecture-agent'
import { BUG_DETECTION_DESCRIPTOR, runBugDetectionAgent } from '../../../src/review/agents/bug-agent'
import { COMPLIANCE_DESCRIPTOR, runComplianceAgent } from '../../../src/review/agents/compliance-agent'
import { runFrontendRacesAgent } from '../../../src/review/agents/frontend-races-agent'
import { SECURITY_DESCRIPTOR, runSecurityAgent } from '../../../src/review/agents/security-agent'
import { runTypescriptStrictAgent } from '../../../src/review/agents/typescript-strict-agent'
import { enforceFindingIntegrity } from '../../../src/review/finding-integrity'
import { ContextBundle, ReviewFinding } from '../../../src/review/types'
import { describe, expect, it } from 'vitest'
```
