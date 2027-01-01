---
number: 0142
title: 'Hook launch: machine state lives in the home directory, guards fail closed, doctor runs stubs'
date: 2026-12-31
status: accepted
tier: medium
source: docs/changes/hook-node-launch/proposal.md
---

## Context

A generated hook command ended in `exec node`. The host runs it with the environment the host was
started with, where a Node.js from a version manager is often not on PATH. The command then exited
127, which the host treats as non-blocking: every guard was off and nobody was told.

The fix needs a path that differs per machine, a rule for the case where no Node.js exists, and a
way to prove that a project's hooks start. `.claude/settings.json` and `.harness/hooks/` are
committed and shared. [ADR 0014](0014-doctor-live-state-checks.md) rejected running hook scripts in
`harness doctor`.

## Decision

1. **Machine state lives in the home directory.** The path of a working Node.js is recorded in
   `~/.harness/node-path`. No project file contains a machine path. The `autonomy-guard` hook
   protects the file, because pointing it at another program would switch off every guard.
2. **Guards fail closed.** A `PreToolUse` hook that cannot start on Node.js 22 or later exits 2, which blocks the call, and
   prints a recovery command that a person runs in their own terminal. `PostToolUse` and `Stop`
   hooks let the work continue and tell the user once per session. `PreCompact` and the Gemini CLI
   and Cursor triggers only record the failure: Claude Code discards a message from `PreCompact`, and
   the other two do not run in Claude Code.
3. **Doctor may run a generated command against a stub.** This amends ADR 0014. The check runs in a
   throwaway repository whose hook scripts are stubs, and only for commands and launchers identical
   to ones this CLI generates. Real hook scripts are still never run.

## Consequences

- One launcher, `launch-hook.sh`, holds the search and the failure rule, and every command names it.
- On a machine with no Node.js 22 or later, every guarded call is blocked until one is installed or
  the harness entries are removed. That is intended: a guard that silently does not run is worse.
- A launcher that `sh` cannot parse (CRLF line endings, a merge conflict) is not used: the command
  falls back to `node` on PATH, and a guard blocks when that is not version 22 or later. `hooks init` writes a `.gitattributes` beside it and repairs a converted copy; doctor reports one.
- Without a usable launcher nothing is logged, and a hook that is not a guard exits 127 when `node` is
  not on PATH. Doctor reports the launcher.
- Doctor starts about seven short processes per installed hook, all hooks at once. This breaks ADR
  0014's budget of 1 second for projects with hooks: on the development machine, where security
  software inspects every start, 10 hooks add about 3 seconds. ADR 0014 also rejected running hooks
  as too slow. The cost is accepted because doctor is run by hand, and a guard that does not start is
  invisible otherwise.
- The plugin manifests and this repository's own `.codex/hooks.json`, which no command generates,
  still run `node` directly and keep the defect.

## Alternatives rejected

- **Write the path into the settings command.** The file is shared, so the path is wrong on every
  other machine, and an upgrade of Node.js breaks it on the machine that wrote it.
- **Put the search into every command.** It repeats the same shell code in up to twelve JSON strings.
- **Let guards fail open with a message.** The call the guard exists for would still go through.
