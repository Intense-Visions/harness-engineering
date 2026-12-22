import type { ReviewMoment } from '@harness-engineering/types';

/**
 * Where review output lives (spec "Artifact layout"). Every review writes one directory holding
 * `receipt.json` and one findings file per reviewer:
 *   session:    <sessionDir>/reviews/<moment>-<phase>/     (phase-0, phase-1, final-all)
 *   standalone: <projectRoot>/.harness/reviews/<branch>-<head sha>/
 */
export const REVIEWS_DIRNAME = 'reviews';
export const REVIEW_RECEIPT_FILENAME = 'receipt.json';
export const FINAL_REVIEW_LABEL = 'final-all';

/**
 * A review directory name inside a session: `final-all`, or `phase-N` with N a non-negative
 * integer written without leading zeros (at most nine digits). Nothing else is a session review.
 */
export const SESSION_REVIEW_LABEL = /^(?:final-all|phase-(?:0|[1-9][0-9]{0,8}))$/;

/**
 * A standalone review directory name: `<branch>-<head sha>`, the branch with each run of
 * characters outside `[A-Za-z0-9._-]` replaced by `-`, cut to fit, then stripped of leading and
 * trailing `-` and `.`, and `branch` when nothing is left (harness-code-review), at most 200
 * characters in all. It accepts more than the rule produces: any branch part that does not start
 * with `-` or `.` (a trailing `-` or `.`, as a cut without the strip leaves, is accepted), so a
 * directory named a little off the rule is still recorded under its own name.
 */
export const STANDALONE_REVIEW_LABEL = /^(?=.{42,200}$)[A-Za-z0-9_][A-Za-z0-9._-]*-[0-9a-f]{40}$/;

/** N of a session review label `phase-N` (SESSION_REVIEW_LABEL); undefined for any other name. */
export function phaseOfReviewLabel(label: string): number | undefined {
  return SESSION_REVIEW_LABEL.test(label) && label !== FINAL_REVIEW_LABEL
    ? Number(label.slice('phase-'.length))
    : undefined;
}

/**
 * The moment a review directory's place states. The session layout is tested first: a directory
 * `sessions/<slug>/reviews/<label>` is that session's `final-all` or `phase-<N>` review whatever
 * the slug is, so a session whose slug is `.harness` cannot turn its final review into a
 * standalone one. Then `.harness/reviews/<name>` is a standalone review, and a bare `final-all`
 * or `phase-<N>` the final or a phase review. undefined: the place does not say.
 */
export function reviewMomentOfDir(dir: string): ReviewMoment | undefined {
  const labelMoment = (label: string): ReviewMoment =>
    label === FINAL_REVIEW_LABEL ? 'final' : 'phase';
  if (sessionDirOfReviewDir(dir) !== undefined) return labelMoment(lastSegments(dir)[0] ?? '');
  const [label = '', parent, grand] = lastSegments(dir);
  if (parent === REVIEWS_DIRNAME && grand === '.harness') return 'standalone';
  return SESSION_REVIEW_LABEL.test(label) ? labelMoment(label) : undefined;
}

/**
 * Whether `dir` is a review directory of the layout, by its place alone: a session's `phase-N`
 * or `final-all` under `.harness/sessions/<slug>/reviews/`, or a standalone review directly under
 * `.harness/reviews/`. Anything else (the repository top, a source directory) is not, so a caller
 * that moves a review's files never moves those of another directory.
 */
export function isReviewDirectory(dir: string): boolean {
  const [label = '', reviews, slugOrHarness, sessions, harness] = lastSegments(dir);
  if (reviews !== REVIEWS_DIRNAME || label === '') return false;
  if (slugOrHarness === '.harness') return true;
  return sessions === 'sessions' && harness === '.harness' && SESSION_REVIEW_LABEL.test(label);
}

/** The path's segments, last first, on either separator. */
function lastSegments(dir: string): string[] {
  return dir
    .split(/[\\/]+/)
    .filter(Boolean)
    .reverse();
}

/**
 * The session directory a review directory belongs to (`<sessionDir>/reviews/<label>` with
 * `<sessionDir>` under `sessions/`), or undefined when it is not inside a session.
 */
export function sessionDirOfReviewDir(dir: string): string | undefined {
  const parts = dir.replace(/[\\/]+$/, '').split(/[\\/]+/);
  const [label = '', reviews, , sessions] = [...parts].reverse();
  if (reviews !== REVIEWS_DIRNAME || sessions !== 'sessions' || !SESSION_REVIEW_LABEL.test(label)) {
    return undefined;
  }
  return dir.replace(/[\\/]+$/, '').slice(0, -(label.length + REVIEWS_DIRNAME.length + 2));
}

/**
 * The review label a directory gives a review of `moment`: its own name, when that name is a
 * valid label for the moment (`phase-N`, `final-all`, STANDALONE_REVIEW_LABEL). undefined
 * otherwise: the label is never taken from anywhere else.
 */
export function reviewLabelOfDir(dir: string, moment: ReviewMoment): string | undefined {
  const [name = ''] = lastSegments(dir);
  if (moment === 'standalone') return STANDALONE_REVIEW_LABEL.test(name) ? name : undefined;
  const fits =
    SESSION_REVIEW_LABEL.test(name) && (name === FINAL_REVIEW_LABEL) === (moment === 'final');
  return fits ? name : undefined;
}

/** Which review a receipt is expected to be, and where that comes from. */
export type ExpectedMoment =
  | { status: 'known'; moment: ReviewMoment }
  /** The directory and the caller both state a moment and they differ. The gate fails on it. */
  | { status: 'conflict'; directory: ReviewMoment; stated: ReviewMoment }
  | { status: 'unknown' };

/**
 * The one precedence rule for a review's moment (spec D11): the directory decides. What the
 * caller states (`--moment`, the MCP `moment` argument) counts only where the directory states
 * nothing, and a caller that contradicts the directory is a conflict, never an override.
 */
export function expectedReviewMoment(dir: string, stated?: ReviewMoment): ExpectedMoment {
  const directory = reviewMomentOfDir(dir);
  if (directory === undefined) {
    return stated === undefined ? { status: 'unknown' } : { status: 'known', moment: stated };
  }
  if (stated !== undefined && stated !== directory)
    return { status: 'conflict', directory, stated };
  return { status: 'known', moment: directory };
}

/** The review label of a moment, or undefined when the phase is not a safe path segment. */
export function reviewLabel(
  moment: 'phase' | 'final',
  phase?: string | number
): string | undefined {
  const label = moment === 'final' ? FINAL_REVIEW_LABEL : `phase-${phase ?? ''}`;
  return SESSION_REVIEW_LABEL.test(label) ? label : undefined;
}

/** Sort order for stamp rows: phases in numeric order, then the final review, then the rest. */
export function compareReviewLabels(a: string, b: string): number {
  const rank = (label: string): [number, number] => {
    const phase = phaseOfReviewLabel(label);
    if (phase !== undefined) return [0, phase];
    return [label === FINAL_REVIEW_LABEL ? 1 : 2, 0];
  };
  const [ga, na] = rank(a);
  const [gb, nb] = rank(b);
  if (ga !== gb) return ga - gb;
  if (na !== nb) return na - nb;
  return a < b ? -1 : a > b ? 1 : 0;
}
