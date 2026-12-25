// AUTO-GENERATED — do not edit. Run `pnpm run generate:barrels` to regenerate.

/**
 * @harness-engineering/core
 *
 * Core library for Harness Engineering toolkit.
 * This library provides the fundamental building blocks for codebase analysis,
 * validation, entropy management, and agent-driven workflows.
 */

/**
 * Re-export all fundamental types from the types package.
 */
export * from '@harness-engineering/types';

/**
 * Error types and helper functions for standardized error handling across the toolkit.
 */
export type {
  BaseError,
  ValidationError,
  ContextError,
  ConstraintError,
  EntropyError,
  FeedbackError,
} from './shared/errors';
export { createError } from './shared/errors';

/**
 * Language parsers and AST utilities.
 */
export { TypeScriptParser } from './shared/parsers';
export type {
  LanguageParser,
  AST,
  Import,
  Export,
  ParseError,
  HealthCheckResult,
} from './shared/parsers';
export { createParseError } from './shared/parsers';

/**
 * WHATWG bad-ports list and helpers for refusing to bind unreachable ports.
 */
export { WHATWG_BAD_PORTS, isBadPort, assertPortUsable } from './shared/port';

/**
 * Shared filesystem discovery constant — the default skip-dir ignore set
 * (node_modules, dist, .git, etc.) applied by core's findFiles. Exported so
 * the CLI findFiles helper can apply the same defaults (issue #1188).
 */
export { DEFAULT_FIND_FILES_IGNORE } from './shared/fs-utils';

/**
 * Validation module for verifying project structure, configuration, and conventions.
 */
export * from './validation';

/**
 * Branch name validation.
 */
export { validateBranchName } from './validation/branch';
export type { BranchingConfig, BranchValidationResult } from './validation/branch';

/**
 * Context module for managing AI agent context and knowledge maps.
 */
export * from './context';

/**
 * Constraints module for enforcing architectural boundaries and dependency rules.
 */
export * from './constraints';

/**
 * Annotations module for protected code regions and harness-ignore directives.
 */
export * from './annotations';

/**
 * Entropy module for detecting and remediating codebase drift, dead code, and complexity.
 */
export * from './entropy';

/**
 * Duplication module — Type-1/2 whole-unit clone index (normalized token fingerprints) over TS/JS sources; the shared substrate for the duplication entropy detector, code-craft sibling evidence, and idiom epidemiology.
 */
export * from './duplication';

/**
 * Performance module for benchmarking and regression detection.
 */
export * from './performance';

/**
 * Feedback module for agent-driven code review and telemetry.
 */
export * from './feedback';

/**
 * Architecture module for analyzing and visualizing codebase structure.
 */
export * from './architecture';

/**
 * State management module for tracking project health, learnings, and transitions.
 */
export * from './state';

/**
 * Workflow module for executing multi-step tasks and agent chains.
 */
export * from './workflow';

/**
 * Pipeline module for orchestrating skill execution and turn-based interactions.
 */
export * from './pipeline';

/**
 * Security module for secret detection and vulnerability scanning.
 */
export * from './security';

/**
 * CI module for integrating with continuous integration systems.
 */
export * from './ci';

/**
 * Review pipeline module for automated code review workflows.
 */
export * from './review';

/**
 * Pipeline receipts — typed review receipts, the credential-free gate that recomputes them, the provenance stamp, and the stage-attribution log (shift-left pipeline fidelity).
 */
export * from './receipts';

/**
 * Roadmap module for parsing, serializing, and syncing project roadmaps.
 */
export * from './roadmap';

/**
 * Comprehension module — per-module compiled comprehension units (unit model, source-hash provenance, markdown store, IO/provider-injected compiler).
 */
export * from './comprehension';

/**
 * Fleet coordination module — pure cross-run work-claim lease primitives (build/parse/server-clock TTL), per-leaf context-replay budget enforcement (resolve/enforce/format), and the shared spend-envelope decision primitive consulted by both the orchestrator loop and the fleet-command dispatch path, for the -fleet family.
 */
export * from './fleet';

/**
 * Craft axes — the canonical 3-axis craft vocabulary (ADR 0019), relocated from cli so core/fleet/clumping can read it without a cli dependency. `Tier` is exported as `CraftTier` to avoid a TS2308 collision with harness-strength Tier.
 */
export type { Impact, Confidence } from './craft/axes';
export type { Tier as CraftTier } from './craft/axes';

/**
 * Rollback module — post-ship revert-readiness classification (pure, IO-injected).
 */
export * from './rollback';

/**
 * Rework module — per-surface (file-path) rework-rate metric from local git history, splitting planned (roadmap-linked multi-part delivery) from unplanned (waste) rework. Report-only.
 */
export * from './rework';

/**
 * Interaction module for managing agent-to-human interactions.
 */
export * from './interaction';

/**
 * Blueprint module for scanning projects and generating codebase blueprints.
 */
export * from './blueprint/types';
export { ProjectScanner } from './blueprint/scanner';
export { BlueprintGenerator } from './blueprint/generator';
export * from './blueprint/impact-lab-generator';

