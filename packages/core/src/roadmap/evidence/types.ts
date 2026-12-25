/**
 * Roadmap evidence: the reporter seam's types and the `ivwork` sink's public
 * wire contract (docs/changes/roadmap-evidence-reporter/proposal.md).
 *
 * The wire shapes below MIRROR the IV Work evidence API (v1) as published in its
 * public API documentation and in the proposal's "The `ivwork` sink: public
 * contract (v1)" section. harness does not depend on any IV Work package: these
 * are copies, kept to the published contract. The contract is additive-only, so
 * a field added upstream is simply ignored here until harness needs it.
 */
import type { FeatureStatus } from '@harness-engineering/types';

// ---- Rows and refs (mirrors the public contract) ----

/** harness's roadmap statuses, the only values a report may carry. */
export const EVIDENCE_ROW_STATUSES: readonly FeatureStatus[] = Object.freeze([
  'backlog',
  'planned',
  'in-progress',
  'blocked',
  'needs-human',
  'done',
]);

/** A feature's frozen ref: `F-` and 1–7 digits, no leading zero. */
export const IVWORK_FEATURE_REF_RE = /^F-[1-9][0-9]{0,6}$/;
/** A ref the link check accepts in its path: the frozen ref or an issue key (`IV-123`). */
export const IVWORK_PATH_REF_RE = /^(F|[A-Z]{2,5})-[1-9][0-9]{0,6}$/;
/** A row key: the row's slug. */
export const EVIDENCE_ROW_KEY_RE = /^[a-z0-9][a-z0-9-]{0,99}$/;
/** The reporting repository: `host/owner/repo`, lowercase; no segment may be only dots (IV Work refuses those). */
export const EVIDENCE_SOURCE_RE =
  /^(?!\.+\/)[a-z0-9.-]{1,100}\/(?!\.+\/)[a-z0-9._-]{1,100}\/(?!\.+$)[a-z0-9._-]{1,100}$/;
/** `Idempotency-Key`. */
export const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_-]{8,64}$/;
/** An IV Work workspace key (the config's `workspace`). */
export const IVWORK_WORKSPACE_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** The published limits a report must respect. */
export const EVIDENCE_LIMITS = Object.freeze({
  observations: 500,
  rowName: 200,
});

// ---- Credentials (mirrors the public token formats) ----

const ID_TAIL = '[0-9a-z]{26}';
/** The 43-character random part of every token. */
const RANDOM_PART = '[A-Za-z0-9_-]{43}';
/** A device-login access token (1 hour). */
export const IVWORK_ACCESS_TOKEN_RE = new RegExp(`^ivwa_${ID_TAIL}_${RANDOM_PART}$`);
/** A device-login refresh token (rotated on every use). */
export const IVWORK_REFRESH_TOKEN_RE = new RegExp(`^ivwr_${ID_TAIL}_${RANDOM_PART}$`);
/** A named integration key (for unattended jobs; `IVWORK_KEY`). */
export const IVWORK_KEY_RE = new RegExp(`^ivwk_${ID_TAIL}_${RANDOM_PART}$`);

/** RFC 8628's grant type, and RFC 6749's refresh. */
export const IVWORK_DEVICE_GRANT_TYPE = 'urn:ietf:params:oauth:grant-type:device_code';
export const IVWORK_REFRESH_GRANT_TYPE = 'refresh_token';

/** The header an integration key's answers carry in its last 14 days. */
export const IVWORK_KEY_EXPIRES_HEADER = 'IV-Work-Key-Expires';

/** The public API host (the one default; `url` overrides it). */
export const IVWORK_DEFAULT_URL = 'https://work-api.intensevisions.com';

// ---- Bodies (mirrors the public contract) ----

export interface EvidenceObservation {
  /** `F-12`. */
  feature: string;
  /** The row's slug. */
  key: string;
  /** 1–200 characters; present unless removed. */
  name?: string;
  /** Present unless removed. */
  status?: FeatureStatus;
  removed?: true;
  /** ISO 8601 time harness observed the row. */
  observedAt: string;
}

export interface EvidenceReport {
  source: string;
  /** true: every linked row of this source. */
  snapshot: boolean;
  observations: EvidenceObservation[];
}

export const OBSERVATION_RESULTS = Object.freeze([
  'applied',
  'unchanged',
  'stale',
  'not_found',
  'invalid',
] as const);
export type ObservationResult = (typeof OBSERVATION_RESULTS)[number];

export interface EvidenceAnswer {
  reportId: string;
  results: { index: number; result: ObservationResult; message?: string }[];
  removedBySnapshot: number;
}

/** The planning tool's workflow state categories, as the link check names them. */
export type IvWorkStateCategory = string;

export interface IvWorkFeatureRef {
  /** Canonical `F-12`. */
  ref: string;
  /** The issue key now (display only; it moves with the issue). */
  key: string;
  /** Untrusted text. */
  title: string;
  team: string;
  state: { name: string; category: IvWorkStateCategory };
  url: string;
  canReport: boolean;
  version: number;
}

export type IvWorkScope = 'workspace' | { teams: string[] } | { features: string[] };

export interface IvWorkWhoami {
  workspace: { key: string; name: string };
  actor: { kind: 'person'; email: string } | { kind: 'key'; id: string; name: string };
  credential: { kind: 'device' | 'key'; expiresAt: string; scope: IvWorkScope };
}

export interface IvWorkDeviceCode {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

export interface IvWorkTokens {
  access_token: string;
  refresh_token: string;
  token_type: 'Bearer';
  expires_in: number;
}

/** The token route's errors (RFC 8628 § 3.5, RFC 6749 § 5.2). */
export const IVWORK_OAUTH_ERROR_CODES = Object.freeze([
  'authorization_pending',
  'slow_down',
  'access_denied',
  'expired_token',
  'invalid_grant',
  'invalid_request',
  'unsupported_grant_type',
] as const);
export type IvWorkOAuthErrorCode = (typeof IVWORK_OAUTH_ERROR_CODES)[number];

/** The API's ten error codes. */
export const IVWORK_API_ERROR_CODES = Object.freeze([
  'invalid',
  'unauthenticated',
  'forbidden',
  'not_found',
  'idempotency_mismatch',
  'precondition_required',
  'too_large',
  'unsupported_media_type',
  'rate_limited',
  'unavailable',
] as const);
export type IvWorkApiErrorCode = (typeof IVWORK_API_ERROR_CODES)[number];

// ---- The seam ----

/**
 * Where a report goes. A sink never throws for an expected failure in the
 * reporter's background path: the reporter catches whatever it throws.
 */
export interface EvidenceSink {
  /** The Initiative kind this sink reads (`ivwork`). */
  readonly kind: string;
  /** Send one report; resolves with the per-row answer. */
  send(report: EvidenceReport, options?: { signal?: AbortSignal }): Promise<EvidenceAnswer>;
}

/** A linked row this sink can't report, kept out of the request and told to the person. */
export interface EvidenceSkippedRow {
  name: string;
  initiative: string;
  reason: string;
}

/** Observations built from a roadmap, plus the linked rows that can't be sent. */
export interface ObservationSet {
  observations: EvidenceObservation[];
  skipped: EvidenceSkippedRow[];
}
