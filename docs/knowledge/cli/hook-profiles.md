---
type: business_rule
domain: cli
tags: [hooks, profiles, safety, automation, events]
related: [HookProfile]
---

# Hook Profile Safety Tiers

Hook profiles implement a tiered safety system for Claude Code automation, controlling which hooks fire at each event. The valid profile values are defined by the `HookProfile` type (`'minimal' | 'standard' | 'strict'`) in `packages/cli/src/hooks/profiles.ts`.

## Profile Tiers

- **Minimal** — Safety floor: `block-no-verify` (prevents Bash execution without verification)
- **Standard** (default) — Adds: `protect-config` (guards config edits), `quality-warner` (warns on post-edit format/lint issues; never blocks), `pre-compact-state` (preserves state before compaction), `adoption-tracker`, `telemetry-reporter`
- **Strict** — Adds: `strict-quality-gate` (blocks with exit 2 on real format/lint violations; fails open on infra errors), `cost-tracker` (monitors token spend), `sentinel-pre`/`sentinel-post` (comprehensive security scanning)

## Cumulative Rule

Profiles are ordered and cumulative. Moving from minimal to standard to strict adds hooks without removing any. Higher profiles always include all lower-profile hooks.

## Event System

Hooks are event-driven with pattern-based matchers:

- **PreToolUse** — Before a tool executes (pattern matches tool name, e.g., "Bash", "Write|Edit")
- **PostToolUse** — After a tool completes
- **PreCompact** — Before context compaction
- **Stop** — On session end

## When a Hook Cannot Start

Hooks split into guards and observers by what happens when no Node.js 22 or later is found:

- **Guards** (`PreToolUse`) fail closed: the call is blocked, with a recovery command.
- **Observers** (`PostToolUse`, `Stop`) let the work continue and tell the user once per session.
- **Silent observers** (`PreCompact`, the Gemini CLI and Cursor triggers) let the work continue.

Each case is recorded in `.harness/metrics/hook-launch-failures.jsonl`, up to 1 MB, unless the
launcher itself is missing or damaged. `hookLaunchKind` in
`profiles.ts` maps an event to its kind, and `launch-hook.sh` applies it.

## Implementation

Each hook is a JavaScript file in `/hooks/` (e.g., `block-no-verify.js`). Hooks declare their event trigger, matcher pattern (regex or `*` for all tools), and minimum profile tier. The hook system resolves which hooks apply by filtering on the active profile.
