import type { ServerResponse } from 'node:http';

/**
 * Resolve the instant the handler calls `res.end()` (#1870), bounded so a
 * genuine hang fails loudly instead of timing out the suite. This replaces a
 * fixed sleep that guessed how long the async handler would take: a loaded
 * runner can outlast any guess, and then the assertion reads a response that
 * was never written.
 */
const RESPONSE_END_TIMEOUT_MS = 10_000;

export function endedSignal(res: ServerResponse): () => Promise<void> {
  let markEnded: () => void = () => {};
  const ended = new Promise<void>((resolve) => {
    markEnded = resolve;
  });
  const inner = res.end.bind(res);
  res.end = ((...args: unknown[]) => {
    const out = (inner as (...a: unknown[]) => ServerResponse)(...args);
    markEnded();
    return out;
  }) as typeof res.end;
  return async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        ended,
        new Promise<never>((_resolve, reject) => {
          timer = setTimeout(
            () =>
              reject(
                new Error(`handler did not end the response within ${RESPONSE_END_TIMEOUT_MS}ms`)
              ),
            RESPONSE_END_TIMEOUT_MS
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };
}