/**
 * Update checker utilities for checking for new versions of the toolkit.
 */
export {
  isUpdateCheckEnabled,
  shouldRunCheck,
  readCheckState,
  invalidateCheckState,
  spawnBackgroundCheck,
  getUpdateNotification,
  backgroundChildCwd,
} from './update-checker';
export type { UpdateCheckState } from './update-checker';

/**
 * Code navigation module for AST-based exploration (outline, search, unfold).
 */
export * from './code-nav';

/**
 * Pricing module for model cost lookup and calculation.
 */
export * from './pricing';

/**
 * Usage module for aggregating token usage and cost data.
 */
export * from './usage';

/**
 * Adoption telemetry module for tracking and aggregating skill invocations.
 */
export {
  readAdoptionRecords,
  aggregateBySkill,
  topSkills,
  aggregateByDay as aggregateAdoptionByDay,
  type DailyAdoption,
} from './adoption';
export {
  getCatalogRetrospectiveReport,
  renderRetrospectiveMarkdown,
  isAbandonedMidWorkflow,
  type RetrospectiveOptions,
  type RetrospectiveReport,
  type RetrospectiveCoverage,
  type SkillRetroStat,
} from './adoption';

/**
 * Compaction module for reducing MCP tool response token consumption.
 */
export * from './compaction';

/**
 * Rate-distortion context compaction — report-only ablation harness that replays runs with an information class ablated and fits a task-conditioned distortion model (sensitivity matrix) from the measured error/rework delta. The reusable measurement substrate for MDL pruning (#1630); does not wire the live compaction dial (#1633).
 */
export * from './rate-distortion';

/**
 * Caching module — stability classification and cache-aware utilities.
 */
export * from './caching';

/**
 * Telemetry module for consent resolution and install identity.
 */
export {
  resolveConsent,
  readIdentity,
  getOrCreateInstallId,
  collectEvents,
  send,
  CacheMetricsRecorder,
  OTLPExporter,
  SpanKind,
} from './telemetry';
export type {
  CacheMetricsRecorderOptions,
  OTLPExporterOptions,
  TraceSpan,
  SpanAttributes,
} from './telemetry';

/**
 * Telemetry-synthesis module — pure composition of the five in-repo telemetry surfaces into one report (#563).
 */
export * from './telemetry-synthesis';

/**
 * Skills module — canonical required-section lists for skill validation gates.
 */
export * from './skills';

/**
 * Cross-skill lifecycle hooks — resolve/normalize project-declared `skillHooks` and build the hook input-context contract (env/stdin/brief).
 */
export * from './hooks';

/**
 * Accessibility module.
 */
export * from './accessibility';

/**
 * Autonomy module.
 */
export * from './autonomy';

/**
 * Deployment module.
 */
export * from './deployment';

/**
 * Dictionary module.
 */
export * from './dictionary';

/**
 * Gate-loss module.
 */
export * from './gate-loss';

/**
 * Golden module.
 */
export * from './golden';

/**
 * Harness-strength module.
 */
export * from './harness-strength';

/**
 * Health-signals module.
 */
export * from './health-signals';

/**
 * Identity module.
 */
export * from './identity';

/**
 * Insights module.
 */
export * from './insights';

/**
 * Knowledge-mdl module.
 */
export * from './knowledge-mdl';

/**
 * Locks module.
 */
export * from './locks';

/**
 * Metabolism module.
 */
export * from './metabolism';

/**
 * Metrics module.
 */
export * from './metrics';

/**
 * Model-sentinel module.
 */
export * from './model-sentinel';

/**
 * Notifications module.
 */
export * from './notifications';

/**
 * Parallelization planner — builds a task DAG and wave-groups it into a ParallelizationPlan.
 */
export { planParallelization, validatePlanTasks, buildTaskGraph } from './parallelization/plan';
export type {
  ParallelizationPlan,
  ParallelizationWave,
  PlanParallelizationInput,
  PlanTaskValidation,
  FiringDecision,
  WaveSeverity,
} from './parallelization/plan';
export { forecastOwnershipConflicts, pathsOverlap } from './parallelization/ownership';
export type { OwnershipConflict, OwnershipOverlap } from './parallelization/ownership';

/**
 * Proposals module.
 */
export * from './proposals';

/**
 * Provenance module.
 */
export * from './provenance';

/**
 * Pulse module.
 */
export * from './pulse';

/**
 * Ranking module.
 */
export * from './ranking';

/**
 * Rehearsal module.
 */
export * from './rehearsal';

/**
 * Release-inventory module.
 */
export * from './release-inventory';

/**
 * Solutions module.
 */
export * from './solutions';

/**
 * Strategy module.
 */
export * from './strategy';

/**
 * Waypoint module.
 */
export * from './waypoint';

/**
 * The current version of the Harness Engineering core library.
 *
 * @deprecated Read the CLI version from `@harness-engineering/cli/package.json`
 * instead. This hardcoded constant drifts from the actual CLI version on each
 * release. Kept only as a fallback for consumers that cannot resolve the CLI
 * package at runtime.
 */
export { VERSION } from './version';
