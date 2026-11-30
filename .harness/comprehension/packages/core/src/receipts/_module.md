---
schemaVersion: 1
module: 'packages/core/src/receipts'
sourceHash: '1b1dd470ae11f5a7e372bb437995a47be12110dde83abab982e01f7605b361dd'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'attribution-report.ts',
    'attribution.ts',
    'backend.ts',
    'decisions.ts',
    'index.ts',
    'layout.ts',
    'load.ts',
    'provenance.ts',
    'review-gate.ts',
    'rounds.ts',
    'schema.ts',
    'stamp-grammar.ts',
    'stamp-parser.ts',
  ]
---

## Interface Contract

```ts
export ArchiveRoundResult
export AttributionSubject
export CommitsAfter
export EarlierPhaseReceipt
export ExpectedUnknown
export FinalReviewBase
export FinalRowCoverage
export FindingsFileRange
export NO_PIPELINE_REVIEW
export OrphanDecision
export PROVENANCE_MARKER
export ParsedProvenanceStamp
export PhaseReviewBase
export ProvenanceRow
export ProvenanceRowInput
export REVIEWS_DIRNAME
export REVIEW_RECEIPT_FILENAME
export ResolvedReviewBackend
export ReviewAttributionRead
export ReviewAttributionSummary
export ReviewDecisionRecordSchema
export ReviewDirRead
export ReviewGateContext
export ReviewGateFailure
export ReviewGateResult
export SessionReviewState
export SkipCheck
export StampCoverage
export StampGit
export StampNote
export StampRow
export StampSessionState
export StandaloneReviewBase
export UnreadReview
export UnreadReviewRow
export UnreviewedCommits
export appendReviewAttribution
export archiveReviewRound
export assembleStamp
export attributionStampState
export buildAttributionRecords
export buildProvenanceRow
export buildUnmeasuredRecord
export checkReviewerFindingsText
export dismissedFindingIds
export escapeTerminalText
export expectedReviewMoment
export finalReviewBase
export interruptedArchiveFailure
export jsonObjectFields
export listInterruptedArchives
export noteText
export parseProvenanceStamp
export parseReviewReceipt
export parseReviewerFindingsFile
export phaseOfReviewLabel
export phaseReviewBase
export readArchivedRounds
export readRegularFile
export readReviewAttribution
export readReviewReceiptFile
export readSessionReviewState
export renderParsedStamp
export renderProvenanceBlock
export renderReviewAttributionReport
export resolveReviewBackend
export reviewAttributionPath
export reviewFindingsReaderFor
export reviewGateFailure
export reviewLabelOfDir
export sessionDirOfReviewDir
export stampCoverage
export standaloneReviewBase
export summarizeReviewAttribution
export validateReviewReceipt
```

## Dependency Slice

```
import { normalizeReviewPath, pathEscapes } from '../shared/review-paths'
import { AutopilotPhaseEntrySchema, AutopilotSessionStateSchema } from '../state/autopilot-session-state'
import { effectiveAttribution, findingPlaceKey, reviewAtHeadKey } from './attribution'
import { SessionReviewState, decisionsOfRound } from './decisions'
import { ExpectedMoment, FINAL_REVIEW_LABEL, REVIEW_RECEIPT_FILENAME, SESSION_REVIEW_LABEL, compareReviewLabels, isReviewDirectory, reviewLabel } from './layout'
import { errnoReason, readReviewReceiptFile, reviewFindingsReaderFor } from './load'
import { CheckedReceiptResult } from './review-gate'
import { ReviewFindingTally, ReviewerFindingsFile, isBlockingSeverity, parseReviewReceipt, parseReviewerFindingsFile, tallyReviewFindings } from './schema'
import { FINAL_REVIEW_LABEL, MISSING_REVIEW, NO_PIPELINE_REVIEW, PROVENANCE_MARKER, SESSION_REVIEW_LABEL, STAMP_COLUMNS, STAMP_HEADING, STAMP_LIMITS, STAMP_TABLE_HEADER, STAMP_TABLE_RULE, StampCells, StampNote, UNREAD_REASON, compareReviewLabels, countsText, inert, isStampNoteLine, listed, noteText, parseStampRow, plural } from './stamp-grammar'
import { ArchivedRound, CONDITIONAL_REVIEWER_IDS, ERRNO_REASON, ESCAPED_FROM_STAGES, Err, EscapedFrom, FINDING_CLASSES, FULL_SHA_PATTERN, FULL_TIER_REVIEWER_IDS, FindingAttribution, FindingClass, LIGHT_TIER_REVIEWER_ID, Ok, RECEIPT_UNREAD_REASONS, REVIEW_BACKENDS, REVIEW_BASE_SOURCES, REVIEW_DECIDERS, REVIEW_DECISION_KINDS, REVIEW_GATE_FAILURE_CODES, REVIEW_MOMENTS, REVIEW_SKIP_REASONS, REVIEW_TIERS, REVIEW_TIER_DEMOTIONS, ReadReviewDecision, ReceiptReadProblem, ReceiptUnreadReason, Result, ReviewAttributionContext, ReviewAttributionRecord, ReviewBackend, ReviewBaseSource, ReviewDecisionKind, ReviewGateFailureCode, ReviewMoment, ReviewPriorRound, ReviewReceipt, ReviewRunAttribution, ReviewSkipReason, ReviewStampState, ReviewTier, ReviewerRecord, SECURITY_ATTACKERS, STANDALONE_STAMP_STATES, UnmeasuredReviewAttribution } from '@harness-engineering/types'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { z } from 'zod'
```
