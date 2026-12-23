// packages/core/src/hooks/canary-review-hooks.ts
//
// Canary auto-wiring at REVIEW / FINAL_REVIEW (issue #1482).
//
// Harness already detects whether canary is present (the `canary_probe` MCP
// tool, backed by `CanaryAdapter.probe()`, returns `status: "available"`), and
// the `skillHooks` framework already gives every review moment a dispatch path
// for additional review skills. This module bridges the two: when canary is
// present, autopilot's REVIEW and FINAL_REVIEW stages run canary's deterministic
// test detectors ALONGSIDE (never replacing) `harness-code-reviewer`, reusing the
// exact `skillHooks` dispatch/context machinery — no per-project config required.
//
// FORWARD-WIRED / GRACEFUL-SKIP CONTRACT (the crux, do not regress):
//   The four detectors are harness-OPTIMISTIC defaults. They are NOT guaranteed
//   to be installed, so a canary default whose skill is not installed is
//   SILENTLY SKIPPED (reported in the denominator), NEVER a hard halt. Each
//   detector auto-lights-up if/when canary ships it.
//
//   NOTE: canary shipped all four as of 7.2.0. This comment previously said
//   canary 5.12.0 ships NONE of them, which stopped being true and made a
//   silent 0/4 look like the documented expected state rather than the name
//   mismatch it actually was (see `bareSkillName`). Do not restate a canary
//   version here as though it were current; availability is an INPUT, and the
//   denominator is what tells you what really ran.
//   This is the opposite of a USER-declared `skillHooks` entry: a user's typo
//   MUST hard-halt (false-green protection). The distinction is drawn HERE by
//   resolve-and-filter — a canary default is only emitted when its skill is
//   reported available; the consuming skill therefore never has to hard-halt on
//   a canary default (it filtered out the missing ones already), while it keeps
//   hard-halting on unresolvable USER hooks from `resolveSkillHooks`.
//
// Availability is supplied BY THE CALLER (the consuming skill knows its installed
// skill catalog). This keeps the module PURE and IO-free, exactly like
// `skill-lifecycle.ts` — presence AND availability are inputs, not probes. When
// availability is unknown (undefined), a detector is treated as NOT installed and
// skipped: the safe default is "wire nothing extra", never "wire an optimistic
// default that then hard-halts".
//
// SECOND HOST. `harness-code-review` wires the same planner at its own event,
// `after:mechanical` (see CANARY_REVIEW_EVENTS_BY_HOST). `harness-pre-commit-review`
// is left out on purpose: a pre-commit check stays fast.

import {
  bareSkillName,
  declaredSkillNames,
  makeAvailabilityPredicate,
  type SkillAvailability,
} from './skill-availability';
import { defaultBlocking, resolveSkillHooks } from './skill-lifecycle';
import type { NormalizedHook, SkillHooksConfigHolder } from './skill-lifecycle';

/**
 * Canary's DETERMINISTIC test detectors, in dispatch order. Each finds a
 * distinct, non-overlapping defect class, so merging their findings needs no
 * dedup:
 *
 * - `canary-savant`     — order dependence: shared-state leakage between tests.
 * - `canary-blackhawk`  — temporal dependence: wall-clock, timezone, DST, Feb 29.
 * - `canary-katana`     — tests deleted or newly skipped by a change (diff-aware,
 *                         the archetypal review-stage check).
 * - `canary-cassandra`  — vacuous tests: assertions that cannot fail.
 *
 * These are the SPECIFIC deterministic detectors named by issue #1482. They are
 * FORWARD-WIRED: each activates automatically once canary ships it and it reports
 * as installed. Canary ships all four as of 7.2.0.
 */
export const CANARY_REVIEW_DETECTORS = [
  'canary-savant',
  'canary-blackhawk',
  'canary-katana',
  'canary-cassandra',
] as const;

/**
 * The autopilot events at which canary detectors auto-wire. Exactly the two
 * review moments — REVIEW (per-phase) and FINAL_REVIEW (cross-phase). Both
 * tokenize to a `review` moment, so {@link defaultBlocking} makes the wired
 * detector hooks blocking, matching the built-in review gate.
 */
export const CANARY_REVIEW_EVENTS = ['after:REVIEW', 'after:FINAL_REVIEW'] as const;

/** The host skill whose review events are {@link CANARY_REVIEW_EVENTS}. */
export const CANARY_REVIEW_HOST_SKILL = 'harness-autopilot';

