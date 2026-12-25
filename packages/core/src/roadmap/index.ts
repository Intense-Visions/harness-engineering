/**
 * Parses a roadmap from its string representation (Markdown or JSON).
 */
export { parseRoadmap } from './parse';

/**
 * Serializes a roadmap object back to its string representation.
 */
export { serializeRoadmap } from './serialize';

/**
 * Line-break / control-character guard for roadmap field values (#2623): the
 * API-boundary validator writers call before persisting, and the serializer-side
 * assertion that keeps every writer from emitting a forged bullet or heading.
 */
export { validateRoadmapFeatureFields, assertSerializableFeature } from './field-guard';
export type { RoadmapFieldValues } from './field-guard';

/**
 * Roadmap store: backend-agnostic storage (shard/`_meta` format, RoadmapStore
 * interface with MonolithStore + ShardStore backends, assembler, regenerator).
 * See packages/core/src/roadmap/store/index.ts.
 */
export * from './store';

/**
 * Synchronizes the project roadmap with the current state of the codebase and issues.
 */
export { syncRoadmap, applySyncChanges } from './sync';

/**
 * Type definitions for roadmap synchronization and changes.
 */
export type { SyncChange, SyncOptions } from './sync';

/**
 * Promotes a brainstormed backlog row to planned, atomically linking its spec.
 */
export { promoteFeature, decidePromotionForRow } from './promote';
export type {
  RoadmapPromoteArgs,
  RoadmapPromoteResult,
  RoadmapPromoteCoreResult,
  RoadmapPromoteTransition,
  RoadmapPromoteRowDecision,
} from './promote';

/**
 * Tracker sync adapter interface and shared utilities for external issue trackers.
 */
export type { TrackerSyncAdapter, ExternalSyncOptions, TicketWriteOptions } from './tracker-sync';
export { resolveReverseStatus } from './tracker-sync';

/**
 * Shared status ranking for directional sync protection.
 */
export { STATUS_RANK, isRegression } from './status-rank';

/**
 * GitHub Issues adapter for the TrackerSyncAdapter interface.
 */
export { GitHubIssuesSyncAdapter } from './adapters/github-issues';
export { PnyonSyncAdapter } from './adapters/pnyon-sync';
export type { PnyonSyncAdapterOptions } from './adapters/pnyon-sync';

/**
 * Extract GitHub issue references (`#N`, `Closes/Fixes/Resolves #N`,
 * `owner/repo#N`) from arbitrary PR text. Backstop for auto-done when a PR's
 * closing keyword is malformed and `closingIssuesReferences` is empty.
 */
export { parseReferencedIssues } from './referenced-issues';

/**
 * External-ID (`github:owner/repo#NNN`) parse/build helpers, reused by the
 * auto-done reconciler edges to map issue numbers ↔ roadmap rows without
 * format drift.
 */
export { parseExternalId, buildExternalId, githubRepoPath } from './external-id';

/**
 * The optional `Initiative` row field's shape (`<kind>:<ref>`), shared by the
 * parser, `manage_roadmap` and evidence sinks.
 */
export { INITIATIVE_PATTERN, INITIATIVE_SHAPE_HINT, isValidInitiative } from './initiative';

/**
 * Roadmap evidence reporter (opt-in, one way): reports linked rows to a
 * planning tool after writes and as snapshots. See ./evidence/index.ts.
 */
export * from './evidence';

/**
 * Shared tracker config loader for harness.config.json.
 */
export {
  loadTrackerSyncConfig,
  diagnoseTrackerSyncConfig,
  diagnoseTrackerShape,
  explainTrackerSyncConfig,
  SYNC_SUPPORTED_TRACKER_KINDS,
} from './tracker-config';
export type { TrackerConfigDiagnosis } from './tracker-config';

/**
 * Default `roadmap.tracker.repo` derivation from the git origin remote.
 */
export { deriveRepoFromGitRemote, parseOwnerRepoFromRemoteUrl } from './derive-repo';

/**
 * Auto-done reconciler (Phase 5, D6): flip roadmap rows whose linked issue is
 * closed to `done`, store-routed via the assignee-lifecycle authority.
 */
