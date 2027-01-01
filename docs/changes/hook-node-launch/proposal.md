# Hook launch: find Node.js without the login PATH, and block when a guard cannot start

**Keywords:** hooks, node-resolution, PATH, fail-closed, launcher, doctor, version-managers, PreToolUse

## Overview

`harness hooks init` writes hook commands that end in `exec node "$f"` (`packages/cli/src/commands/hooks/init.ts`, `buildHookCommand`). The host runs each command with `sh -c` and the environment the host itself was started with. When Node.js comes from a version manager that only an interactive shell sets up, `node` is not on that PATH. The command exits 127, the host treats every exit code other than 2 as a non-blocking error, and the tool call proceeds. In that state the guards do not guard, the session hooks record nothing, and nobody is told.

Reproduced on this branch's base: with a generated `block-no-verify` command and a `git commit --no-verify` payload, `sh` exits 2 (blocked) with `node` on PATH, and 127 (allowed) with `PATH=/usr/bin:/bin:/usr/sbin:/sbin`.

### Goals

1. An installed hook runs when `node` is absent from the hook shell's PATH but present on the machine.
2. A guard (`PreToolUse`) hook that cannot start blocks the call and says how to recover.
3. Other hooks that cannot start let the work continue and tell the user once per session.
4. `harness doctor` proves each installed command starts, under a minimal PATH.
5. Launch failures are recorded in one place that code can count.

### Out of scope

- A hook script that is missing, and which repository the command resolves from: an open issue covers both (blocking hooks with no script, nested repositories). The lines that decide them are kept as they are.
- What the hook scripts decide once they run.
- `harness hooks self-test` itself. This change supplies the log it would count.
- The plugin manifests (`.claude-plugin/hooks.json`, `.cursor-plugin/hooks.json`). They run `node "<script>"` directly, with no shell logic, and that form also works where the host falls back to PowerShell on Windows. Pointing them at a POSIX script would stop them there. They keep the defect; it is named as a follow-up.
- This repository's `.codex/hooks.json`, which is written by hand and runs `node` directly.
- Codex `notify`, which runs the `harness` binary and not a script.

## Assumptions

- Node.js >= 22 is required by the CLI, so the Node.js running `harness hooks init` can run every hook.
- `/bin/sh` exists wherever the generated commands already work (they are POSIX shell today; on Windows they need Git Bash, which has `/bin/sh`).
- `.claude/settings.json` and `.harness/hooks/` are commonly committed and shared (`ensureHarnessGitignore` deliberately does not ignore `hooks/`); `.harness/metrics/` and `.harness/cache/` are ignored.
- `HOME` is set for hook commands. When it is not, the steps that need it are skipped.
- Hooks for one event run in parallel, so "once per session" needs an atomic claim.

## Decisions made

Each was a default taken under the operator's standing instruction.

