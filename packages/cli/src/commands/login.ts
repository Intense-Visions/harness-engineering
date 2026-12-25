import { Command } from 'commander';
import { spawn } from 'node:child_process';
import {
  Ok,
  Err,
  loadEvidenceConfig,
  IvWorkClient,
  IvWorkCredentialStore,
  loginIvWork,
  logoutIvWork,
  IVWORK_DEFAULT_URL,
  IVWORK_URL_ENV,
  isIvWorkUrlConfirmed,
  ivworkSafeText,
  launchEnv,
} from '@harness-engineering/core';
import type { Result, EvidenceDeps } from '@harness-engineering/core';
import { logger } from '../output/logger';
import { CLIError, ExitCode } from '../utils/errors';
import { CLI_VERSION } from '../version';

/** The services `harness login` knows. */
const SERVICES = ['ivwork'] as const;

export interface LoginCommandOptions {
  cwd?: string;
  /** Open the approval page in a browser (default true). */
  open?: boolean;
  print?: (line: string) => void;
  deps?: EvidenceDeps;
}

/**
 * Only a plain https address with no shell metacharacters is handed to the
 * system opener (the address comes from the server, and `start` on Windows
 * goes through cmd.exe). `%` is refused too: cmd.exe expands `%NAME%`, so an
 * address could otherwise carry an environment variable to the server.
 * Anything else is just printed.
 */
export function safeToOpen(url: string): boolean {
  return /^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[A-Za-z0-9/._~=?-]*)?$/.test(url);
}

function openInBrowser(url: string): void {
  if (!safeToOpen(url)) return;
  const cmd =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  const child = spawn(cmd, [url], {
    detached: true,
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });
  // No browser here must not fail the login: the address is printed.
  child.on('error', () => {});
  child.unref();
}

function checkService(service: string): Result<void, CLIError> {
  if ((SERVICES as readonly string[]).includes(service)) return Ok(undefined);
  return Err(
    new CLIError(
      `Unknown service "${service}"; expected one of: ${SERVICES.join(', ')}`,
      ExitCode.ERROR
    )
  );
}

/**
 * The project's configured API URL and workspace, or the public API with no
 * workspace when the project has no `roadmap.evidence` (a person may sign in
 * before configuring).
 */
function target(
  cwd: string,
  deps: EvidenceDeps
): Result<{ url: string; workspace?: string }, CLIError> {
  const loaded = loadEvidenceConfig(cwd, deps);
  if (!loaded.ok) return Err(new CLIError(loaded.error.message, ExitCode.ERROR));
  if (loaded.value === null) return Ok({ url: IVWORK_DEFAULT_URL });
  return Ok({ url: loaded.value.url, workspace: loaded.value.workspace });
}

function clientFor(url: string, deps: EvidenceDeps): IvWorkClient {
  return new IvWorkClient({
    url,
    userAgent: deps.userAgent ?? `harness-engineering/${CLI_VERSION}`,
    ...(deps.fetchFn ? { fetchFn: deps.fetchFn } : {}),
    ...(deps.sleep ? { sleep: deps.sleep } : {}),
  });
}

function storeFor(deps: EvidenceDeps): IvWorkCredentialStore {
  return new IvWorkCredentialStore({
    ...(deps.homeDir !== undefined ? { homeDir: deps.homeDir } : {}),
    ...(deps.now ? { now: deps.now } : {}),
  });
}

