/**
 * How long the TUI waits for `Orchestrator.stop()` before it unmounts anyway.
 * stop() is itself bounded (tick drain, maintenance drain, webhook drain); this
 * only cuts off a teardown that hangs.
 */
export const TUI_STOP_TIMEOUT_MS = 60_000;

/**
 * Quit the TUI: await the orchestrator's stop(), bounded by `timeoutMs`, and only
 * then unmount (`exit`). Calling `exit` right after a bare `stop()` let the
 * process exit (the CLI exits once the TUI unmounts) before stop() got past its
 * first await, so the rest of the teardown never ran. Never throws; `exit` is
 * always called exactly once.
 */
export async function quitDashboard(
  orchestrator: { stop(): Promise<void> },
  exit: () => void,
  timeoutMs: number = TUI_STOP_TIMEOUT_MS
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.resolve()
        .then(() => orchestrator.stop())
        .catch(() => undefined),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, timeoutMs);
        timer.unref?.();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    exit();
  }
}
