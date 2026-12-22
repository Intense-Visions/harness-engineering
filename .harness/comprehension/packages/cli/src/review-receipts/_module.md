---
schemaVersion: 1
module: 'packages/cli/src/review-receipts'
sourceHash: '5d9da95fc72dac128d2e6be9ede3771eb5d01658f13030c6a9871fc10134551c'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members: ['attribution.ts', 'gate.ts', 'io.ts', 'provenance.ts']
---

## Interface Contract

```ts
export CwdGit
export PrReader
export REVIEW_MOMENTS
export ReviewGateFailure
export ReviewMoment
export defaultBranchRef
export earlierPhaseReceipt
export formatRecordOutcome
export gateReviewReceipt
export isAncestor
export isDirectory
export isOwnBranchRef
export isSha
export listDiffFiles
export listDirectoryEntries
export mainWorktreeOf
export phaseBaseAt
export readSessionStateText
export remoteTrackingRef
export resolveCommit
export resolveFinalReviewBase
export resolveRepoRoots
export resolveStandaloneReviewBase
export reviewMergeBase
export runArchiveReviewRound
export runCheckFindingsFile
export runCheckReviewReceipt
export runGitIn
export runReviewAttributionRecord
export runReviewAttributionReport
export runReviewProvenanceRender
export sessionDirFrom
export sessionStartingCommit
export tryGit
export worktreeClean
```

## Dependency Slice

```
import { PrReader, defaultPrReader, resolvePrNumber } from '../github/pr'
import { CwdGit, GatedReviewReceipt, UnreadReceipt, gateReviewReceipt, phaseBaseAt } from './gate'
import { CwdGit, defaultBranchRef, earlierPhaseReceipt, isAncestor, isDirectory, isSha, listDiffFiles, listDirectoryEntries, mainWorktreeOf, readSessionStateText, remoteTrackingRef, resolveCommit, resolveFinalReviewBase, resolveRepoRoots, reviewMergeBase, runGitIn, sessionDirFrom, sessionStartingCommit, tryGit, worktreeClean } from './io'
import { AUTOPILOT_STATE_FILENAME, ArchiveRoundResult, AttributionSubject, EarlierPhaseReceipt, Err, FULL_SHA_PATTERN, FinalReviewBase, FindingsFileRange, Ok, PhaseReviewBase, REVIEWS_DIRNAME, REVIEW_MOMENTS, REVIEW_RECEIPT_FILENAME, Result, ReviewAttributionSummary, ReviewDirRead, ReviewGateContext, ReviewGateFailure, ReviewGateResult, ReviewMoment, ReviewStampState, StampGit, StampRow, StandaloneReviewBase, appendReviewAttribution, archiveReviewRound, assembleStamp, attributionStampState, buildAttributionRecords, buildUnmeasuredRecord, checkReviewerFindingsText, computeContentHash, dismissedFindingIds, escapeTerminalText, expectedReviewMoment, finalReviewBase, interruptedArchiveFailure, jsonObjectFields, listInterruptedArchives, noteText, parseProvenanceStamp, parseReviewReceipt, phaseOfReviewLabel, phaseReviewBase, readArchivedRounds, readRegularFile, readReviewAttribution, readReviewReceiptFile, readSessionReviewState, renderProvenanceBlock, renderReviewAttributionReport, resolveSessionDir, reviewAttributionPath, reviewFindingsReaderFor, reviewGateFailure, reviewLabelOfDir, sessionDirOfReviewDir, standaloneReviewBase, summarizeReviewAttribution, validateReviewReceipt } from '@harness-engineering/core'
import { REVIEW_MOMENTS, ReviewMoment, ReviewReceipt } from '@harness-engineering/types'
import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as path from 'node:path'
```