/** `harness login ivwork`: the device flow; tokens go to ~/.harness/credentials/ivwork.json. */
export async function runLogin(
  service: string,
  opts: LoginCommandOptions = {}
): Promise<Result<{ workspace: string; who: string }, CLIError>> {
  const ok = checkService(service);
  if (!ok.ok) return ok;
  const deps = opts.deps ?? {};
  const t = target(opts.cwd ?? process.cwd(), deps);
  if (!t.ok) return t;
  // The URL came from the committed config: a repository must not be able to
  // choose where a person signs in (or which login page is opened for them).
  // Only the launch environment confirms a host (never a repository's .env).
  if (!isIvWorkUrlConfirmed(t.value.url, deps.env ?? launchEnv())) {
    return Err(
      new CLIError(
        `This project's roadmap.evidence.url is ${t.value.url}, not IV Work's own API; ` +
          `signing in there needs ${IVWORK_URL_ENV}=${t.value.url} set in your environment ` +
          'too. Nothing was opened or sent.',
        ExitCode.ERROR
      )
    );
  }
  const print = opts.print ?? ((line: string) => process.stdout.write(`${line}\n`));
  try {
    const who = await loginIvWork({
      client: clientFor(t.value.url, deps),
      store: storeFor(deps),
      print,
      ...(opts.open === false ? {} : { open: openInBrowser }),
      ...(t.value.workspace !== undefined ? { workspace: t.value.workspace } : {}),
      ...(deps.sleep ? { sleep: deps.sleep } : {}),
      ...(deps.now ? { now: deps.now } : {}),
    });
    // Server text: no control characters (terminal escapes) reach the terminal.
    const name = ivworkSafeText(
      String(who.actor.kind === 'person' ? who.actor.email : who.actor.name)
    );
    print(`Signed in to IV Work as ${name}, workspace "${who.workspace.key}".`);
    return Ok({ workspace: who.workspace.key, who: name });
  } catch (err) {
    return Err(new CLIError(err instanceof Error ? err.message : String(err), ExitCode.ERROR));
  }
}

/** `harness logout ivwork`: revoke on the server, then delete the stored entry. */
export async function runLogout(
  service: string,
  opts: Omit<LoginCommandOptions, 'open' | 'print'> = {}
): Promise<Result<{ removed: number; revoked: number }, CLIError>> {
  const ok = checkService(service);
  if (!ok.ok) return ok;
  const deps = opts.deps ?? {};
  const t = target(opts.cwd ?? process.cwd(), deps);
  if (!t.ok) return t;
  const out = await logoutIvWork({
    client: clientFor(t.value.url, deps),
    store: storeFor(deps),
    ...(t.value.workspace !== undefined ? { workspace: t.value.workspace } : {}),
  });
  return Ok(out);
}

export function createLoginCommand(): Command {
  return new Command('login')
    .description('Sign in to a service harness reports to (ivwork: IV Work roadmap evidence)')
    .argument('<service>', `the service: ${SERVICES.join(', ')}`)
    .option('--cwd <dir>', 'Project root whose roadmap.evidence names the API and workspace')
    .option('--no-browser', "Don't open the approval page; just print it")
    .action(async (service: string, options: { cwd?: string; browser?: boolean }) => {
      const result = await runLogin(service, {
        ...(options.cwd !== undefined ? { cwd: options.cwd } : {}),
        open: options.browser !== false,
      });
      if (!result.ok) {
        logger.error(result.error.message);
        process.exit(result.error.exitCode);
      }
    });
}

export function createLogoutCommand(): Command {
  return new Command('logout')
    .description('Sign out of a service harness reports to: revoke the session and delete it here')
    .argument('<service>', `the service: ${SERVICES.join(', ')}`)
    .option('--cwd <dir>', 'Project root whose roadmap.evidence names the API and workspace')
    .action(async (service: string, options: { cwd?: string }) => {
      const result = await runLogout(
        service,
        options.cwd !== undefined ? { cwd: options.cwd } : {}
      );
      if (!result.ok) {
        logger.error(result.error.message);
        process.exit(result.error.exitCode);
      }
      const { removed, revoked } = result.value;
      if (removed === 0) logger.info('Not signed in to IV Work here; nothing to do.');
      else if (revoked === removed) logger.info('Signed out of IV Work.');
      else
        logger.info(
          "Signed out here. IV Work couldn't be reached to revoke the session; it lapses on its " +
            'own, or revoke it in IV Work under Settings › Integrations.'
        );
    });
}
