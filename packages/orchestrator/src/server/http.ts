import * as http from 'node:http';
import * as net from 'node:net';
import * as path from 'node:path';
import type { EventEmitter } from 'node:events';
import { assertPortUsable } from '@harness-engineering/core';
import { WebSocketBroadcaster } from './websocket';
import { handleInteractionsRoute } from './routes/interactions';
import { handleV1InteractionsResolveRoute } from './routes/v1/interactions-resolve';
import { handlePlansRoute } from './routes/plans';
import { handleChatProxyRoute } from './routes/chat-proxy';
import { handleAnalyzeRoute } from './routes/analyze';
import { handleRoadmapActionsRoute } from './routes/roadmap-actions';
import { handleDispatchActionsRoute } from './routes/dispatch-actions';
import type { DispatchAdHocFn } from './routes/dispatch-actions';
import { handleAnalysesRoute } from './routes/analyses';
import { handleMaintenanceRoute } from './routes/maintenance';
import type { MaintenanceRouteDeps } from './routes/maintenance';
import { handleV1JobsMaintenanceRoute } from './routes/v1/jobs-maintenance';
import { handleV1EventsSseRoute } from './routes/v1/events-sse';
import { handleV1WebhooksRoute } from './routes/v1/webhooks';
import { handleV1TelemetryRoute } from './routes/v1/telemetry';
import { handleV1ProposalsRoute } from './routes/v1/proposals';
import { handleV1LocalModelsRoute } from './routes/v1/local-models';
import { handleV1LocalModelsMutationRoute } from './routes/v1/local-models-pool-mutation';
import type { RefreshSchedulerOps } from './routes/v1/local-models';
import type { ModelPoolOps } from '../proposals/model-handlers';
import {
  MODEL_PROPOSAL_TOPIC,
  MODEL_POOL_TOPIC,
  MODEL_INSTALL_TOPIC,
} from '../proposals/model-handlers';
import type { HardwareProfile, RankedModel } from '@harness-engineering/local-models';
import { handleV1RoutingRoute } from './routes/v1/routing';
import type { BackendRouter } from '../agent/backend-router';
import type { RoutingDecisionBus } from '../routing/decision-bus';
import type {
  BackendDef,
  Proposal,
  RoutingConfig,
  RoutingDecision,
  RoutingPolicy,
  RoutingTelemetry,
  RoutingStatus,
} from '@harness-engineering/types';
import type { WebhookStore } from '../gateway/webhooks/store';
import type { WebhookDelivery } from '../gateway/webhooks/delivery';
import type { WebhookQueue } from '../gateway/webhooks/queue';
import type { CacheMetricsRecorder } from '@harness-engineering/core';
import { handleSessionsRoute } from './routes/sessions';
import { handleStreamsRoute } from './routes/streams';
import { handleAuthRoute } from './routes/auth';
import { handleLocalModelRoute, handleLocalModelsRoute } from './routes/local-model';
import type { GetLocalModelStatusFn, GetLocalModelStatusesFn } from './routes/local-model';
import { handleStaticFile } from './static';
import { PlanWatcher, type PlanWatcherLogger } from './plan-watcher';
import type { InteractionQueue, PendingInteraction } from '../core/interaction-queue';
import type { AnalysisArchive } from '../core/analysis-archive';
import type { StreamRecorder } from '../core/stream-recorder';
import type { IntelligencePipeline } from '@harness-engineering/intelligence';
import { TokenStore } from '../auth/tokens';
import { AuditLogger } from '../auth/audit';
import { hasScope, requiredScopeForRoute } from '../auth/scopes';
import { isV1Bridge } from './v1-bridge-routes';
import type { AuthToken, TokenScope } from '@harness-engineering/types';

/* ── In-memory per-IP rate limiter (no external deps) ── */
const RATE_LIMIT = Number(process.env['HARNESS_RATE_LIMIT']) || 100; // requests per window
const WINDOW_MS = 60_000; // 1-minute sliding window
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Legacy /api/* alias deprecation horizon. Spec D7 cross-cutting decision:
 * "removal scheduled for /api/v2 or 12 months post-Phase-0-GA, whichever
 * comes first." Plan-date 2026-05-14 -> +12mo = 2027-05-14.
 *
 * Set via env var HARNESS_DEPRECATION_DATE for ops who need to extend the
 * horizon; default is the spec-mandated value.
 */
export const DEPRECATION_DATE = process.env['HARNESS_DEPRECATION_DATE'] ?? '2027-05-14';

// Prune expired entries every 60 s to prevent unbounded growth
const ratePruneTimer = setInterval(() => {
  const now = Date.now();
  for (const [ip, bucket] of rateBuckets) {
    if (bucket.resetAt <= now) rateBuckets.delete(ip);
  }
}, 60_000);
ratePruneTimer.unref(); // don't keep process alive

function isLocalhost(ip: string): boolean {
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function checkRateLimit(req: http.IncomingMessage, res: http.ServerResponse): boolean {
  const ip = (req.socket as net.Socket).remoteAddress ?? 'unknown';
  if (!process.env['HARNESS_RATE_LIMIT_LOCALHOST'] && isLocalhost(ip)) return true;

  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + WINDOW_MS };
    rateBuckets.set(ip, bucket);
  }
  bucket.count++;
  if (bucket.count > RATE_LIMIT) {
    const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
    res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(retryAfter) });
    res.end(
      JSON.stringify({
        error: {
          code: 'rate_limited',
          message: 'Rate limit exceeded',
          retryAfterSeconds: retryAfter,
        },
      })
    );
    return false;
  }
  return true;
}

