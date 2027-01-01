/**
 * Hook profile definitions.
 *
 * Profiles are additive: each higher tier includes all hooks from lower tiers.
 * - minimal: safety floor — block-no-verify and autonomy-guard (blocks agent raises of
 *   trusted autonomy and agent writes to ~/.harness autonomy state, D16)
 * - standard: + protect-config, quality-warner (quality gates warn, never block),
 *   pre-compact-state, adoption-tracker, telemetry-reporter, session-retrospect
 *   (opt-in, off by default), plus the security floor: sentinel-pre (exit-2 blocks
 *   a destructive op in an already-tainted session — the same safety-floor class as
 *   block-no-verify) and sentinel-post (detection only; always exit 0, never
 *   blocks). Quality gates warn-never-block here. (default)
 * - strict: + strict-quality-gate (blocks on quality violations), cost-tracker
 */

export type HookProfile = 'minimal' | 'standard' | 'strict';

export interface HookScript {
  /** Script filename without .js extension */
  name: string;
  /** Claude Code hook event */
  event: 'PreToolUse' | 'PostToolUse' | 'PreCompact' | 'Stop';
  /** Tool matcher pattern */
  matcher: string;
  /** Minimum profile tier that includes this hook */
  minProfile: HookProfile;
}

export const HOOK_SCRIPTS: HookScript[] = [
  { name: 'block-no-verify', event: 'PreToolUse', matcher: 'Bash', minProfile: 'minimal' },
  {
    name: 'autonomy-guard',
    event: 'PreToolUse',
    matcher: 'Bash|Write|Edit|MultiEdit',
    minProfile: 'minimal',
  },
  { name: 'protect-config', event: 'PreToolUse', matcher: 'Write|Edit', minProfile: 'standard' },
  { name: 'quality-warner', event: 'PostToolUse', matcher: 'Edit|Write', minProfile: 'standard' },
  { name: 'pre-compact-state', event: 'PreCompact', matcher: '*', minProfile: 'standard' },
  { name: 'adoption-tracker', event: 'Stop', matcher: '*', minProfile: 'standard' },
  { name: 'telemetry-reporter', event: 'Stop', matcher: '*', minProfile: 'standard' },
  { name: 'session-retrospect', event: 'Stop', matcher: '*', minProfile: 'standard' },
  {
    name: 'strict-quality-gate',
    event: 'PostToolUse',
    matcher: 'Edit|Write',
    minProfile: 'strict',
  },
  { name: 'cost-tracker', event: 'Stop', matcher: '*', minProfile: 'strict' },
  { name: 'sentinel-pre', event: 'PreToolUse', matcher: '*', minProfile: 'standard' },
  { name: 'sentinel-post', event: 'PostToolUse', matcher: '*', minProfile: 'standard' },
];

/**
 * What `launch-hook.sh` does when no working Node.js is found.
 * - block: a guard; exit 2 so the host blocks the call
 * - notify: tell the user once per session, let the work continue
 * - record: let the work continue without a message: Claude Code discards one from
 *   PreCompact, and the per-agent triggers are not Claude Code hooks
 */
export type HookLaunchKind = 'block' | 'notify' | 'record';

const LAUNCH_KIND: Record<HookScript['event'], HookLaunchKind> = {
  PreToolUse: 'block',
  PostToolUse: 'notify',
  Stop: 'notify',
  PreCompact: 'record',
};

/** Launch kind of a hook script. Scripts outside HOOK_SCRIPTS (the per-agent ones) record. */
export function hookLaunchKind(name: string): HookLaunchKind {
  const script = HOOK_SCRIPTS.find((h) => h.name === name);
  return script ? LAUNCH_KIND[script.event] : 'record';
}

const PROFILE_ORDER: HookProfile[] = ['minimal', 'standard', 'strict'];

function hooksForProfile(profile: HookProfile): string[] {
  const profileIndex = PROFILE_ORDER.indexOf(profile);
  return HOOK_SCRIPTS.filter((h) => PROFILE_ORDER.indexOf(h.minProfile) <= profileIndex).map(
    (h) => h.name
  );
}

export const PROFILES: Record<HookProfile, string[]> = {
  minimal: hooksForProfile('minimal'),
  standard: hooksForProfile('standard'),
  strict: hooksForProfile('strict'),
};
