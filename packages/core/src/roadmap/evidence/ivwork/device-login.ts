/**
 * `harness login ivwork` / `harness logout ivwork`: the RFC 8628 device flow
 * against the IV Work evidence API, and logging out (revoke on the server, then
 * delete the stored entry).
 */
import { IVWORK_WORKSPACE_RE } from '../types';
import type { IvWorkDeviceCode, IvWorkTokens, IvWorkWhoami } from '../types';
import type { IvWorkClient } from './http';
import { IvWorkAuthError, storedFromTokens, type IvWorkCredentialStore } from './credentials';
import { safeText } from './http';

export interface DeviceLoginOptions {
  client: IvWorkClient;
  /** One line for the person (the code, the address, progress). */
  print: (line: string) => void;
  /** Opens the approval page in a browser, if it can; failures are ignored. */
  open?: (url: string) => void | Promise<void>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const SLOW_DOWN_STEP_MS = 5000;

const EXPIRED =
  'The sign-in code expired before it was approved; run `harness login ivwork` again.';

async function showCode(options: DeviceLoginOptions, code: IvWorkDeviceCode): Promise<void> {
  options.print(`To sign in to IV Work, open ${code.verification_uri}`);
  // The page doesn't fill the code in: the person types it there.
  options.print(`and type the code ${code.user_code} when the page asks for it.`);
  options.print('Only approve a code you started yourself.');
  if (!options.open) return;
  try {
    await options.open(code.verification_uri);
  } catch {
    // No browser here: the printed address is enough.
  }
}

/** How long to wait before polling again after a token-route error; throws when it's final. */
function nextInterval(error: string, intervalMs: number): number {
  switch (error) {
    case 'authorization_pending':
      return intervalMs;
    case 'slow_down':
      return intervalMs + SLOW_DOWN_STEP_MS;
    case 'access_denied':
      throw new Error('The sign-in was denied in IV Work.');
    case 'expired_token':
      throw new Error(EXPIRED);
    default:
      throw new Error(`IV Work refused the sign-in (${error}).`);
  }
}

/** Run the device flow until the code is approved, denied or expires. */
export async function runDeviceLogin(options: DeviceLoginOptions): Promise<IvWorkTokens> {
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const now = options.now ?? Date.now;
  const code = await options.client.deviceCode();
  await showCode(options, code);
  let intervalMs = Math.max(1, code.interval) * 1000;
  const deadline = now() + code.expires_in * 1000;
  for (;;) {
    await sleep(intervalMs);
    if (now() > deadline) throw new Error(EXPIRED);
    const outcome = await options.client.exchangeDeviceCode(code.device_code);
    if (outcome.ok) return outcome.tokens;
    intervalMs = nextInterval(outcome.error, intervalMs);
  }
}

export interface LoginOptions extends DeviceLoginOptions {
  store: IvWorkCredentialStore;
  /** The workspace the project's config names, when there is one. */
  workspace?: string;
}

/**
 * Sign in and store the tokens under the API URL and the workspace IV Work says
 * the login belongs to. A login for another workspace than the config names is
 * revoked and refused, so a credential never lands in the wrong repository.
 */
export async function loginIvWork(options: LoginOptions): Promise<IvWorkWhoami> {
  const now = options.now ?? Date.now;
  const tokens = await runDeviceLogin(options);
  const who = await options.client.whoami(tokens.access_token);
  const workspace = who.workspace.key;
  // The key becomes part of the credential file's entry key: take only a
  // well-formed one from the server.
  if (typeof workspace !== 'string' || !IVWORK_WORKSPACE_RE.test(workspace)) {
    await options.client.revoke(tokens.refresh_token).catch(() => undefined);
    throw new IvWorkAuthError(
      'unavailable',
      'IV Work answered the sign-in with a workspace key that is not well formed. Nothing was saved.'
    );
  }
  if (options.workspace !== undefined && options.workspace !== workspace) {
    await options.client.revoke(tokens.refresh_token).catch(() => undefined);
    throw new IvWorkAuthError(
      'workspace_mismatch',
      `That sign-in is for the IV Work workspace "${safeText(workspace)}", but this project's ` +
        `roadmap.evidence.workspace is "${options.workspace}". Nothing was saved.`
    );
  }
  const email = who.actor.kind === 'person' ? who.actor.email : undefined;
  options.store.write(storedFromTokens(options.client.url, workspace, tokens, now(), email));
  return who;
}

export interface LogoutOptions {
  client: IvWorkClient;
  store: IvWorkCredentialStore;
  /** Only this workspace's login; every login for the API when absent. */
  workspace?: string;
}

/**
 * Revoke each stored login on the server, then delete it. A login is deleted
 * even when IV Work can't be reached (`revoked` counts the ones it confirmed),
 * so the caller can say that the session will lapse on its own.
 */
export async function logoutIvWork(
  options: LogoutOptions
): Promise<{ removed: number; revoked: number }> {
  const url = options.client.url;
  const logins =
    options.workspace !== undefined
      ? [options.store.read(url, options.workspace)].filter((l) => l !== null)
      : options.store.readAll(url);
  let revoked = 0;
  for (const login of logins) {
    try {
      await options.client.revoke(login.refreshToken);
      revoked += 1;
    } catch {
      // Deleted locally anyway; the caller says the server copy will lapse.
    }
    options.store.remove(url, login.workspace);
  }
  return { removed: logins.length, revoked };
}
