/**
 * Budget for the whole dashboard shutdown: past it the process exits 1 whether
 * or not the server closed (an open SSE stream keeps `server.close()` waiting).
 */
export const DASHBOARD_FORCE_EXIT_MS = 5_000;

/**
 * How long shutdown waits for an SSE poll tick already running. Kept inside
 * {@link DASHBOARD_FORCE_EXIT_MS} so the drain finishes, or gives up and warns,
 * before the force exit cuts it off.
 */
export const DASHBOARD_SSE_DRAIN_MS = 4_000;

export interface DashboardShutdownDeps {
  server: {
    close(callback?: (err?: Error) => void): unknown;
    /** Node's http.Server method: ends keep-alive sockets with no request in flight. */
    closeIdleConnections?(): void;
  };
  sseManager: {
    stop(drainTimeoutMs?: number): Promise<void>;
    closeConnections(): Promise<void>;
  };
  /**
   * Winds down every connection the orchestrator proxy holds open: ends
   * upgraded `/ws` sockets and proxied responses already streaming, and lets a
   * proxied request still awaiting its headers finish, closing its socket once
   * the response is sent. Each keeps `server.close()` waiting.
   */
  closeProxyConnections?: () => void;
  exit: (code: number) => void;
  log?: (message: string) => void;
  forceExitMs?: number;
  sseDrainMs?: number;
}

/**
 * Build the dashboard's SIGINT/SIGTERM handler. It stops the SSE polling loop
 * and waits (bounded) for a tick already running, while closing the HTTP
 * server; it exits 0 once both are done and 1 if they outlast the force-exit
 * budget. Before this, shutdown only closed the server, so a tick in progress
 * was cut off and `SSEManager.stop()`'s drain never ran.
 *
 * Once the drain is done it ends every open SSE stream. `server.close()` only
 * completes when every connection has ended, and an SSE stream never ends on
 * its own, so with a browser tab open shutdown always ran into the force exit
 * and exited 1. It then closes the sockets left idle (a browser keeps its socket
 * open after the stream ends). With the orchestrator up, every page also holds
 * a `/ws` socket through the proxy, which `server.close()` waits for as well;
 * `closeProxyConnections` ends those and any proxied response already
 * streaming, and lets a proxied request still awaiting its response finish
 * (closing its socket once sent) rather than reporting it as failed.
 * Exit 0 waits for the server to have closed, not only for the
 * drain. Repeat calls are no-ops: the first shutdown, and its force exit, own
 * the process.
 */
export function createDashboardShutdown(deps: DashboardShutdownDeps): () => void {
  const {
    server,
    sseManager,
    closeProxyConnections,
    exit,
    log = (m: string) => console.log(m),
    forceExitMs = DASHBOARD_FORCE_EXIT_MS,
    sseDrainMs = DASHBOARD_SSE_DRAIN_MS,
  } = deps;
  let started = false;
  return () => {
    if (started) return;
    started = true;
    log('Dashboard shutting down...');
    // Force exit if shutdown does not finish in time.
    setTimeout(() => exit(1), forceExitMs).unref();
    const closed = new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    // Drain first, so the last poll's broadcast reaches its clients, then end
    // the streams so the server can finish closing.
    const drained = sseManager
      .stop(sseDrainMs)
      .catch(() => undefined)
      .then(() => sseManager.closeConnections())
      .catch(() => undefined)
      // Every page also holds a /ws socket through the orchestrator proxy (and
      // may be streaming a proxied chat or analysis response); end those too.
      .then(() => closeProxyConnections?.())
      .catch(() => undefined)
      // A browser keeps its socket open (keep-alive) after the stream ends, and
      // server.close() waits for it; close the sockets that are now idle.
      .then(() => server.closeIdleConnections?.());
    void Promise.all([closed, drained]).then(() => exit(0));
  };
}
