---
schemaVersion: 1
module: 'agents/skills/tests'
sourceHash: '187ba3644dffa810dab9f62a47321c72a123cdf1badb8f739e8454746cb78b64'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'autonomy-wiring.test.ts',
    'autopilot-review-fidelity.test.ts',
    'bug-fleet-verify-provenance.test.ts',
    'code-review-receipts.test.ts',
    'fleet-clump-lane-unit.test.ts',
    'fleet-command-gated-lane-isolation.test.ts',
    'harness-compound.test.ts',
    'harness-strategy.test.ts',
    'harness-test-advisor.test.ts',
    'initialize-test-suite-project.test.ts',
    'interaction-channel.test.ts',
    'internal-refs.test.ts',
    'issue-fleet-routes.test.ts',
    'pause-markers.test.ts',
    'pause-markers.ts',
    'pause-protocol.test.ts',
    'platform-parity.test.ts',
    'references.test.ts',
    'review-attribution-skills.test.ts',
    'review-exploit-proof.test.ts',
    'review-fix-rounds.test.ts',
    'review-json-examples.test.ts',
    'schema.test.ts',
    'schema.ts',
    'structure.test.ts',
  ]
---

## Interface Contract

```ts
export ALLOWED_PLATFORMS
export ALLOWED_TRIGGERS
export MARKER_WINDOW
export PAUSE_CLASSES
export PAUSE_PHRASES
export PAUSE_PREAMBLE
export PAUSE_PREAMBLE_HEADING
export START_STEP
export SUMMARY_STEP
export SkillMetadataSchema
export WORKFLOW_SKILLS
export canonicalMarkerLine
export gateFailureRows
export isPausePhrase
export md
export pauseMarkerViolations
export scanSkill
export section
```

## Dependency Slice

```
import { MARKER_WINDOW, PAUSE_PREAMBLE, PAUSE_PREAMBLE_HEADING, START_STEP, SUMMARY_STEP, WORKFLOW_SKILLS, marker, pauseMarkerViolations, scanSkill } from './pause-markers'
import { ALLOWED_PLATFORMS, SkillMetadataSchema } from './schema'
import { AutopilotSessionStateSchema, BEHAVIORAL_REQUIRED_SECTIONS, CompoundLockHeldError, KNOWLEDGE_REQUIRED_SECTIONS, PROVENANCE_MARKER, REVIEW_DECIDERS, REVIEW_DECISION_KINDS, REVIEW_GATE_FAILURE_CODES, RIGID_SECTIONS, ReviewDecisionRecordSchema, SECURITY_ATTACKERS, acquireCompoundLock, checkReviewerFindingsText, noteText, parseProvenanceStamp, parseReviewReceipt, parseReviewerFindingsFile, readSessionReviewState, selectReviewTier } from '@harness-engineering/core'
import { spawnSync } from 'child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { glob } from 'glob'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { tmpdir } from 'os'
import { dirname, join, relative, resolve } from 'path'
import { fileURLToPath } from 'url'
import { describe, expect, it } from 'vitest'
import { parse, parseYaml } from 'yaml'
import { z } from 'zod'
```
