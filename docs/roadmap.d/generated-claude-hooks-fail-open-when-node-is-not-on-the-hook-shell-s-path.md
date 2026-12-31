---
slug: "generated-claude-hooks-fail-open-when-node-is-not-on-the-hook-shell-s-path"
milestone: "v5.0 — Trust & Security Model"
order: 18
---

### Generated Claude hooks fail open when node is not on the hook shell's PATH

- **Status:** planned
- **Spec:** —
- **Summary:** Bug. `buildHookCommand` in `packages/cli/src/commands/hooks/init.ts` ends every generated hook command in `exec node "$f"`. The host runs hook commands under a minimal shell, and when `node` is not on that shell's PATH (a version manager initialised only in interactive shells is the common case) the command exits with "node: not found", the host records a non-blocking hook error, and the tool call proceeds. Across 773 session transcripts from one adoption there were 92,173 such hook errors against 8,478 successful hook runs; in one two-week stretch 78,255 errors against 105 successes over 24,736 tool calls, and 235 transcripts had no successful hook at all. Every hook is affected: the injection sentinel, block-no-verify, protect-config, autonomy-guard, the quality hooks, and the adoption, cost and telemetry Stop hooks, which also explains skill telemetry that records nothing. Nothing tells the user. Fix: resolve an absolute node path at `harness hooks init` time and bake it in with a PATH fallback; make a blocking hook that cannot start fail closed with a clear message while observability hooks fail open with one loud notice per session; add a `harness doctor` check that runs each installed hook command under a minimal-PATH `/bin/sh`; and record hook launch failures where `harness hooks self-test` can count them. Done when a fixture with node absent from the minimal PATH still runs every hook, a blocking hook that cannot launch blocks, and doctor reports the condition. Later measurement: success records are written only when a hook prints output, so the error and success totals above are not a failure rate. The sound figure is per session: of 33 main sessions in that adoption, 8 had hooks failing throughout and 5 were mixed. The same failure was reproduced in two other projects (451 errors against 58 successes, and 129 against 41) and in one of the toolkit's own two recorded sessions (785 errors, no success). The hook commands are identical in failing and working sessions, so the cause is the environment the host was launched from.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2896
