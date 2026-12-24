// AUTO-GENERATED — do not edit. Run `pnpm run generate-barrel-exports` to regenerate.

import type { Command } from 'commander';

import { createAddCommand } from './add';
import { createAdoptionCommand } from './adoption';
import { createAdviseSkillsCommand } from './advise-skills';
import { createAgentCommand } from './agent';
import { createAlignDesignSystemCommand } from './align-design-system';
import { createApiCraftCommand } from './api-craft';
import { createAuditProtectedCommand } from './audit-protected';
import { createAutonomyCommand } from './autonomy';
import { createBackfillSkillProvenanceCommand } from './backfill-skill-provenance';
import { createBlackBoxCommand } from './orchestrator-black-box';
import { createBlueprintCommand } from './blueprint';
import { createBurnCommand } from './burn';
import { createCheckArchCommand } from './check-arch';
import { createCheckDeploymentCommand } from './check-deployment';
import { createCheckDepsCommand } from './check-deps';
import { createCheckDesignCommand } from './check-design';
import { createCheckDocsCommand } from './check-docs';
import { createCheckHarnessStrengthCommand } from './check-harness-strength';
import { createCheckOperationalDriftCommand } from './check-operational-drift';
import { createCheckPerfCommand } from './check-perf';
import { createCheckPhaseGateCommand } from './check-phase-gate';
import { createCheckReviewReceiptCommand } from './check-review-receipt';
import { createCheckSecurityCommand } from './check-security';
import { createCheckVocabularyCommand } from './check-vocabulary';
import { createCICommand } from './ci';
import { createCleanupCommand } from './cleanup';
import { createCleanupSessionsCommand } from './cleanup-sessions';
import { createCliErgonomicsCraftCommand } from './cli-ergonomics-craft';
import { createCodeCraftCommand } from './code-craft';
import { createCompoundCommand } from './compound';
import { createComprehendCommand } from './comprehend';
import { createComprehensionMergeDriverCommand } from './comprehension-merge-driver';
import { createContextDictionaryCommand } from './context-dictionary';
import { createCopyCraftCommand } from './copy-craft';
import { createCreateSkillCommand } from './create-skill';
import { createCrossCheckCommand } from './cross-check';
import { createDashboardCommand } from './dashboard';
import { createDesignPipelineCommand } from './design-pipeline';
import { createDistortionCommand } from './distortion';
import { createDocsCraftCommand } from './docs-craft';
import { createDocsPublishCommand } from './docs-publish';
import { createDoctorCommand } from './doctor';
import { createFixDriftCommand } from './fix-drift';
import { createFleetCommand } from './fleet';
import { createGatewayCommand } from './gateway';
import { createGenerateAgentDefinitionsCommand } from './generate-agent-definitions';
import { createGenerateCommand } from './generate';
import { createGenerateSlashCommandsCommand } from './generate-slash-commands';
import { createGoldenBuildCommand } from './golden-build';
import { createGraphCommand } from './graph';
import { createHolidayConfidenceCommand } from './holiday-confidence';
import { createHooksCommand } from './hooks';
import { createImpactPreviewCommand } from './impact-preview';
import { createInitCommand } from './init';
import { createInsightsCommand } from './insights';
import { createInstallCommand } from './install';
import { createInstallConstraintsCommand } from './install-constraints';
import { createIntegrationsCommand } from './integrations';
import { createKnowledgeCommand } from './knowledge';
import { createKnowledgeCraftCommand } from './knowledge-craft';
import { createKnowledgePipelineCommand } from './knowledge-pipeline';
import { createLearningsCommand } from './learnings';
import { createLinterCommand } from './linter';
import { createLoginCommand } from './login';
import { createLogoutCommand } from './login';
import { createMaintenanceCommand } from './maintenance';
import { createMcpCommand } from './mcp';
import { createMcpContextReportCommand } from './mcp';
import { createMcpGuardCommand } from './mcp-guard';
import { createMcpListCapabilitiesCommand } from './mcp';
import { createMcpRefinementDemandCommand } from './mcp';
import { createMigrateCommand } from './migrate';
import { createModelsCommand } from './models';
import { createNamingCraftCommand } from './naming-craft';
import { createNotificationsCommand } from './notifications';
import { createOrchestratorCommand } from './orchestrator';
import { createOutcomeEvalCiCommand } from './outcome-eval-ci';
import { createPerfCommand } from './perf';
import { createPersonaCommand } from './persona';
import { createPredictCommand } from './predict';
import { createPreMergeBriefCommand } from './pre-merge-brief';
import { createProposalsCommand } from './proposals';
import { createProvenanceCommand } from './provenance';
import { createPublicOutpostsCommand } from './public-outposts';
import { createPublishAnalysesCommand } from './publish-analyses';
import { createPulseCommand } from './pulse';
import { createRecommendCommand } from './recommend';
import { createRehearseCommand } from './rehearse';
import { createReleaseInventoryCommand } from './release-inventory';
import { createReviewAttributionCommand } from './review-attribution';
import { createReviewCiCommand } from './review-ci';
import { createReviewProvenanceCommand } from './review-provenance';
import { createReviewTierCommand } from './review-tier';
import { createReworkCommand } from './rework';
import { createRoadmapCommand } from './roadmap';
import { createRollbackCommand } from './rollback';
import { createRoutingCommand } from './routing';
import { createRulesCommand } from './rules';
import { createScanConfigCommand } from './scan-config';
import { createSearchCommand } from './search';
import { createSecurityCraftCommand } from './security-craft';
import { createSetupCommand } from './setup';
import { createSetupMcpCommand } from './setup-mcp';
import { createShareCommand } from './share';
import { createSkillCommand } from './skill';
import { createSkillRegressionCommand } from './skill-regression';
import { createSnapshotCommand } from './snapshot';
import { createSpecCraftCommand } from './spec-craft';
import { createStaleConstraintsCommand } from './stale-constraints';
import { createStateCommand } from './state';
import { createSyncAnalysesCommand } from './sync-analyses';
import { createSyncMainCommand } from './sync-main';
import { createTaintCommand } from './taint';
import { createTelemetryCommand } from './telemetry';
import { createTestCraftCommand } from './test-craft';
import { createTraceabilityCommand } from './traceability';
import { createUninstallCommand } from './uninstall';
import { createUninstallConstraintsCommand } from './uninstall-constraints';
import { createUpdateCommand } from './update';
import { createUsageCommand } from './usage';
import { createValidateCommand } from './validate';
import { createVerifyCommand } from './verify';
import { createWaypointCommand } from './waypoint';