| #   | Decision                                                                                                                                                                         | Why                                                                                                                                                                                                                                                                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | No machine path in any committed file. The path of a working Node.js is recorded in `~/.harness/node-path`.                                                                      | The settings file is shared across machines, CI and operating systems, so a path baked there is wrong for everyone else. A file in the repository that names an executable would also let a pull request choose what runs.                                                                                      |
| D2  | One POSIX script, `.harness/hooks/launch-hook.sh`, finds Node.js and applies the failure policy. The settings command only locates the script and the launcher.                  | The policy is about 200 lines. Inlining it would repeat it in up to twelve JSON strings, untestable and unreadable.                                                                                                                                                                                             |
| D3  | Search order: recorded path, then PATH, then version-manager and system locations.                                                                                               | The recorded Node.js is known to satisfy the version requirement; `/usr/bin/node` on a minimal PATH may be an old distribution package.                                                                                                                                                                         |
| D4  | A candidate is used only when `node --version` runs and reports 22 or later; the launcher then becomes the hook with `exec`.                                                     | An old Node.js can start a guard and fail inside it, and a guard that fails does not block. The same question covers "not found", "not executable" and version-manager shims that exit 1, costs a few milliseconds and never reads the hook's stdin. With `exec`, the hook's exit code and signals are its own. |
| D5  | Fail closed for `PreToolUse` hooks only.                                                                                                                                         | They are the guards. `strict-quality-gate` runs after the edit landed and already fails open on infrastructure errors by design.                                                                                                                                                                                |
| D6  | The notice is a `systemMessage` on stdout with exit 0, for `PostToolUse` and `Stop` hooks. `PreCompact` and the Gemini and Cursor triggers only record.                          | The hooks reference documents `systemMessage` as the message shown to the user, and stderr of an exit-0 hook as unseen by the agent. Claude Code discards `systemMessage` for `PreCompact`, so a claim made there would lose the session's only notice.                                                         |
| D7  | Recovery is one command that does not touch the project: `mkdir -p ~/.harness && node -p process.execPath > ~/.harness/node-path`.                                               | A blocked session cannot run tools, so the fix must be something a person runs in their own terminal. It works with any version manager and takes effect on the next call, with no restart. `harness hooks init` would also work but rewrites committed files.                                                  |
| D8  | `doctor` runs each installed command in a throwaway repository whose hook scripts are stubs, and only commands and launchers that are byte-identical to ones this CLI generates. | ADR 0014 rejected running hook scripts in doctor because of side effects. Stubs have none. The identity check keeps doctor from executing text from a repository it is inspecting.                                                                                                                              |
| D9  | `autonomy-guard` also protects `~/.harness/node-path`.                                                                                                                           | Pointing that file at another program would switch off every guard, including that one.                                                                                                                                                                                                                         |
| D10 | Recording the path is a command-layer step (`hooks init`, `hooks add`, `setup`, `update`, `init --tier minimal`), separate from `initHooks`.                                     | `initHooks` writes only inside the project directory; writing to the user's home is a different effect.                                                                                                                                                                                                         |
| D11 | The launcher unsets `NODE_OPTIONS` and adds the chosen Node.js's directory to the end of PATH when it is not there.                                                              | A preload inherited from another program would stop every Node.js, so every guarded call would be blocked and the recovery would not help. Hooks start tools such as `npx`, which are beside `node` and missing from a minimal PATH. At the end, the directory hides none of the project's own tools.           |

### Approaches considered

**A. Bake `process.execPath` into the settings command.** Smallest change, and what the issue first suggested. Rejected: `.claude/settings.json` is shared, so every clone, CI runner and Windows machine gets a path that does not exist, and a Homebrew or nvm upgrade invalidates it on the machine that wrote it. A PATH fallback then returns to the original defect.

**B. Inline resolver in every command.** Self-contained, needs no extra file. Rejected for D2's reason; the once-per-session notice and the log also need more shell than fits in a JSON string.

**C. Launcher script plus user-level recorded path (chosen).** One reviewed file, the same command on every machine. Costs: one more file to install; a launcher checked out with CRLF line endings cannot be parsed. The command therefore checks the launcher with `sh -n` and falls back to `node` on PATH (its body is one brace group, so a file that was cut off does not parse either), `hooks init` writes `.harness/hooks/.gitattributes` with `*.sh text eol=lf`, and doctor reports a launcher that differs from the shipped one.

## Technical design

### Generated command

`buildHookCommand(name)` keeps its two existing guards and ends differently:

```sh
g="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || exit 0
f="$(dirname "$g")/.harness/hooks/<name>.js"
[ -f "$f" ] || exit 0
l="${f%/*}/launch-hook.sh"
[ -s "$l" ] && /bin/sh -n "$l" 2>/dev/null && exec /bin/sh "$l" <kind> "$f"
<fallback>
exec node "$f"
```

(joined with `; ` on one line). `<kind>` comes from the hook's event in `HOOK_SCRIPTS`: `PreToolUse` → `block`, `PostToolUse` and `Stop` → `notify`, anything else, including the per-agent session-retrospect scripts → `record`. `<fallback>` exists only for `block`: when the launcher is missing or cannot be parsed and `node` on PATH is not version 22 or later, print one line to stderr, naming the checkout to re-initialise, and `exit 2`. The path `.harness/hooks/<name>.js` stays literal in the command because ownership detection (`hooks/owned-entries.ts`) and other readers key on it.

### `launch-hook.sh <kind> <script>`

Source: `packages/cli/src/hooks/launch-hook.sh`, shipped to `dist/hooks/`, installed by `initHooks` and `addHooks` for every profile, hashed in `profile.json`, and covered by the same local-modification guard as the hook scripts. The installer replaces a symbolic link where one of its files belongs and never writes through it.