/**
 * Returns the host address the server should bind to.
 * Defaults to 127.0.0.1 (loopback) unless the HOST env var is set (e.g. 0.0.0.0 for containers).
 *
 * NOTE: Duplicated in packages/dashboard/src/server/serve.ts
 */
export function getBindHost(): string {
  return process.env['HOST'] ?? '127.0.0.1';
}

export interface Snapshotable {
  getSnapshot(): Record<string, unknown>;
  on(event: string, listener: (...args: unknown[]) => void): void;
  removeListener(event: string, listener: (...args: unknown[]) => void): void;
}

export interface ServerDependencies {
  interactionQueue?: InteractionQueue;
  /** Structured logger for server-owned components (the plan watcher). */
  logger?: PlanWatcherLogger;
  plansDir?: string;
  dashboardDir?: string;
  /** Claude CLI command name (default: 'claude') */
  claudeCommand?: string;
  /** Intelligence pipeline instance (null if disabled) */
  pipeline?: IntelligencePipeline | null;
  /** Analysis archive for persisted intelligence results */
  analysisArchive?: AnalysisArchive;
  /** Path to the roadmap markdown file (for append action) */
  roadmapPath?: string | null;
  /** Callback to dispatch a work item immediately, bypassing the tick loop */
  dispatchAdHoc?: DispatchAdHocFn | null;
  /** Directory for chat session metadata (default: <cwd>/.harness/sessions) */
  sessionsDir?: string;
  /** Maintenance scheduler + reporter deps for dashboard routes */
  maintenanceDeps?: MaintenanceRouteDeps | null;
  /** Callback returning the current LocalModelStatus, or null when no local backend is configured. */
  getLocalModelStatus?: GetLocalModelStatusFn;
  /** Callback returning all local backends' statuses, one entry per resolver. Spec 2 SC38. */
  getLocalModelStatuses?: GetLocalModelStatusesFn;
  /**
   * Phase 3: webhook subscription store + delivery worker. Wired into the
   * `/api/v1/webhooks` routes and the event-bus fan-out. Optional so legacy
   * FakeOrchestrator-based tests can omit it; the route handler short-circuits
   * to `false` when `webhooks` is undefined.
   */
  webhooks?: { store: WebhookStore; delivery: WebhookDelivery; queue?: WebhookQueue };
  /**
   * Phase 5: in-memory prompt-cache metrics recorder. Wired into the
   * `/api/v1/telemetry/cache/stats` endpoint. Optional so legacy tests can
   * omit it; the route handler returns 503 when undefined.
   */
  cacheMetrics?: CacheMetricsRecorder;
  /**
   * Spec B Phase 5 — routing observability routes (`/api/v1/routing/*`).
   * Each accessor is a closure called on every request so the route
   * handler always sees the current orchestrator state. Returns null
   * when the legacy single-backend config bypassed agent.backends
   * synthesis; the handler renders 503 in that case.
   */
  getBackendRouter?: () => BackendRouter | null;
  getRoutingDecisionBus?: () => RoutingDecisionBus | null;
  getRoutingConfig?: () => RoutingConfig | null;
  getBackends?: () => Record<string, BackendDef> | null;
  /**
   * AMR Phase 5 (D1/D2): runtime routing-policy ingestion + telemetry
   * projection. `ingestRoutingPolicy` hot-swaps the live AdaptiveRouter for a
   * pushed policy (`PUT /routing/policy`); `getRoutingTelemetry` projects the
   * enriched decision ring into the Shuttle wire shape (`GET /routing/telemetry`).
   */
  ingestRoutingPolicy?: (policy: RoutingPolicy) => void;
  getRoutingTelemetry?: () => RoutingTelemetry;
  /** AMR observability: live operator status (`GET /routing/status`). */
  getRoutingStatus?: () => RoutingStatus;
  /**
   * Hermes Phase 4: project root used as the base path for
   * `.harness/proposals/` reads/writes and `agents/skills/` promotion.
   * Defaults to `process.cwd()`.
   */
  projectPath?: string;
  /**
   * LMLM Phase 6: accessor for the live model pool. When it returns a pool,
   * `kind: 'model'` proposal approve/reject reaches the real `PoolManager`
   * instead of returning `501` (retiring the Phase 5b stub). Null/absent keeps
   * the 501 (LMLM disabled). A closure so the route always sees current state.
   */
  getModelPool?: () => ModelPoolOps | null;
  /**
   * LMLM Phase 7 / S1 (ADR 0060): reports whether a model might be serving an
   * inference request right now. Threaded into the `kind: 'model'` approve path
   * so an approved swap/evict of an in-use model is DEFERRED (marked
   * `pendingEviction`) rather than applied mid-request. Absent → never defers.
   */
  isModelInUse?: (ollamaName: string) => boolean;
  /**
   * LMLM Phase 6: accessor for the background refresh scheduler. Drives
   * `POST /api/v1/local-models/refresh`. Null/absent → the route returns `503`
   * (LMLM disabled). A closure so the route always sees current lifecycle state.
   */
  getRefreshScheduler?: () => RefreshSchedulerOps | null;
  /** Live HF candidate refresh (re-discover + re-seed + re-rank); null when LMLM disabled. */
  getRefreshCandidates?: () => (() => Promise<{ source: 'frozen' | 'live'; count: number }>) | null;
  /**
   * LMLM Phase 7: resolves the current hardware profile for
   * `GET /api/v1/local-models/hardware`. Null/absent → the route returns `503`
   * (LMLM disabled). Promise-returning so detection can be async.
   */
  getHardwareProfile?: () => Promise<HardwareProfile> | null;
  /**
   * LMLM Phase 7: hardware-ranked recommendations for
   * `GET /api/v1/local-models/recommendations`. Absent → the route returns `503`.
   * Returns `[]` until the Phase 2 candidate parser lands.
   */
  getRecommendations?: (opts: {
    top: number;
    profile: 'general' | 'coding' | 'reasoning';
  }) => Promise<RankedModel[]>;
  /**
   * LMLM Phase 7: reads the open, model-kind proposal queue for
   * `GET /api/v1/local-models/proposals`. Absent → the route returns `503`.
   */
  listModelProposals?: () => Promise<Proposal[]>;
}

