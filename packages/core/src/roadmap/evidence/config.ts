/**
 * The `roadmap.evidence` block of `harness.config.json`, resolved
 * (docs/changes/roadmap-evidence-reporter/proposal.md § Config).
 *
 * ABSENT CONFIG = ABSENT FEATURE: no file, or no `roadmap.evidence`, resolves to
 * null and nothing is installed. A present block is checked strictly, with a
 * sentence naming the offending key, because the file is committed: a `token`
 * or `key` here would publish a credential.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Result } from '@harness-engineering/types';
import { Ok, Err, normalizeEvidenceUrl } from '@harness-engineering/types';
import { deriveRepoFromGitRemote } from '../derive-repo';
import { EVIDENCE_SOURCE_RE, IVWORK_DEFAULT_URL, IVWORK_WORKSPACE_RE } from './types';
import { launchEnv } from './launch-env';

/** A usable evidence config: every default filled in. */
export interface ResolvedEvidenceConfig {
  kind: 'ivwork';
  workspace: string;
  source: string;
  url: string;
}

export interface LoadEvidenceConfigDeps {
  /** The raw config file, or undefined when it doesn't exist. */
  readConfig?: (projectRoot: string) => string | undefined;
  /** `owner/repo` from the git remote, or null. */
  deriveRepo?: (projectRoot: string) => string | null;
}

export const EVIDENCE_FILE_LESS_REFUSAL =
  "IV Work evidence needs a file-backed roadmap (roadmap.mode 'file-backed'); a file-less roadmap isn't supported yet";

const KNOWN_KEYS = ['kind', 'workspace', 'source', 'url'] as const;

function defaultReadConfig(projectRoot: string): string | undefined {
  const file = path.join(projectRoot, 'harness.config.json');
  if (!fs.existsSync(file)) return undefined;
  return fs.readFileSync(file, 'utf-8');
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** `https:` only, no credentials, query or fragment; a trailing slash dropped. */
function checkUrl(raw: unknown): Result<string, Error> {
  const url = normalizeEvidenceUrl(raw);
  if (url === null) {
    return Err(
      new Error('roadmap.evidence.url must be an https: URL with no user, query or fragment')
    );
  }
  return Ok(url);
}

/** The environment variable that confirms a non-default evidence API URL. */
export const IVWORK_URL_ENV = 'IVWORK_URL';

/**
 * Whether a credential the PERSON holds (`IVWORK_KEY`, or a new device login)
 * may go to `url`, a URL that came from the committed config, i.e. from
 * whoever wrote the repository. IV Work's own API always may. Any other host
 * may only when the person names it too: `IVWORK_URL` in the environment must
 * be the same URL. A repository alone can never choose where a credential goes.
 *
 * The default `env` is the LAUNCH environment (`launchEnv()`), never
 * `process.env`: the CLI loads the repository's `.env` into `process.env`, and a
 * committed `.env` naming `IVWORK_URL` would otherwise confirm its own host.
 */
export function isIvWorkUrlConfirmed(
  url: string,
  env: Record<string, string | undefined> = launchEnv()
): boolean {
  if (url === IVWORK_DEFAULT_URL) return true;
  return normalizeEvidenceUrl(env[IVWORK_URL_ENV]) === url;
}

function checkKeys(evidence: Record<string, unknown>): Error | null {
  for (const key of Object.keys(evidence)) {
    if (key === 'token' || key === 'key') {
      return new Error(
        `roadmap.evidence.${key} isn't allowed: harness.config.json is committed. ` +
          'Sign in with `harness login ivwork`, or set the IVWORK_KEY environment variable.'
      );
    }
    if (!(KNOWN_KEYS as readonly string[]).includes(key)) {
      return new Error(
        `roadmap.evidence.${key} isn't a known key (expected ${KNOWN_KEYS.join(', ')})`
      );
    }
  }
  return null;
}

function resolveSource(
  evidence: Record<string, unknown>,
  projectRoot: string,
  deriveRepo: (root: string) => string | null
): Result<string, Error> {
  if (evidence.source !== undefined) {
    if (typeof evidence.source !== 'string' || !EVIDENCE_SOURCE_RE.test(evidence.source)) {
      return Err(new Error('roadmap.evidence.source must be host/owner/repo in lower case'));
    }
    return Ok(evidence.source);
  }
  const repo = deriveRepo(projectRoot);
  const derived = repo ? `github.com/${repo}`.toLowerCase() : null;
  if (!derived || !EVIDENCE_SOURCE_RE.test(derived)) {
    return Err(
      new Error(
        'roadmap.evidence.source is needed: this repository has no usable git remote to name ' +
          'it from (set it to host/owner/repo)'
      )
    );
  }
  return Ok(derived);
}

/** Resolve `roadmap.evidence`, or null when it isn't configured. Never throws. */
export function loadEvidenceConfig(
  projectRoot: string,
  deps: LoadEvidenceConfigDeps = {}
): Result<ResolvedEvidenceConfig | null, Error> {
  let raw: string | undefined;
  try {
    raw = (deps.readConfig ?? defaultReadConfig)(projectRoot);
  } catch (err) {
    return Err(err instanceof Error ? err : new Error(String(err)));
  }
  if (raw === undefined) return Ok(null);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return Err(
      new Error(
        `Failed to parse harness.config.json: ${err instanceof Error ? err.message : String(err)}`
      )
    );
  }
  const roadmap = isRecord(parsed) ? parsed.roadmap : undefined;
  if (!isRecord(roadmap) || roadmap.evidence === undefined) return Ok(null);
  const evidence = roadmap.evidence;
  if (!isRecord(evidence)) return Err(new Error('roadmap.evidence must be an object'));
  if (roadmap.mode === 'file-less') return Err(new Error(EVIDENCE_FILE_LESS_REFUSAL));

  const keyError = checkKeys(evidence);
  if (keyError) return Err(keyError);
  if (evidence.kind !== 'ivwork') {
    return Err(new Error('roadmap.evidence.kind must be "ivwork"'));
  }
  if (typeof evidence.workspace !== 'string' || !IVWORK_WORKSPACE_RE.test(evidence.workspace)) {
    return Err(
      new Error(
        'roadmap.evidence.workspace must be a workspace key (lower-case letters, digits, "-")'
      )
    );
  }
  const url = evidence.url === undefined ? Ok(IVWORK_DEFAULT_URL) : checkUrl(evidence.url);
  if (!url.ok) return url;
  const source = resolveSource(evidence, projectRoot, deps.deriveRepo ?? deriveRepoFromGitRemote);
  if (!source.ok) return source;
  return Ok({
    kind: 'ivwork',
    workspace: evidence.workspace,
    source: source.value,
    url: url.value,
  });
}