1. Candidates in order, each accepted only when it is an absolute path to an executable file named `node` (also with a version, such as `node-22`) or `node.exe`:
   1. first line of `$HOME/.harness/node-path`;
   2. each `node` on PATH, in order;
   3. every version from 22 up, highest major first, under nvm (`$NVM_DIR` or `~/.nvm`), fnm, asdf, mise and nodenv, and Volta's `~/.volta/bin/node`;
   4. `/opt/homebrew/bin`, `/usr/local/bin`, `/usr/bin`, an unlinked Homebrew `node` formula (`opt/node*`), Linuxbrew, and `Program Files/nodejs`.
2. Ask the candidate for its version. Below 22, or no answer: go to the next one. Otherwise add its directory to the end of PATH if it is missing there, and `exec "$candidate" "$script"`.
3. No candidate left: append one JSON line to `<project>/.harness/metrics/hook-launch-failures.jsonl` and apply the kind.
   - `block`: message on stderr, exit 2.
   - `notify`: the first failure of the session prints `{"systemMessage": "..."}`; exit 0. The session is the payload's `session_id`, reduced to `[A-Za-z0-9_-]` and 64 characters; a payload without one counts as the session `unknown`; the claim is an exclusive create of `.harness/cache/hook-launch-notice/<session>`.
   - `record`: exit 0.

A log line is `{"at":"<UTC ISO>","hook":"<name>","kind":"<kind>","session":"<id or empty>"}`. The launcher does not write through a symbolic link at `.harness`, `metrics`, `cache`, the notice directory or the log, stops appending when the log passes 1 MB, and a failed write never changes the exit code. Every field is generated or reduced to a safe character set.

The block message names the hook, says the call was blocked because a guard could not start, gives the D7 command, says to install Node.js 22 or later if there is none, and says that removing the harness entries from `.claude/settings.json` turns the guards off.

### Recording

`recordNodePath(homeDir = os.homedir())` writes `process.execPath` to `<home>/.harness/node-path`, unless the launcher would reject it (older than 22, or not named `node`) or it is a project's dependency (under `node_modules`). A failure is ignored: the launcher has other candidates.

### Upgrading an installed command

Re-running `hooks init` already replaces harness entries in `.claude/settings.json`. Two other writers compare whole commands and need to recognise the old form: `addHooks` (would add a second entry) and the Gemini and Cursor writers in `agent-retrospect.ts` (Gemini would keep the old command, Cursor would gain a second). Both replace a command an earlier CLI generated for the same script in place, and leave one the user edited as it is.

Existing installs get the new command from `harness setup`, which already re-initialises hooks with the recorded profile. `harness update` does the same, but in the process of the version being replaced, so the first update to this version still writes the old command and only a later one writes the new. The changeset therefore says to run `harness setup` after updating, and `harness doctor` reports the old form and names the command with the installed profile.

### `harness doctor`: `hook-launch`

New module `packages/cli/src/commands/doctor-hook-launch.ts`. It reads the harness entries of `.claude/settings.json`, and classifies each command as current, outdated (a form an earlier CLI generated) or custom. Current and outdated ones run in a temporary git repository that holds this CLI's launcher (when the project has one) and stub scripts, with only `HOME` and `PATH=/usr/bin:/bin:/usr/sbin:/sbin` set. A command passes when its stub's marker is printed, which the stub does only on Node.js 22 or later. The launcher belongs to the main checkout, so from a linked worktree the fix names that directory. Files that cannot be written give an `info` result and never end the doctor run.

| Situation                                                             | Status                                                                                                        |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| A command ended without starting its script                           | `fail`, names the hooks, gives the D7 command, or the re-init command for outdated ones or a missing launcher |
| The installed launcher is empty or `sh` cannot parse it               | `fail`, re-init with `--force`                                                                                |
| The installed launcher differs from the shipped one, or is missing    | `warn`, re-init                                                                                               |
| All start, some commands are outdated                                 | `warn`, re-init                                                                                               |
| A command was still running after 60 seconds                          | `info`, names the hooks as not tested                                                                         |
| A submodule, or a worktree of a bare repository                       | `warn`, the hooks do nothing there                                                                            |
| Custom commands                                                       | listed as not tested                                                                                          |
| All current and starting                                              | `pass`                                                                                                        |
| No harness entries, not a git repository, Windows, or git unavailable | `info`, says it was not tested                                                                                |

