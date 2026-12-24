import { Command } from 'commander';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { setTimeout } from 'node:timers';
import { fileURLToPath } from 'node:url';
import { integerFlag } from '../utils/flag-parsers';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const require = createRequire(import.meta.url);

const DEFAULT_CLIENT_PORT = 3700;
const DEFAULT_API_PORT = 3701;

interface DashboardOptions {
  port?: number;
  apiPort?: number;
  orchestratorUrl?: string;
  /**
   * Commander stores a `--no-x` flag under its POSITIVE camelCase key: `open`
   * is `false` when the flag is passed and `true` when it is not, and a
   * `noOpen` key is never created. Declaring the field the other way round is
   * what let the unreachable `opts.noOpen` read typecheck cleanly — so the
   * name here is part of the fix, not cosmetic. Same idiom as `test-craft.ts`
   * (#1882 / PR #1954), `install.ts`, `mcp.ts` and `adoption.ts`.
   */
  open?: boolean;
  cwd?: string;
}

function openBrowser(url: string): void {
  const cmd =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  // `start` is a cmd.exe BUILTIN, not an executable -- there is no start.exe on
  // any Windows install -- so spawning it without a shell can only ever raise
  // ENOENT. A .cmd shim on PATH does not help either; `spawn` will not execute
  // one without `shell`.
  const child = spawn(cmd, [url], {
    detached: true,
    stdio: 'ignore',
    shell: process.platform === 'win32',
  });
  // FAILING TO OPEN A BROWSER MUST NEVER TAKE DOWN THE SERVER. Without a
  // listener, `spawn`'s asynchronous ENOENT is an unhandled 'error' event,
  // which is fatal -- so on Windows the dashboard printed its ready banner and
  // then died of a convenience feature. Losing the browser launch is a
  // nuisance; losing the process the user asked for is the bug.
  child.on('error', () => {});
  child.unref();
}

/** Returns the built server entry or the dev TypeScript source, whichever exists first. */
function resolveServerScript(): { script: string; dev: boolean } | null {
  // 1. Resolve via node_modules (works for global installs and workspace links)
  try {
    const pkgPath = require.resolve('@harness-engineering/dashboard/package.json');
    const pkgDir = dirname(pkgPath);
    const built = join(pkgDir, 'dist', 'server', 'serve.js');
    if (existsSync(built)) return { script: built, dev: false };
    const dev = join(pkgDir, 'src', 'server', 'serve.ts');
    if (existsSync(dev)) return { script: dev, dev: true };
  } catch {
    // Package not resolvable — fall through to relative paths
  }

  // 2. Fallback: relative paths for monorepo dev without workspace linking
  const built = [
    join(__dirname, '..', '..', '..', 'dashboard', 'dist', 'server', 'serve.js'),
    join(__dirname, '..', '..', '..', '..', 'packages', 'dashboard', 'dist', 'server', 'serve.js'),
  ].find((p) => existsSync(p));
  if (built) return { script: built, dev: false };

  const dev = [
    join(__dirname, '..', '..', '..', 'dashboard', 'src', 'server', 'serve.ts'),
    join(__dirname, '..', '..', '..', '..', 'packages', 'dashboard', 'src', 'server', 'serve.ts'),
  ].find((p) => existsSync(p));
  return dev ? { script: dev, dev: true } : null;
}

function spawnDashboardServer(
  server: { script: string; dev: boolean },
  env: NodeJS.ProcessEnv
): ReturnType<typeof spawn> {
  const child = server.dev
    ? spawn('tsx', [server.script], { env, stdio: 'inherit' })
    : spawn('node', [server.script], { env, stdio: 'inherit' });

  // Forward SIGINT and SIGTERM to the server so it runs its own graceful
  // shutdown. Without this a SIGTERM (a service manager, `kill`) killed this
  // process and orphaned the server, still holding its port. On a terminal
  // Ctrl+C the server also receives SIGINT from the process group; its shutdown
  // ignores the repeat. This process then exits when the server does.
  //
  // Not on Windows. There `child.kill()` with any signal terminates the child
  // unconditionally (Node's process "Signal events" docs), so forwarding would
  // cut off the graceful shutdown it is meant to allow. The console already
  // delivers Ctrl+C to the server, and Windows never generates SIGTERM, so
  // nothing is forwarded there.
  const forwarded = process.platform === 'win32' ? [] : (['SIGINT', 'SIGTERM'] as const);
  const forwarders = forwarded.map((signal) => {
    const forward = (): void => {
      child.kill(signal);
    };
    process.on(signal, forward);
    return { signal, forward };
  });
  const stopForwarding = (): void => {
    for (const { signal, forward } of forwarders) process.removeListener(signal, forward);
  };

  child.on('error', (e: Error) => {
    stopForwarding();
    console.error(`Failed to start dashboard: ${e.message}`);
    process.exit(1);
  });

  child.on('exit', (code) => {
    stopForwarding();
    if (code !== 0 && code !== null) {
      console.error(`Dashboard server exited with code ${code}`);
      process.exit(code);
    }
  });

  return child;
}

function buildDashboardEnv(
  opts: DashboardOptions,
  clientPort: number,
  apiPort: number,
  projectPath: string
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DASHBOARD_API_PORT: String(apiPort),
    DASHBOARD_CLIENT_PORT: String(clientPort),
    HARNESS_PROJECT_PATH: projectPath,
  };

  if (opts.orchestratorUrl) {
    env['ORCHESTRATOR_URL'] = opts.orchestratorUrl;
  } else if (!env['ORCHESTRATOR_URL'] && !env['ORCHESTRATOR_PORT']) {
    env['ORCHESTRATOR_PORT'] = '8080';
  }

  return env;
}

function runDashboard(opts: DashboardOptions): void {
  const clientPort = opts.port ?? DEFAULT_CLIENT_PORT;
  const apiPort = opts.apiPort ?? DEFAULT_API_PORT;
  const projectPath = resolve(opts.cwd ?? process.cwd());
  const url = `http://localhost:${apiPort}`;
  const server = resolveServerScript();

  if (!server) {
    console.error('Could not locate the dashboard server. Run `pnpm build` in packages/dashboard.');
    process.exit(1);
  }

  const env = buildDashboardEnv(opts, clientPort, apiPort, projectPath);
  spawnDashboardServer(server, env);

  console.log(`Dashboard API starting on http://localhost:${apiPort}`);
  console.log(`Open ${url} (pass --no-open to suppress)`);

  // `--no-open` arrives as `open: false`; its absence as `open: true`.
  if (opts.open !== false) {
    setTimeout(() => openBrowser(url), 1_500);
  }
}

export function createDashboardCommand(): Command {
  return new Command('dashboard')
    .description('Start the Harness local web dashboard')
    .option('--port <port>', 'Client dev server port', integerFlag(1, 65535), DEFAULT_CLIENT_PORT)
    .option('--api-port <port>', 'API server port', integerFlag(1, 65535), DEFAULT_API_PORT)
    .option('--orchestrator-url <url>', 'Orchestrator URL (default: http://localhost:8080)')
    .option('--no-open', 'Do not automatically open browser')
    .option('--cwd <path>', 'Project directory (defaults to cwd)')
    .action((opts: DashboardOptions) => runDashboard(opts));
}
