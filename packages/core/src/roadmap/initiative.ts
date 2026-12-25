/**
 * The optional `- **Initiative:** <kind>:<ref>` roadmap row field: the
 * product-level initiative a row serves, read by evidence reporters
 * (docs/changes/roadmap-evidence-reporter/proposal.md).
 *
 * The value is tracker-neutral so any reporter can use it: a lower-case kind of
 * 2–20 characters, a colon, and a ref of 1–64 characters drawn from a small,
 * URL-safe alphabet. A sink narrows it further (the `ivwork` sink accepts only
 * `ivwork:F-<n>`).
 *
 * Like an External-ID it is untrusted input: it arrives verbatim from roadmap
 * files and tracker bodies that anyone can propose a change to. It is checked
 * here at parse and again at each sink, which builds its request path only from
 * encoded, re-checked segments (the #1843 discipline). This shape keeps out
 * whitespace, `?`, `#` and every other character that could steer a URL, but it
 * admits `.` and `/` for refs that need them, so a sink must still refuse dot
 * segments and slashes itself.
 */

/** The one regex that defines the Initiative shape. */
export const INITIATIVE_PATTERN = /^[a-z][a-z0-9-]{1,19}:[A-Za-z0-9._/-]{1,64}$/;

/** True when `value` is a well-formed `<kind>:<ref>` Initiative. */
export function isValidInitiative(value: string): boolean {
  return INITIATIVE_PATTERN.test(value);
}

/** The sentence used wherever a malformed Initiative is refused. */
export const INITIATIVE_SHAPE_HINT =
  'expected <kind>:<ref>, a lower-case kind of 2-20 characters and a ref of 1-64 letters, ' +
  'digits, ".", "_", "/" or "-" (e.g. ivwork:F-12)';
