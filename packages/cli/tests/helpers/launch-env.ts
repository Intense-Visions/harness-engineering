/**
 * Tests confirm a non-default IV Work host the way a person does: through the
 * environment harness was LAUNCHED with. Core reads that from a global slot the
 * bins fill before any `.env` load (`vi.stubEnv('IVWORK_URL', …)` no longer
 * confirms anything, by design). Returns a function that restores the slot.
 */
const SLOT = Symbol.for('harness-engineering.launch-env');

export function launchWithIvWorkUrl(url: string | undefined): () => void {
  const holder = globalThis as Record<symbol, unknown>;
  const previous = holder[SLOT];
  holder[SLOT] = Object.freeze({ IVWORK_URL: url });
  return () => {
    holder[SLOT] = previous;
  };
}
