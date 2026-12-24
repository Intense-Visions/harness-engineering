import type { FeatureStatus } from '@harness-engineering/core';
import type { AdoptionSnapshot, SkillAdoptionSummary } from '@harness-engineering/types';
import type { DashboardRole } from './roles';
export type { FeatureStatus, AdoptionSnapshot, SkillAdoptionSummary };

/** Health check response shape */
export interface HealthCheckResponse {
  status: 'ok' | 'error';
  /** Consecutive failed SSE poll ticks; 0 when healthy. */
  sseTickFailures?: number;
}

/** Generic API response wrapper with timestamp */
export interface ApiResponse<T> {
  data: T;
  timestamp: string;
}

/** API error response */
export interface ApiErrorResponse {
  error: string;
  timestamp: string;
}

// --- Cache ---

/** A cache entry with timestamp and TTL tracking */
export interface CacheEntry<T> {
  data: T;
  timestamp: number;
  expiresAt: number;
}

// --- Roadmap types ---

/** Per-milestone progress summary */
export interface MilestoneProgress {
  name: string;
  isBacklog: boolean;
  total: number;
  done: number;
  inProgress: number;
  planned: number;
  blocked: number;
  backlog: number;
  needsHuman: number;
}

/** Projected feature for API consumption */
export interface DashboardFeature {
  name: string;
  status: FeatureStatus;
  summary: string;
  milestone: string;
  blockedBy: string[];
  assignee: string | null;
  priority: string | null;
  /** Relative path to spec file, or null */
  spec: string | null;
  /** Relative paths to plan files */
  plans: string[];
  /** External tracker ID (e.g. "github:owner/repo#42"), or null */
  externalId: string | null;
  /** ISO timestamp of last update, or null */
  updatedAt: string | null;
}

/** Assignment history record */
export interface DashboardAssignmentRecord {
  feature: string;
  assignee: string;
  action: 'assigned' | 'completed' | 'unassigned';
  date: string;
}

/** Roadmap gatherer result */
export interface RoadmapData {
  milestones: MilestoneProgress[];
  features: DashboardFeature[];
  assignmentHistory: DashboardAssignmentRecord[];
  totalFeatures: number;
  totalDone: number;
  totalInProgress: number;
  totalPlanned: number;
  totalBlocked: number;
  totalBacklog: number;
  totalNeedsHuman: number;
}

/** Roadmap gatherer error result */
export interface RoadmapError {
  error: string;
}

export type RoadmapResult = RoadmapData | RoadmapError;

// --- Claim types ---

/** POST /api/actions/roadmap/claim request body */
export interface ClaimRequest {
  feature: string;
  assignee: string;
}

/** POST /api/actions/roadmap/claim response body */
export interface ClaimResponse {
  ok: boolean;
  feature: string;
  status: 'in-progress';
  assignee: string;
  workflow: 'brainstorming' | 'planning' | 'execution';
  githubSynced: boolean;
}

/**
 * HTTP 409 conflict body returned by file-less roadmap endpoints when a
 * concurrent write is detected (Phase 4 D-P4-B / ADR 0008).
 *
 * Emitted by:
 * - POST /api/actions/roadmap/claim (S3)
 * - POST /api/actions/roadmap-status (S5)
 * - POST /api/roadmap/append (S6) — after Phase 7 D-P7-A
 */
export interface TrackerConflictBody {
  error: string;
  code: 'TRACKER_CONFLICT';
  externalId: string;
  /** Server-side diff payload from ConflictError (shape varies). */
  conflictedWith?: unknown;
  refreshHint: 'reload-roadmap';
}

/** Discriminant guard for TrackerConflictBody. */
export function isTrackerConflictBody(value: unknown): value is TrackerConflictBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { code?: unknown }).code === 'TRACKER_CONFLICT' &&
    typeof (value as { externalId?: unknown }).externalId === 'string'
  );
}

/** Single user-facing toast template. Constant for future i18n routing. */
export const CONFLICT_TOAST_TEMPLATE = (conflictedWith: string | null): string =>
  `Claimed by ${conflictedWith ?? 'another session'} — refresh`;

// --- Identity types ---

/**
 * The resolved GitHub identity (username + how it was resolved). This is the
 * output of the server-side identity waterfall and carries no preferences.
 */
