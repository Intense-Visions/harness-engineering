/**
 * Roadmap evidence: an opt-in, one-way reporter of linked roadmap rows to a
 * planning tool (docs/changes/roadmap-evidence-reporter/proposal.md). The first
 * sink is `ivwork`. Nothing here runs unless `roadmap.evidence` is configured.
 */
export {
  EVIDENCE_ROW_STATUSES,
  EVIDENCE_LIMITS,
  IVWORK_DEFAULT_URL,
  IVWORK_KEY_EXPIRES_HEADER,
  IVWORK_API_ERROR_CODES,
  IVWORK_OAUTH_ERROR_CODES,
  OBSERVATION_RESULTS,
} from './types';
export type {
  EvidenceObservation,
  EvidenceReport,
  EvidenceAnswer,
  EvidenceSink,
  ObservationResult,
  ObservationSet,
  EvidenceSkippedRow,
  IvWorkFeatureRef,
  IvWorkWhoami,
  IvWorkScope,
  IvWorkDeviceCode,
  IvWorkTokens,
  IvWorkApiErrorCode,
  IvWorkOAuthErrorCode,
} from './types';
export { linkedRowDiff } from './diff';
export { buildEvidenceSnapshot, buildEvidenceSnapshotReport } from './snapshot';
export type { EvidenceSnapshotReport } from './snapshot';
export type { EvidenceObserveOptions } from './observe';
export {
  loadEvidenceConfig,
  EVIDENCE_FILE_LESS_REFUSAL,
  isIvWorkUrlConfirmed,
  IVWORK_URL_ENV,
} from './config';
export type { ResolvedEvidenceConfig, LoadEvidenceConfigDeps } from './config';
export {
  EvidenceReporter,
  installEvidenceReporter,
  uninstallEvidenceReporter,
  getEvidenceReporter,
  noteRoadmapWrite,
  flushEvidence,
  resetEvidenceReportersForTests,
} from './reporter';
export type { EvidenceReporterOptions } from './reporter';
export {
  createIvWorkContext,
  ensureEvidenceReporter,
  ivworkKeyHostRefusal,
  resetEnsuredEvidenceForTests,
} from './install';
export type { EvidenceDeps, IvWorkContext } from './install';
export { IvWorkClient, IvWorkHttpError, safeText as ivworkSafeText } from './ivwork/http';
export type { IvWorkClientOptions, TokenOutcome } from './ivwork/http';
export {
  IvWorkAuth,
  IvWorkAuthError,
  IvWorkCredentialStore,
  resolveIvWorkKey,
  IVWORK_NOT_SIGNED_IN,
} from './ivwork/credentials';
export type { IvWorkAuthErrorCode, StoredDeviceLogin } from './ivwork/credentials';
export { runDeviceLogin, loginIvWork, logoutIvWork } from './ivwork/device-login';
export type { DeviceLoginOptions, LoginOptions, LogoutOptions } from './ivwork/device-login';
export { IvWorkSink } from './ivwork/sink';
export {
  IVWORK_KIND,
  IVWORK_INITIATIVE_RE,
  ivworkRefOf,
  ivworkLinkInput,
  isIvworkFeatureRef,
} from './ivwork/ref';
export { launchEnv, recordLaunchEnv, LAUNCH_ENV_SLOT } from './launch-env';
export type { LaunchEnv } from './launch-env';