Tests run with the shipped launcher, never with a differing installed one; that one is only parsed (`sh -n`). Hooks whose script is missing are named in the message.

When the log holds records, one more `info` result gives their number and the last time. `readHookLaunchFailures(projectRoot)` is exported for a later self-test.

`runDoctor` stays synchronous. Doctor spends one short process chain per installed hook and runs the chains at once; ADR 0142 exempts this check from doctor's 1-second budget.

## Integration Points

- **Entry Points:** `harness hooks init`, `hooks add`, `setup`, `update`, `init --tier minimal` (new launcher file and recorded path); `harness doctor` (new check).
- **Registrations Required:** none beyond the launcher in the install path. The launcher is not a hook and has no `HOOK_SCRIPTS` entry. This repository's own installed hooks are regenerated.
- **Documentation Updates:** `docs/guides/hooks-system.md` (launch, failure policy, recovery, upgrade), `docs/knowledge/cli/doctor-hardening.md`, `docs/knowledge/cli/hook-profiles.md`, AGENTS.md hooks and doctor sections, a changeset.
- **Architectural Decisions:** one ADR for D1, D5 and D8: they set where machine-specific hook state lives, the failure policy for guards, and amend ADR 0014's ban on running hooks in doctor.
- **Knowledge Impact:** the guard / observability split of hooks by launch failure.

## Success criteria

1. When `node` is absent from PATH and `~/.harness/node-path` names a Node.js, every hook of the strict profile runs: its stub script prints its marker through the generated command.
2. When there is no recorded path and Node.js exists only under a version manager's directory, the hook runs.
3. When the recorded path no longer exists, or a candidate is a shim that exits 1 for everything or a Node.js older than 22, the next candidate is used and the script receives its full stdin.
4. When no Node.js can be found, every `PreToolUse` command exits 2 with a message containing the recovery command, and every other command exits 0.
5. When no Node.js can be found, several `notify` hooks of one session produce exactly one `systemMessage`, and another session produces its own.
6. Every launch failure appends one parseable line, and `readHookLaunchFailures` returns the count.
7. A hook's exit 2 still blocks, and a hook that crashes in a working Node.js keeps its exit code.
8. `harness doctor` fails for a project whose commands cannot start under a minimal PATH, does not fail for commands that are only slow, warns for outdated commands that start, and passes after re-initialising. It never runs a real hook script or a command it did not generate.
9. `hooks init`, `hooks add`, and the Gemini and Cursor writers replace an old command and leave no duplicate.
10. `hooks init`, `hooks add`, `setup`, `update` and `init --tier minimal` record the running Node.js in `~/.harness/node-path`, and no file they write in the project contains a machine path.
11. Following the recovery command makes a blocked hook run on the next call.
12. The existing worktree, non-repository and missing-script behaviour is unchanged.

## Implementation Order

### Phase 1: Launcher, generator, doctor and docs

<!-- complexity: medium -->

Failing tests for criteria 1 and 4, then the launcher, the generated command, recording, the upgrade paths, the failure reader, the doctor check, the guard entry, regenerated hooks for this repository, documentation, the ADR and the changeset.

## Evidence

- `packages/cli/src/commands/hooks/init.ts` `buildHookCommand`: the command shape and the two guards that are kept.
- `packages/cli/src/hooks/agent-retrospect.ts` `hasRetrospectEntry`; `packages/cli/src/commands/hooks/add.ts` `registerHook`: the whole-command comparisons.
- `packages/cli/src/templates/post-write.ts` `ensureHarnessGitignore`: `hooks/` is tracked, `metrics/*` and `cache/` are ignored.
- `packages/cli/src/commands/update.ts` `refreshHooks`; `packages/cli/src/commands/setup.ts` `ensureHooks`: both re-initialise with the recorded profile.
- `docs/knowledge/decisions/0014-doctor-live-state-checks.md`: "Hook script execution (not just parse). Too slow, risk of side effects on every doctor run."
- Claude Code hooks reference: exit 2 blocks `PreToolUse`, any other non-zero code is non-blocking, hooks for one event run in parallel, a `PreCompact` `systemMessage` is discarded, shell-form hooks run with `sh -c`.
- `STRATEGY.md`, Our approach: constraints must fire in real time. A guard that silently does not run is a convention, not a constraint.
