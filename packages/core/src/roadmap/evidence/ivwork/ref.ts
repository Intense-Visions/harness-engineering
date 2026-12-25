/**
 * Strict handling of `ivwork` Initiative refs (the #1843 External-ID
 * discipline): a row's `- **Initiative:** ivwork:F-12` is untrusted input from a
 * file anyone can propose a change to. It is checked when it is read and again
 * at the sink, where a request path is built only from an encoded, re-checked
 * segment.
 */
import { IVWORK_FEATURE_REF_RE, IVWORK_PATH_REF_RE } from '../types';

/** The Initiative kind this sink reads. */
export const IVWORK_KIND = 'ivwork';

/** The only Initiative value the `ivwork` sink sends: `ivwork:F-<n>`. */
export const IVWORK_INITIATIVE_RE = /^ivwork:F-[1-9][0-9]{0,6}$/;

/** What a row's Initiative means to this sink: a ref to send, or why it can't be sent. */
export type RefOutcome = { ok: true; ref: string } | { ok: false; reason: string };

/**
 * `ivwork:F-12` → `F-12`. Anything else that names the kind is a reason the row
 * can't be sent (an issue key such as `ivwork:IV-123` must be turned into its
 * `F-<n>` by the link check before it is stored).
 */
export function ivworkRefOf(initiative: string): RefOutcome {
  if (IVWORK_INITIATIVE_RE.test(initiative)) {
    return { ok: true, ref: initiative.slice(IVWORK_KIND.length + 1) };
  }
  return {
    ok: false,
    reason: 'an ivwork Initiative must be ivwork:F-<n> (a feature ref, e.g. ivwork:F-12)',
  };
}

/**
 * The link check's path segment for a ref the person typed (`F-12` or an issue
 * key such as `IV-123`), re-checked at the sink. Refuses anything else, so no
 * `.`, `..`, `/`, `?`, `#`, whitespace or lone surrogate can reach a URL.
 */
export function ivworkFeaturePath(ref: string): string {
  if (typeof ref !== 'string' || !IVWORK_PATH_REF_RE.test(ref)) {
    throw new RangeError('not a feature ref or issue key (expected F-<n> or a key such as IV-123)');
  }
  return `/v1/features/${encodeURIComponent(ref)}`;
}

/** True when `ref` is a canonical feature ref (`F-12`). */
export function isIvworkFeatureRef(ref: string): boolean {
  return typeof ref === 'string' && IVWORK_FEATURE_REF_RE.test(ref);
}

/**
 * What a person typed as an Initiative value for this sink, as the link check's
 * input: `ivwork:F-12`, `F-12`, `ivwork:IV-123` or `IV-123` → the ref; else null.
 */
export function ivworkLinkInput(value: string): string | null {
  if (typeof value !== 'string') return null;
  const bare = value.startsWith(`${IVWORK_KIND}:`) ? value.slice(IVWORK_KIND.length + 1) : value;
  return IVWORK_PATH_REF_RE.test(bare) ? bare : null;
}