export { reconcileDoneFromClosedIssues } from './reconcile';
export type { ReconcileResult } from './reconcile';

/**
 * Sync engine for bidirectional sync between roadmap and external trackers.
 */
export { syncToExternal, syncFromExternal, fullSync, syncRowToExternal } from './sync-engine';

/**
 * Pilot scoring algorithm for auto-pick feature selection.
 */
export {
  scoreRoadmapCandidates,
  assignFeature,
  scoreRoadmapCandidatesForMode,
} from './pilot-scoring';
export type { ScoredCandidate, PilotScoringOptions } from './pilot-scoring';
export {
  findBlockedRoadmapCandidates,
  createBlockerResolver,
  shardSlugAliases,
} from './blocker-resolution';
export type {
  BlockerResolutionOptions,
  SlugAliases,
  BlockedCandidate,
  HeldBlocker,
  BlockerHoldReason,
  BlockerResolver,
} from './blocker-resolution';

/**
 * Assignee lifecycle authority — the `assignee ≠ null ⟺ in-progress` invariant,
 * the single machine-id predicate, and the claim/release/setStatus transitions.
 * @see ./assignee-lifecycle.ts
 */
export {
  isMachineAssignee,
  assigneeInvariantHolds,
  pushAssigneeToExternal,
  isClaimableBy,
  claim,
  release,
  setStatus,
} from './assignee-lifecycle';

/**
 * File-less pilot scoring (D4: priority + createdAt ascending).
 */
export { scoreRoadmapCandidatesFileLess } from './pilot-scoring-file-less';
export type { FileLessScoredCandidate } from './pilot-scoring-file-less';

/**
 * Tracker abstraction — IssueTrackerClient and shared types.
 * See packages/core/src/roadmap/tracker/index.ts.
 */
export type {
  IssueTrackerClient,
  Issue,
  BlockerRef,
  TrackerConfig,
  RoadmapTrackerClient,
  TrackedFeature,
  NewFeatureInput,
  FeaturePatch,
  HistoryEvent,
  HistoryEventType,
  TrackerClientConfig,
  TrackerConflictBody,
  MakeTrackerConflictBodyOptions,
  PnyonTrackerOptions,
  PnyonTrackerClientConfig,
  TrackerKindRegistration,
  RegisteredTrackerClientConfig,
  WaypointItem,
  WaypointNewItem,
  WaypointItemPatch,
  WaypointCommand,
  WaypointCommandResult,
  WaypointEvidenceEntry,
} from './tracker';
export { ConflictError, createTrackerClient, ETagStore, makeTrackerConflictBody } from './tracker';
export {
  PnyonTrackerAdapter,
  waypointItemUrl,
  WaypointHttp,
  WaypointHttpError,
  registerTrackerKind,
  getTrackerKindRegistration,
  listRegisteredTrackerKinds,
} from './tracker';

/**
 * Roadmap storage mode helper. See packages/core/src/roadmap/mode.ts.
 */
export { getRoadmapMode } from './mode';
export type { RoadmapMode, RoadmapModeConfig } from './mode';

/** Per-request loader: resolves roadmap.mode from <projectRoot>/harness.config.json. */
export { loadProjectRoadmapMode, detectRoadmapStorageMode } from './load-mode';
export type { RoadmapStorageMode } from './load-mode';

/** Shared loader: resolves `TrackerClientConfig` from harness.config.json. */
export { loadTrackerClientConfigFromProject } from './load-tracker-client-config';

/**
 * Migration helpers. Phase 5 migration to file-less roadmap mode.
 * See packages/core/src/roadmap/migrate/index.ts.
 */
export * as migrate from './migrate';

/**
 * Roadmap maintenance: health checks (regression guard for `harness validate`)
 * and grooming transforms (archive done, demote unactionable planned).
 */
export {
  checkRoadmapHealth,
  groomRoadmap,
  defaultIsArchive,
  isUnactionablePlanned,
} from './health';
export type {
  RoadmapHealthFinding,
  RoadmapHealthOptions,
  RoadmapHealthSeverity,
  RoadmapHealthRuleId,
  RoadmapGroomOptions,
  RoadmapGroomResult,
  RoadmapGroomChange,
  RoadmapGroomChangeKind,
} from './health';
