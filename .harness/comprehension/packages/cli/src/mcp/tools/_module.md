---
schemaVersion: 1
module: 'packages/cli/src/mcp/tools'
sourceHash: '380fcf0c54d5d5c3c30ba00ffd4c7986a3aab3fe578d8428b004bc8db4aa484c'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'acceptance-eval.ts',
    'adr-store.ts',
    'adr.ts',
    'advise-skills.test.ts',
    'advise-skills.ts',
    'agent-definitions.ts',
    'agent.ts',
    'align-design-system.ts',
    'api-craft.ts',
    'architecture.ts',
    'assess-project.ts',
    'audit-anatomy.ts',
    'audit-brand.ts',
    'auto-decision.ts',
    'blueprint.test.ts',
    'blueprint.ts',
    'canary.test.ts',
    'canary.ts',
    'ci.ts',
    'cli-ergonomics-craft.ts',
    'code-craft.ts',
    'code-nav.ts',
    'compact.ts',
    'compound.test.ts',
    'compound.ts',
    'conflict-prediction.ts',
    'constraint-emergence.ts',
    'copy-craft.ts',
    'cross-check.test.ts',
    'cross-check.ts',
    'decay-trends.ts',
    'design-craft.ts',
    'design-pipeline.ts',
    'detect-drift.ts',
    'dispatch-skills.ts',
    'docs-craft.ts',
    'docs-publish.test.ts',
    'docs-publish.ts',
    'docs.ts',
    'edit-file.test.ts',
    'edit-file.ts',
    'entropy.ts',
    'event-emitter.ts',
    'feedback.ts',
    'gateway-tools.test.ts',
    'gateway-tools.ts',
    'gather-context.ts',
    'generate-slash-commands.ts',
    'get-comprehension.test.ts',
    'get-comprehension.ts',
    'hermes-tools.test.ts',
    'init.ts',
    'insights-summary.ts',
    'instruction-density.test.ts',
    'instruction-density.ts',
    'interaction-renderer.test.ts',
    'interaction-renderer.ts',
    'interaction-schemas.ts',
    'interaction.ts',
    'knowledge-craft.ts',
    'linter.ts',
    'naming-craft.ts',
    'outcome-eval.ts',
    'parallelization.test.ts',
    'parallelization.ts',
    'performance.ts',
    'persona.ts',
    'phase-gate.ts',
    'predict-failures.ts',
    'pulse.test.ts',
    'pulse.ts',
    'put-comprehension.ts',
    'recommend-skills.ts',
    'refinement-telemetry.ts',
    'review-changes.ts',
    'review-pipeline.ts',
    'review-receipt.ts',
    'roadmap-auto-sync.ts',
    'roadmap-file-less.ts',
    'roadmap-initiative-link.ts',
    'roadmap-initiative.ts',
    'roadmap.ts',
    'search-sessions.ts',
    'search-skills.ts',
    'security-craft.ts',
    'security.ts',
    'skill-proposal.ts',
    'skill-telemetry.ts',
    'skill.ts',
    'spec-craft.ts',
    'stale-constraints.ts',
    'state.ts',
    'strategy.test.ts',
    'strategy.ts',
    'summarize-session.ts',
    'task-independence.ts',
    'test-craft.ts',
    'traceability.ts',
    'uat-signoff.test.ts',
    'uat-signoff.ts',
    'validate.ts',
    'webhook-tools.test.ts',
    'webhook-tools.ts',
  ]
---

## Interface Contract