export class OrchestratorServer {
  private httpServer: http.Server;
  private broadcaster: WebSocketBroadcaster;
  private orchestrator: Snapshotable;
  private interactionQueue: InteractionQueue | undefined;
  /** Number of close() calls made by stop(), so start() can tell a stale
   *  'close' event (from an earlier stop) from one that cancels its own bind. */
  private closeCount = 0;
  private logger: PlanWatcherLogger | undefined;
  private plansDir!: string;
  private dashboardDir!: string;
  private port: number;
  private claudeCommand!: string;
  private pipeline!: IntelligencePipeline | null;
  private analysisArchive: AnalysisArchive | undefined;
  private roadmapPath!: string | null;
  private dispatchAdHoc!: DispatchAdHocFn | null;
  private sessionsDir!: string;
  /**
   * Project root used by file-backed routes (Phase 4 proposals at
   * `.harness/proposals/`). Defaults to process.cwd().
   */
  private projectPath!: string;
  private maintenanceDeps: MaintenanceRouteDeps | null = null;
  private getLocalModelStatus: GetLocalModelStatusFn | null = null;
  private getLocalModelStatuses: GetLocalModelStatusesFn | null = null;
  private webhooks:
    | { store: WebhookStore; delivery: WebhookDelivery; queue?: WebhookQueue }
    | undefined;
  private cacheMetrics: CacheMetricsRecorder | undefined;
  // Spec B Phase 5 — routing observability accessor closures + the WS
  // broadcaster unsubscribe handle (D-OP-4 dual safety net: server.stop()
  // calls it explicitly; clearListeners in Orchestrator.stop() is the
  // belt-and-suspenders second line).
  private getBackendRouterFn: (() => BackendRouter | null) | null = null;
  private getRoutingDecisionBusFn: (() => RoutingDecisionBus | null) | null = null;
  private getRoutingConfigFn: (() => RoutingConfig | null) | null = null;
  private getBackendsFn: (() => Record<string, BackendDef> | null) | null = null;
  // AMR Phase 5 — runtime routing-policy ingestion + telemetry projection.
  private ingestRoutingPolicyFn: ((policy: RoutingPolicy) => void) | null = null;
  private getRoutingTelemetryFn: (() => RoutingTelemetry) | null = null;
  private getRoutingStatusFn: (() => RoutingStatus) | null = null;
  // LMLM Phase 6 — live model pool + refresh scheduler accessors.
  private getModelPoolFn: (() => ModelPoolOps | null) | null = null;
  private getRefreshSchedulerFn: (() => RefreshSchedulerOps | null) | null = null;
  private getRefreshCandidatesFn:
    | (() => (() => Promise<{ source: 'frozen' | 'live'; count: number }>) | null)
    | null = null;
  // LMLM Phase 7 — hardware / recommendations / model-proposal read accessors.
  private getHardwareProfileFn: (() => Promise<HardwareProfile> | null) | null = null;
  private getRecommendationsFn:
    | ((opts: {
        top: number;
        profile: 'general' | 'coding' | 'reasoning';
      }) => Promise<RankedModel[]>)
    | null = null;
  private listModelProposalsFn: (() => Promise<Proposal[]>) | null = null;
  // LMLM Phase 7 / S1 — in-use probe threaded into kind:'model' approve.
  private isModelInUseFn: ((ollamaName: string) => boolean) | null = null;
  private routingDecisionUnsubscribe: (() => void) | null = null;
  // LMLM Phase 7 — bus→WS fan-out listeners for the model proposal/pool topics.
  private modelProposalListener: ((data: unknown) => void) | null = null;
  private modelPoolListener: ((data: unknown) => void) | null = null;
  // LMLM Phase 10 — bus→WS fan-out for byte-level install progress (D3 async install).
  private modelInstallListener: ((data: unknown) => void) | null = null;
  private recorder: StreamRecorder | null = null;
  private planWatcher: PlanWatcher | null = null;
  private tokenStore!: TokenStore;
  private auditLogger!: AuditLogger;
  private warnedUnauthDev = false;
  private stateChangeListener!: (snapshot: unknown) => void;
  private agentEventListener!: (event: unknown) => void;
  private readonly apiRoutes: Array<
    (req: http.IncomingMessage, res: http.ServerResponse) => boolean
  >;

  constructor(orchestrator: Snapshotable, port: number, deps?: ServerDependencies) {
    this.orchestrator = orchestrator;
    this.port = port;
    this.initDependencies(deps);
    const tokensPath =
      process.env['HARNESS_TOKENS_PATH'] ?? path.resolve('.harness', 'tokens.json');
    const auditPath = process.env['HARNESS_AUDIT_PATH'] ?? path.resolve('.harness', 'audit.log');
    this.tokenStore = new TokenStore(tokensPath);
    this.auditLogger = new AuditLogger(auditPath);
    this.httpServer = http.createServer(this.handleRequest.bind(this));
    this.broadcaster = new WebSocketBroadcaster(this.httpServer, () =>
      this.orchestrator.getSnapshot()
    );
    this.apiRoutes = this.buildApiRoutes();
    this.wireEvents();
  }

