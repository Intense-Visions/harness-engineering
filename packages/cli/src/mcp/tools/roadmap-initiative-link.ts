/**
 * The IV Work link check for `manage_roadmap` `add` and `update`
 * (docs/changes/roadmap-evidence-reporter/proposal.md § manage_roadmap).
 *
 * Only when `roadmap.evidence` is configured: an Initiative given as `F-12`,
 * `IV-123`, `ivwork:F-12` or `ivwork:IV-123` is resolved through IV Work's link
 * check and stored as `ivwork:F-<n>`, the one form a row holds.
 *
 * - Found: stored, and the answer names the feature.
 * - Not visible to the credential: the rest of the write goes through and the
 *   link is left as it was, with a note saying why.
 * - IV Work can't be asked (unreachable, not signed in, another workspace): an
 *   `F-<n>` is stored unchecked with a warning; an issue key can't be resolved,
 *   so the write is refused.
 *
 * Without the config, with another kind, or for a value that isn't a ref at
 * all, the value passes through unchanged to the shape check.
 */
import {
  createIvWorkContext,
  isIvworkFeatureRef,
  ivworkLinkInput,
  ivworkSafeText,
  IVWORK_KIND,
} from '@harness-engineering/core';
import type { EvidenceDeps, IvWorkFeatureRef } from '@harness-engineering/core';

/** How long the link check may hold up a write. */
const LINK_CHECK_TIMEOUT_MS = 5000;

export type InitiativeLinkOutcome =
  /** Write `initiative` (`undefined`: leave the row's link as it is). */
  | { kind: 'write'; initiative: string | null | undefined; note: string | null }
  /** Refuse the whole write with this message. */
  | { kind: 'refuse'; message: string };

const FEATURE_REF_RE = /^F-[1-9][0-9]{0,6}$/;

/**
 * `work(signal)`, bounded by `ms`: at the limit the signal aborts (so the
 * request is dropped and holds nothing open) and the call rejects.
 */
function withTimeout<T>(work: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`no answer within ${ms / 1000} s`));
    }, ms);
    timer.unref?.();
  });
  return Promise.race([work(controller.signal), limit]).finally(() => clearTimeout(timer));
}

function linkedNote(feature: IvWorkFeatureRef): string {
  const title = ivworkSafeText(feature.title);
  const key = ivworkSafeText(feature.key);
  const line = `Linked to IV Work ${feature.ref} (${key}): "${title}".`;
  if (feature.canReport) return line;
  return (
    `${line} Warning: this credential may not report on ${feature.ref}; ` +
    'its evidence will be refused until the credential covers it.'
  );
}

/** Resolve `value` for `action`; see the module comment. */
export async function resolveInitiativeLink(
  projectRoot: string,
  action: string,
  value: unknown,
  deps: EvidenceDeps = {}
): Promise<InitiativeLinkOutcome> {
  const passThrough: InitiativeLinkOutcome = {
    kind: 'write',
    initiative: value as string | null | undefined,
    note: null,
  };
  if (action !== 'add' && action !== 'update') return passThrough;
  if (typeof value !== 'string' || value === '') return passThrough;

  const input = ivworkLinkInput(value);
  const namesIvwork = value.startsWith(`${IVWORK_KIND}:`);
  if (input === null && !namesIvwork) return passThrough;

  const ctx = createIvWorkContext(projectRoot, deps);
  // No config (or a config the reporter already refuses): no link check.
  if (!ctx.ok || ctx.value === null) return passThrough;

  if (input === null) {
    return {
      kind: 'refuse',
      message:
        `Error: initiative "${value}" isn't an IV Work feature; use ivwork:F-<n> ` +
        '(or an issue key such as IV-123, which is looked up); nothing written',
    };
  }

  let feature: IvWorkFeatureRef | null;
  try {
    const sink = ctx.value.sink;
    feature = await withTimeout(
      (signal) => sink.linkCheck(input, { signal }),
      LINK_CHECK_TIMEOUT_MS
    );
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    if (FEATURE_REF_RE.test(input)) {
      return {
        kind: 'write',
        initiative: `${IVWORK_KIND}:${input}`,
        note: `Warning: couldn't check ${input} with IV Work (${why}); it was stored unchecked.`,
      };
    }
    return {
      kind: 'refuse',
      message:
        `Error: couldn't resolve "${input}" in IV Work (${why}); nothing written. ` +
        'Use the feature ref (F-<n>) or try again.',
    };
  }

  if (feature === null) {
    return {
      kind: 'write',
      initiative: undefined,
      note:
        `IV Work has no feature "${input}" that this credential can see, so the row was ` +
        'not linked; the rest of the change was saved.',
    };
  }
  // The ref is the server's answer, and it lands in a committed file: store it
  // only in the one form a row may hold (`ivwork:F-<n>`).
  if (!isIvworkFeatureRef(feature.ref)) {
    return {
      kind: 'refuse',
      message:
        `Error: IV Work answered "${input}" with a feature ref that isn't F-<n> ` +
        `("${ivworkSafeText(String(feature.ref)).slice(0, 40)}"); nothing written`,
    };
  }
  return { kind: 'write', initiative: `${IVWORK_KIND}:${feature.ref}`, note: linkedNote(feature) };
}
