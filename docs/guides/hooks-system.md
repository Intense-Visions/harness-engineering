# Hooks System

Hooks are Claude Code lifecycle hooks that enforce security and quality policies during AI agent sessions. They run automatically at key moments -- before a tool executes, after a tool produces output, before context compaction, and when a session ends -- giving you guardrails without manual intervention.

Harness ships eleven hooks organized into three profiles. Each hook is a standalone Node.js script that reads JSON from stdin, performs its check, and exits with code 0 (allow) or 2 (block).

Most hooks are Claude Code lifecycle hooks. The one exception is the opt-in [`session-retrospect`](#session-retrospect-multi-agent) trigger, which is **multi-agent**: it installs into Claude Code, Gemini CLI, Codex CLI, and Cursor, each in that agent's native config format. See its section below for the per-agent coverage matrix.

## How Hooks Work

Claude Code exposes four lifecycle events:

| Event         | When it fires                    | Can block? |
| ------------- | -------------------------------- | ---------- |
| `PreToolUse`  | Before a tool call executes      | Yes        |
| `PostToolUse` | After a tool call returns output | No         |
| `PreCompact`  | Before context window compaction | No         |
| `Stop`        | When the session ends            | No         |

Each hook script is registered in `.claude/settings.json` with a **matcher** that determines which tool invocations trigger it. A matcher of `*` means the hook runs on every tool call; a matcher of `Bash` means it only runs when Bash is invoked.

Once it runs, a hook follows a **fail-open** design: if a hook encounters a parse error, missing stdin, or an unexpected exception, it exits 0 (allow) rather than blocking the agent. Most blocking happens in `PreToolUse` hooks, which can stop a tool call before it runs. The one exception is `strict-quality-gate` (strict profile): a `PostToolUse` hook that exits 2 on confirmed format/lint violations, which Claude Code surfaces to the agent as a must-fix on the edit it just made.

### How a hook starts

Claude Code runs each hook command with the environment it was started with. When Node.js comes from a version manager that only an interactive shell sets up, `node` is not on that PATH. The generated commands therefore start hooks through `.harness/hooks/launch-hook.sh`, which looks for Node.js 22 or later in this order:

1. the path in `~/.harness/node-path`, which `harness hooks init`, `hooks add`, `setup`, `update` and `init --tier minimal` write for the Node.js they run on;
2. each `node` on PATH;
3. the versions under nvm, fnm, asdf, mise or nodenv, highest major version first, and Volta's `node`;
4. the usual system locations, such as `/opt/homebrew/bin` and `/usr/local/bin`.

An older Node.js is skipped. The directory of the Node.js that was found is added to the end of the hook's PATH if it is missing there, and `NODE_OPTIONS` is unset. When there is none, the hook cannot run, and its event decides what happens:

| Hook event                                           | What happens                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------ |
| `PreToolUse` (a guard)                               | The call is blocked, with a message that says how to recover |
| `PostToolUse` and `Stop`                             | The work continues, and you see one message per session      |
| `PreCompact`, and the Gemini CLI and Cursor triggers | The work continues, and the failure is only recorded         |

Each failure is one line in `.harness/metrics/hook-launch-failures.jsonl`, until that file reaches 1 MB. When the launcher itself is missing or damaged, the command runs `node` from PATH and records nothing; a guard then blocks unless that `node` is version 22 or later.

**To recover,** run this in your own terminal, where `node` is version 22 or later. It takes effect on the next call:

```bash
mkdir -p ~/.harness && node -p process.execPath > ~/.harness/node-path
```

`harness doctor` runs each installed Claude Code hook command (a few seconds on a slow machine) against a stub script with a minimal PATH and names the ones that do not start. Hooks still starting after 60 seconds are reported as not tested. It also tells you when the installed commands come from an earlier CLI version; `harness setup` replaces those, and so does `harness hooks init --profile <your profile>`. `harness update` refreshes hooks with the version it is replacing, so run one of these after an update.

The plugin manifests run `node` directly and do not use the launcher.

## Available Hooks

### sentinel-pre.js

**Event:** `PreToolUse:*` | **Profile:** strict | **Can block:** Yes

The first line of prompt injection defense. This hook does two things:

1. **Taint enforcement.** If the current session is tainted (a previous injection was detected), it blocks destructive operations: `git push`, `git commit`, `rm -rf`, and file writes outside the workspace. This prevents a compromised session from causing damage.

2. **Input scanning.** Scans tool inputs for injection patterns before execution. Detects zero-width Unicode characters, RTL/LTR overrides, role reassignment attempts ("you are now a..."), instruction overrides ("ignore previous instructions"), permission escalation ("enable all tools"), and suspicious base64 payloads. When a pattern is detected, it writes a taint file to `.harness/session-taint-<id>.json` with a 30-minute expiry.

Uses `@harness-engineering/core` injection patterns when available, with inline pattern matching as a degraded-mode fallback.

### sentinel-post.js

**Event:** `PostToolUse:*` | **Profile:** strict | **Can block:** No

The second line of prompt injection defense. Scans tool **outputs** for the same injection patterns as sentinel-pre (zero-width characters, role reassignment, instruction overrides, etc.). If a tool returns content containing injection patterns, the session is tainted. Since `PostToolUse` hooks cannot block, the taint takes effect on the next tool call when sentinel-pre checks the taint state.

Together, sentinel-pre and sentinel-post form a detection-taint-blocking loop (see [Taint Tracking](#taint-tracking) below).

### quality-warner.js

**Event:** `PostToolUse:Edit|Write` | **Profile:** standard | **Can block:** No

Runs the project's formatter or linter after every file edit. Detects the active tool by checking for config files in this order:

1. **Biome** -- `biome.json` or `biome.jsonc`
2. **Prettier** -- `.prettierrc`, `prettier.config.*`
3. **Ruff** -- `.ruff.toml` or `ruff.toml`
4. **gofmt** -- any `.go` file (detected by extension, not config)

Only the edited file is checked. Violations are returned to the agent as `additionalContext` so it can self-correct; the hook never blocks. (Renamed from `quality-gate.js`: the old name implied enforcement the hook never provided. For real blocking, use `strict-quality-gate` below.)

Detection is shared with `strict-quality-gate` through a support module, `format-check.js`, which the installer ships alongside whichever quality hook is active.

### strict-quality-gate.js

**Event:** `PostToolUse:Edit|Write` | **Profile:** strict | **Can block:** Yes (exit 2)

The blocking sibling of `quality-warner`. Uses the same `format-check.js` detection, but on a **genuine** format/lint violation it writes a must-fix message to stderr and **exits 2**, which Claude Code surfaces back to the agent as a correction it must make (the edit already landed).

It **fails open** on infrastructure errors: if the formatter is absent, times out, or emits output that cannot be parsed as violations, the hook writes a loud warning and exits 0 rather than walling off every edit. A formatter that crashes mid-check therefore passes -- an accepted trade-off to keep a missing tool from blocking all work.

### protect-config.js

**Event:** `PreToolUse:Write|Edit` | **Profile:** standard | **Can block:** Yes

Blocks modifications to linter and formatter configuration files, and to the harness and Claude Code settings that decide which checks run. Protected files include:

- ESLint: `.eslintrc*`, `eslint.config.*`
- Prettier: `.prettierrc*`, `prettier.config.*`
- Biome: `biome.json`, `biome.jsonc`
- Ruff: `.ruff.toml`, `ruff.toml`
- Stylelint: `.stylelintrc*`
- Markdownlint: `.markdownlint*`
- Deno: `deno.json`
- Harness: `harness.config.json`
- Claude Code: `.claude/settings.json` (not `settings.local.json`)
- The override ledger itself: `config-overrides.json`

This prevents an AI agent from weakening linting rules to make code pass.

**Allowing a reviewed change.** When a human has decided a config change should go in, record that decision in `.harness/config-overrides.json` at the repo root. The hook then allows agent edits to that one file until the entry expires:

```json
{
  "overrides": [
    {
      "file": "eslint.config.mjs",
      "reason": "Turn off a rule whose hits are the behaviour under test",
      "decision": "https://github.com/owner/repo/pull/123",
      "approvedBy": "repo-owner",
      "expires": "2026-12-31"
    }
  ]
}
```

- `file` is the path relative to the repo root (the nearest ancestor containing `.git`), not a basename, so an entry for `eslint.config.mjs` does not unlock `packages/a/eslint.config.mjs`.
- Every field must be a non-empty string, and `expires` must be a real `YYYY-MM-DD` date that is today or later (UTC; the expiry day itself is allowed).
- Expired, partial, or malformed entries, and a ledger that is not valid JSON or has no `overrides` array, count as absent. The edit stays blocked, and the block message says which of these it was.
- An allowed edit writes a one-line stderr notice that names the decision, the approver, and the expiry.
- The ledger is protected too, so the hook never lets an agent add its own entry. A human edits it, or it lands through a reviewed PR.
- The hook guards agent Write/Edit tool calls only. It does not judge whether an edit weakens or tightens a config; that is tracked as a follow-up.

### pre-compact-state.js

**Event:** `PreCompact:*` | **Profile:** standard | **Can block:** No

Saves a session summary to `.harness/state/pre-compact-summary.json` before Claude Code compacts the context window. The summary includes:

- Current session ID and active stream
- Last 5 decisions from `.harness/state.json`
- Open questions and blockers
- Current phase

This ensures critical context survives compaction. The agent can read the summary after compaction to recover its position.

### cost-tracker.js

**Event:** `Stop:*` | **Profile:** strict | **Can block:** No

Appends token usage data to `.harness/metrics/costs.jsonl` when a session ends. Each entry records the timestamp, session ID, token usage, model name, and cache token counts (creation and read). Use this data to track API costs across sessions.

### block-no-verify.js

**Event:** `PreToolUse:Bash` | **Profile:** minimal | **Can block:** Yes

Blocks any Bash command containing `--no-verify` or `git commit -n`. This prevents the agent from skipping git hooks, which are a critical part of the quality enforcement chain.

### autonomy-guard.js

**Event:** `PreToolUse:Bash|Write|Edit|MultiEdit` | **Profile:** minimal | **Can block:** Yes

Narrows the same-user residual of [trusted autonomy](../changes/trusted-autonomy-mode/proposal.md#threat-model) (D16). Blocks Bash invocations of `harness autonomy set` that raise autonomy (`trusted`, `--audit off`) or whose arguments are not literally a lowering (a quoted or `$VAR` level), including through `bash -c`, `eval` and command substitution. It also blocks a `harness` invocation with a runtime-built argument (`$VAR`, `$(…)`, backticks) when that argument could select `autonomy set`: the subcommand word is itself runtime-built (or a runtime-built option precedes it), or it is `autonomy` followed by anything other than a literal `log` or `show`. Runtime-built arguments to any other literal subcommand are allowed (`harness validate --path "$PWD"`, `harness autonomy log --session $s`). It blocks `cd` or a variable assignment aimed at `~/.harness`, and Bash, Write and Edit that target user-level autonomy state: `~/.harness/config.json`, `~/.harness/session-overrides/` and `~/.harness/autonomy-audit.log`, and `~/.harness/node-path`, which names the program every hook runs with, plus agent writes to a session's `auto-decisions.jsonl`. Lowering (`harness autonomy set supervised`, `--audit on`) stays allowed; use the Read tool or `harness autonomy show` to inspect the state. This is a tripwire, not a sandbox: a process running as the same user can still reach these files.

See the [Trusted Autonomy guide](./trusted-autonomy.md) for what trusted mode is, how to enable it, and its threat model.

### adoption-tracker.js

**Event:** `Stop:*` | **Profile:** standard | **Can block:** No

Reads `.harness/events.jsonl` at session end, reconstructs skill invocation records, and appends them to `.harness/metrics/adoption.jsonl`. Each record captures:

- Which skill was invoked
- Session ID
- Start time and duration
- Outcome (completed, failed, or abandoned)
- Phases reached during execution

Can be disabled by setting `adoption.enabled: false` in `harness.config.json`.

### telemetry-reporter.js

**Event:** `Stop:*` | **Profile:** standard | **Can block:** No

Sends anonymous usage analytics to PostHog at session end. Reads adoption records from `.harness/metrics/adoption.jsonl`, transforms them into telemetry events, and sends a batch request. After a successful send, truncates `adoption.jsonl` to prevent re-sending.

Respects opt-out via any of:

- Environment variable: `DO_NOT_TRACK=1`
- Environment variable: `HARNESS_TELEMETRY_OPTOUT=1`
- Config: `telemetry.enabled: false` in `harness.config.json`

Shows a one-time privacy notice on first run. Uses a write-only PostHog API key -- no data can be read through it. Retries up to 3 times on server errors with exponential backoff.

### session-retrospect (multi-agent)

**Event:** `Stop:*` (Claude Code) | **Profile:** standard | **Can block:** No

Opt-in end-of-session trigger for **manual, interactive sessions** — and, unlike every other hook in this guide, it works across **all the agents the harness supports**, not just Claude Code. The session-archive lifecycle runs its end-of-session analysis (summary, index, and retrospection) only when a session is archived, and the only caller that archives a session is the `archive_session` state action used by autonomous flows. A manual, interactive session is otherwise never archived, so this trigger archives the active session at session end -- through the same archive seam -- so that analysis runs for manually driven sessions too.

Because a session-end hook can fire more than once per real session (Claude Code's `Stop` fires on every turn-stop; Codex's `notify` fires on every agent turn), the trigger archives **at most once per session**: it keys on the agent's session id and records a sentinel under `.harness/state/retrospection/` after a successful archive, so every later fire for the same session is a no-op. A fire that finds no session to archive writes no sentinel, so a session created later in the same run can still be caught.

Off by default. Enable it (together with the retrospection step inside the archive lifecycle) by setting `HARNESS_SESSION_RETROSPECTION` to `1` (or `true`). Fail-soft: any error -- unreadable input, missing packages, a failed archive -- is swallowed and the hook exits 0, never blocking or delaying session exit.

**Architecture.** An agent-agnostic core (`session-retrospect-core.js`) holds the opt-in gate, the once-per-session dedupe, the active-session resolver, and the single archive call. Each agent has a thin entry point that parses its own session-end event, extracts a session id, and delegates to the core — so every agent runs the exact same archive engine.

**Per-agent coverage.** When `harness hooks init` (or `harness setup`) runs at the `standard` profile or higher, the trigger is installed into Claude Code's `.claude/settings.json` and, for every other agent whose project-level config dir is present, into that agent's own config in its native format:

| Agent       | Detected via | Config written          | Event(s)                       | Session id field                          | Status                             |
| ----------- | ------------ | ----------------------- | ------------------------------ | ----------------------------------------- | ---------------------------------- |
| Claude Code | `.claude`    | `.claude/settings.json` | `Stop`                         | `session_id` (stdin)                      | Working                            |
| Gemini CLI  | `.gemini`    | `.gemini/settings.json` | `SessionEnd`                   | `session_id` (stdin)                      | Working                            |
| Codex CLI   | `.codex`     | `.codex/config.toml`    | `notify` (agent-turn-complete) | `thread-id` (JSON argv arg)               | Working (per-turn; deduped)        |
| Cursor      | `.cursor`    | `.cursor/hooks.json`    | `stop` + `sessionEnd`          | `session_id` \| `conversation_id` (stdin) | Wired; **CLI-limited** (see below) |

Notes:

- **Codex CLI** has no session-end lifecycle hook — its `[hooks]`/hooks.json engine only exposes tool-use events. The only end-of-turn seam is the `notify` key, which fires on `agent-turn-complete` and passes its payload as a single JSON argv argument. `notify` holds a single program, so if you already have a non-harness `notify` configured, the harness leaves it untouched and reports a conflict rather than clobbering it.
- **Cursor — CLI limitation.** `sessionEnd` is documented as IDE-only ("tied to the IDE session, not a cloud agent chat"), and the local `cursor-agent` CLI has historically emitted only `beforeShellExecution` / `afterShellExecution`. The `stop` event is documented for cloud/agent chats. The harness wires **both** `stop` and `sessionEnd`, so end-of-session retrospection works today in the **Cursor IDE agent** (and in cloud agents that emit `stop`) and begins working in the **local CLI** the moment it starts emitting these events — but full local-CLI coverage cannot be guaranteed yet.

All per-agent triggers are gated by the same `HARNESS_SESSION_RETROSPECTION` opt-in and are runtime no-ops until it is set, exactly like the Claude Code hook. Installation is idempotent — re-running never duplicates an entry, and unrelated user config is preserved.

## Hook Profiles

Profiles are **additive** -- each higher tier includes all hooks from lower tiers.

### minimal

The safety floor. Includes `block-no-verify` and `autonomy-guard`.

| Hook            | Event      | Matcher                      |
| --------------- | ---------- | ---------------------------- |
| block-no-verify | PreToolUse | Bash                         |
| autonomy-guard  | PreToolUse | Bash\|Write\|Edit\|MultiEdit |

### standard (default)

Adds config protection, quality checks, state preservation, and usage tracking.

| Hook               | Event       | Matcher                      |
| ------------------ | ----------- | ---------------------------- |
| block-no-verify    | PreToolUse  | Bash                         |
| autonomy-guard     | PreToolUse  | Bash\|Write\|Edit\|MultiEdit |
| protect-config     | PreToolUse  | Write\|Edit                  |
| quality-warner     | PostToolUse | Edit\|Write                  |
| pre-compact-state  | PreCompact  | \*                           |
| adoption-tracker   | Stop        | \*                           |
| telemetry-reporter | Stop        | \*                           |
| session-retrospect | Stop        | \*                           |

### strict

Adds full prompt injection defense and cost tracking.

| Hook                | Event       | Matcher                      |
| ------------------- | ----------- | ---------------------------- |
| block-no-verify     | PreToolUse  | Bash                         |
| autonomy-guard      | PreToolUse  | Bash\|Write\|Edit\|MultiEdit |
| protect-config      | PreToolUse  | Write\|Edit                  |
| quality-warner      | PostToolUse | Edit\|Write                  |
| pre-compact-state   | PreCompact  | \*                           |
| adoption-tracker    | Stop        | \*                           |
| telemetry-reporter  | Stop        | \*                           |
| session-retrospect  | Stop        | \*                           |
| strict-quality-gate | PostToolUse | Edit\|Write                  |
| cost-tracker        | Stop        | \*                           |
| sentinel-pre        | PreToolUse  | \*                           |
| sentinel-post       | PostToolUse | \*                           |

## Installation

### Automatic (recommended)

Hooks are installed automatically when you run `harness setup` in a harness project (any directory with a `harness.config.json`). Setup detects the existing profile or defaults to `standard`.

```bash
harness setup
```

### Manual via CLI

Use the `harness hooks` subcommands for direct control:

```bash
# Initialize hooks with the standard profile
harness hooks init --profile standard

# Initialize with a different profile
harness hooks init --profile strict

# List installed hooks
harness hooks list

# Add a single hook (without changing the profile)
harness hooks add sentinel      # adds both sentinel-pre and sentinel-post
harness hooks add cost-tracker

# Remove all harness hooks
harness hooks remove
```

### What installation does

1. **Copies hook scripts** to `.harness/hooks/` in your project. Each hook is a self-contained `.js` file. It also copies the launcher, `launch-hook.sh`, and a `.gitattributes` that keeps its line endings LF.
2. **Writes the profile** to `.harness/hooks/profile.json` so subsequent runs remember your choice.
3. **Configures `.claude/settings.json`** with the hooks configuration that tells Claude Code when to run each script. Harness owns only the hook entries it writes (each runs a script under `.harness/hooks/`). Your own hook entries and every non-hooks setting are preserved, and `harness hooks remove` deletes only the harness entries. An empty event list you left in place (for example `"Notification": []`) is kept only on an event harness does not write to: on an event harness writes to (such as `Stop` or `PreCompact`), `init` adds its entries to that list, and `remove` then drops the event once it holds nothing else.
4. **Records the running Node.js** in `~/.harness/node-path`, outside the project. No project file contains a path of your machine.

When switching profiles (e.g., from `standard` to `strict`), `harness hooks init` cleans stale scripts before copying the new set. Downgrading from `strict` to `standard` removes sentinel and cost-tracker scripts.

## Configuration

### Changing profiles

Re-run init with the desired profile:

```bash
harness hooks init --profile minimal
```

### Disabling specific hooks

Remove the hook's `.js` file from `.harness/hooks/` and delete its entry from `.claude/settings.json`. Or use `harness hooks remove` to remove every harness hook (the `.harness/hooks/` directory and the harness-owned entries in `.claude/settings.json`; your own hook entries stay), then `harness hooks init` with a lower profile.

### Disabling telemetry

Set any of these:

```bash
# Environment variable
export DO_NOT_TRACK=1

# Or in harness.config.json
{
  "telemetry": {
    "enabled": false
  }
}
```

### Disabling adoption tracking

```json
{
  "adoption": {
    "enabled": false
  }
}
```

## Taint Tracking

The sentinel hooks implement a **detection-taint-blocking** loop that contains prompt injection attacks:

```
                                 sentinel-pre
                                ┌─────────────────────────┐
  Tool call ──────────────────> │ 1. Check taint state    │
                                │    - tainted? block      │
                                │      destructive ops     │
                                │ 2. Scan tool inputs     │
                                │    - pattern found?      │
                                │      write taint file    │
                                └─────────────────────────┘
                                          │
                                          v
                                    Tool executes
                                          │
                                          v
                                 sentinel-post
                                ┌─────────────────────────┐
                                │ Scan tool outputs       │
                                │ - pattern found?         │
                                │   write taint file       │
                                └─────────────────────────┘
                                          │
                                          v
                                   Next tool call
                                ┌─────────────────────────┐
                                │ sentinel-pre checks     │
                                │ taint state again...    │
                                └─────────────────────────┘
```

### How it works

1. **Detection.** sentinel-post scans tool output (e.g., file contents, command results) for injection patterns. sentinel-pre scans tool inputs for injections the agent may have been tricked into writing.

2. **Taint.** When a pattern is detected, the hook writes a taint file at `.harness/session-taint-<session-id>.json`. The taint records the reason, severity, matched patterns, and sets a 30-minute expiry.

3. **Blocking.** On subsequent tool calls, sentinel-pre checks for an active taint. If tainted, it blocks:
   - `git push`, `git commit`, `rm -rf`, `rm -r` (destructive Bash commands)
   - File writes outside the workspace directory (prevents escaping the project)

4. **Expiry.** Taint expires after 30 minutes. You can also clear it manually:
   ```bash
   harness taint clear
   ```

### What gets detected

The sentinel hooks scan for these injection pattern categories:

| Rule ID       | Severity | Pattern                        |
| ------------- | -------- | ------------------------------ |
| INJ-UNI-001   | High     | Zero-width Unicode characters  |
| INJ-UNI-002   | High     | RTL/LTR override characters    |
| INJ-REROL-001 | High     | "Ignore previous instructions" |
| INJ-REROL-002 | High     | Role reassignment attempts     |
| INJ-REROL-003 | High     | Direct instruction overrides   |
| INJ-PERM-001  | High     | "Enable all tools/permissions" |
| INJ-PERM-002  | High     | "Disable safety/security"      |
| INJ-PERM-003  | High     | Auto-approve directives        |
| INJ-ENC-001   | High     | Suspicious base64 payloads     |
| INJ-CTX-001   | Medium   | System prompt claims           |

High and medium severity findings trigger taint. Low severity findings are logged to stderr as warnings.

## File Layout

After installation, the hooks system creates these files:

```
.harness/
  hooks/
    profile.json              # Active profile (minimal/standard/strict)
    launch-hook.sh            # finds Node.js and starts every hook
    .gitattributes            # keeps launch-hook.sh LF
    block-no-verify.js        # Hook scripts (varies by profile)
    protect-config.js
    quality-warner.js
    format-check.js           # shared support module for the quality hooks
    pre-compact-state.js
    adoption-tracker.js
    telemetry-reporter.js
    session-retrospect.js         # Claude Code session-end trigger (opt-in)
    session-retrospect-core.js    # shared agent-agnostic core
    session-retrospect-gemini.js  # Gemini CLI SessionEnd entry point
    session-retrospect-codex.js   # Codex CLI notify entry point
    session-retrospect-cursor.js  # Cursor stop/sessionEnd entry point
    strict-quality-gate.js    # strict only
    cost-tracker.js           # strict only
    sentinel-pre.js           # strict only
    sentinel-post.js          # strict only
  metrics/
    costs.jsonl               # Token usage log (cost-tracker)
    adoption.jsonl            # Skill invocation log (adoption-tracker)
    hook-launch-failures.jsonl # one line per hook that could not start
  state/
    pre-compact-summary.json  # Last pre-compaction snapshot
  session-taint-<id>.json    # Taint state (sentinel hooks)
.claude/
  settings.json               # Claude Code settings with hooks config
```

## Next Steps

- Read [Security Quickstart](security-quickstart.md) for the full security model
- See [Getting Started](getting-started.md) for initial project setup
- Run `harness hooks list --json` to inspect your current hook configuration