  private initDependencies(deps?: ServerDependencies): void {
    this.interactionQueue = deps?.interactionQueue;
    this.logger = deps?.logger;
    this.plansDir = deps?.plansDir ?? path.resolve('docs', 'plans');
    this.dashboardDir =
      deps?.dashboardDir ?? path.resolve('packages', 'dashboard', 'dist', 'client');
    this.claudeCommand = deps?.claudeCommand ?? 'claude';
    this.pipeline = deps?.pipeline ?? null;
    this.analysisArchive = deps?.analysisArchive;
    this.roadmapPath = deps?.roadmapPath ?? null;
    this.dispatchAdHoc = deps?.dispatchAdHoc ?? null;
    this.sessionsDir = deps?.sessionsDir ?? path.resolve('.harness', 'sessions');
    // Phase 4 proposals route reads `.harness/proposals/` relative to this root.
    this.projectPath = deps?.projectPath ?? process.cwd();
    this.maintenanceDeps = deps?.maintenanceDeps ?? null;
    this.getLocalModelStatus = deps?.getLocalModelStatus ?? null;
    this.getLocalModelStatuses = deps?.getLocalModelStatuses ?? null;
    this.webhooks = deps?.webhooks;
    this.cacheMetrics = deps?.cacheMetrics;
    // Spec B Phase 5 — routing observability accessors. Null-coalesced
    // to null so the route handler short-circuits to 503 when
    // unconfigured (e.g. FakeOrchestrator tests).
    this.getBackendRouterFn = deps?.getBackendRouter ?? null;
    this.getRoutingDecisionBusFn = deps?.getRoutingDecisionBus ?? null;
    this.getRoutingConfigFn = deps?.getRoutingConfig ?? null;
    this.getBackendsFn = deps?.getBackends ?? null;
    this.ingestRoutingPolicyFn = deps?.ingestRoutingPolicy ?? null;
    this.getRoutingTelemetryFn = deps?.getRoutingTelemetry ?? null;
    this.getRoutingStatusFn = deps?.getRoutingStatus ?? null;
    // LMLM Phase 6 — model pool + refresh scheduler accessors (null when disabled).
    this.getModelPoolFn = deps?.getModelPool ?? null;
    this.getRefreshSchedulerFn = deps?.getRefreshScheduler ?? null;
    this.getRefreshCandidatesFn = deps?.getRefreshCandidates ?? null;
    // LMLM Phase 7 — hardware / recommendations / model-proposal read accessors.
    this.getHardwareProfileFn = deps?.getHardwareProfile ?? null;
    this.getRecommendationsFn = deps?.getRecommendations ?? null;
    this.listModelProposalsFn = deps?.listModelProposals ?? null;
    // LMLM Phase 7 / S1 — in-use probe (null when LMLM disabled → never defers).
    this.isModelInUseFn = deps?.isModelInUse ?? null;
  }

  private wireEvents(): void {
    this.stateChangeListener = (snapshot: unknown) => {
      this.broadcaster.broadcast('state_change', snapshot);
    };
    this.agentEventListener = (event: unknown) => {
      this.broadcaster.broadcast('agent_event', event);
    };
    this.orchestrator.on('state_change', this.stateChangeListener);
    this.orchestrator.on('agent_event', this.agentEventListener);
    // Spec B Phase 5 (F10): bridge RoutingDecisionBus → WS broadcaster on
    // topic 'routing:decision'. Eager subscribe at server construction
    // (D-OP-7) matches the agent_event listener pattern; bus.emit reaches
    // a broadcaster with zero clients without error (broadcast() iterates
    // an empty client set). S6 isolation in the bus catches any
    // subscriber throw so a slow client cannot block dispatch.
    // Unsubscribe runs in stop() before broadcaster.close().
    const bus = this.getRoutingDecisionBusFn?.() ?? null;
    if (bus) {
      this.routingDecisionUnsubscribe = bus.subscribe((decision: RoutingDecision) => {
        this.broadcaster.broadcast('routing:decision', decision);
      });
    }
    // LMLM Phase 7: fan out the model-handler bus topics to every /ws client.
    // The approve/reject handlers (proposals/model-handlers.ts) and the
    // scheduler emit `local-models:{proposal,pool}` on `this.orchestrator`
    // (the shared EventEmitter), so subscribe there and re-broadcast under
    // the same topic name. Listeners are torn down in stop() before
    // broadcaster.close(), matching the routingDecisionUnsubscribe discipline.
    this.modelProposalListener = (data: unknown) =>
      this.broadcaster.broadcast(MODEL_PROPOSAL_TOPIC, data);
    this.modelPoolListener = (data: unknown) => this.broadcaster.broadcast(MODEL_POOL_TOPIC, data);
    // Phase 10: byte-level install progress rides its own topic so per-frame
    // broadcasts do not trigger the pool refetch the `local-models:pool` topic drives.
    this.modelInstallListener = (data: unknown) =>
      this.broadcaster.broadcast(MODEL_INSTALL_TOPIC, data);
    this.orchestrator.on(MODEL_PROPOSAL_TOPIC, this.modelProposalListener);
    this.orchestrator.on(MODEL_POOL_TOPIC, this.modelPoolListener);
    this.orchestrator.on(MODEL_INSTALL_TOPIC, this.modelInstallListener);
  }

  /**
   * Broadcast a new interaction to all WebSocket clients.
   * Called by the orchestrator when a new interaction is pushed.
   */
  public broadcastInteraction(interaction: PendingInteraction): void {
    this.broadcaster.broadcast('interaction_new', interaction);
  }

  /**
   * Broadcast a maintenance event to all WebSocket clients.
   * @param type - One of 'maintenance:started', 'maintenance:completed', 'maintenance:error', 'maintenance:baseref_fallback'
   * @param data - Event payload (task info, run result, error details, or baseref-fallback diagnostic)
   */
  public broadcastMaintenance(type: string, data: unknown): void {
    this.broadcaster.broadcast(type, data);
  }