```ts
export AdrStoreError
export AlignDesignSystemOutput
export AlignInput
export ApiCraftInput
export ApiCraftOutput
export AuditBrandInput
export AuditBrandMode
export AuditBrandOutput
export CliErgonomicsCraftInput
export CliErgonomicsCraftOutput
export CodeCraftInput
export CodeCraftOutput
export CollectPromptsOutput
export CopyCraftInput
export CopyCraftOutput
export DesignPipelineContext
export DesignPipelineInput
export DetectDriftInput
export DetectDriftMode
export DetectDriftOutput
export DocsCraftInput
export DocsCraftOutput
export EmitInteractionInputSchema
export FinalizeApiCraftInput
export FinalizeCliErgonomicsCraftInput
export FinalizeCodeCraftInput
export FinalizeCopyCraftInput
export FinalizeDocsCraftInput
export FinalizeKnowledgeCraftInput
export FinalizeNamingCraftInput
export FinalizeSecurityCraftInput
export FinalizeSpecCraftInput
export FinalizeTestCraftInput
export FixOutcome
export InteractionBatchSchema
export InteractionConfirmationSchema
export InteractionOptionSchema
export InteractionQuestionWithOptionsSchema
export InteractionTransitionSchema
export InteractionTypeSchema
export KNOWLEDGE_NEEDS_TASK
export KnowledgeCraftInput
export KnowledgeCraftOutput
export MAX_INVARIANTS
export MAX_INVARIANT_CHARS
export MAX_SUMMARY_CHARS
export NamingCraftInput
export NamingCraftOutput
export REFINEMENT_EVENTS_FILE
export RiskLevel
export SKILL_EVENTS_FILE
export SecurityCraftInput
export SecurityCraftOutput
export SpecCraftInput
export SpecCraftOutput
export TestCraftInput
export TestCraftOutput
export _resetCompoundLockHandlesForTests
export acceptanceEvalDefinition
export acquireCompoundLockDefinition
export addComponentDefinition
export adviseSkillsDefinition
export alignDesignSystemDefinition
export allocateNextNumber
export analyzeDiffDefinition
export apiCraftDefinition
export apiCraftFinalizeDefinition
export assertProjectRoot
export assessProjectDefinition
export attachSemantic
export auditAnatomyDefinition
export auditBrandDefinition
export autoSyncRoadmap
export canaryDiscoverTestCommandDefinition
export canaryProbeDefinition
export canaryRecommendFrameworkDefinition
export canaryRunHistoryDefinition
export checkDependenciesDefinition
export checkDocsDefinition
export checkPerformanceDefinition
export checkPhaseGateDefinition
export checkReviewReceiptDefinition
export checkTaskIndependenceDefinition
export checkTraceabilityDefinition
export cliErgonomicsCraftDefinition
export cliErgonomicsCraftFinalizeDefinition
export codeCraftDefinition
export codeCraftFinalizeDefinition
export codeOutlineDefinition
export codeSearchDefinition
export codeUnfoldDefinition
export collectApiCraftPrompts
export collectCliErgonomicsCraftPrompts
export collectCodeCraftPrompts
export collectCopyCraftPrompts
export collectDocsCraftPrompts
export collectKnowledgeCraftPrompts
export collectNamingCraftPrompts
export collectSecurityCraftPrompts
export collectSpecCraftPrompts
export collectTestCraftPrompts
export compactToolDefinition
export copyCraftDefinition
export copyCraftFinalizeDefinition
export createAdr
export createSelfReviewDefinition
export createSkillDefinition
export designCraftToolDefinition
export designPipelineDefinition
export detectConstraintEmergenceDefinition
export detectDriftDefinition
export detectEntropyDefinition
export detectStaleConstraintsDefinition
export dispatchSkillsDefinition
export docsCraftDefinition
export docsCraftFinalizeDefinition
export docsPublishDefinition
export editFileDefinition
export emitInteractionDefinition
export emitSkillEvent
export emitSkillProposalDefinition
export entropyCheckFromSummary
export finalizeApiCraft
export finalizeCliErgonomicsCraft
export finalizeCodeCraft
export finalizeCopyCraft
export finalizeDocsCraft
export finalizeKnowledgeCraft
export finalizeNamingCraft
export finalizeSecurityCraft
export finalizeSpecCraft
export finalizeTestCraft
export gatherContextDefinition
export generateAgentDefinitionsDefinition
export generateBlueprintDefinition
export generateLinterDefinition
export generatePersonaArtifactsDefinition
export generateSlashCommandsDefinition
export getComprehensionDefinition
export getCriticalPathsDefinition
export getDecayTrendsDefinition
export getPerfBaselinesDefinition
export getSecurityTrendsDefinition
export handleAcceptanceEval
export handleAcquireCompoundLock
export handleAddComponent
export handleAdviseSkills
export handleAlignDesignSystem
export handleAnalyzeDiff
export handleApiCraft
export handleApiCraftFinalize
export handleAssessProject
export handleAuditAnatomy
export handleAuditBrand
export handleCanaryDiscoverTestCommand
export handleCanaryProbe
export handleCanaryRecommendFramework
export handleCanaryRunHistory
export handleCheckDependencies
export handleCheckDocs
export handleCheckPerformance
export handleCheckPhaseGate
export handleCheckReviewReceipt
export handleCheckTaskIndependence
export handleCheckTraceability
export handleCliErgonomicsCraft
export handleCliErgonomicsCraftFinalize
export handleCodeCraft
export handleCodeCraftFinalize
export handleCodeOutline
export handleCodeSearch
export handleCodeUnfold
export handleCompact
export handleCopyCraft
export handleCopyCraftFinalize
export handleCreateSelfReview
export handleCreateSkill
export handleDesignCraft
export handleDesignPipeline
export handleDetectConstraintEmergence
export handleDetectDrift
export handleDetectEntropy
export handleDetectStaleConstraints
export handleDispatchSkills
export handleDocsCraft
export handleDocsCraftFinalize
export handleDocsPublish
export handleEditFile
export handleEmitInteraction
export handleEmitSkillProposal
export handleGatherContext
export handleGenerateAgentDefinitions
export handleGenerateBlueprint
export handleGenerateLinter
export handleGeneratePersonaArtifacts
export handleGenerateSlashCommands
export handleGetComprehension
export handleGetCriticalPaths
export handleGetDecayTrends
export handleGetPerfBaselines
export handleGetSecurityTrends
export handleInitProject
export handleInsightsSummary
export handleKnowledgeCraft
export handleKnowledgeCraftFinalize
export handleListGatewayTokens
export handleListPersonas
export handleListStreams
export handleManageAdr
export handleManageRoadmap
export handleManageRoadmapFileLess
export handleManageState
export handleNamingCraft
export handleNamingCraftFinalize
export handleOutcomeEval
export handlePlanParallelization
export handlePredictConflicts
export handlePredictFailures
export handlePutComprehension
export handleReadStrategy
export handleRecommendSkills
export handleRecordAutoDecision
export handleReleaseCompoundLock
export handleRequestPeerReview
export handleReviewChanges
export handleRunAgentTask
export handleRunCIChecks
export handleRunCodeReview
export handleRunPersona
export handleRunSecurityScan
export handleRunSkill
export handleSearchSessions
export handleSearchSkills
export handleSecurityCraft
export handleSecurityCraftFinalize
export handleSeedPulseFromStrategy
export handleSpecCraft
export handleSpecCraftFinalize
export handleSubscribeWebhook
export handleSummarizeSession
export handleTestCraft
export handleTestCraftFinalize
export handleTriggerMaintenanceJob
export handleUatSignoff
export handleUpdatePerfBaselines
export handleValidateCrossCheck
export handleValidateLinterConfig
export handleValidateProject
export handleValidateStrategy
export handleWritePulseConfig
export handleWriteStrategy
export initProjectDefinition
export initiativeInputError
export insightsSummaryDefinition
export knowledgeCraftDefinition
export knowledgeCraftFinalizeDefinition
export listAdrs
export listGatewayTokensDefinition
export listPersonasDefinition
export listStreamsDefinition
export manageAdrDefinition
export manageRoadmapDefinition
export manageStateDefinition
export namingCraftDefinition
export namingCraftFinalizeDefinition
export normalizeInitiative
export outcomeEvalDefinition
export parseToolResponse
export planParallelizationDefinition
export predictConflictsDefinition
export predictFailuresDefinition
export putComprehensionDefinition
export readAdr
export readRefinementDemand
export readStrategyDefinition
export recommendSkillsDefinition
export recordAutoDecisionDefinition
export recordRefinement
export releaseCompoundLockDefinition
export renderBatch
export renderConfirmation
export renderQuestion
export renderTransition
export requestPeerReviewDefinition
export resolveInitiativeLink
export resolveLintCommand
export resolveTestContent
export reviewChangesDefinition
export runAgentTaskDefinition
export runAlignDesignSystem
export runApiCraft
export runAudit
export runAuditBrand
export runCIChecksDefinition
export runCaptureCommand
export runCliErgonomicsCraft
export runCodeCraft
export runCodeReviewDefinition
export runCopyCraft
export runDesignCraft
export runDesignPipeline
export runDetectDrift
export runDocsCraft
export runInstructionDensityAudit
export runKnowledgeCraft
export runNamingCraft
export runPersonaDefinition
export runSecurityCraft
export runSecurityScanDefinition
export runSkillDefinition
export runSpecCraft
export runTestCraft
export searchSessionsDefinition
export searchSkillsDefinition
export securityCraftDefinition
export securityCraftFinalizeDefinition
export seedPulseFromStrategyDefinition
export serveOrRecompile
export slugify
export specCraftDefinition
export specCraftFinalizeDefinition
export subscribeWebhookDefinition
export summarizeSessionDefinition
export testCraftDefinition
export testCraftFinalizeDefinition
export toJsonSafeReport
export triggerExternalSync
export triggerMaintenanceJobDefinition
export triggerScopedExternalSync
export uatSignoffDefinition
export updateAdr
export updatePerfBaselinesDefinition
export validateCrossCheckDefinition
export validateLinterConfigDefinition
export validateStrategyDefinition
export validateToolDefinition
export writePulseConfigDefinition
export writeStrategyDefinition
```

