---
schemaVersion: 1
module: 'packages/types/src'
sourceHash: 'e12e89d5da378d3db823d18edb59f10116113564aac2cea5484f2c91233918b3'
compiler: { static: '1.0.0', semantic: '1.0.0' }
model: null
semantic: absent
members:
  [
    'adoption.ts',
    'auth.ts',
    'autonomy.ts',
    'caching.ts',
    'child-env.ts',
    'ci-notify.ts',
    'ci.ts',
    'container.ts',
    'fleet-claim.ts',
    'fleet-context-budget.ts',
    'fleet-handoff.ts',
    'fleet-spend-budget.ts',
    'identity.ts',
    'index.ts',
    'local-models.ts',
    'maintenance-findings.ts',
    'maintenance.ts',
    'metric.ts',
    'notifications.ts',
    'orchestrator.ts',
    'pipeline-receipts.ts',
    'plan-task.ts',
    'policy.ts',
    'proposals.ts',
    'pulse.ts',
    'result.ts',
    'roadmap-evidence.ts',
    'roadmap.ts',
    'session-state.ts',
    'sessions.ts',
    'skill.ts',
    'solutions.ts',
    'stats.ts',
    'strategy.ts',
    'telemetry-synthesis.ts',
    'telemetry.ts',
    'tracker-sync.ts',
    'usage.ts',
    'waypoint.ts',
    'webhooks.ts',
    'workflow.ts',
  ]
---

## Interface Contract