  /**
   * Broadcast a local-model status change to dashboard clients.
   *
   * Phase 3 routes status events through the existing WebSocket broadcaster
   * on topic `local-model:status` so test fixtures and dashboard consumers
   * observe payloads immediately. The project broadcasts via WebSocket; the
   * spec's "SSE topic" wording is approximate. Phase 5 widens the payload
   * to `NamedLocalModelStatus` (with `backendName` + `endpoint`); the channel
   * and bind-before-probe ordering are unchanged.
   */
  public broadcastLocalModelStatus(
    status: import('@harness-engineering/types').NamedLocalModelStatus
  ): void {
    this.broadcaster.broadcast('local-model:status', status);
  }

  /**
   * Update the intelligence pipeline reference after construction.
   *
   * The orchestrator constructs the pipeline lazily inside `start()` (the
   * resolver must observe the server before pipeline construction). The
   * server is built in the orchestrator constructor with `pipeline: null`,
   * so it must be told the real pipeline once it's been created — otherwise
   * `/api/analyze` would always see a null pipeline and return 503.
   */
  public setPipeline(pipeline: IntelligencePipeline | null): void {
    this.pipeline = pipeline;
  }

  /**
   * Set (or update) the maintenance route dependencies after construction.
   * Called by the Orchestrator once the scheduler and reporter are ready.
   */
  public setMaintenanceDeps(deps: MaintenanceRouteDeps): void {
    this.maintenanceDeps = deps;
  }

  /**
   * Set the stream recorder for serving recorded session streams.
   */
  public setRecorder(recorder: StreamRecorder): void {
    this.recorder = recorder;
  }

  private handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
    const isState =
      req.method === 'GET' && (req.url === '/api/state' || req.url === '/api/v1/state');
    // Per-IP rate limiting (state endpoint exempt — still requires auth below)
    if (!isState && !checkRateLimit(req, res)) {
      return;
    }

    if (this.handleApiRoutes(req, res)) {
      return;
    }

    // Static file serving (must be last -- SPA fallback)
    if (handleStaticFile(req, res, this.dashboardDir)) {
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  }