## Dependency Slice

```
import { AlignDesignSystemOutput, AlignInput, runAlignDesignSystem } from '../../align/index.js'
import { ApiCraftInput, ApiCraftMode, ApiCraftOutput, CollectPromptsOutput, FinalizeApiCraftInput, collectApiCraftPrompts, finalizeApiCraft, runApiCraft } from '../../api-craft/index.js'
import { PATTERN_CHECKS } from '../../audit/component-anatomy/catalog/patterns/index.js'
import { AnatomyFinding, Severity } from '../../audit/component-anatomy/findings/finding.js'
import { parseComponentDefinitionFromSource } from '../../audit/component-anatomy/parsers/ast.js'
import { resolveComponentType } from '../../audit/component-anatomy/resolvers/component-type.js'
import { resolveAnatomyRules } from '../../audit/component-anatomy/resolvers/source-of-truth.js'
import { runConventionRule } from '../../audit/component-anatomy/rules/convention-runner.js'
import { AuditBrandInput, AuditBrandOutput, runAuditBrand } from '../../brand/index.js'
import { CliErgonomicsCraftInput, CliErgonomicsCraftMode, CliErgonomicsCraftOutput, CollectPromptsOutput, FinalizeCliErgonomicsCraftInput, collectCliErgonomicsCraftPrompts, finalizeCliErgonomicsCraft, runCliErgonomicsCraft } from '../../cli-ergonomics-craft/index.js'
import { CodeCraftInput, CodeCraftMode, CodeCraftOutput, CollectPromptsOutput, FinalizeCodeCraftInput, collectCodeCraftPrompts, finalizeCodeCraft, runCodeCraft } from '../../code-craft/index.js'
import { runAdviseSkills } from '../../commands/advise-skills.js'
import '../../commands/check-phase-gate.js'
import '../../commands/create-skill.js'
import '../../commands/generate-agent-definitions.js'
import { generateSlashCommands } from '../../commands/generate-slash-commands.js'
import { buildDiffInfo } from '../../commands/review-ci.js'
import '../../commands/validate-cross-check.js'
import '../../commands/validate.js'
import { runComprehend } from '../../comprehension/compile-run'
import { comprehensionEndpoint, readComprehensionConfig, remoteFileConfig, resolveRemoteComprehensionWithGlobalToken, selectSemanticModel } from '../../comprehension/config'
import { maybeCreateGenerateSemantic, semanticResponseSchema } from '../../comprehension/generate-semantic'
import { committedSemanticAllowed } from '../../comprehension/policy'
import { createStaticExtractor } from '../../comprehension/static-extractor'
import { loadAnalysisExclude } from '../../config/analysis-schema.js'
import { resolveConfig } from '../../config/loader'
import { findConfigFile, loadConfig, resolveConfig } from '../../config/loader.js'
import { HarnessConfig } from '../../config/schema.js'
import { CollectPromptsOutput, CopyCraftInput, CopyCraftMode, CopyCraftOutput, FinalizeCopyCraftInput, collectCopyCraftPrompts, finalizeCopyCraft, runCopyCraft } from '../../copy-craft/index.js'
import { SEED_EXEMPLARS } from '../../design-craft/catalog/exemplars/index.js'
import { SEED_PATTERNS } from '../../design-craft/catalog/patterns/index.js'
import { SEED_RUBRICS } from '../../design-craft/catalog/rubrics/index.js'
import { BenchmarkScore, CraftFinding, DesignCraftOutput } from '../../design-craft/findings/schema.js'
import { LlmProvider, getProvider } from '../../design-craft/llm/provider.js'
import { recordApply, recordCite, recordSignalEvent, recordTrigger } from '../../design-craft/measurement/index.js'
import { AwardBarConfig } from '../../design-craft/phases/award-bar.js'
import { BenchmarkTarget, VisionBenchmarkTarget, runBenchmark, runVisionBenchmark } from '../../design-craft/phases/benchmark.js'
import { CritiqueTarget, VisionCritiqueTarget, runCritique, runVisionCritique } from '../../design-craft/phases/critique.js'
import { PolishTarget, runPolish } from '../../design-craft/phases/polish.js'
import { DesignPipelineContext, DesignPipelineInput, runDesignPipeline } from '../../design-pipeline/index.js'
import { toSerializableResult } from '../../design-pipeline/serialize.js'
import { CollectPromptsOutput, DocsCraftInput, DocsCraftMode, DocsCraftOutput, FinalizeDocsCraftInput, collectDocsCraftPrompts, finalizeDocsCraft, runDocsCraft } from '../../docs-craft/index.js'
import { AttachMediaInput, DocsPublishConnector, DraftInput, PageTreeInput, PageTreeNode, VerifyRenderInput, resolveDocsPublishConnector } from '../../docs-publish/index.js'
import { DetectDriftInput, DetectDriftOutput, runDetectDrift } from '../../drift/index.js'
import { loadDotenvWithNotice } from '../../env/project-dotenv'
import { CollectPromptsOutput, FinalizeKnowledgeCraftInput, KnowledgeCraftInput, KnowledgeCraftMode, KnowledgeCraftOutput, collectKnowledgeCraftPrompts, finalizeKnowledgeCraft, runKnowledgeCraft } from '../../knowledge-craft/index.js'
import { CollectPromptsOutput, FinalizeNamingCraftInput, NamingCraftInput, NamingCraftMode, NamingCraftOutput, collectNamingCraftPrompts, finalizeNamingCraft, runNamingCraft } from '../../naming-craft/index.js'
import '../../persona/constants.js'
import '../../persona/generators/agents-md.js'
import '../../persona/generators/ci-workflow.js'
import '../../persona/generators/runtime.js'
import '../../persona/loader.js'
import '../../persona/runner.js'
import '../../persona/skill-executor.js'
import { DEFAULT_RESPONSIVE_GATE_CONFIG, ResponsiveGateConfig, ResponsiveMetrics } from '../../responsive/index.js'
import { CwdGit, REVIEW_MOMENTS, ReviewGateFailure, runCheckReviewReceipt } from '../../review-receipts/gate.js'
import { CollectPromptsOutput, FinalizeSecurityCraftInput, SecurityCraftInput, SecurityCraftMode, SecurityCraftOutput, collectSecurityCraftPrompts, finalizeSecurityCraft, runSecurityCraft } from '../../security-craft/index.js'
import { craftClumpView } from '../../shared/craft/findings/clumpable.js'
import { resolveCraftLlmMode } from '../../shared/craft/llm/provider.js'
import { CraftUnanalyzableFile, craftInputError, readCraftFile, withCraftAbstention } from '../../shared/craft/scope.js'
import { collectDesignScanFiles, designScanAbstention, noFilesScannedError, resolveDesignExcludePatterns } from '../../shared/design-scan-targets.js'
import { baselineDeltaForReport } from '../../shared/duplication-baseline.js'
import { ENTROPY_ISSUE_TYPES, describeDuplicationNotRun, describeUnknownIssueType, isEntropyIssueType, resolveDuplicationRequest } from '../../shared/duplication-request.js'
import { resolveEntropyGate } from '../../shared/entropy-gate.js'
import { EntropyScope, resolveEntropyScope } from '../../shared/entropy-scope.js'
import { resolveInsightsEntropyGatherer } from '../../shared/insights-entropy.js'
import '../../shared/state-events.js'
import { Verifier } from '../../shared/verifier.js'
import { dispatchSkills, dispatchSkillsFromGit, enrichSnapshotForDispatch } from '../../skill/dispatch-engine.js'
import { formatSuggestions, isExactNameQuery, isTier1Skill, queryTermsOf, scoreCutoff, scoreSkill, scoringTermCount, skillQueryTerms, suggest } from '../../skill/dispatcher.js'
import { HealthSnapshot, captureHealthSnapshot, isSnapshotFresh, loadCachedSnapshot } from '../../skill/health-snapshot.js'
import { loadOrRebuildIndex } from '../../skill/index-builder.js'
import { recommend } from '../../skill/recommendation-engine.js'
import { loadSkillsConfig } from '../../skill/skills-config.js'
import { loadOrGenerateProfile } from '../../skill/stack-profile.js'
import { CollectPromptsOutput, FinalizeSpecCraftInput, SpecCraftInput, SpecCraftMode, SpecCraftOutput, collectSpecCraftPrompts, finalizeSpecCraft, runSpecCraft } from '../../spec-craft/index.js'
import { isAddOnTemplate, isNamedAddOnTemplate } from '../../templates/engine.js'
import { NAMED_TEMPLATE_BLOCK_ON, NAMED_TEMPLATE_DEFAULTS, NAMED_TEMPLATE_RUNNERS, resolveNamedTemplateVars, validateNamedTemplateVars } from '../../templates/named-template-vars.js'
import { appendFrameworkAgents, ensureComprehensionSearchIgnore, ensureHarnessGitignore, persistToolingConfig } from '../../templates/post-write.js'
import { TemplateMetadata } from '../../templates/schema.js'
import { CollectPromptsOutput, FinalizeTestCraftInput, TestCraftInput, TestCraftOutput, collectTestCraftPrompts, finalizeTestCraft, runTestCraft } from '../../test-craft/index.js'
import { envEnabled } from '../../utils/env-flag.js'
import { findFiles } from '../../utils/files.js'
import { loadGuardianCoverage } from '../../utils/guardian-context.js'
import { resolvePersonasDir, resolveSkillsDir, resolveTemplatesDir } from '../../utils/paths.js'
import '../resources/business-knowledge.js'
import { CORE_TOOL_NAMES, STANDARD_TOOL_NAMES } from '../tool-tiers'
import { ToolDefinition } from '../tool-types.js'
import { McpContentItem, McpResponse, mcpError } from '../utils.js'
import { resolveAnalysisProvider } from '../utils/analysis-provider'
import { resolveAnalysisProvider } from '../utils/analysis-provider.js'
import { resolveProjectConfig } from '../utils/config-resolver.js'
import '../utils/glob-helper.js'
import { loadGraphStore } from '../utils/graph-loader.js'
import { McpToolResponse, bigIntSafeReplacer, resultToMcpResponse } from '../utils/result-adapter.js'
import { resolveProjectRootArg, sanitizePath } from '../utils/sanitize-path.js'
import { sortFindingsBySeverity } from '../utils/severity.js'
import { emitAcceptanceVerdictEvent, emitOutcomeVerdictEvent, emitUatSignoffEvent } from '../utils/waypoint-emission.js'
import { AdrStoreError, CreateAdrInput, UpdateAdrInput, assertProjectRoot, createAdr, listAdrs, readAdr, updateAdr } from './adr-store.js'
import { adviseSkillsDefinition, handleAdviseSkills } from './advise-skills.js'
import './architecture.js'
import { generateBlueprintDefinition, handleGenerateBlueprint } from './blueprint.js'
import { handleCanaryDiscoverTestCommand, handleCanaryProbe, handleCanaryRecommendFramework, handleCanaryRunHistory } from './canary.js'
import { _resetCompoundLockHandlesForTests, acquireCompoundLockDefinition, handleAcquireCompoundLock, handleReleaseCompoundLock, releaseCompoundLockDefinition } from './compound'
import { handleValidateCrossCheck, validateCrossCheckDefinition } from './cross-check.js'
import { docsPublishDefinition, handleDocsPublish } from './docs-publish'
import './docs.js'
import { editFileDefinition, handleEditFile } from './edit-file.js'
import { toJsonSafeReport } from './entropy.js'
import { emitSkillEvent } from './event-emitter.js'
import './feedback.js'
import { handleListGatewayTokens, handleTriggerMaintenanceJob, listGatewayTokensDefinition, triggerMaintenanceJobDefinition } from './gateway-tools'
import { ServeOrRecompileDeps, getComprehensionDefinition, handleGetComprehension, serveOrRecompile } from './get-comprehension'
import { handleInsightsSummary, insightsSummaryDefinition } from './insights-summary'
import { runInstructionDensityAudit } from './instruction-density'
import { renderBatch, renderConfirmation, renderQuestion, renderTransition } from './interaction-renderer'
import { renderBatch, renderConfirmation, renderQuestion, renderTransition } from './interaction-renderer.js'
import { InteractionBatch, InteractionConfirmation, InteractionOption, InteractionQuestion, InteractionTransition } from './interaction-schemas'
import { EmitInteractionInputSchema, InteractionBatch, InteractionBatchSchema, InteractionConfirmation, InteractionConfirmationSchema, InteractionOption, InteractionQuestion, InteractionQuestionWithOptionsSchema, InteractionTransition, InteractionTransitionSchema } from './interaction-schemas.js'
import { handlePlanParallelization, planParallelizationDefinition } from './parallelization'
import './performance.js'
import { handleSeedPulseFromStrategy, handleWritePulseConfig, seedPulseFromStrategyDefinition, writePulseConfigDefinition } from './pulse'
import { recordRefinement } from './refinement-telemetry.js'
import './review-pipeline.js'
import { RowLinkOutcome, autoSyncRoadmap, triggerExternalSync, triggerScopedExternalSync } from './roadmap-auto-sync.js'
import { handleManageRoadmapFileLess } from './roadmap-file-less.js'
import { resolveInitiativeLink } from './roadmap-initiative-link.js'
import { initiativeInputError, normalizeInitiative } from './roadmap-initiative.js'
import { handleSearchSessions, searchSessionsDefinition } from './search-sessions'
import './security.js'
import { handleReadStrategy, handleValidateStrategy, handleWriteStrategy, readStrategyDefinition, validateStrategyDefinition, writeStrategyDefinition } from './strategy'
import { handleSummarizeSession, summarizeSessionDefinition } from './summarize-session'
import { handleUatSignoff, uatSignoffDefinition } from './uat-signoff.js'
import './validate.js'
import { handleSubscribeWebhook, subscribeWebhookDefinition } from './webhook-tools'
import { CHARS_PER_TOKEN, COMPREHENSION_ROOT, CompactionPipeline, ComprehensionSourceFile, ComprehensionStore, ComprehensionUnit, ConflictError, DEFAULT_INSTRUCTION_BUDGET, DriftConfig, DuplicationConfig, EntropyReport, Err, EvidenceDeps, ExtractStatic, FeaturePatch, GenerateSemantic, INITIATIVE_SHAPE_HINT, IVWORK_KIND, IvWorkFeatureRef, LevelInstructionDensity, NewFeatureInput, Ok, PackedEnvelope, PatternConfig, RefinementContextClass, RefinementDemandReport, RefinementOperation, RefinementRequest, Result, RoadmapPromoteCoreResult, RoadmapTrackerClient, SourceFile, StaticExtraction, StructuralStrategy, TrackedFeature, TrackerSyncAdapter, TruncationStrategy, aggregateDemand, analyzeSkillInstructionDensity, applyRoadmapDiff, archiveDoneShardsForProject, classifyRefinement, computeLoadPlan, computeSourceHash, createHttpComprehensionReadIO, createIvWorkContext, createNodeComprehensionIO, createNodeModuleSourceReader, createTrackerClient, decidePromotionForRow, detectRoadmapStorageMode, ensureEvidenceReporter, estimateTokens, extractLevel, isIvworkFeatureRef, isValidInitiative, ivworkLinkInput, ivworkSafeText, loadProjectRoadmapMode, loadTrackerClientConfigFromProject, loadTrackerSyncConfig, paginate, renderServedUnit, reportIgnoredClumpingBlock, resolveAutonomyForSession, resolveRoadmapStore, roadmapSourceExists, serializeEnvelope, serveGate, slugifyFeatureName, validateRoadmapFeatureFields } from '@harness-engineering/core'
import { skipDirGlobs } from '@harness-engineering/graph'
import { AnalysisProvider, CanaryAdapter, CanaryFrameworkInfo, GuardianAnalysis, createCanaryAdapter, readGuardianAnalyses, resolveTestCommand } from '@harness-engineering/intelligence'
import '@harness-engineering/linter-gen'
import '@harness-engineering/orchestrator'
import { INDEXED_FILE_KINDS, INSIGHTS_KEYS, IndexedFileKind, InsightsKey, Ok, Result, Roadmap, RoadmapFeature, SessionsConfig, SyncResult, TrackerSyncConfig } from '@harness-engineering/types'
import { execSync } from 'child_process'
import { randomUUID } from 'crypto'
import * as fs from 'fs'
import 'fs/promises'
import 'glob'
import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import * as crypto from 'node:crypto'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import * as fs from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import * as fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as os from 'node:os'
import path, { join } from 'node:path'
import * as nodePath from 'node:path'
import * as path from 'node:path'
import * as os from 'os'
import * as path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseYaml } from 'yaml'
import { z } from 'zod'
```
