/**
 * Building the `ivwork` sink for a project, and installing the reporter
 * lazily from an entry point that knows the project root (the MCP roadmap tool,
 * the CLI's roadmap commands). ABSENT CONFIG = ABSENT FEATURE: without
 * `roadmap.evidence` nothing is built or installed.
 */
import * as path from 'node:path';
import type { Result } from '@harness-engineering/types';
import { Ok, Err } from '@harness-engineering/types';
import {
  isIvWorkUrlConfirmed,
  IVWORK_URL_ENV,
  loadEvidenceConfig,
  type LoadEvidenceConfigDeps,
  type ResolvedEvidenceConfig,
} from './config';
import { IvWorkClient } from './ivwork/http';
import { IvWorkAuth, IvWorkCredentialStore, resolveIvWorkKey } from './ivwork/credentials';
import { IvWorkSink } from './ivwork/sink';
import { ivworkRefOf } from './ivwork/ref';
import { EvidenceReporter, getEvidenceReporter, installEvidenceReporter } from './reporter';
import { launchEnv } from './launch-env';

/** Injectable ports (tests, and the CLI's version string). */
export interface EvidenceDeps extends LoadEvidenceConfigDeps {
  fetchFn?: typeof fetch;
  homeDir?: string;
  env?: Record<string, string | undefined>;
  readEnvFile?: (projectRoot: string) => string | undefined;
  /** `harness-engineering/<version>`. */
  userAgent?: string;
  warn?: (message: string) => void;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** Per-send timeout for background reports (default 5 s). */
  timeoutMs?: number;
}

/** Why `IVWORK_KEY` isn't sent to a URL only the repository named. */
export function ivworkKeyHostRefusal(url: string): string {
  return (
    `IVWORK_KEY is only sent to IV Work's own API, but roadmap.evidence.url is ${url}; ` +
    `nothing was sent. If you trust that host, also set ${IVWORK_URL_ENV}=${url} in your environment.`
  );
}

/** Everything a command needs to talk to IV Work for one project. */
export interface IvWorkContext {
  config: ResolvedEvidenceConfig;
  client: IvWorkClient;
  store: IvWorkCredentialStore;
  auth: IvWorkAuth;
  sink: IvWorkSink;
}

/**
 * The project's `ivwork` context, or null when `roadmap.evidence` isn't
 * configured. Reads config and `IVWORK_KEY`; makes no network call.
 */
export function createIvWorkContext(
  projectRoot: string,
  deps: EvidenceDeps = {}
): Result<IvWorkContext | null, Error> {
  const loaded = loadEvidenceConfig(projectRoot, deps);
  if (!loaded.ok) return loaded;
  const config = loaded.value;
  if (config === null) return Ok(null);
  const env = deps.env ?? process.env;
  const key = resolveIvWorkKey(projectRoot, env, deps.readEnvFile);
  if (!key.ok) return Err(key.error);
  // The key is the person's; the URL is the repository's. Bind the key to a
  // host the person chose (device logins are already keyed by URL).
  // The key may come from process.env (or the .env file), but the host
  // confirmation only from the launch environment: a repository's .env must
  // never confirm the host its key-holder's credential goes to.
  if (key.value !== null && !isIvWorkUrlConfirmed(config.url, deps.env ?? launchEnv())) {
    return Err(new Error(ivworkKeyHostRefusal(config.url)));
  }
  const client = new IvWorkClient({
    url: config.url,
    ...(deps.fetchFn ? { fetchFn: deps.fetchFn } : {}),
    ...(deps.userAgent ? { userAgent: deps.userAgent } : {}),
    ...(deps.sleep ? { sleep: deps.sleep } : {}),
    ...(deps.warn ? { warn: deps.warn } : {}),
  });
  const store = new IvWorkCredentialStore({
    ...(deps.homeDir !== undefined ? { homeDir: deps.homeDir } : {}),
    ...(deps.now ? { now: deps.now } : {}),
  });
  const auth = new IvWorkAuth({
    client,
    store,
    url: config.url,
    workspace: config.workspace,
    key: key.value,
    ...(deps.now ? { now: deps.now } : {}),
  });
  const sink = new IvWorkSink({ client, auth, workspace: config.workspace });
  return Ok({ config, client, store, auth, sink });
}

/** Project roots whose lazy install already ran (memoized per process). */
const ensured = new Set<string>();

/**
 * Install the project's reporter once per process, if `roadmap.evidence` is
 * configured; return it, or null. A bad config is printed once and installs
 * nothing. Never throws.
 */
export function ensureEvidenceReporter(
  projectRoot: string,
  deps: EvidenceDeps = {}
): EvidenceReporter | null {
  const root = path.resolve(projectRoot);
  const existing = getEvidenceReporter(root);
  if (existing) return existing;
  if (ensured.has(root)) return null;
  ensured.add(root);
  const warn = deps.warn ?? ((m: string) => process.stderr.write(`${m}\n`));
  const nowMs = deps.now;
  try {
    const ctx = createIvWorkContext(root, deps);
    if (!ctx.ok) {
      warn(`IV Work evidence is off for this run: ${ctx.error.message}`);
      return null;
    }
    if (ctx.value === null) return null;
    const reporter = new EvidenceReporter({
      projectRoot: root,
      source: ctx.value.config.source,
      sink: ctx.value.sink,
      refOf: ivworkRefOf,
      warn,
      ...(deps.timeoutMs !== undefined ? { timeoutMs: deps.timeoutMs } : {}),
      ...(nowMs ? { now: () => new Date(nowMs()) } : {}),
    });
    installEvidenceReporter(reporter);
    return reporter;
  } catch (err) {
    warn(
      `IV Work evidence is off for this run: ${err instanceof Error ? err.message : String(err)}`
    );
    return null;
  }
}

/** Test-only: forget which roots were ensured. */
export function resetEnsuredEvidenceForTests(): void {
  ensured.clear();
}