/**
 * Which event each host skill wires the detectors at. The events are disjoint,
 * so an event alone identifies its host.
 *
 * `after:mechanical` does not tokenize to a review moment, so
 * {@link defaultBlocking} makes the detectors ADVISORY in a code review, where
 * they run before the reviewers. A project that wants one to block declares it.
 */
export const CANARY_REVIEW_EVENTS_BY_HOST = {
  [CANARY_REVIEW_HOST_SKILL]: CANARY_REVIEW_EVENTS,
  'harness-code-review': ['after:mechanical'],
} as const satisfies Record<string, readonly string[]>;

/**
 * Re-exported from `./skill-availability` so every existing importer of this
 * module keeps working. The type is DEFINED there, beside the predicate that
 * consumes it.
 */
export type { SkillAvailability };

/** Why canary's default detectors did not wire. */
export type CanarySkipReason = 'not-installed' | 'no-test-files';

/**
 * The outcome of resolving canary's default detectors at a review event: which
 * are WIRED (installed → ready to dispatch, blocking per the event), which are SKIPPED
 * (with `skipReason`, no hard halt), and the full EXPECTED set (the
 * denominator the consuming skill reports, e.g. "2/4 detectors ran, 2 skipped:
 * not installed").
 */
export interface CanaryReviewDetectorPlan {
  wired: NormalizedHook[];
  skipped: string[];
  /** Why every entry of `skipped` was skipped. Absent when nothing was. */
  skipReason?: CanarySkipReason;
  expected: readonly string[];
}

function isCanaryReviewEvent(event: string): boolean {
  // Matched case-sensitively against the canonical keys documented in each
  // host's SKILL.md.
  return Object.values<readonly string[]>(CANARY_REVIEW_EVENTS_BY_HOST).some((events) =>
    events.includes(event)
  );
}

/** True only for an event the given host actually wires. */
function hostWiresCanaryAt(hostSkill: string, event: string): boolean {
  if (!Object.hasOwn(CANARY_REVIEW_EVENTS_BY_HOST, hostSkill)) return false;
  return (CANARY_REVIEW_EVENTS_BY_HOST as Record<string, readonly string[]>)[hostSkill]!.includes(
    event
  );
}

/**
 * A path that may hold a test, the only thing the detectors judge. Deliberately
 * loose, and wider than craft's test patterns (it covers PHP, Ruby and Cypress
 * layouts): a false match costs one deterministic scan, while a miss would drop
 * all four detectors from a review that needed them.
 */
const MAY_HOLD_TESTS = /test|spec|e2e|cypress/i;

/**
 * The plugin qualification canary's own catalog uses for its skills.
 * `canary:canary-cassandra` is the form harness already dispatches elsewhere
 * (see `harness-test-advisor`, which calls `canary:canary-review-test`).
 */
const CANARY_SKILL_PREFIX = 'canary:';

/**
 * Every form a catalog is known to report a canary detector under, for the one
 * availability shape we cannot enumerate.
 *
 * A Set or array is normalized by {@link bareSkillName}, so qualification depth
 * is irrelevant there. A PREDICATE can only be probed, which makes this list the
 * actual coverage: a form missing here answers false and the detector is silently
 * skipped — the original 0/4 defect surviving in a single shape.
 *
 * The deep form is not hypothetical. A live Claude Code catalog reports
 * `canary:skills:claude-code:canary-cassandra:canary-cassandra`, so a predicate
 * backed by it matches neither the bare name nor the two-segment form.
 */
const CANARY_SKILL_PROBE_FORMS: readonly ((skill: string) => string)[] = [
  (skill) => skill,
  (skill) => `${CANARY_SKILL_PREFIX}${skill}`,
  (skill) => `${CANARY_SKILL_PREFIX}skills:claude-code:${skill}:${skill}`,
];

/**
 * Plan canary's default detectors at `event`, given canary presence and which
 * skills are installed. Partitions {@link CANARY_REVIEW_DETECTORS} into `wired`
 * (installed → `skill` hooks, blocking per the event) and `skipped` (not installed → dropped
 * without a hard halt), and reports the `expected` denominator.
 *
 * - `canaryPresent === false` ⇒ empty plan (canary absent = today's behavior).
 * - `event` not a canary review event ⇒ empty plan (detectors wire ONLY at the
 *   events in {@link CANARY_REVIEW_EVENTS_BY_HOST}).
 * - `changedFiles` given and none may hold a test ⇒ every detector is skipped as
 *   `no-test-files`. When it is omitted the diff is unknown and nothing is
 *   scoped out.
 * - otherwise ⇒ every detector reported available is wired; the rest are skipped.
 */