export interface ResolvedIdentity {
  username: string;
  source: 'github-api' | 'gh-cli' | 'git-config';
}

/**
 * GET /api/identity response body: the resolved identity plus the viewer's
 * dashboard `role` preference.
 *
 * `role` is PRESENTATION-ONLY — it selects the navigation lane the client
 * renders, not what the viewer is permitted to reach. It is not a security
 * boundary.
 */
export interface IdentityResponse extends ResolvedIdentity {
  role: DashboardRole;
}

// --- Health types ---

/** Codebase health gatherer result */
export interface HealthData {
  totalIssues: number;
  errors: number;
  warnings: number;
  fixableCount: number;
  suggestionCount: number;
  durationMs: number;
  analysisErrors: string[];
  /** Deferred: coverage baselines */
  coverageBaselines?: { file: string; current: number; baseline: number }[];
  /** Deferred: doc drift status */
  docDrift?: { drifted: number; total: number; threshold: number } | null;
  /** Deferred: dependency health */
  dependencyHealth?: { violations: number; circular: number } | null;
}

/** Health gatherer error result */
export interface HealthError {
  error: string;
}

export type HealthResult = HealthData | HealthError;

/** Extended health response including security, perf, and arch from GatherCache */
export interface ExtendedHealthData {
  health: HealthResult;
  security: SecurityResult | null;
  perf: PerfResult | null;
  arch: ArchResult | null;
}

// --- Graph types ---

/** Node type breakdown for graph metrics */
export interface NodeTypeCount {
  type: string;
  count: number;
}

/** Graph gatherer result when available */
export interface GraphData {
  available: true;
  nodeCount: number;
  edgeCount: number;
  nodesByType: NodeTypeCount[];
}

/** Graph gatherer result when unavailable */
export interface GraphUnavailable {
  available: false;
  reason: string;
}

export type GraphResult = GraphData | GraphUnavailable;

// --- Blocker graph types ---

export interface BlockerEdge {
  from: string;
  to: string;
}

export interface RoadmapChartsData {
  milestones: RoadmapData['milestones'];
  features: RoadmapData['features'];
  blockerEdges: BlockerEdge[];
}

// --- Overview types ---

/** KPI overview combining all data sources */
export interface OverviewData {
  roadmap: RoadmapResult;
  health: HealthResult;
  graph: GraphResult;
}

// --- SSE event types ---

export type SSEEvent =
  | { type: 'roadmap'; data: RoadmapResult; timestamp: string }
  | { type: 'health'; data: HealthResult; timestamp: string }
  | { type: 'graph'; data: GraphResult; timestamp: string }
  | { type: 'overview'; data: OverviewData; timestamp: string }
  | { type: 'checks'; data: ChecksData; timestamp: string };

// --- CI types ---

export interface CIData {
  checks: CheckResult[];
  lastRun: string | null;
}

export interface CheckResult {
  name: string;
  passed: boolean;
  errorCount: number;
  warningCount: number;
  details?: string;
}

// --- Security types ---

export interface SecurityData {
  valid: boolean;
  findings: SecurityFindingSummary[];
  stats: { filesScanned: number; errorCount: number; warningCount: number; infoCount: number };
}

export interface SecurityFindingSummary {
  ruleId: string;
  category: string;
  severity: string;
  file: string;
  line: number;
  message: string;
}

export interface SecurityError {
  error: string;
}

export type SecurityResult = SecurityData | SecurityError;

// --- Perf types ---

export interface PerfData {
  valid: boolean;
  violations: PerfViolationSummary[];
  stats: { filesAnalyzed: number; violationCount: number };
}

export interface PerfViolationSummary {
  metric: string;
  file: string;
  value: number;
  threshold: number;
  severity: string;
}

export interface PerfError {
  error: string;
}

export type PerfResult = PerfData | PerfError;

// --- Architecture types ---

export interface ArchData {
  passed: boolean;
  totalViolations: number;
  regressions: { category: string; delta: number }[];
  newViolations: { file: string; detail: string; severity: string }[];
}

export interface ArchError {
  error: string;
}

export type ArchResult = ArchData | ArchError;

// --- Anomaly types ---