```ts
export AUTONOMY_LEVELS
export AUTONOMY_SOURCES
export AUTO_DECISION_AUDIT_STATUSES
export AUTO_DECISION_PAUSE_CLASSES
export AdoptionSection
export AdoptionSnapshot
export AgentBackend
export AgentBudgetConfig
export AgentConfig
export AgentContextBudgetConfig
export AgentError
export AgentErrorCategory
export AgentEvent
export AgentSession
export AnthropicBackendDef
export ArchivedRound
export ArmState
export AssignmentRecord
export AuthAuditEntry
export AuthAuditEntrySchema
export AuthToken
export AuthTokenPublic
export AuthTokenPublicSchema
export AuthTokenSchema
export AutoDecision
export AutoDecisionAudit
export AutoDecisionAuditStatus
export AutoDecisionInput
export AutoDecisionPauseClass
export AutoDecisionSummary
export AutonomyFlag
export AutonomyLevel
export AutonomyOverrideField
export AutonomyOverrideOrigin
export AutonomySessionOverride
export AutonomySetting
export AutonomySource
export AutonomyUserConfig
export AutopilotPhaseEntry
export AutopilotSessionState
export BackendCapabilities
export BackendCapabilityRegistry
export BackendDef
export BanditConfig
export BlockerRef
export BridgeKind
export BridgeKindSchema
export BudgetEnvelopeStatus
export BudgetSnapshot
export BugTrackCategory
export CICheckExitCode
export CICheckIssue
export CICheckName
export CICheckOptions
export CICheckReport
export CICheckResult
export CICheckStatus
export CICheckSummary
export CIFailOnSeverity
export CIInitOptions
export CINotifyOptions
export CINotifyTarget
export CIPlatform
export CODE_LOADING_ENV_VARS
export CONDITIONAL_REVIEWER_IDS
export CONFIG_LOCATION_ENV_PREFIXES
export CONFIG_LOCATION_ENV_VARS
export CapabilityTier
export CheckScriptDefinition
export Choice
export ClaudeBackendDef
export CleanupConfig
export CognitiveMode
export ComplexityLevel
export ComplexityVerdict
export ConcernSignal
export ConsentState
export ConstraintPackCompliance
export ConstraintPackComplianceStatus
export ConstraintPackStageCompliance
export ConstraintStage
export ContainerConfig
export ContainerCreateOpts
export ContainerError
export ContainerErrorCategory
export ContainerExecOpts
export ContainerHandle
export ContainerRuntime
export ContextBudget
export ContextBudgetSchema
export CustomTaskDefinition
export DEFAULT_AUTONOMY_AUDIT
export DEFAULT_RETRIEVAL_MODE
export DEFAULT_SKILL_CONTEXT_BUDGET
export DailyUsage
export DenominatedMetric
export ERRNO_REASON
export ESCAPED_FROM_STAGES
export EditProposalInput
export EditProposalInputSchema
export EffectivenessSection
export EmitSkillProposalInput
export EmitSkillProposalInputSchema
export Err
export ErrnoReason
export EscalationConfig
export EscapedFrom
export ExternalTicket
export ExternalTicketState
export FAILURE_CATEGORIES
export FINDING_CLASSES
export FLEET_CLAIM_VERSION
export FLEET_CONTEXT_BUDGET_VERSION
export FLEET_HANDOFF_BLOCKER_REQUIRED_STATUSES
export FLEET_HANDOFF_RECORD_VERSION
export FLEET_SPEND_BUDGET_VERSION
export FULL_SHA_PATTERN
export FULL_TIER_REVIEWER_IDS
export FailureCategory
export FeatureStatus
export FindingAttribution
export FindingClass
export FleetBudgetStatus
export FleetClaim
export FleetClaimSchema
export FleetHandoffEvidence
export FleetHandoffEvidenceSchema
export FleetHandoffRecord
export FleetHandoffRecordSchema
export FleetHandoffStatus
export FleetHandoffStatusSchema
export FleetHandoffValidationError
export FleetHandoffValidationResult
export GateBound
export GateMeasurement
export GatewayEvent
export GatewayEventSchema
export GeminiBackendDef
export GitHubTrackerSyncConfig
export HarnessIdentity
export HooksConfig
export INDEXED_FILE_KINDS
export INSIGHTS_KEYS
export IdentityDomain
export IndexedFileKind
export InsightsAttentionBlock
export InsightsDecayBlock
export InsightsEntropyBlock
export InsightsHealthBlock
export InsightsImpactBlock
export InsightsKey
export InsightsReport
export InsightsSection
export IntelligenceConfig
export IsolationTier
export Issue
export IssueRoutingDecision
export IssueTrackerClient
export KnowledgeTrackCategory
export LIGHT_TIER_REVIEWER_ID
export LeafBudgetVerdict
export LeafContextEstimate
export LeafContextEstimateSchema
export LeafContextSource
export LeafContextSourceSchema
export LeafContextSpend
export LeafContextSpendSchema
export LoadingLevel
export LocalBackendDef
export LocalModelStatus
export LocalModelsConfig
export LocalModelsHardwareOverride
export LocalModelsInstallerBackend
export LocalModelsInstallerConfig
export LocalModelsPlatform
export LocalModelsPoolConfig
export LocalModelsRefreshConfig
export MAINTENANCE_FINDINGS_CONTRACT_VERSION
export MaintenanceConfig
export MaintenanceFindingsContract
export MaintenanceHistoryEntry
export McpServerSpec
export MetricBasis
export MetricPopulation
export MetricUnit
export MockBackendDef
export ModelInstallEvent
export ModelPricing
export ModelProposalAction
export ModelProposalActionSchema
export ModelProposalContent
export ModelProposalContentSchema
export ModelProposalRecord
export ModelProposalStatus
export ModelProposalStatusSchema
export NamedLocalModelStatus
export NotificationAction
export NotificationActionSchema
export NotificationDeliveryResult
export NotificationDeliveryResultSchema
export NotificationEnvelope
export NotificationEnvelopeSchema
export NotificationSeverity
export NotificationSeveritySchema
export NotificationSinkConfig
export NotificationSinkConfigSchema
export NotificationSinkKind
export NotificationSinkKindSchema
export NotificationsConfig
export NotificationsConfigSchema
export OPTIONAL_STRATEGY_SECTIONS
export OTLPKeyValue
export OTLPKeyValueSchema
export OTLPSpan
export OTLPSpanSchema
export ObservedSpend
export Ok
export OpenAIBackendDef
export OptionalStrategySection
export OsvGuardConfig
export OutcomeSection
export OutputRetentionConfig
export PIPELINE_DOMAINS_OUTSIDE_RECEIPT
export PiBackendDef
export PlanTask
export PlanTaskSchema
export PlannedSyncChanges
export PnyonTrackerSyncConfig
export PolicyApprovalMode
export PolicyApprovalModeSchema
export PolicyAuditEntry
export PolicyAuditEntrySchema
export PolicyMetadata
export PolicyMetadataSchema
export PolicyNetworkMode
export PolicyNetworkModeSchema
export PolicySandboxMode
export PolicySandboxModeSchema
export PollingConfig
export PoolInstallRequest
export PoolMutationDisposition
export PoolMutationResult
export PoolRemoveRequest
export Priority
export PrivacyClass
export PromptCacheStats
export PromptCacheStatsSchema
export Proposal
export ProposalContent
export ProposalContentSchema
export ProposalDecision
export ProposalDecisionSchema
export ProposalGate
export ProposalGateFinding
export ProposalGateFindingSchema
export ProposalGateSchema
export ProposalKind
export ProposalKindSchema
export ProposalSchema
export ProposalSource
export ProposalSourceSchema
export ProposalStatus
export ProposalStatusSchema
export ProposalType
export ProposalTypeSchema
export Pull
export PulseAdapter
export PulseConfig
export PulseDbSource
export PulseRunStatus
export PulseRunStatusType
export PulseSkipKind
export PulseSkipRecord
export PulseSourceKind
export PulseSources
export PulseWindow
export RECEIPT_UNREAD_REASONS
export REQUIRED_STRATEGY_SECTIONS
export REVIEW_BACKENDS
export REVIEW_BASE_SOURCES
export REVIEW_DECIDERS
export REVIEW_DECISION_KINDS
export REVIEW_GATE_FAILURE_CODES
export REVIEW_MOMENTS
export REVIEW_SKIP_REASONS
export REVIEW_STAMP_STATES
export REVIEW_TIERS
export REVIEW_TIER_DEMOTIONS
export ROADMAP_EVIDENCE_SOURCE_PATTERN
export ROADMAP_EVIDENCE_WORKSPACE_PATTERN
export ReadReviewDecision
export ReceiptReadProblem
export ReceiptUnreadReason
export ReindexStats
export RequiredStrategySection
export ResolutionSource
export ResolutionStep
export ResolvedAutonomy
export ResourceBudgetConfig
export Result
export RetrievalMode
export RetrospectionConfig
export RetrospectionProposalDraft
export RetrospectionProposalDraftSchema
export RetrospectionProposalsResponse
export RetrospectionProposalsResponseSchema
export ReviewAttributionContext
export ReviewAttributionRecord
export ReviewBackend
export ReviewBaseSource
export ReviewDecider
export ReviewDecisionKind
export ReviewDecisionRecord
export ReviewGateFailureCode
export ReviewMoment
export ReviewPriorRound
export ReviewReceipt
export ReviewRunAttribution
export ReviewSkipReason
export ReviewStampState
export ReviewTier
export ReviewTierDemotion
export ReviewerRecord
export Roadmap
export RoadmapAutoTriageConfig
export RoadmapConfig
export RoadmapEvidenceConfig
export RoadmapEvidenceConfigSchema
export RoadmapFeature
export RoadmapFrontmatter
export RoadmapGroup
export RoadmapMilestone
export RoadmapOptionalFieldKey
export RoutingBudgetStatus
export RoutingConfig
export RoutingDecision
export RoutingError
export RoutingEscalationUnit
export RoutingPolicy
export RoutingRequest
export RoutingRisk
export RoutingStatus
export RoutingTaskText
export RoutingTelemetry
export RoutingTelemetryDecision
export RoutingUseCase
export RoutingValue
export RowSyncResult
export SDLC_CATEGORIES
export SDLC_EVENT_TYPES_V1
export SDLC_SPECVERSION
export SDLC_VERIFICATION_GRADES
export SECURITY_ATTACKERS
export SESSIONS_DEFAULTS
export SESSION_SECTION_NAMES
export STANDALONE_STAMP_STATES
export STANDARD_COGNITIVE_MODES
export SanitizeFn
export SanitizedResult
export ScopeTier
export SdlcActor
export SdlcAgentActor
export SdlcAppendResult
export SdlcCategory
export SdlcEvent
export SdlcEventTypeV1
export SdlcHumanActor
export SdlcSpoolSegmentSnapshot
export SdlcValidationIssue
export SdlcValidationResult
export SdlcVerificationGrade
export SecretBackend
export SecretConfig
export SecretError
export SecretErrorCategory
export SecurityAttacker
export SecurityExploit
export ServerConfig
export ServerlessBackendDef
export SessionEntry
export SessionEntryStatus
export SessionSearchConfig
export SessionSearchMatch
export SessionSearchResult
export SessionSectionName
export SessionSections
export SessionStartParams
export SessionSummarizationConfig
export SessionSummary
export SessionSummaryMeta
export SessionSummarySchema
export SessionUsage
export SessionsConfig
export SkillAdoptionSummary
export SkillContext
export SkillContextBudget
export SkillError
export SkillInvocationRecord
export SkillKind
export SkillKindSchema
export SkillLifecycleHooks
export SkillMetadata
export SkillProposal
export SkillProposalSchema
export SkillProvenance
export SkillProvenanceSchema
export SkillResult
export SkippedCreate
export SkippedStateChange
export SolutionCategory
export SolutionDocFrontmatter
export SolutionTrack
export SourceAbsent
export SpendEnvelope
export SpendEnvelopeSchema
export SpendEnvelopeVerdict
export SprtConfig
export SprtVerdict
export SshBackendDef
export StabilityMetadata
export StabilityTier
export StageRun
export StagedWorkflowDecl
export StandaloneStampState
export StepOutcome
export StrategyDoc
export StrategyFrontmatter
export StrategySection
export StrategySectionName
export SuppressedInbound
export SyncDenominator
export SyncResult
export SynthesisSection
export TELEMETRY_SYNTHESIS_SECTIONS
export TLS_TRUST_ENV_VARS
export TOOL_COMMAND_ENV_VARS
export TOOL_CONFIG_ENV_PREFIXES
export TOOL_TARGET_ENV_VARS
export TaskCostCeilingConfig
export TaskOverride
export TelemetryConfig
export TelemetryEvent
export TelemetryIdentity
export TelemetrySynthesis
export TelemetrySynthesisHeadline
export TelemetrySynthesisSection
export TokenScope
export TokenScopeSchema
export TokenUsage
export TrackerComment
export TrackerConfig
export TrackerSyncConfig
export TrackerSyncConfigBase
export TrajectoryMetadata
export TrajectoryMetadataSchema
export TurnContext
export TurnParams
export TurnResult
export UnmeasuredReviewAttribution
export UsageRecord
export UsageSection
export VerdictCacheEntry
export VerdictCacheStats
export WaypointConfig
export WaypointConfigSchema
export WaypointShipConfig
export WaypointShipConfigSchema
export WaypointSinkConfig
export WaypointSinkConfigSchema
export WebhookDelivery
export WebhookDeliverySchema
export WebhookDeliveryStatus
export WebhookDeliveryStatusSchema
export WebhookSubscription
export WebhookSubscriptionPublic
export WebhookSubscriptionPublicSchema
export WebhookSubscriptionSchema
export Workflow
export WorkflowConfig
export WorkflowDefinition
export WorkflowExecutionPlan
export WorkflowResult
export WorkflowStep
export WorkflowStepResult
export WorkspaceConfig
export ZERO_DENOMINATOR_EXIT_CODE
export backgroundChildEnv
export formatFindingsContract
export isCodeLoadingEnvVar
export isDeniedFromProjectEnv
export isErr
export isOk
export migrateProposalRecord
export normalizeEvidenceUrl
export parseFindingsContract
export parseFleetHandoffRecord
export safeParseLeafContextEstimate
export validateFleetHandoffRecord
export validateLeafContextEstimate
export validateSpendEnvelope
```

## Dependency Slice

```
import { StabilityTier } from './caching'
import { ContainerConfig, SecretConfig } from './container'
import { MaintenanceConfig } from './maintenance'
import { CapabilityTier, ComplexityVerdict, RoutingDecision, RoutingRisk, TokenUsage } from './orchestrator'
import { Result } from './result'
import { FeatureStatus } from './roadmap'
import { SessionsConfig } from './sessions'
import { z } from 'zod'
```