/**
 * All discovered command creators, sorted alphabetically.
 * Used by createProgram() to register commands without manual imports.
 */
export const commandCreators: Array<() => Command> = [
  createAddCommand,
  createAdoptionCommand,
  createAdviseSkillsCommand,
  createAgentCommand,
  createAlignDesignSystemCommand,
  createApiCraftCommand,
  createAuditProtectedCommand,
  createAutonomyCommand,
  createBackfillSkillProvenanceCommand,
  createBlackBoxCommand,
  createBlueprintCommand,
  createBurnCommand,
  createCheckArchCommand,
  createCheckDeploymentCommand,
  createCheckDepsCommand,
  createCheckDesignCommand,
  createCheckDocsCommand,
  createCheckHarnessStrengthCommand,
  createCheckOperationalDriftCommand,
  createCheckPerfCommand,
  createCheckPhaseGateCommand,
  createCheckReviewReceiptCommand,
  createCheckSecurityCommand,
  createCheckVocabularyCommand,
  createCICommand,
  createCleanupCommand,
  createCleanupSessionsCommand,
  createCliErgonomicsCraftCommand,
  createCodeCraftCommand,
  createCompoundCommand,
  createComprehendCommand,
  createComprehensionMergeDriverCommand,
  createContextDictionaryCommand,
  createCopyCraftCommand,
  createCreateSkillCommand,
  createCrossCheckCommand,
  createDashboardCommand,
  createDesignPipelineCommand,
  createDistortionCommand,
  createDocsCraftCommand,
  createDocsPublishCommand,
  createDoctorCommand,
  createFixDriftCommand,
  createFleetCommand,
  createGatewayCommand,
  createGenerateAgentDefinitionsCommand,
  createGenerateCommand,
  createGenerateSlashCommandsCommand,
  createGoldenBuildCommand,
  createGraphCommand,
  createHolidayConfidenceCommand,
  createHooksCommand,
  createImpactPreviewCommand,
  createInitCommand,
  createInsightsCommand,
  createInstallCommand,
  createInstallConstraintsCommand,
  createIntegrationsCommand,
  createKnowledgeCommand,
  createKnowledgeCraftCommand,
  createKnowledgePipelineCommand,
  createLearningsCommand,
  createLinterCommand,
  createLoginCommand,
  createLogoutCommand,
  createMaintenanceCommand,
  createMcpCommand,
  createMcpContextReportCommand,
  createMcpGuardCommand,
  createMcpListCapabilitiesCommand,
  createMcpRefinementDemandCommand,
  createMigrateCommand,
  createModelsCommand,
  createNamingCraftCommand,
  createNotificationsCommand,
  createOrchestratorCommand,
  createOutcomeEvalCiCommand,
  createPerfCommand,
  createPersonaCommand,
  createPredictCommand,
  createPreMergeBriefCommand,
  createProposalsCommand,
  createProvenanceCommand,
  createPublicOutpostsCommand,
  createPublishAnalysesCommand,
  createPulseCommand,
  createRecommendCommand,
  createRehearseCommand,
  createReleaseInventoryCommand,
  createReviewAttributionCommand,
  createReviewCiCommand,
  createReviewProvenanceCommand,
  createReviewTierCommand,
  createReworkCommand,
  createRoadmapCommand,
  createRollbackCommand,
  createRoutingCommand,
  createRulesCommand,
  createScanConfigCommand,
  createSearchCommand,
  createSecurityCraftCommand,
  createSetupCommand,
  createSetupMcpCommand,
  createShareCommand,
  createSkillCommand,
  createSkillRegressionCommand,
  createSnapshotCommand,
  createSpecCraftCommand,
  createStaleConstraintsCommand,
  createStateCommand,
  createSyncAnalysesCommand,
  createSyncMainCommand,
  createTaintCommand,
  createTelemetryCommand,
  createTestCraftCommand,
  createTraceabilityCommand,
  createUninstallCommand,
  createUninstallConstraintsCommand,
  createUpdateCommand,
  createUsageCommand,
  createValidateCommand,
  createVerifyCommand,
  createWaypointCommand,
];