export interface AnomalyData {
  outliers: AnomalyOutlier[];
  articulationPoints: AnomalyArticulationPoint[];
  overlapCount: number;
}

export interface AnomalyOutlier {
  nodeId: string;
  name: string;
  type: string;
  metric: string;
  value: number;
  zScore: number;
}

export interface AnomalyArticulationPoint {
  nodeId: string;
  name: string;
  componentsIfRemoved: number;
  dependentCount: number;
}

export interface AnomalyUnavailable {
  available: false;
  reason: string;
}

export type AnomalyResult = AnomalyData | AnomalyUnavailable;

// --- Blast radius types ---

export interface BlastRadiusData {
  sourceNodeId: string;
  sourceName: string;
  layers: BlastRadiusLayer[];
  summary: {
    totalAffected: number;
    maxDepth: number;
    highRisk: number;
    mediumRisk: number;
    lowRisk: number;
  };
}

export interface BlastRadiusLayer {
  depth: number;
  nodes: BlastRadiusNode[];
}

export interface BlastRadiusNode {
  nodeId: string;
  name: string;
  type: string;
  probability: number;
  parentId: string;
}

export interface BlastRadiusError {
  error: string;
}

export type BlastRadiusResult = BlastRadiusData | BlastRadiusError;

// --- Checks aggregate (on-demand gather) ---

/** Combined result of all expensive gatherers for SSE broadcast */
export interface ChecksData {
  security: SecurityResult;
  perf: PerfResult;
  arch: ArchResult;
  anomalies: AnomalyResult;
  lastRun: string;
}

// --- UAT Sign-off (roadmap #710) ---
// A dashboard presentation + capture surface over the EXISTING sign-off record
// primitive (UatSignoffRecorder). Human-judged, advisory / record-only — it never
// gates a merge, ship, or pipeline step. Kept deliberately distinct from
// acceptance-eval / outcome-eval, which are LLM-judged and blocking.

/** Per-item disposition a human rules during sign-off (mirrors UatItemDisposition). */
export type SignoffItemDisposition = 'ACCEPT' | 'REJECT' | 'CHANGES_REQUESTED';

/** The single overall human verdict (mirrors UatOverallDecision). */
export type SignoffDecision = 'ACCEPTED' | 'REJECTED' | 'CHANGES_REQUESTED';

/** Which proposal section the acceptance basis was resolved from (null = none on disk). */
export type SignoffBasisSection = 'Success Criteria' | 'User-Visible Behavior' | 'Overview';

/** One acceptance item the human rules on during sign-off. */
export interface SignoffItem {
  /** Stable id of the acceptance item (e.g. `SC3`); reused verbatim by the recorder. */
  id: string;
  /** The disposition the human ruled for this item. */
  disposition: SignoffItemDisposition;
  /** Optional free-text note the human attached. */
  note?: string;
}

/** A previously recorded sign-off, surfaced so an already-signed change renders read-only. */
export interface SignoffRecord {
  slug: string;
  decision: SignoffDecision;
  signedOffBy: string;
  /** ISO timestamp the sign-off was recorded. */
  signedAt: string;
  items: SignoffItem[];
  /** Relative path to the written `docs/changes/<slug>/signoff.md`. */
  signoffPath: string;
}

/** The acceptance basis the read route returns for a change. */
export interface SignoffBasis {
  slug: string;
  /** One entry per acceptance criterion (id + text). Empty when no basis is on disk. */
  items: { id: string; text: string }[];
  /** Which section the items came from, or null when no proposal / basis exists. */
  basisSection: SignoffBasisSection | null;
  /** A prior recorded sign-off, when `signoff.md` already exists. */
  existing?: SignoffRecord;
}

/** Request body for `POST /api/signoff`. */
export interface SignoffRequest {
  slug: string;
  decision: SignoffDecision;
  signedOffBy: string;
  items: SignoffItem[];
  /** Success-Criterion ids the sign-off closes (the accepted items). */
  criteriaRefs?: string[];
}

/** Response body for `POST /api/signoff` — a record-only confirmation. */
export interface SignoffResponse {
  recorded: true;
  outcomeId: string;
  result: 'success' | 'failure';
  /** Relative path to the written `signoff.md`. */
  signoffPath: string;
}