  /**
   * Phase 1 auth: bearer token lookup against TokenStore + scope check.
   * Legacy HARNESS_API_TOKEN env var still authenticates as a synthetic
   * admin record (see TokenStore.legacyEnvToken).
   *
   * Returns the resolved AuthToken on success; sends 401/403 + returns null on failure.
   */
  private async resolveAuth(
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<AuthToken | null> {
    const authHeader = req.headers['authorization'];
    const legacyEnv = process.env['HARNESS_API_TOKEN'];

    // Tokens file empty AND no env var → unauthenticated mode (localhost dev).
    const listed = await this.tokenStore.list().catch(() => []);
    if (listed.length === 0 && !legacyEnv) {
      // Surface the fallback so operators don't deploy un-authed by accident.
      // Header on every response; one-time warn on first hit per process.
      res.setHeader('X-Harness-Auth-Mode', 'unauth-dev');
      if (!this.warnedUnauthDev) {
        this.warnedUnauthDev = true;
        console.warn(
          'harness orchestrator: running in UNAUTHENTICATED dev mode ' +
            '(tokens.json empty and HARNESS_API_TOKEN not set). ' +
            'All requests resolve as admin. Configure tokens before exposing the API beyond localhost.'
        );
      }
      return {
        id: 'tok_unauth_dev',
        name: 'unauth-dev',
        scopes: ['admin'],
        hashedSecret: '<none>',
        createdAt: new Date(0).toISOString(),
      };
    }

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized — set Authorization: Bearer <token>' }));
      return null;
    }
    const raw = authHeader.slice('Bearer '.length).trim();

    const legacyMatch = this.tokenStore.legacyEnvToken(raw, legacyEnv);
    if (legacyMatch) return legacyMatch;

    const verified = await this.tokenStore.verify(raw);
    if (!verified) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized — invalid or expired token' }));
      return null;
    }
    return verified;
  }

  /**
   * Build the ordered API route table. Each entry is invoked in order and
   * returns true when it has handled the request. Closures capture `this`,
   * so handlers re-read mutable deps (pipeline, recorder, maintenanceDeps)
   * on every request — setters like setPipeline() take effect immediately.
   *
   * Adding a new route is a one-place change: append an entry here.
   */
  private buildApiRoutes(): Array<
    (req: http.IncomingMessage, res: http.ServerResponse) => boolean
  > {
    return [
      // Auth admin routes — scope-gated to `admin` by requiredScopeForRoute.
      // First in the table so the auth surface is unambiguously owned by the orchestrator.
      (req, res) => handleAuthRoute(req, res, this.tokenStore),
      (req, res) =>
        !!this.interactionQueue && handleInteractionsRoute(req, res, this.interactionQueue),
      (req, res) =>
        !!this.interactionQueue &&
        handleV1InteractionsResolveRoute(req, res, this.interactionQueue),
      (req, res) => handlePlansRoute(req, res, this.plansDir),
      (req, res) => handleAnalyzeRoute(req, res, this.pipeline),
      (req, res) => handleAnalysesRoute(req, res, this.analysisArchive),
      (req, res) => handleRoadmapActionsRoute(req, res, this.roadmapPath),
      (req, res) => handleDispatchActionsRoute(req, res, this.dispatchAdHoc),
      (req, res) => handleLocalModelRoute(req, res, this.getLocalModelStatus),
      // Local-models multi-status route (Spec 2 SC38)
      (req, res) => handleLocalModelsRoute(req, res, this.getLocalModelStatuses),
      (req, res) => handleMaintenanceRoute(req, res, this.maintenanceDeps),
      (req, res) => handleV1JobsMaintenanceRoute(req, res, this.maintenanceDeps),
      (req, res) => !!this.recorder && handleStreamsRoute(req, res, this.recorder),
      (req, res) => handleSessionsRoute(req, res, this.sessionsDir),
      // SSE event stream — long-lived; placed near end so cheaper routes
      // short-circuit first, but before the chat-proxy fallback.
      (req, res) => handleV1EventsSseRoute(req, res, this.orchestrator as unknown as EventEmitter),
      // Phase 3 webhooks — short-circuits to false when webhooks is undefined
      // (e.g. FakeOrchestrator-based tests pass no webhooks dep).
      // Phase 4: forward the optional queue handle so the stats endpoint can
      // serve depth/DLQ counts.
      (req, res) =>
        !!this.webhooks &&
        handleV1WebhooksRoute(req, res, {
          store: this.webhooks.store,
          bus: this.orchestrator as unknown as EventEmitter,
          ...(this.webhooks.queue ? { queue: this.webhooks.queue } : {}),
        }),
      // Phase 5 — telemetry/cache/stats. Returns 503 when cacheMetrics is unset
      // (FakeOrchestrator tests, exporter-disabled configs).
      (req, res) =>
        handleV1TelemetryRoute(req, res, {
          ...(this.cacheMetrics ? { cacheMetrics: this.cacheMetrics } : {}),
        }),
      // Spec B Phase 5 — routing observability. Returns 503 when the
      // backendFactory is null (legacy single-backend configs).
      (req, res) =>
        handleV1RoutingRoute(req, res, {
          router: this.getBackendRouterFn?.() ?? null,
          bus: this.getRoutingDecisionBusFn?.() ?? null,
          routing: this.getRoutingConfigFn?.() ?? null,
          backends: this.getBackendsFn?.() ?? null,
          ingestRoutingPolicy: this.ingestRoutingPolicyFn,
          getTelemetry: this.getRoutingTelemetryFn,
          getStatus: this.getRoutingStatusFn,
        }),
      // Hermes Phase 4 — skill proposal review queue. Read scopes
      // (`read-status`) and write scopes (`manage-proposals`) are enforced
      // upstream by V1_BRIDGE_ROUTES; this dispatcher only handles
      // business logic. `projectPath` defaults to process.cwd() — that is
      // where `.harness/proposals/` lives in every deployment we ship.
      (req, res) => {
        // LMLM Phase 6: thread the live pool so `kind: 'model'` approve/reject
        // reaches the real PoolManager (retires the 501 stub) when enabled.
        // Absent modelPool → the route keeps its 501 (LMLM disabled).
        const modelPool = this.getModelPoolFn?.() ?? null;
        return handleV1ProposalsRoute(req, res, {
          projectPath: this.projectPath,
          bus: this.orchestrator as unknown as EventEmitter,
          ...(modelPool ? { modelPool } : {}),
          // S1: thread the in-use probe so an approved swap/evict of a model an
          // agent could be using is deferred (marked pendingEviction) not applied.
          ...(this.isModelInUseFn ? { isModelInUse: this.isModelInUseFn } : {}),
        });
      },
      // LMLM dashboard pool mutation — POST /pool/install + /pool/remove.
      // Operator-initiated install/remove via auto-approved proposals; reuses
      // the same mutation pool + bus + in-use probe the proposals route uses.
      // Registered before the read surface so /pool/install|remove match first.
      (req, res) =>
        handleV1LocalModelsMutationRoute(req, res, {
          projectPath: this.projectPath,
          bus: this.orchestrator as unknown as EventEmitter,
          getModelPool: () => this.getModelPoolFn?.() ?? null,
          ...(this.getRecommendationsFn ? { getRecommendations: this.getRecommendationsFn } : {}),
          ...(this.isModelInUseFn ? { isModelInUse: this.isModelInUseFn } : {}),
        }),
      // LMLM Phase 6/7 — POST /refresh + the GET read surface
      // (hardware/pool/recommendations/proposals). Registered before the
      // chat-proxy fallback so it owns the path. Each accessor is spread in
      // only when configured so absent ones surface as 503 (LMLM disabled).
      (req, res) =>
        handleV1LocalModelsRoute(req, res, {
          getRefreshScheduler: this.getRefreshSchedulerFn ?? (() => null),
          ...(this.getRefreshCandidatesFn
            ? { getRefreshCandidates: this.getRefreshCandidatesFn }
            : {}),
          getModelPool: () => this.getModelPoolFn?.() ?? null,
          ...(this.getHardwareProfileFn ? { getHardwareProfile: this.getHardwareProfileFn } : {}),
          ...(this.getRecommendationsFn ? { getRecommendations: this.getRecommendationsFn } : {}),
          ...(this.listModelProposalsFn ? { listModelProposals: this.listModelProposalsFn } : {}),
        }),
      // Chat proxy route (spawns Claude Code CLI — no API key required)
      (req, res) => handleChatProxyRoute(req, res, this.claudeCommand),
    ];
  }

  /**
   * Dispatch to API route handlers. Returns true immediately and resolves the
   * request asynchronously (auth + scope check + dispatch + audit log).
   *
   * Static-file fallback for non-/api/* requests requires returning false so
   * `handleRequest` can hand the request off to the static handler.
   */
  private handleApiRoutes(req: http.IncomingMessage, res: http.ServerResponse): boolean {
    const url = req.url ?? '';
    // eslint-disable-next-line @harness-engineering/no-hardcoded-path-separator -- URL path, not filesystem path
    if (!url.startsWith('/api/')) return false;
    void this.dispatchAuthedRequest(req, res);
    return true;
  }

  private async dispatchAuthedRequest(
    req: http.IncomingMessage,
    res: http.ServerResponse
  ): Promise<void> {
    // Resolve auth first (may write 401 + return null).
    const token = await this.resolveAuth(req, res);
    // Register audit on wire-final status — fires once, regardless of which
    // path below resolves the response. Captures the real status the client
    // sees, not whatever was set before an async handler resolved. Phase 2
    // carry-forward fix: prior inline audit() calls sampled res.statusCode
    // synchronously, which for `void handleX(...); return true;` patterns
    // recorded the default 200 instead of the wire-final code.
    res.on('finish', () => this.audit(req, res, token));
    if (!token) return;

    // Phase 0 FINAL_REVIEW #4/#5: attach the resolved token to the request
    // so downstream handlers can enforce per-token ownership (e.g. webhooks
    // GET filtering, DELETE ownership check). Tests previously stubbed this
    // by manually setting `_authToken` on the IncomingMessage; production
    // code now wires it from the auth-resolved token. The shape exposes
    // `id` + `scopes` because that's what the spec D2 per-bridge audit and
    // per-bridge revocation paths require.
    (req as unknown as { _authToken: { id: string; scopes: TokenScope[] } })._authToken = {
      id: token.id,
      scopes: token.scopes,
    };

    // /api/v1/<name>(/...) aliases for legacy routes.
    // Phase 2 ships the alias by URL rewrite so the 12 legacy handlers stay
    // untouched. Per-handler v1-prefix awareness was rejected (12 file edits +
    // 12× test churn). See spec D7 cross-cutting decision.
    //
    // /api/v1/state is intentionally NOT in the wrappable set; the state
    // endpoint is handled by an inlined shortcut below that already accepts
    // both /api/state and /api/v1/state. The Deprecation header is still
    // stamped on /api/state via the isLegacyPrefix branch.
    const V1_WRAPPABLE = new Set([
      'interactions',
      'plans',
      'analyze',
      'analyses',
      'roadmap-actions',
      'dispatch-actions',
      'local-model',
      'local-models',
      'maintenance',
      'streams',
      'sessions',
      'chat-proxy',
    ]);
    const v1Match = /^\/api\/v1\/([^/?]+)(.*)$/.exec(req.url ?? '');
    const rewrittenSlug = v1Match?.[1];
    // Phase 2 review-fix cycle 1 (CRIT-1): some /api/v1/* paths are
    // v1-ONLY bridge primitives — their dedicated handlers expect the
    // un-rewritten /api/v1/... URL. Skip the rewrite when the path matches
    // a dedicated v1 handler, otherwise the rewrite shim mutates the URL
    // out from under the handler's regex (e.g. /api/v1/interactions/{id}/resolve
    // → /api/interactions/{id}/resolve, which the v1 handler regex won't
    // match → falls through to legacy handler → 404).
    //
    // Phase 3 Task 2: route knowledge moved to v1-bridge-routes.ts (shared
    // with scopes.ts). Adding a bridge route is a one-line append in that file.
    const v1BridgeMatch = isV1Bridge(req.method ?? 'GET', req.url ?? '');
    if (!v1BridgeMatch && rewrittenSlug && V1_WRAPPABLE.has(rewrittenSlug)) {
      // Mutate req.url for the route-table loop. Existing handlers match on
      // hardcoded /api/<name> prefixes; rewriting once is cheaper than fanning
      // out 12 wrapper files. /api/v1/state is handled by the shortcut below,
      // not via rewrite.
      req.url = `/api/${rewrittenSlug}${v1Match?.[2] ?? ''}`;
    }
    // Original (pre-rewrite) URL drives the Deprecation header: if the caller
    // hit /api/v1/<wrappable> the v1Match captured it and we MUST NOT stamp
    // Deprecation. If the caller hit /api/<name> directly, v1Match is null and
    // the header lands.
    const isLegacyPrefix =
      !!req.url &&
      // eslint-disable-next-line @harness-engineering/no-hardcoded-path-separator -- URL path, not filesystem
      req.url.startsWith('/api/') &&
      // eslint-disable-next-line @harness-engineering/no-hardcoded-path-separator -- URL path, not filesystem
      !req.url.startsWith('/api/v1/') &&
      !v1Match;
    if (isLegacyPrefix) {
      res.setHeader('Deprecation', DEPRECATION_DATE);
    }

    // Strip query string before scope lookup. scopes.ts uses exact path equality
    // (e.g. `path === '/api/v1/auth/token'`), so passing the raw req.url would
    // cause `/api/v1/auth/token?x=1` to miss every map and return null. Matches
    // the URL normalization already used by audit() (line 411) and handleAuthRoute.
    const pathname = (req.url ?? '').split('?')[0] ?? '';
    const required = requiredScopeForRoute(req.method ?? 'GET', pathname);
    // Default-deny: null required means the route has no scope mapping yet, which
    // ADR 0011 line 30 and scopes.ts:26 both pin as 403, not allow. Phase 1
    // review-cycle 2 caught the prior `if (required && ...)` form was default-permit,
    // which let a read-status bearer mint admin tokens by appending any query string.
    if (!required || !hasScope(token.scopes, required)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Insufficient scope', required: required ?? 'unknown' }));
      return;
    }
    // Inlined state endpoint (previously handled before auth in handleRequest).
    if (req.method === 'GET' && (req.url === '/api/state' || req.url === '/api/v1/state')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(this.orchestrator.getSnapshot()));
      return;
    }
    for (const route of this.apiRoutes) {
      if (route(req, res)) return;
    }
    // No route matched — emit 404 here so the audit log captures the result.
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  }

  private audit(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    token: AuthToken | null
  ): void {
    void this.auditLogger.append({
      tokenId: token?.id ?? 'anonymous',
      ...(token?.tenantId ? { tenantId: token.tenantId } : {}),
      route: (req.url ?? '').split('?')[0] ?? '',
      method: req.method ?? 'GET',
      status: res.statusCode || 0,
    });
  }

  public get wsClientCount(): number {
    return this.broadcaster.clientCount;
  }

  public async start(): Promise<void> {
    // Refuse to bind to a WHATWG bad port — browsers and Node's fetch() will
    // reject every connection with "bad port", producing silent 502s in the
    // dashboard proxy (issue #287). Better to fail loudly at startup.
    assertPortUsable(this.port, 'orchestrator');

    // Start plan watcher if interaction queue is available
    if (this.interactionQueue) {
      // A start() without a stop() in between must not leak the previous watcher.
      this.planWatcher?.stop();
      this.planWatcher = new PlanWatcher(
        this.plansDir,
        this.interactionQueue,
        this.logger ? { logger: this.logger } : {}
      );
      this.planWatcher.start();
    }

    return new Promise((resolve, reject) => {
      const host = getBindHost();

      // A bind failure MUST reject. Without an 'error' listener, `listen()`
      // emits an unhandled 'error' (crashing the process or, under a test
      // runner, surfacing as an unrelated "Uncaught Exception") AND this
      // promise never settles — so an EADDRINUSE collision presented as a
      // hang until the caller's timeout rather than as a bind failure. Rejecting
      // turns a multi-minute stall into an immediate, attributable error.
      const onError = (err: Error): void => {
        this.httpServer.removeListener('listening', onListening);
        this.httpServer.removeListener('close', onClose);
        reject(
          new Error(`Orchestrator API failed to bind ${host}:${this.port}: ${err.message}`, {
            cause: err,
          })
        );
      };

      // A stop() that closes the server after listen() but before 'listening'
      // cancels the bind: Node emits 'close' and never 'listening' or 'error',
      // so without this the promise (and Orchestrator.start()) never settled.
      // Node emits 'close' only once every connection has ended, so the event
      // for an EARLIER stop() can arrive after this listen(); that one is stale
      // and must not reject this bind (restart after stop()).
      const closesBefore = this.closeCount;
      const onClose = (): void => {
        if (this.closeCount === closesBefore) return; // stale: an earlier stop()'s close
        this.httpServer.removeListener('close', onClose);
        this.httpServer.removeListener('listening', onListening);
        this.httpServer.removeListener('error', onError);
        reject(
          new Error(`Orchestrator API server was closed before it bound ${host}:${this.port}`)
        );
      };

      const onListening = (): void => {
        this.httpServer.removeListener('error', onError);
        this.httpServer.removeListener('close', onClose);
        // When port 0 was requested the OS assigns an ephemeral port; adopt it
        // so callers reading `this.port` (and the log line below) report where
        // the server is actually listening rather than the sentinel 0.
        const address = this.httpServer.address();
        if (typeof address === 'object' && address !== null) {
          this.port = address.port;
        }
        console.log(`Orchestrator API listening on ${host}:${this.port}`);
        resolve();
      };

      this.httpServer.once('error', onError);
      this.httpServer.once('listening', onListening);
      this.httpServer.on('close', onClose);
      this.httpServer.listen(this.port, host);
    });
  }

  /**
   * The port this server is listening on. Equals the constructor argument
   * except when 0 was passed, in which case it is the OS-assigned ephemeral
   * port and is only meaningful after `start()` resolves. Tests should bind 0
   * and read this instead of guessing a random port, which collides.
   */
  public get boundPort(): number {
    return this.port;
  }

  /**
   * Drain in-flight audit-log writes. Audit appends are fire-and-forget on the
   * request path (best-effort, never awaited by the handler); call this after
   * the HTTP server has closed and before removing the audit log's directory,
   * so a late write cannot outlive it (#2265). Never rejects.
   */
  public flushAudit(): Promise<void> {
    return this.auditLogger.flush();
  }

  public stop(): void {
    this.orchestrator.removeListener('state_change', this.stateChangeListener);
    this.orchestrator.removeListener('agent_event', this.agentEventListener);
    // Spec B Phase 5 (D-OP-4): unsubscribe the WS broadcaster from the
    // RoutingDecisionBus BEFORE broadcaster.close() so any in-flight
    // emission cannot try to write to a closed client set. Runs earlier
    // in shutdown than Orchestrator.stop()'s clearListeners() — the two
    // are complementary halves of the dual safety net.
    if (this.routingDecisionUnsubscribe) {
      this.routingDecisionUnsubscribe();
      this.routingDecisionUnsubscribe = null;
    }
    // LMLM Phase 7: detach the bus→WS model listeners before broadcaster.close()
    // so an in-flight bus emit cannot broadcast to a closed client set.
    if (this.modelProposalListener) {
      this.orchestrator.removeListener(MODEL_PROPOSAL_TOPIC, this.modelProposalListener);
      this.modelProposalListener = null;
    }
    if (this.modelPoolListener) {
      this.orchestrator.removeListener(MODEL_POOL_TOPIC, this.modelPoolListener);
      this.modelPoolListener = null;
    }
    if (this.modelInstallListener) {
      this.orchestrator.removeListener(MODEL_INSTALL_TOPIC, this.modelInstallListener);
      this.modelInstallListener = null;
    }
    if (this.planWatcher) {
      this.planWatcher.stop();
      this.planWatcher = null;
    }
    this.broadcaster.close();
    this.closeCount++;
    this.httpServer.close();
  }
}