export function planCanaryReviewDetectors(
  canaryPresent: boolean,
  event: string,
  availableSkills?: SkillAvailability,
  changedFiles?: readonly string[]
): CanaryReviewDetectorPlan {
  if (!canaryPresent || !isCanaryReviewEvent(event)) {
    return { wired: [], skipped: [], expected: [] };
  }
  if (changedFiles && !changedFiles.some((file) => MAY_HOLD_TESTS.test(file))) {
    return {
      wired: [],
      skipped: [...CANARY_REVIEW_DETECTORS],
      skipReason: 'no-test-files',
      expected: CANARY_REVIEW_DETECTORS,
    };
  }
  const blocking = defaultBlocking(event);
  const isInstalled = makeAvailabilityPredicate(availableSkills, CANARY_SKILL_PROBE_FORMS);
  const wired: NormalizedHook[] = [];
  const skipped: string[] = [];
  for (const skill of CANARY_REVIEW_DETECTORS) {
    if (isInstalled(skill)) {
      wired.push({ type: 'skill', skill, blocking });
    } else {
      skipped.push(skill);
    }
  }
  return {
    wired,
    skipped,
    ...(skipped.length > 0 && { skipReason: 'not-installed' as const }),
    expected: CANARY_REVIEW_DETECTORS,
  };
}

/**
 * The canary detector hooks that auto-wire at `event` when canary is present AND
 * the detector's skill is installed. A convenience over
 * {@link planCanaryReviewDetectors} that returns just the dispatchable `wired`
 * hooks. Not-installed detectors are silently skipped (see the module contract);
 * use {@link planCanaryReviewDetectors} when you also need the skipped list for
 * the denominator report.
 */
export function resolveCanaryReviewHooks(
  canaryPresent: boolean,
  event: string,
  availableSkills?: SkillAvailability
): NormalizedHook[] {
  return planCanaryReviewDetectors(canaryPresent, event, availableSkills).wired;
}

/**
 * The EFFECTIVE review hooks for `skillName` at `event`: the project's configured
 * `skillHooks` (via {@link resolveSkillHooks}) FOLLOWED BY the INSTALLED canary
 * detector defaults ({@link planCanaryReviewDetectors}) when canary is present.
 *
 * Ordering: configured hooks first (a project's explicit intent leads), installed
 * canary defaults appended. A canary default whose detector name is ALREADY
 * DECLARED at this event is dropped — the project's explicit entry wins. Dedup is
 * against the RAW declared names (including `enabled: false` entries), so a
 * project can override a detector's `blocking` by re-declaring it, OR park it
 * entirely with `enabled: false`; either way the auto-wired default never
 * re-appears. Configured non-`skill` hooks (`prompt`/`command`) and non-detector
 * `skill` hooks are always preserved.
 *
 * A canary default whose skill is NOT installed is never emitted here (it is
 * skipped, not hard-halted). This is what makes the feature forward-wired and
 * keeps hard-halt semantics exclusive to unresolvable USER-declared hooks (which
 * flow through `resolveSkillHooks` unchanged).
 *
 * When canary is absent this returns exactly `resolveSkillHooks(...)` — so a
 * project without canary sees no behavioral change (no regression).
 */
export function resolveReviewHooksWithCanary(
  config: SkillHooksConfigHolder | null | undefined,
  skillName: string,
  event: string,
  opts: {
    canaryPresent: boolean;
    availableSkills?: SkillAvailability;
    changedFiles?: readonly string[];
  }
): NormalizedHook[] {
  const configured = resolveSkillHooks(config, skillName, event);

  // Canary defaults only attach where the host wires them; a different host skill
  // or another host's event never gains canary detectors.
  if (!hostWiresCanaryAt(skillName, event)) return configured;

  const { wired } = planCanaryReviewDetectors(
    opts.canaryPresent,
    event,
    opts.availableSkills,
    opts.changedFiles
  );
  if (wired.length === 0) return configured;

  // Dedup on the BARE name so a project's declaration wins whether it was written
  // bare (`canary-cassandra`) or plugin-qualified (`canary:canary-cassandra`).
  // Without this the qualified form fails to match the default and the detector is
  // dispatched twice — the same name mismatch as the availability lookup, one layer
  // down, and it also silently defeats the `enabled: false` opt-out.
  const declared = new Set<string>();
  for (const name of declaredSkillNames(config, skillName, event)) {
    declared.add(bareSkillName(name));
  }
  const additions = wired.filter(
    (hook) => hook.type === 'skill' && !declared.has(bareSkillName(hook.skill))
  );
  return [...configured, ...additions];
}
