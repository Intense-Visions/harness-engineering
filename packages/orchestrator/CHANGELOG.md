# @harness-engineering/orchestrator

## 0.31.0

### Minor Changes

- ce9689a: - The orchestrator's `claude` backend accepts `model` and `effort`. Without them the CLI still uses its own defaults.
  - The `pre-compact-state` hook prints current harness state, which Claude Code adds to its compaction instructions. It no longer writes `.harness/state/pre-compact-summary.json`, which nothing read.
  - Analysis calls made through the `claude` CLI no longer load the project's settings, hooks, MCP servers or tools.
- 81f4bd9: Correct outdated and conflicting instructions in 134 skills and the agent prompts, and replace a retired default model.
  - The Anthropic API routes default to Claude Sonnet 5.6; the previous default model has been retired.
  - The Anthropic analysis provider uses structured outputs, because current models reject a forced tool call.
  - Skills no longer name retired state files, deprecated commands, or flags the CLI rejects.

### Patch Changes

- 95331a9: Make agent runs report failures and lost output accurately.
  - Agent sessions that hit the turn cap or fail are retried or handed to a human instead of being recorded as complete.
  - Only a rejected rate-limit event counts as a limit, and its reset time is used to wait.
  - MCP results that are cut say how much was kept, and the full text is saved.
  - An MCP tool that throws is no longer run a second time.
  - The format hooks check the edited file and return problems to the agent. The strict gate now blocks on real Prettier problems.
  - Chat reports a crashed CLI and no longer repeats the answer. Timed-out judge calls say so.

- 387bea9: - `knowledge-pipeline --analyze-images` sends the image to the model. Before, every image failed before the model was called, and the error was not shown. Image errors now appear in the result.
  - The MCP injection guard no longer marks a session as tainted because of text the agent wrote in a tool input. Tool output is still scanned.
  - The `turnTimeoutMs` and `readTimeoutMs` agent settings are optional and deprecated. Nothing ever read them.
  - The local orchestrator template lists a realistic cost and context window for the Claude backend. The old cost was over 700 times too high.
- 81f4bd9: The Anthropic API backend sends the whole conversation on every turn, so later turns no longer lose the task. A refused request ends the session instead of being resent, and a reply cut off at the output limit is no longer reported as finished. `TurnResult` gains an optional `retryable` field.
- Updated dependencies [95331a9]
- Updated dependencies [505f324]
- Updated dependencies [ce9689a]
- Updated dependencies [387bea9]
- Updated dependencies [81f4bd9]
- Updated dependencies [81f4bd9]
  - @harness-engineering/core@0.58.1
  - @harness-engineering/intelligence@0.16.0
  - @harness-engineering/types@0.39.0
  - @harness-engineering/graph@0.16.3
  - @harness-engineering/local-models@0.8.3

## 0.30.2

### Patch Changes

- b7120a9: Raise dependency floors past 15 active advisories (#2203): `minimatch` ^11.0.8, `glob` ^14.0.6, `react-router` ^7.18.5, `ws` ^8.23.0, plus a root `cross-spawn@7` override (>=7.1.1). Installs of these packages no longer resolve a vulnerable range. No API change.
- 69f9a00: Hygiene follow-ups from the quality rounds:
  - `harness burn install` quotes the HUD binary path when it holds a space, quote or backslash, so the statusline and hooks start for a home directory like `/Users/Jane Doe`. Ordinary paths are written as before.
  - code-craft lists a Python, Go, Rust or Java file whose tree-sitter outline failed in `summary.unanalyzable`, as it already did for TS/JS, instead of reading it as a file with no units.
  - The background roadmap tracker sync behind `manage_roadmap` logs the writes the sync engine withheld (suppressed inbound writes, refused reopens, withheld creates) with their reasons, instead of dropping them.
  - The dashboard's declared `hono` floor is raised to `^4.13.26` and the CLI's `semver` floor to `^7.8.6`, the patched versions the repository already pins through overrides, so adopters resolve them too.
  - Orchestrator: test-only. The v1 route tests share one `endedSignal` helper instead of four copies; no runtime change.

- 69a1406: Lifecycle follow-ups:
  - The dashboard server now exits 0 on SIGINT/SIGTERM with a browser tab open. After the SSE drain it ends every open SSE stream and closes idle keep-alive sockets. Before, `server.close()` waited on the stream, so every shutdown with a client connected hit the 5 s force exit and exited 1.
  - `harness dashboard` forwards SIGINT and SIGTERM to the dashboard server it starts. Before, a SIGTERM killed the command and left the server running, holding its port. Nothing is forwarded on Windows, where the console already delivers Ctrl+C to the server and `child.kill()` would terminate it outright.
  - A recurring tick that keeps failing (the orchestrator's poll tick, the webhook delivery tick, the dashboard's SSE poll) no longer logs on every interval. It logs the 1st, 2nd, 4th, 8th, ... failure of a streak, and logs once when it recovers. The streak is reported in the orchestrator's state (`tickFailures: { poll, webhookDelivery }`) and in the dashboard's `GET /api/health-check` (`sseTickFailures`).

- 01beb07: Fix lifecycle latches in the orchestrator. A `stop()` called while `start()` was still running used to leave the poll timer and the heartbeat armed. Now `start()` notices the stop, tears down whatever it had already started, arms nothing, and resolves, including when the stop closes the API server mid-bind (`OrchestratorServer.start()` used to hang there; it now rejects, and `Orchestrator.start()` treats that as the stop). An older `start()` that is still unwinding no longer tears down a newer one. The `MaintenanceScheduler` no longer dispatches queued tasks after `stop()`. A `WebhookDelivery` worker restarted after `stop()` delivers again. `InteractionQueue.push()` now writes through a temp file and rename, like `updateStatus()` already did, so a concurrent `list()` never reads a half-written file. `InteractionQueue` accepts an optional third constructor argument, `{ writeFile }`, as an I/O seam.
- 0c7891e: A `start()` called while a `stop()` is still tearing down now waits for that stop to finish. Before, the stop's teardown ran over the new start: the maintenance scheduler and resolvers were torn down behind a live poll loop, and a configured API server failed with "Listen method has been called more than once". `OrchestratorServer.start()` also ignores a late `'close'` event left over from an earlier `stop()`, which made a restarted server's bind reject. An older `start()` that a stop superseded no longer stops a newer `start()` that is still waiting behind that stop (`start(); stop(); start();` with nothing awaited now ends running). A plan resolution cut off by `PlanWatcher.stop()` is retried only when its plan file next changes, the same limit that applies to plans written while the orchestrator is down. `PlanWatcher.start()` after `stop()` resolves plans again.
- aaa40b2: Shutdown and teardown fixes:
  - `harness orchestrator run` now waits for the orchestrator's `stop()` (up to 60 s) before it exits, on Ctrl+C or SIGTERM and after the TUI closes. Before, it exited right after starting the stop, so the webhook drain and the API server close never ran. A second Ctrl+C exits at once.
  - The TUI no longer stops the orchestrator itself: `q` and Ctrl+C (Ink's) close it, and `harness orchestrator run` then stops the orchestrator once. A Ctrl+C after the TUI has closed exits at once, and `stop()` runs at most once per process on every exit path, including a failed start.
  - `MaintenanceScheduler.stop()` and the dashboard's `SSEManager.stop()` now return a promise that waits (up to 10 s) for a run already in progress, as `Orchestrator.stop()` does for its tick. `Orchestrator.stop()` waits for the maintenance scheduler.
  - `PlanWatcher.start()` is idempotent, and `OrchestratorServer.start()` stops the plan watcher of an earlier start. `LocalModelResolver.start()` no longer arms a second probe timer when called again during its first probe, and arms none when `stop()` lands during that probe.
  - A plan file now resolves an interaction only when the interaction's issue id appears in the file name as a whole token: the plan for `CORE-42` no longer resolves `CORE-4`.
  - `Orchestrator.start()` removes interaction-queue temp files that a crashed process left behind, once they are more than a minute old.
  - On Linux and macOS, an EPERM or EACCES from the interaction queue's rename now fails at once. These codes are retried only on Windows, where they mean another handle has the file open. Before, a real permission error cost about 1.27 s of retries per write. EBUSY is still retried on every platform.

- d83a906: On Windows, resolving an interaction from a plan file could fail once and never succeed. `InteractionQueue` moves its temp file into place with a rename, and Windows refuses a rename over a file another handle has open (a concurrent `list()`, a dashboard poll, an antivirus scan) with EPERM, EACCES or EBUSY. The queue now retries those three errors with backoff, 1270 ms in total, before giving up. The backoff timers are unref'd. `PlanWatcher` no longer swallows a failed plan silently: it logs a warning and retries the same plan on the next scan, up to 5 attempts per plan version, with a fresh budget when the plan changes. After `PlanWatcher.stop()`, no handling starts and no rename retry runs, so a stopped watcher emits nothing; a rename that already landed still emits. The orchestrator now passes its structured logger to the plan watcher. `InteractionQueue` accepts `rename` and `renameRetryDelaysMs` options, and `updateStatus()` accepts `{ signal }`. `PlanWatcher` and `ServerDependencies` accept a `logger`.
- 71ae61e: Fix #1868: a bind failure on the orchestrator API port now rejects `Orchestrator.start()` with an attributable error, and `harness orchestrator run` exits with that error. Before, the rejection was discarded and surfaced as an unhandled rejection that nothing owned. The orchestrator poll tick, the webhook delivery tick and the dashboard SSE tick now log a failed tick with its cause instead of leaking an unhandled rejection.
- 922dcbc: `Orchestrator.stop()` now waits for the in-flight polling tick to settle before tearing down, bounded at 10 s so a tick stuck on a hung tracker or LLM call cannot hang shutdown (a warning is logged if the bound is hit). Previously `start()` ran its first tick fire-and-forget and `stop()` resolved while that tick was still running, so it kept logging and touching the workspace after shutdown. This failed main CI run 51224186402 with a vitest `EnvironmentTeardownError`.

  `PlanWatcher` now rescans the plans directory on every watch event instead of trusting the event's filename. On macOS, FSEvents can coalesce a burst of changes into a single `change` event that names the watched directory rather than the new file, so a newly saved plan was sometimes missed and its pending interaction never resolved. It also rescans every 2 s as a fallback, because `fs.watch` can deliver no events at all on a loaded host. A plan overwritten under the same name (for example, written to a temp file and renamed over the plan) still resolves, because the watcher compares each plan's modification time as well as its name. The fallback interval can be disabled with the new `pollMs: null` constructor option. Because the watcher compares modification times, saving a plan in place now also resolves any still-pending interaction whose issue ID matches the plan.

  `InteractionQueue.updateStatus` is now idempotent and returns whether the status changed. Calls for the same interaction run one at a time, and a call that finds the status already set writes nothing and emits nothing, so `interaction.resolved` fires once per resolution. Plan handling in `PlanWatcher` is also serialized. `POST /api/v1/interactions/{id}/resolve` returns 409 when another request resolved the interaction between its read and its write.

- Updated dependencies [b3439ce]
- Updated dependencies [b7120a9]
- Updated dependencies [dfdd909]
- Updated dependencies [de6b3f5]
- Updated dependencies [b66cfac]
- Updated dependencies [51e11b0]
- Updated dependencies [56c00de]
- Updated dependencies [4cec47e]
- Updated dependencies [7ed25ea]
- Updated dependencies [c2abc2e]
- Updated dependencies [9474f1d]
- Updated dependencies [edcc751]
- Updated dependencies [bbc192c]
- Updated dependencies [9c5bfd9]
- Updated dependencies [cb62501]
- Updated dependencies [72a16b4]
  - @harness-engineering/core@0.58.0
  - @harness-engineering/graph@0.16.2
  - @harness-engineering/types@0.38.0
  - @harness-engineering/intelligence@0.15.2
  - @harness-engineering/local-models@0.8.2

## 0.30.1

### Patch Changes

- Updated dependencies [a761d42]
- Updated dependencies [abcabad]
  - @harness-engineering/core@0.57.1

## 0.30.0

### Minor Changes

- 9be57d2: Add user-level trusted autonomy mode: `resolveAutonomy` with flag/session/env/user-config precedence, a home-dir session-override store whose agent-callable path (`manage_state set-autonomy`) can only lower autonomy, a `gather_context` `autonomy` include, and `harness autonomy show|set`.

  Raises can come only from `~/.harness/config.json` or an interactive `harness autonomy set`: the `HARNESS_AUTONOMY*` environment tier (reachable from a project `.env`) can only lower. A raise is bound to an existing `.harness/sessions/<slug>/`, expires (default 24h, `--for <duration>`), and is appended to `~/.harness/autonomy-audit.log`. Corrupt overrides fail closed, override writes are locked, and all worktrees of a repo share one override. A new minimal-profile `autonomy-guard` PreToolUse hook blocks agent raises via `harness autonomy set` (and any `autonomy set` whose level or audit is not literally a lowering), a `harness` invocation whose runtime-built argument (`$VAR`, `$(…)`, backticks) could select `autonomy set` (runtime-built arguments to other literal subcommands, and to `autonomy log` / `autonomy show`, stay allowed), `cd` or variable assignment aimed at `~/.harness`, and agent writes to `~/.harness/config.json`, `~/.harness/session-overrides/` and `~/.harness/autonomy-audit.log`.

  Session slugs are now validated by one shared rule, so `resolveSessionDir` (and every `session` argument that reaches it) newly rejects slugs containing `:`, dot-only slugs (`.`, `...`), slugs with leading or trailing whitespace, and Windows reserved device names (`CON`, `NUL`, `COM1`, ...).

  Add the trusted-autonomy decision log: a `record_auto_decision` MCP tool (standard tier) that validates each entry strictly, stamps `ts` and `autonomySource` itself (caller-supplied values are rejected), refuses entries the resolved autonomy does not permit, and appends one line to `.harness/sessions/<slug>/auto-decisions.jsonl` (append-only; a failed write returns `recorded: false` with `action: "pause"`). `harness autonomy log --session <slug> [--json]` summarizes counts by class, `audited N/M` (M counts every judgment decision, including audit `unavailable`/`off`), the agreement rate and escalations; core exports the pure `renderAutoDecisionSummary` for end-of-run summaries. Override-lock release now verifies ownership before unlinking. The `autonomy-guard` hook also blocks agent Write/Edit/Bash writes to `auto-decisions.jsonl` (reads stay allowed). `harness cleanup-sessions` (including `--all`) no longer TTL-deletes a session whose `auto-decisions.jsonl` is non-empty, and `harness autonomy log` reads the newest archived copy (`.harness/archive/sessions/<slug>-<date>`) when the live session is gone.

  Add the trusted-autonomy Pause Protocol (`agents/skills/templates/pause-protocol.md`): every pause point in the brainstorming, planning, autopilot, execution, soundness-review, code-review and integration skills is labelled `ceremony`, `judgment`, `irreversible` or `gate` (enforced by a test). In trusted mode, ceremony and judgment pauses auto-resolve only after `record_auto_decision` succeeds, and judgment forks first pass a blind re-derivation and refutation self-audit; irreversible and gate pauses always stop. Autopilot `--fast` no longer auto-approves plans or INTEGRATE. Autopilot, execution and brainstorming print the auto-decision summary at the end of a run. Invocation flags may now only lower autonomy (`resolveAutonomy` ignores a `trusted` or audit-off flag with a warning), and Tier-1 workflow skills accept `--supervised` / `--audit`. Decision-log text accepts ZERO WIDTH NON-JOINER / JOINER, `harness autonomy log` says when older archived copies of a session exist, and `harness cleanup-sessions` reports sessions it kept because they hold an auto-decision log (`retained` in `--json`).

  Generated Claude Code persona subagents now list the four Pause Protocol MCP tools (`gather_context`, `manage_state`, `record_auto_decision`, `emit_interaction`) under both the `harness` and `harness-claude` plugin server names, so trusted mode reaches inside autopilot's planner and executor. Personas can therefore write the decision log, whose audit statuses remain agent-reported. A dispatched subagent cannot spawn the blind auditor, so instead of taking a judgment fork unaudited it hands it back as a `judgment-fork:` handoff blocker that autopilot audits in the main session.

  The sentinel injection scanner (INJ-UNI-001) no longer flags ZERO WIDTH NON-JOINER / JOINER between characters of a joining script (Arabic, Syriac, N'Ko, Mongolian, the Indic scripts, Sinhala) or inside an emoji ZWJ sequence (VARIATION SELECTOR-16 counts only after a pictograph); ZERO WIDTH SPACE, BOM, WORD JOINER and out-of-context ZWNJ/ZWJ still taint.

  The orchestrator routes a dispatch whose handoff (session, stream or global) carries an `audit-disagreement:` or `judgment-fork:` blocker to its `needs-human` queue, with the handoff's `concerns` as reasons; it records the `needs-human` verdict and neither ships nor re-dispatches the unit. Staged dispatch checks after every passing stage, through a new optional `humanDecisionAfterStage` engine seam.

### Patch Changes

- bfbb818: fix(triage): a fail-safe retrospective block is no longer counted as a graded mispredict. When the post-diff retrospective blocks because nothing could be judged (a missing or garbled prediction, or an unclassifiable actual), the `triage_outcome` event is still recorded for forensics but now carries `graded: false`, and the precedent base rate and the autonomy-ratchet sample skip it. The block still escalates exactly as before. Outcomes recorded before this change have no flag and aggregate exactly as they did.
- 1d704b1: Fix the CommonJS entry so `require('@harness-engineering/orchestrator')` works on Node 22. The deprecated Ink TUI was imported at module top level, and `ink` pulls in `yoga-wasm-web`, whose top-level `await` made every `require()` of the package throw `ERR_REQUIRE_ASYNC_MODULE`. `launchTUI` now loads the renderer lazily; its signature is unchanged, and a TUI load or mount failure surfaces as a rejection of `waitUntilExit()`.
- c174c68: fix(scan-config): stop reading Markdown structure as injection or path traversal (#2052)

  `harness scan-config` (and the orchestrator's pre-dispatch workspace scan) reported
  Markdown table syntax as `INJ-SUS-001` / `INJ-SUS-002` (cell-edge padding and the
  `| --- |` separator row) and fenced code samples as `INJ-SUS-*` / `SEC-PTH-001`.
  On this repository's AGENTS.md that was 56 false `INJ-SUS-*` findings out of 89.
  Findings in CLAUDE.md / AGENTS.md now go through `suppressMarkdownStructureFindings`
  (new core export): those three rules are dropped on table separator rows, on cell-edge
  padding, and inside fenced code blocks. Whitespace / delimiter runs inside a cell's
  own text, and every other injection rule (in prose, table cells and fences), still fire.

- c8d94bf: Fix webhook deliveries over a subscription's `maxConcurrentPerSub` cap being stranded `in_flight` until the next restart. The delivery worker now claims only rows it can execute (the per-subscription budget is enforced inside the queue's claim transaction), so over-cap deliveries go out in-process once a slot frees.
- Updated dependencies [977ca7f]
- Updated dependencies [f9e8f49]
- Updated dependencies [10e2b9d]
- Updated dependencies [723e1b8]
- Updated dependencies [08e263b]
- Updated dependencies [468f0b6]
- Updated dependencies [8e49d22]
- Updated dependencies [8fa9c1a]
- Updated dependencies [6c94b08]
- Updated dependencies [5c29f94]
- Updated dependencies [4224017]
- Updated dependencies [fa244bf]
- Updated dependencies [128f318]
- Updated dependencies [f90bd73]
- Updated dependencies [5d9e0d2]
- Updated dependencies [90ddc68]
- Updated dependencies [c5e6e98]
- Updated dependencies [894c1ad]
- Updated dependencies [971dc7b]
- Updated dependencies [637d4d6]
- Updated dependencies [3b9e2de]
- Updated dependencies [b601a76]
- Updated dependencies [bfbb818]
- Updated dependencies [9172328]
- Updated dependencies [adeddbf]
- Updated dependencies [8d806ca]
- Updated dependencies [e0ac108]
- Updated dependencies [4d2a1aa]
- Updated dependencies [58e51ec]
- Updated dependencies [9f4fa80]
- Updated dependencies [dbd11fb]
- Updated dependencies [3c24996]
- Updated dependencies [be96ebb]
- Updated dependencies [1ba5dea]
- Updated dependencies [eda3e1b]
- Updated dependencies [4d3a1fd]
- Updated dependencies [d6901a1]
- Updated dependencies [6ceae58]
- Updated dependencies [8f9c25f]
- Updated dependencies [c922aec]
- Updated dependencies [977cda6]
- Updated dependencies [c174c68]
- Updated dependencies [01efd0a]
- Updated dependencies [c97e30f]
- Updated dependencies [73e2ab6]
- Updated dependencies [81dce13]
- Updated dependencies [9be57d2]
- Updated dependencies [40be940]
  - @harness-engineering/core@0.57.0
  - @harness-engineering/graph@0.16.1
  - @harness-engineering/types@0.37.0
  - @harness-engineering/intelligence@0.15.1
  - @harness-engineering/local-models@0.8.1

## 0.29.0

### Minor Changes

- a6f5f19: Move every package from `zod ^3.25.76` to `zod ^4.6.6` for GHSA-mrhx-c7xc-m3w5
  (high: zod can exhaust memory while validating oversized constrained collections).
  The advisory covers every `zod < 4.6.6` and no patched 3.x exists, so this is a major
  upgrade of the validator rather than a floor bump. Root `pnpm.overrides` gains
  `"zod": ">=4.6.6 <5"` so transitive dependents (`@mistralai/mistralai`, the MCP SDK,
  `openai`, `@anthropic-ai/sdk`) resolve the same patched copy; the lockfile has no
  `zod@3` left. `@asteasolutions/zod-to-openapi` moves `^7.3.0` -> `^8.5.0` (its zod 4
  line); `docs/api/openapi.yaml` regenerates byte-identical.

  **Silent allowance bug this exposed.** In zod 4 an enum-keyed `z.record` is
  exhaustive. `ArchAllowanceSchema.categories` used one, so an allowance listing only the
  categories it acknowledges (the normal case) failed `safeParse`, and
  `loadArchAllowances` skipped it without a word — the acknowledged regression stopped
  counting. Every enum-keyed record (allowance categories, baseline/timeline metrics,
  threshold config, trend/prediction categories and deltas, the routing
  `complexityTierMatrix`, the GitHub tracker `statusMap`) is now `z.partialRecord`, which
  is what zod 3 did at runtime and what their inferred types already said.

  Other zod 4 semantics ported rather than shimmed (no `zod/v3` imports):
  - Object `.default({})` / array-of-object defaults that relied on zod 3 parsing the
    default through the inner schema are now `.prefault()`, so nested defaults still fill.
  - `skillHooks` stays `undefined` when absent (zod 4 applies an inner `.default()` even
    under `.optional()`).
  - The JSON-schema converter used by the analysis providers and the
    `harness.config.json` stripped-key walker read zod 3 internals (`_def.typeName`);
    under zod 4 they would have emitted `{}` / reported no dropped keys. Both are ported
    to `_zod.def`, and the converter gains tests.
  - `validateConfig` no longer misreports a missing field as a type mismatch (zod 4
    dropped `received` from `invalid_type` issues).
  - Single-argument `z.record(v)` -> `z.record(z.string(), v)`; `errorMap` -> `error`.

  Bump level is `minor`: these packages export zod schemas, and a consumer that composes
  them with its own zod 3 instance will not interoperate. User-visible validation
  messages also change wording (e.g. "Invalid input: expected number, received string").

### Patch Changes

- 58bd1ac: `AuditLogger.flush()` now drains writes enqueued while it is waiting, not just the
  ones queued when it was called, and `OrchestratorServer` exposes `flushAudit()` so the
  owner of the audit log's directory can drain the fire-and-forget request-path write
  before removing it. The audit contract is unchanged: appends stay best-effort, are
  never awaited by the request handler, and a failed write only warns.

  Before this, a test that closed the server and removed its temp dir could leave an
  audit write in flight; its late `[audit] write failed` warning landed after the vitest
  worker tore down and failed an otherwise-green run with an error blamed on an
  unrelated test file (#2265). The server test teardowns now drain the audit write first.

- ed24d7d: Guard every child-process stdin that is written to with an `'error'` listener. A child that exits before draining its stdin (crash, early exit, kill) made the pending write fail with `EPIPE`; with no listener that error was unhandled and crashed the host process — and intermittently failed `@harness-engineering/core#test:coverage` with every test passing (#2298). Closed-pipe errors (`EPIPE`, `ECONNRESET`, `EOF`, `ERR_STREAM_DESTROYED`) are now ignored because the child's exit status already decides the outcome; any other stdin error still fails the call (core CI review runner, intelligence CLI analysis providers, orchestrator ssh/serverless backends). The fire-and-forget telemetry flush ignores all stdin errors.
- c1a2e11: The codex backend no longer hangs a turn when the consumer pulls the next event after
  codex's stdout has already closed. `runTurn` created its readline line iterator lazily,
  after yielding its first event, and a readline iterator created on a closed interface
  never ends. A killed or fast-exiting codex could therefore stall the stage forever. The
  iterator is now attached before the first yield, so it buffers both the lines and the close.
- 4b89e1d: Add `Orchestrator.waitForBackgroundTasks()`, which resolves once every fire-and-forget
  agent run dispatched so far has fully finished, including the `git worktree` cleanup
  on its completion path. `stop()` still does not wait for these runs, because a real
  agent session can be long-lived. A caller that must not race the background work can
  now await it explicitly instead of sleeping for a guessed interval. The orchestrator's
  integration tests use this before removing their temp workspace. That removal used to
  fail with a permanent `EBUSY` on Windows while a git child was still running in the
  worktree (#2089).
- 7b6d66d: Small fixes from the round-2 fleet follow-ups:
  - `align-design-system` now aligns the project named by `-c` instead of the current directory, and stops with an error if that config can't be loaded (#2463). `design-pipeline` uses the same shared root resolver.
  - `harness agent review` now gives the review pipeline each file's real diff text; before, every file mapped to an empty string (#2454).
  - `agent review` and `pre-merge-brief` read git output with a raised `maxBuffer`, so a diff over 1MB no longer throws `ENOBUFS` (#2454, #2455).
  - `Orchestrator.waitForBackgroundTasks()` now also waits for staged workflow runs (#2457).
  - The benchmark runner's `discover()` uses a real glob match instead of `find` plus a substring test, so mid-path wildcards work and it runs on Windows (#2461).

- Updated dependencies [a6f5f19]
- Updated dependencies [ea5c3ca]
- Updated dependencies [d7c9d31]
- Updated dependencies [8f9db1c]
- Updated dependencies [ed24d7d]
- Updated dependencies [effcc4c]
- Updated dependencies [b19f746]
- Updated dependencies [a3fefcb]
- Updated dependencies [0ef499d]
- Updated dependencies [7c3729c]
- Updated dependencies [ed36a56]
- Updated dependencies [586cd38]
- Updated dependencies [b53c95d]
- Updated dependencies [b53c95d]
- Updated dependencies [b53c95d]
- Updated dependencies [4038425]
- Updated dependencies [7d69d52]
- Updated dependencies [6423d8d]
- Updated dependencies [f298c0b]
- Updated dependencies [b5b0395]
- Updated dependencies [8110b23]
- Updated dependencies [7b6d66d]
- Updated dependencies [d7132fb]
- Updated dependencies [0e95b0d]
- Updated dependencies [0e95b0d]
- Updated dependencies [a6f5f19]
  - @harness-engineering/core@0.56.0
  - @harness-engineering/intelligence@0.15.0
  - @harness-engineering/graph@0.16.0
  - @harness-engineering/types@0.36.0
  - @harness-engineering/local-models@0.8.0

## 0.28.0

### Minor Changes

- bcfbe81: The agent-exit quality verdicts are now DISCRIMINATED, so an operator can tell why a unit escalated. Both feeders (the 4c single-agent security/acceptance-eval feeder and the post-diff routing retrospective) previously returned `'quality-fail' | undefined`, collapsing four situations into two values: a judged defect looked identical to a fail-safe block taken because the triage store could not be read, and "the scan found nothing" looked identical to "there was nothing to scan". Each exit now yields a `QualityVerdict` — `defect`/`clean` with the judging `source` (`security`, `acceptance-eval`, `retrospective`), `unjudged` with a `reason` (`router-off`, `empty-diff`, `triage-off`, `no-external-id`, `no-record`, `eval-declined`, `store-unreadable`, `internal-error`), or `fail-safe` with a `reason` (`store-unreadable`, `prediction-unparseable`, `actual-unclassifiable`, `internal-error`) — and every normal exit emits one structured `amr:quality-verdict` log line carrying both verdicts.

  Escalation behaviour is unchanged: `toOutcomeClass` collapses each verdict back to exactly the class the feeder returned before (defect and fail-safe escalate; clean and unjudged are neutral), pinned table-driven over every variant, and the exit seam still composes the collapsed values with `??`. The existing prose `amr:quality-fail — …` lines are untouched.

  The same conflation existed one layer down, in the comparator the retrospective feeds: `compareToPrediction` returned the same `action: 'block-escalate'` for a JUDGED overrun and for an input it could not compare at all (a missing/garbled prediction or post-diff verdict), so the feeder labelled every comparator block `defect/retrospective`. `RetrospectiveComparison` now additionally carries a `reason` (`matched`, `level-overrun`, `blast-overrun`, `unjudgeable-prediction`, `unjudgeable-actual`) and the feeder maps the two unjudgeable reasons to a `fail-safe` verdict via `retrospectiveFailSafeReason`. `matched`, `exceededBy` and `action` are unchanged, so the recorded triage outcome and the escalation class are both identical; only the operator-facing label differs. Both unjudgeable reasons are, today, unreachable through the orchestrator — the event log's strict level enum drops a garbled stored prediction and the classifier's tie-break schema constrains the fresh verdict — so this is defence-in-depth for the exported comparator rather than a live-path fix.

### Patch Changes

- 50f1f47: Clear the 34 active dependency advisories that had been failing the blocking
  `Reconcile audit exceptions` check on every PR since 2026-10-05, and cover the two
  that have no upstream patch with a time-boxed register.

  `pnpm audit` goes from **34 active advisory entries (31 distinct GHSA ids) to 2** — all four
  criticals and ten of eleven highs clear.

  Twelve `pnpm.overrides` floors raised or added: `@grpc/grpc-js` (^1.14.5), `ip-address`
  (>=10.7.1), `fast-uri` (>=3.1.8 <4), `undici` (^7.29.1), `shell-quote` (^1.11.0),
  `brace-expansion@2` (>=2.1.7 <3), `brace-expansion@5` (>=5.0.12 <6), plus new floors for
  `proxy-addr` (>=2.0.8), `source-map-js` (>=1.2.2), `postcss-selector-parser` (>=7.1.6) and
  `@vue/server-renderer` + `vue` (both >=3.5.42, floored together so the runtime and its
  server-renderer cannot skew). Two direct dependency ranges move with them: `handlebars`
  ^4.7.9 → ^4.7.10 (`cli`, `linter-gen`) and `@modelcontextprotocol/sdk` ^1.29.0 → ^1.31.0
  (`cli`, `orchestrator`).

  Note on the mechanism, because it is not what it looks like: **every one of the seven existing
  floors already permitted its patched version.** They sat below it because these are transitives
  declared in no workspace manifest, so `pnpm update` has no dependency spec to advance and only an
  edit to the override _string_ moves them. Filed separately as the reason this recurs.

  Two advisories cannot be cleared at all — `braces` (GHSA-vfj7-8cjw-p6xm) and `sprintf-js`
  (GHSA-hp3w-g68c-fv3c) both report `patched_versions: "<0.0.0"`, so no patched release exists.
  They are covered by a deliberately narrow two-entry `auditExceptions` register with a
  per-advisory justification and a dated `expires`, not by a blanket exemption.

- Updated dependencies [5290f5c]
- Updated dependencies [22b5f40]
- Updated dependencies [bcfbe81]
- Updated dependencies [f8dae74]
- Updated dependencies [3cdc0ba]
  - @harness-engineering/core@0.55.0
  - @harness-engineering/types@0.35.0
  - @harness-engineering/intelligence@0.14.0
  - @harness-engineering/graph@0.15.3
  - @harness-engineering/local-models@0.7.12

## 0.27.2

### Patch Changes

- Updated dependencies [a966085]
- Updated dependencies [4ef72cb]
  - @harness-engineering/core@0.54.1

## 0.27.1

### Patch Changes

- Updated dependencies [4915e23]
- Updated dependencies [9434fd5]
  - @harness-engineering/core@0.54.0

## 0.27.0

### Minor Changes

- c68626f: Remote comprehension consumer reads the `pnyon login` serve token from `~/.pnyon/credentials.json`

  After `pnyon login` writes an identity-bound serve token to the global `~/.pnyon/credentials.json`
  (under the published `comprehension-serve-token` key), the harness comprehension consumer now reads
  it automatically — so a hosted-vault read no longer needs a per-repo `.env.local` /
  `PNYON_COMPREHENSION_SERVE_TOKEN` env var. Serve-token precedence is: env
  `PNYON_COMPREHENSION_SERVE_TOKEN` (explicit override) → global `~/.pnyon/credentials.json`.
  - **core**: new `readPnyonServeToken` (fail-SAFE — a missing/malformed/unreadable credentials file
    returns `undefined` so the consumer degrades to local comprehension, never throws) and a new
    impure `resolveRemoteComprehensionWithGlobalToken(env, file?, deps?)` wrapper that injects the
    global token into a COPIED env before delegating to the still-pure `resolveRemoteComprehension`,
    threading the committed `comprehension.remote` block through unchanged. Both exported from the
    comprehension barrel; the pure resolver is unchanged (cli + orchestrator resolve identically).
  - **cli**: `get_comprehension` and `gather_context` resolve the serve token via the new wrapper
    (the committed `comprehension.remote` file block is still passed through).
  - **orchestrator**: the dispatch leaf pre-warm resolves the serve token via the new wrapper.

  The non-secret routing (`comprehension.remote` enable/url/outpost/trust) still merges committed
  config with env (env wins); only the serve token gains the global-credential fallback. No token ⇒
  falls back to LOCAL, so CI + tokenless teammates are unaffected.

### Patch Changes

- Updated dependencies [c68626f]
  - @harness-engineering/core@0.53.0

## 0.26.0

### Minor Changes

- f1b3d32: Read comprehension from a remote hosted vault (harness-comprehension-serve consumer)

  `get_comprehension`, `gather_context`, and the orchestrator leaf pre-warm can now serve a
  module's compiled unit from a hosted vault (e.g. pnyon) instead of always recompiling locally:
  - **core**: `createHttpComprehensionReadIO` — a read-only `ComprehensionIO` that fetches a
    module's `_module.md` over HTTP (identity-bound bearer serve token, injected `fetch`;
    404 → ENOENT-shaped so the gate treats it as absent) with a batch `listUnitPaths` that primes
    a read cache. The env-driven opt-in `resolveRemoteComprehension` now lives in core too
    (`HARNESS_COMPREHENSION_STORAGE=remote` + `_REMOTE_URL` + `_OUTPOST` +
    `PNYON_COMPREHENSION_SERVE_TOKEN`, never the committed `harness.config.json`) so the cli and the
    orchestrator resolve it identically. Both exported from the comprehension barrel.
  - **cli**: `get_comprehension` and `gather_context` are remote-first serves — with no local
    source they trust the vault (Mode B, opt-in `HARNESS_COMPREHENSION_TRUST_REMOTE`); with local
    source they validate the remote unit against the working tree (Mode A) and fall through to a
    LOCAL recompile on a mismatch or a remote miss/error. `config.ts` now re-exports the resolver
    from core. The local store remains the sole writer.
  - **orchestrator**: the leaf pre-warm reads through the hosted Outpost when remote is configured
    (bypassing the local `.harness/comprehension` early-out), so a consumer with no local tree still
    gets pre-warm from pnyon under `trustRemote`; unconfigured behavior is byte-identical to before.

- 1cb8e51: Team-friendly hosted-comprehension config: committed `comprehension.remote` block + default URL

  Adopting the hosted-comprehension read path is now a committed, team-shared config instead of
  per-developer env plumbing — while the secret stays out of git:
  - **Committed, non-secret routing** — a new `comprehension.remote` block in `harness.config.json`
    (`{ enabled, url?, outpost, trustRemote? }`) supplies the routing for the whole team. The env
    (`HARNESS_COMPREHENSION_*`) overrides each field per developer/machine. The serve token is the one
    exception: it is read ONLY from `PNYON_COMPREHENSION_SERVE_TOKEN` (env) and is never a config
    field, so no secret is committed. No token ⇒ falls back to LOCAL, so CI + tokenless teammates are
    unaffected even when `enabled` is committed.
  - **Default URL** — `HARNESS_COMPREHENSION_REMOTE_URL` (and the committed `url`) are optional; both
    default to `DEFAULT_REMOTE_URL` (`https://core.pnyon.com`, exported from core). The URL is the one
    value nobody can guess.
  - `resolveRemoteComprehension(env, file?)` now merges the committed block with the env; `get_comprehension`,
    `gather_context`, and the orchestrator leaf pre-warm all pass the committed block. `harness
public-outposts` needs only a serve token.

  `STORAGE=remote` stays an explicit opt-in (env `HARNESS_COMPREHENSION_STORAGE`, or committed
  `remote.enabled`), and `TRUST_REMOTE` stays default-off.

### Patch Changes

- Updated dependencies [eaa5bbb]
- Updated dependencies [f1b3d32]
- Updated dependencies [1cb8e51]
- Updated dependencies [5297681]
- Updated dependencies [7789346]
  - @harness-engineering/core@0.52.0

## 0.25.2

### Patch Changes

- Updated dependencies [16ea8f9]
  - @harness-engineering/core@0.51.0

## 0.25.1

### Patch Changes

- a97e8cf: security(orchestrator): resolve `liquidjs` to 10.27.2 to clear GHSA-4r6h-5v86-94p3

  [GHSA-4r6h-5v86-94p3](https://github.com/advisories/GHSA-4r6h-5v86-94p3) / `CVE-2026-69222`
  (high, published 2026-09-08T18:10Z) reports that LiquidJS's `join` filter charges
  `memoryLimit` by element count rather than by produced string length, so a template author
  can bypass `memoryLimit` and exhaust process memory. Affected: `liquidjs <= 10.27.1`;
  first patched: `10.27.2`.

  **Lockfile only — no manifest change.** `packages/orchestrator/package.json` already
  declares `"liquidjs": "^10.26.0"`, and the patched `10.27.2` is inside that range, so this
  is a three-line `pnpm-lock.yaml` resolution bump: no range edit, no `overrides` pin, and no
  `auditExceptions` entry. `10.27.2` carries an identical dependency shape to `10.27.1`
  (`commander: ^10.0.0`), the same `engines.node: >=16`, and the same `bin` map, so nothing
  transitive moves.

  **Evidence strength: `lockfile-only`, deliberately not inflated to `reached`.** The control
  the advisory bypasses is not in use here: `packages/orchestrator/src/prompt/renderer.ts:7`
  constructs `new Liquid({...})` with no `memoryLimit` configured, and no `join:` filter
  appears in any orchestrator template. The bump is still correct — a resolved version inside
  a published affected range is a concrete fact — but the practical exposure in this repo is
  low, and it should not be read as a reachable sink.

  Refs #2087.

- Updated dependencies [38ce1c6]
  - @harness-engineering/core@0.50.0

## 0.25.0

### Minor Changes

- 0924779: craft(orchestrator): unit- and intent-carrying names for three `src/core` exports

  `calculateRetryDelay` → `calculateRetryDelayMs`, `periodLengthMs` → `resolvePeriodLengthMs`, and
  `reconcile` → `reconcileRunningIssues`. The first two now carry the `Ms` unit suffix this package
  already uses (`maxRetryBackoffMs`, `CONTINUATION_DELAY_MS`, `WEEK_MS`, `DAY_MS`); the third takes the
  name its own doc comment already used ("Reconcile running issues against their current tracker
  states"), which distinguishes it from the several unrelated `reconcile` symbols elsewhere in the repo.

  **Not a break.** Each old name survives as an exported `@deprecated` alias bound to the identical
  function object, and all six names are exported from the package root. `tests/core/naming-aliases.test.ts`
  imports both halves of every pair from the entry point and asserts reference identity, so an alias that
  is declared but omitted from the barrel fails the test suite rather than silently breaking consumers.

  Internally, `reconciliation.ts`'s local accumulator is now `sideEffects` rather than the bare `effects`.

  Refs #2001.

### Patch Changes

- e7340f5: Support `roadmap.tracker.kind: "pnyon"` in `harness roadmap sync`

  Harness had two tracker adapter families: `RoadmapTrackerClient` (items and
  evidence), which gained a Waypoint implementation, and `TrackerSyncAdapter`
  (tickets and comments), which drives `roadmap sync` and had none. A project
  configured for Waypoint could therefore be read but never synced — the command
  refused the config outright. This adds the missing half.
  - `PnyonSyncAdapter` translates `TrackerSyncAdapter` onto the Waypoint ledger,
    delegating to the existing client adapter so the versioned-command conflict
    contract applies unchanged.
  - `TrackerSyncConfig` is now a discriminated union (`github` | `pnyon`), so
    GitHub-only fields are a type error under a pnyon tracker rather than a
    silently ignored key. A pnyon tracker requires `url` and takes no
    `statusMap` — Waypoint carries roadmap statuses natively, so the identity map
    is derived.
  - `roadmap sync` builds the Waypoint adapter, reading its credential from
    `roadmap.tracker.token` or `PNYON_TOKEN` (including from a project `.env`,
    which the previous `GITHUB_TOKEN`-shaped guard skipped).
  - Comments are first-class `commented` evidence entries rather than lifecycle
    events carrying prose.
  - `fetchTicketState` and `assignTicket` have no Waypoint equivalent and return
    an explanatory error instead of a silent no-op.
  - `roadmap reconcile` refuses a non-github tracker with a message explaining
    why: it filters on GitHub's separate closed/completed state, which Waypoint
    does not model, so running it would reconcile nothing while exiting 0.

  The orchestrator's two tracker-sync call sites now narrow to the `github` kind
  before using GitHub-shaped config, rather than assuming every tracker is one.

  Refs #1863.

- 1f365ad: security(deps): clear all eight active audit advisories so `Reconcile audit exceptions` passes

  The `Reconcile audit exceptions` gate (issue #1324) was failing on `main` and on every open
  PR with eight active advisories and no covering register entries. This resolves all of them
  by upgrading, not by adding `auditExceptions` entries.

  | Advisory            | CVE            | Severity | Package                    | Vulnerable        | Resolved to |
  | ------------------- | -------------- | -------- | -------------------------- | ----------------- | ----------- |
  | GHSA-4r6h-5v86-94p3 | CVE-2026-69222 | high     | `liquidjs`                 | `<=10.27.1`       | `10.27.2`   |
  | GHSA-82fw-gwwq-j7x9 | CVE-2026-84373 | moderate | `vitest`, `@vitest/mocker` | `>=2.1.0 <4.1.11` | `4.1.11`    |
  | GHSA-2883-xcg3-v3hh | CVE-2026-84375 | high     | `js-yaml` (3.x)            | `>=3.0.0 <3.15.2` | `3.15.2`    |
  | GHSA-2883-xcg3-v3hh | CVE-2026-84375 | high     | `js-yaml` (4.x)            | `>=4.0.0 <4.3.2`  | `4.3.2`     |
  | GHSA-gqvv-2mrq-wpjv | CVE-2026-84365 | moderate | `hono`                     | `<4.13.5`         | `4.13.7`    |
  | GHSA-g6gw-c38x-mqfc | CVE-2026-84364 | moderate | `hono`                     | `<4.13.5`         | `4.13.7`    |
  | GHSA-crvj-82cr-hjcx | CVE-2026-84363 | moderate | `hono`                     | `<4.13.5`         | `4.13.7`    |

  `liquidjs` and `vitest` are lockfile-only re-resolutions inside ranges the manifests already
  declare. `hono` and `js-yaml` move via the root `pnpm.overrides` floors (`hono` `>=4.12.34`
  -> `>=4.13.5`; `js-yaml@3` `>=3.15.1` -> `>=3.15.2`; `js-yaml@4` `>=4.3.1` -> `>=4.3.2`).

  **Repo-local scope.** No published manifest range changes: `@harness-engineering/dashboard`
  still declares `"hono": "^4.12.18"` and `@harness-engineering/orchestrator` still declares
  `"liquidjs": "^10.26.0"`. Downstream consumers' declared ranges are unchanged — they already
  permit the patched versions, but this repo does not force them.

  Refs #2087.

- Updated dependencies [5750b7f]
- Updated dependencies [177dcb5]
- Updated dependencies [e7340f5]
- Updated dependencies [d123a10]
- Updated dependencies [7eb21eb]
  - @harness-engineering/core@0.49.0
  - @harness-engineering/types@0.34.0
  - @harness-engineering/graph@0.15.2
  - @harness-engineering/intelligence@0.13.3
  - @harness-engineering/local-models@0.7.11

## 0.24.1

### Patch Changes

- af7e899: Scope `AnalysisArchive.list`'s ENOENT guard to the `readdir` instead of wrapping the per-file read loop too. One entry vanishing mid-scan discarded every record already read and reported the archive as empty, so the auto-publish and `publish-analyses` paths silently published nothing.
- 8e87cca: Scope `InteractionQueue.list`'s ENOENT guard to the `readdir` instead of wrapping the per-file read loop too. One entry vanishing mid-scan discarded every interaction already read and reported the queue as empty, silently breaking `push()`'s dedup pass and hiding pending human escalations.
- b9784fd: Add a shutdown latch so `stop()` cannot be undone by an in-flight tick. The polling loop re-arms itself from inside the tick's own `.finally`, so a `stop()` that landed after the poll timer fired but before that tick settled armed a new timer on a stopped orchestrator — the loop kept polling, and the refed timer kept the Node event loop alive, forever after shutdown.
- 6558ac0: fix(orchestrator): route PRDetector External-ID parsing through the core authority (#1857)

  `PRDetector` defined its own `parseExternalId` around a verbatim copy of the
  **pre-#1843** pattern `/^github:([^/]+)\/([^#]+)#(\d+)$/`, so the two-layer hardening
  that #1854 landed in `@harness-engineering/core` never reached this consumer. That file
  documents itself as the "single source of truth ... so the `github:owner/repo#NNN` shape
  can never drift" — a claim that was already false at this call site.

  The parsed `owner`/`repo` are interpolated into an authenticated
  `gh pr list --repo <owner>/<repo>`. Two things bound the exposure and are stated rather
  than overstated: the value travels through `execFile` **argv**, not a shell string, so
  this is not command injection, and `gh` performs its own `--repo` validation. This is a
  drift defect with a latent security dimension, not a second exploitable instance of
  #1843.

  `parseExternalId` now delegates to core's, and `githubRepoPath` is applied at both
  `--repo` argv sinks — `hasOpenPRForExternalId` and the public `fetchOpenPRClosures` —
  immediately before the value is built, because core's sink check deliberately never
  consults the regex, so loosening it again cannot silently re-open the traversal.

  The tightening is deliberately BREAKING for External-IDs GitHub itself could never have
  issued; that trade was made and accepted in #1843/#1854 and is propagated here rather
  than re-decided. `PRDetector`'s documented fail-open contract is unchanged: a rejected
  External-ID degrades on exactly the path an unparseable one already took — `false` from
  `hasOpenPRForExternalId`, `null` from `fetchOpenPRClosures`, a `logger.debug` line at the
  pre-existing level, no throw, and no candidate newly blocked.

- be93b09: Treat a blank secret-backend setting as unconfigured instead of forwarding it (#1883)

  `createSecretBackend` supplied its three optional defaults with `??`, which falls
  back only on `null` / `undefined`. An empty string is not nullish, so a blank
  `opVault` was treated as a real vault name and built the 1Password reference
  `op:///API_KEY/password` — no vault segment at all. A blank `vaultAddr` spawned
  the Vault CLI with `VAULT_ADDR=''`, and a blank `vaultPath` ran
  `vault kv get -format=json ''`.

  Blank is what an unset environment variable interpolated into JSON, a templated
  config whose substitution never fired, or a key created to be filled in later all
  leave behind — every one of which means "I did not configure this", which is what
  an absent key already means. A `nonEmptyString` guard now normalises blank and
  whitespace-only to `undefined` before the `??`, so those two spellings of
  unconfigured finally agree and take the same documented default.

  Blank is treated as absent rather than rejected because this repo draws its line
  at required-vs-optional, not blank-vs-absent: `registry.ts` rejects a blank
  required `url` and, two lines later, silently drops a blank optional `token`;
  `serverless.ts` validates the required `image` while leaving every
  optional-with-default field on a plain `??`. All three fields here are optional
  with a documented default. The refusal of a falsy `backend` — the required
  discriminant — is unchanged.

  Values are matched blank-or-not but returned untrimmed, so a legitimate vault name
  containing spaces still reaches the CLI unaltered. Absent-key and real-value
  behaviour is unchanged, which the pre-existing assertions continue to pin.

- 9bb33e0: Fix `server.port: 0` being treated as "disabled" and deflake the Windows CI ephemeral-port bind

  `ServerConfig.port` is typed `number | null` and documents `null` as the disable sentinel, but the
  orchestrator gated server construction on a truthiness test. A configured port of `0` is falsy, so
  it silently skipped server construction instead of binding an OS-assigned ephemeral port — even
  though `OrchestratorServer` implements and documents port-0 support via its `boundPort` getter.
  The gate now compares against `null`, so `undefined`/`null` still disable the server while `0`
  correctly requests an ephemeral port.

  This also removes a Windows CI flake: two integration tests guessed a random port in the
  30000-49999 range, which overlaps the ephemeral-port ranges Hyper-V/WSL reserve on Windows. A bind
  into a reserved range is refused with `EACCES` (not `EADDRINUSE`), failing the job on an unhandled
  rejection despite every test passing. Both sites now bind `0` and let the OS assign a free port.

- Updated dependencies [92d757a]
- Updated dependencies [c2054e4]
- Updated dependencies [9e6c8ff]
- Updated dependencies [3c3ab0e]
- Updated dependencies [463e016]
- Updated dependencies [a1094db]
- Updated dependencies [b42d146]
  - @harness-engineering/core@0.48.0
  - @harness-engineering/types@0.33.0
  - @harness-engineering/graph@0.15.1
  - @harness-engineering/intelligence@0.13.2
  - @harness-engineering/local-models@0.7.10

## 0.24.0

### Minor Changes

- 3f7d79e: feat(provenance): emit a machine-readable provenance trailer from agent-authored
  commits (#1531).

  Adds a distinct, governed git commit **trailer** carrying the provenance of an
  autonomous, agent-authored commit, so AI-authored work — specifically the
  _autonomous_ tier — is mechanically countable, joinable to cost, and auditable
  on gated paths. A pure `commit-trailer` primitive in `core` defines the schema
  (`Harness-Run: <skill>@<version>` plus `Harness-Provenance-Version`,
  `Harness-Run-Id`, `Harness-Lane`, `Harness-Agent`, `Harness-Model`,
  `Harness-Session`), a deterministic formatter/appender, and a parser that returns
  `null` for non-fleet commits. The trailer uses a distinct `Harness-*` namespace
  rather than co-opting `Co-authored-by:`, so mechanical tier detection is possible.

  The orchestrator's autonomous ship path (`WorkspaceManager.shipWorkspace`) stamps
  the trailer onto the commit message and — because the repo squash-merges — mirrors
  it into the PR body so the record survives the squash. Interactive and
  third-party commits (no run context threaded) are byte-unaffected.

  Scope note: this slice is the schema + formatter + parser + emission + docs. A CI
  check that verifies trailer presence/shape and a `harness provenance <sha>` reader
  CLI are deferred to follow-ups (see `Refs #1531`).

- 6dd0ae4: feat(waypoint): opt-in `sdlc.*` event emission and repo-local spool
  (pnyon/pnyon#124).

  Adds an additive, OPT-IN Waypoint emission layer: with `waypoint.sink`
  configured in `harness.config.json`, the sanctioned roadmap mutators
  (`setStatus`/`claim`/`release`), skill phase transitions (`emit_interaction`),
  persisted eval/UAT verdicts, and fleet artifact writes each append exactly one
  CloudEvents-1.0-profile `sdlc.*.v1` event to a bounded, per-process JSONL
  spool under `.harness/spool/` (drop-oldest at cap with a persistent
  `droppedEvents` counter; client-side best-effort secret scrub; ULID
  idempotency keys). The pinned 19-type `sdlc.*.v1` vocabulary is registered on
  the gateway webhook bus, delivered through the existing `GatewayEvent`
  envelope and `WebhookQueue` retry machinery via a new orchestrator-side
  bridge. A new `harness waypoint` command records fleet
  provenance/handoff artifacts and reports spool health.

  THE HARD INVARIANT: with no `waypoint.sink` configured, nothing changes —
  no new files, no new I/O, no behavior change to any existing command, mode,
  or test (verified by dedicated non-adopter invariance tests). Shipping
  spooled events to a hosted ingest is explicitly out of scope (pnyon owns
  ingest).

### Patch Changes

- Updated dependencies [19b70bb]
- Updated dependencies [e863f1e]
- Updated dependencies [37ee1e6]
- Updated dependencies [10f944a]
- Updated dependencies [3f7d79e]
- Updated dependencies [38f75c5]
- Updated dependencies [405b7ab]
- Updated dependencies [e19aa90]
- Updated dependencies [8e42ad2]
- Updated dependencies [98f650f]
- Updated dependencies [e3ffb67]
- Updated dependencies [966122c]
- Updated dependencies [672daa8]
- Updated dependencies [d51e370]
- Updated dependencies [7c4e332]
- Updated dependencies [d3673bf]
- Updated dependencies [67332aa]
- Updated dependencies [086f419]
- Updated dependencies [6dd0ae4]
- Updated dependencies [b72de12]
  - @harness-engineering/core@0.47.0
  - @harness-engineering/local-models@0.7.9
  - @harness-engineering/types@0.32.0
  - @harness-engineering/graph@0.15.0
  - @harness-engineering/intelligence@0.13.1

## 0.23.0

### Minor Changes

- 8ba0cf5: comprehension: the orchestrator dispatch pre-warm now enriches a leaf with its 1-hop blast radius (#1690). When a dependency graph is present, `resolveLeafPrewarm` serves the committed comprehension units of the seed module's DIRECT importers (the code that depends on the leaf) in addition to the issue-referenced seed, bounded by a token budget cap (`DEFAULT_BLAST_RADIUS_TOKEN_BUDGET`, 4000). The seed is always served; only the importer/dep enrichment is capped, so a hub (high fan-in) leaf serves fewer importer units rather than ballooning the prompt. It is 1-hop only (never the transitive closure), best-effort (a missing/empty/stale graph degrades to the byte-identical seed-only pre-warm), and never calls an LLM.

### Patch Changes

- 6dddc01: fix(orchestrator): honor `diagnosticRetryBudget` on stall and slot-wait retries. `handleStallDetected` and the slot-unavailable requeue branch of `handleRetryFired` now apply a diagnostic issue's tighter `diagnosticRetryBudget` — the same contract `handleWorkerExit` already enforces on a failed run — so a diagnostic issue that stalls or waits for a slot escalates on schedule instead of quietly inheriting the general `maxRetries` budget.
- 2eb9058: fix(orchestrator): `pruneCompleted` no longer evicts entries still inside the completion grace period. Over-threshold pruning now skips any `completed` entry younger than `pollIntervalMs * COMPLETED_GRACE_MULTIPLIER` (the same window `reconcileCompletedAndClaimed` uses), so a just-finished issue can't be dropped from `completed` in the tick it finished and re-dispatched on the next tick.
- a62b452: fix(orchestrator): guard `runAgentInBackgroundTask` against stale-abort cross-attempt contamination. An aborted, superseded attempt for an `issue.id` no longer fires `emitWorkerExit('Stopped by reconciliation')` against — nor evicts the tracked controller/pid of — a newer attempt that has since re-taken the same `issue.id`. The post-loop and `finally` cleanups now gate on an `isCurrentAttempt()` identity check.
- cc41531: fix(orchestrator): clean up the worktree on a fail-closed routing terminal. `finalizeRoutingTerminal` now calls `cleanWorkspaceWithGuard` for the attempt, so a deterministic `PrivacyNoMatch` / budget-exhausted terminal no longer leaks the git worktree that `ensureWorkspace` already created before `route()` threw — matching every other terminal completion path.
- 6ee4878: docs(codex-backend): attach the three-shape `agent_message` protocol JSDoc to `extractCodexAgentMessage`

  The block documenting the nested/item/flat `agent_message` extraction contract sat above the trivial `nonEmptyString` guard instead of above the exported `extractCodexAgentMessage` it describes, so IDE hover attached it to the wrong function and the real extractor was undocumented. Comment relocation only — no runtime or type change. (craft-fleet COPY-R008)

- f516731: fleet: extend a build lane's isolation boundary beyond the git worktree to user-global `~/.claude` state via a per-lane `CLAUDE_CONFIG_DIR` config-dir override (#1299, ADR 0098).
  - `@harness-engineering/core` adds a pure primitive `fleet/lane-state-isolation.ts` (`buildLaneStateEnvOverride` / `applyLaneStateEnv` / `resolveLaneClaudeConfigDir`) that redirects `~/.claude` into a sandbox under the worktree's gitignored `.harness/lane-state/`.
  - `@harness-engineering/burn` `resolvePaths()` now derives the HUD store base from `CLAUDE_CONFIG_DIR` before falling back to `$HOME/.claude`, so a lane's HUD verification writes land in its sandbox instead of the operator's real store. Explicit `CLAUDE_HUD_*` overrides still win.
  - `@harness-engineering/orchestrator` `buildSubprocessEnv` gains a `laneStateScope` option applying the override; `ClaudeBackend` threads it in, opt-in via `laneStateIsolation` / the `HARNESS_LANE_STATE_ISOLATION` flag (off by default so a normal single-run agent keeps its real login/credentials).

- Updated dependencies [ec12a15]
- Updated dependencies [07a57a1]
- Updated dependencies [44d58bf]
- Updated dependencies [f516731]
  - @harness-engineering/core@0.46.0
  - @harness-engineering/intelligence@0.13.0

## 0.22.0

### Minor Changes

- 427dfb4: Add the compiled comprehension substrate (#1558): a persistent, incrementally
  recompiled per-module comprehension layer (LLM summary + invariants, static
  interface contract + dependency slice) served to agents as primary context.
  - `@harness-engineering/core`: the pure, IO/provider-injected compiler + store —
    `compileModule`, `ComprehensionStore`, `computeSourceHash` (membership-folded
    full SHA-256), markdown+frontmatter (de)serialization, the LLM-free serve-time
    hash gate (`serveGate`), and the `createNodeModuleSourceReader` canonical
    enumeration.
  - `@harness-engineering/cli`: the `harness comprehend` command
    (`--changed`/`--all`/`--check`/`--stats`), the `get_comprehension` MCP tool, the
    default-on `comprehension` constituent in `gather_context`, the static extractor
    and semantic-generation adapter, and a `claude`-CLI fallback appended to the
    analysis-provider resolver (ADR 0106 — strictly additive; also repairs
    `acceptance_eval`/`outcome_eval` for subscription users).
  - `@harness-engineering/orchestrator`: dispatch-time pre-warm of a leaf's
    blast-radius comprehension units and served-unit attribution into the
    per-leaf context budget (#1524).

  Correctness never requires a credential: the serve-time hash gate, `--check`, and
  `--stats` are LLM-free, and semantic generation degrades to static-only when no
  provider resolves.

- 6ba006f: Add the per-leaf context-replay budget enforcement primitive for the -fleet
  family (#1524), with a live enforcement caller in the orchestrator dispatch
  governor. A leaf's estimated context load is checked against a budget at
  dispatch and fails loudly when over rather than silently spending.
  - `@harness-engineering/core` (`fleet/context-budget`): `DEFAULT_LEAF_CONTEXT_BUDGET_TOKENS`
    (200000), `resolveContextBudget`, `enforceLeafContextBudget`, `formatBudgetFailure`,
    `summarizeLeafSpend`, and the fail-loud consult helper `assertLeafWithinBudget`
    (throws `ContextBudgetExceededError` when over budget). Pure and offline.
  - `@harness-engineering/types`: `LeafContextEstimate` / `ContextBudget` /
    `LeafContextSpend` / `LeafBudgetVerdict` shapes, plus `AgentContextBudgetConfig`
    and the optional `agent.contextBudget` field on `AgentConfig`.
  - `@harness-engineering/orchestrator`: `assertIssueWithinContextBudget` consulted
    in the state machine's dispatch loop before each leaf is claimed; over-budget
    leaves emit a loud error effect and are skipped. Configured via
    `agent.contextBudget = { maxTokens, perFleet? }`. **Absent ⇒ unlimited** —
    dispatch behavior is byte-identical when unconfigured.

- eafbd15: fleet: assemble a dispatched leaf's context graph-scoped by default (#1524 deferred slice)

  Every dispatched-leaf stage prompt now carries a directive to retrieve existing
  code via `code_outline` / `code_unfold` / `find_context_for` first and read raw
  whole-file source only for the region under edit — attacking the dominant
  context-replay cost term (the assembled context size fleet fan-out multiplies)
  without losing correctness. Graph-scoped is the default (`DEFAULT_RETRIEVAL_MODE`);
  `agent.retrievalMode: 'raw'` is the explicit, byte-identical opt-out. Refs #1524.

- 32a104c: Rate-limit-aware fan-out (#1532): add a per-resource API budget primitive
  (`RateBudget` + `sharedRateBudget` in `@harness-engineering/core` `fleet/rate-budget`)
  with shared cross-leaf backoff and typed `ThrottledFetchError` / `TruncatedFetchError`.
  The GitHub HTTP layer (`GitHubHttp`) now acquires the shared budget before every
  fetch, penalizes it on 403/429, and FAILS the leaf on a terminal throttle or a
  server-truncated page instead of returning partial/silent-zero data. Adopters tune
  budgets via the new `AgentConfig.resourceBudgets` config key (defaulted in
  `getDefaultConfig`, applied to the shared budget at orchestrator startup).
- 3646500: Add a budget governor for unattended dispatch (#1525). A per-period spend
  envelope (`agent.budget`) is enforced on the real dispatch path: global envelope
  exhaustion stops dispatch cleanly at a lane boundary (in-flight lanes are never
  interrupted), and per-fleet sub-allocations let fleets sharing an envelope
  respect their split under contention. The remaining-budget signal is exposed via
  the orchestrator snapshot (`getSnapshot().budget`). The governor is off when
  `agent.budget` is not configured.

### Patch Changes

- 1a40ca1: Port the subprocess-env air-gap to the Codex backend. `CodexBackend` previously spawned `codex exec` with `env: process.env`, leaking every host secret the orchestrator held into the subprocess. It now builds an allowlisted env via `buildSubprocessEnv` (mirroring the Claude backend) and stamps the resolved policy envelope plus the names of withheld env vars into the optional governance audit sink.
- d64e63b: Spend-govern the skill/fleet-command dispatch path, not just the orchestrator engine
  (#1600). #1525's per-period token spend envelope previously enforced only inside the
  orchestrator engine's `state-machine.ts` dispatch loop; skill-driven fleet fan-out
  (`/harness:roadmap-fleet`, `fleet-command`) was bounded by a leaf-SLOT cap only, never a
  spend cap, so a single coordinated run could burn unbounded tokens.

  The spend-vs-envelope comparison is now a shared, pure primitive in
  `@harness-engineering/core` (`fleet/spend-budget`: `isGlobalEnvelopeExhausted`,
  `isFleetAllocationExhausted`, `evaluateSpendEnvelope`), with its shapes in
  `@harness-engineering/types` (`fleet-spend-budget.ts`) — mirroring how the per-leaf
  context budget spans both paths. The orchestrator's `budget-governor` delegates its
  exhaustion predicates to it, and a new concrete callable, `harness fleet budget-check`,
  is the DISPATCH-time consult the fleet-family / `fleet-command` contract invokes before
  scheduling each lane: it reads observed spend from burn's existing per-fleet/per-lane
  attribution (#1270) and reports `within | exhausted | unconfigured` (exit `10` on
  exhausted), stopping clean at a lane boundary when the envelope is spent. No-op and
  byte-identical when unconfigured.

- 315fe34: feat(validate): scope `harness validate` to the changed surface (`--changed`/`--affected`/`--since`)

  Adds an opt-in affected-only mode to `harness validate`. The design audits
  (detect-drift, audit-brand) walk the whole source tree on every run, which is the
  dominant cost of the most-invoked CLI command (adoption telemetry: `cli/validate` =
  68% of all harness CLI calls). `--changed` (alias `--affected`) derives the changed
  surface from git — the merge-base with the default branch, or an explicit
  `--since <ref>` — and hands just those files to the walkers. The surface is narrowed
  to the source extensions and exclude globs a full sweep would scan, so a scoped run is
  always a subset of a full run (it never reports a finding a full sweep would not). If
  the surface cannot be derived, the run falls back to a full sweep and reports why.
  Bare `harness validate` is unchanged (full sweep) — non-breaking for adopters and
  pre-merge/scheduled/release gates. Every affected run prints what it scoped and the
  staleness caveat, and the scoped-vs-full split is recorded on the `cli/validate`
  adoption record (`variant` field). The orchestrator package's `validate` dev-loop
  script is rewired to `--changed`.

  The same affected-mode is exposed to skills/agents through the MCP `validate_project`
  tool via an opt-in `scope: "affected" | "full"` / `changed` / `since` param — it
  delegates to the same `runValidate` (validate-scope is shared, not forked), and the
  default path stays byte-identical.

- Updated dependencies [9f53c25]
- Updated dependencies [ab1c981]
- Updated dependencies [427dfb4]
- Updated dependencies [6ba006f]
- Updated dependencies [b29d033]
- Updated dependencies [d64e63b]
- Updated dependencies [4eb2da5]
- Updated dependencies [127531a]
- Updated dependencies [bcd6047]
- Updated dependencies [1c2fafb]
- Updated dependencies [eafbd15]
- Updated dependencies [b23c933]
- Updated dependencies [33acf07]
- Updated dependencies [8cf33f6]
- Updated dependencies [32a104c]
- Updated dependencies [97c3b03]
- Updated dependencies [37b1be7]
- Updated dependencies [3646500]
  - @harness-engineering/core@0.45.0
  - @harness-engineering/intelligence@0.12.1
  - @harness-engineering/types@0.31.0
  - @harness-engineering/graph@0.14.0
  - @harness-engineering/local-models@0.7.8

## 0.21.4

### Patch Changes

- c81c872: Make the orchestrator HTTP server's 429 rate-limit response actionable.

  The rate-limit rejection previously returned `{ error: 'Too Many Requests' }` — a bare
  human string that only restated the HTTP status. A consumer could not branch on it (no
  stable machine `code`), and the retry budget lived only in the `Retry-After` header. The
  `429` branch of `checkRateLimit` now returns `{ error: { code: 'rate_limited', message:
'Rate limit exceeded', retryAfterSeconds: <n> } }`, exposing a stable machine code and
  the retry budget in the body. The existing `Retry-After` header is preserved.

- Updated dependencies [9629e01]
- Updated dependencies [483791e]
- Updated dependencies [936c76b]
- Updated dependencies [44ad077]
- Updated dependencies [fed338f]
- Updated dependencies [9223f18]
- Updated dependencies [847cced]
- Updated dependencies [0dda585]
  - @harness-engineering/core@0.44.0
  - @harness-engineering/intelligence@0.12.0
  - @harness-engineering/local-models@0.7.7
  - @harness-engineering/graph@0.13.2

## 0.21.3

### Patch Changes

- 52e74ac: chore(cleanup): remove dead orchestrator/agent exports. Un-export three intra-file-only symbols (`SUBPROCESS_ENV_ALLOWLIST` and `SUBPROCESS_ENV_ALLOWED_PREFIXES` in `subprocess-env.ts`, `useCaseToProfile` in `local-model-resolver.ts`, and the abstract base class `ServerlessBackend` in `backends/serverless.ts`) and delete the unused `createRuntime` factory in `runtime/index.ts`. Pure dead-code removal; no behavior change.
- 727edce: chore(cleanup): remove dead orchestrator/workflow export. Un-export the intra-file-only `stagedWorkflowRoutingIssues` helper in `workflow/config.ts` (it is called only by `validateWorkflowConfig` within the same file; its stale "exported for unit testing" note is corrected since no test imports it directly). Pure dead-code removal; no behavior change.
- Updated dependencies [2f44277]
- Updated dependencies [4cbb45b]
- Updated dependencies [510bdab]
- Updated dependencies [3af2880]
- Updated dependencies [24b314b]
- Updated dependencies [895cf57]
- Updated dependencies [2b9f987]
- Updated dependencies [cdc7f72]
- Updated dependencies [6ce628c]
- Updated dependencies [9a71452]
- Updated dependencies [9168a32]
- Updated dependencies [523016b]
- Updated dependencies [6f88aff]
- Updated dependencies [9834665]
  - @harness-engineering/core@0.43.0
  - @harness-engineering/types@0.30.0
  - @harness-engineering/graph@0.13.1
  - @harness-engineering/intelligence@0.11.4
  - @harness-engineering/local-models@0.7.6

## 0.21.2

### Patch Changes

- 7127e28: Token scope resolution now accounts for the HTTP method on the prefix-map fallback, so a read-only token can no longer perform writes.

  `requiredScopeForRoute` resolves a request's required scope in three ordered steps: the `/api/v1/*` bridge registry, an exact method+path map, then a prefix map. The first two have always pinned a method. The third — the catch-all that every legacy `/api/<name>` route lands on — keyed on path alone, so whatever scope a prefix carried authorized _every_ verb its handler served. `/api/plans` and `/api/sessions` both mapped to `read-status` while serving `POST` (writes a plan file), `PATCH`, and `DELETE` (recursively removes a session directory); `/api/analyze` mapped to `read-status` while serving the `POST` that runs the intelligence pipeline. An operator doing exactly the right thing — issuing a narrowly-scoped `read-status` token to a status dashboard or monitoring probe — was handing that holder write and delete authority.

  Each prefix entry now carries an explicit read scope, used for the safe verbs (`GET`/`HEAD`/`OPTIONS`), and a write scope used for everything else. The split is an allow-list rather than a deny-list of the four common mutating verbs, so a verb the codebase does not serve today — `MOVE`, `PROPPATCH`, `QUERY`, and friends, all of which Node's parser accepts and dispatches — takes the write branch instead of silently inheriting the read scope. Prefixes with no mutating handler (`/api/analyses`, `/api/streams`, `/api/local-model`, `/api/local-models`) declare no write scope at all and default-deny every non-safe verb, so a mutating handler added later stays denied until its entry is updated deliberately. The scope vocabulary is unchanged: mutating entries reuse the existing `trigger-job` scope. Entries that were already write-grade (`/api/interactions`, `/api/maintenance`, `/api/roadmap-actions`, `/api/dispatch-actions`, `/api/chat`, `/api/chat-proxy`) resolve exactly as before.

  Three behavior changes, all deliberate:
  - A client that performs `POST /api/plans`, any `/api/sessions` mutation, or `POST /api/analyze` while holding **only** `read-status` now receives 403. Re-issue such a token with `trigger-job` (or `admin`).
  - A non-safe verb against `/api/analyses`, `/api/streams`, `/api/local-model`, or `/api/local-models` now returns 403 rather than falling through to the handler's 404. This applies to `admin` too: the absent write scope short-circuits ahead of the `admin`-satisfies-everything check, which is the correct fail-closed direction for a route with no mutating surface.
  - The re-key of plan, analyze, and session writes is lateral, not purely a narrowing. A token holding `trigger-job` but **not** `read-status` previously received 403 on those writes and now succeeds — which is what `trigger-job` is for. Reads were not loosened for anyone; a `trigger-job`-only token still receives 403 on `GET /api/sessions`.

  Read paths, the legacy `HARNESS_API_TOKEN` env token, and unauthenticated localhost dev mode are otherwise unaffected.

- 0876aec: Harden outbound webhook delivery against SSRF (CWE-918).

  The private-address guard matched the subscription hostname as a string and
  never resolved it, so a public hostname whose DNS record pointed at loopback,
  an RFC-1918 range, or the link-local metadata address passed unchallenged. The
  delivery `fetch` also followed redirects, letting a receiver that passed the
  guard walk the request onto a private address on the next hop.

  `guardOutboundHost` now resolves the hostname and refuses the request if any
  resolved address is private; the existing string check is kept as a cheap
  pre-filter, and both a resolver error and an empty address list fail closed.
  Delivery sets `redirect: 'manual'` and records a 3xx as a delivery failure
  instead of following it.

  The refused-address set is also wider than the old regex: it now covers
  RFC-6598 CGNAT (`100.64.0.0/10`, which doubles as a Kubernetes pod CIDR and as
  Alibaba Cloud's metadata endpoint), the RFC-6890 protocol-assignments `/24`
  (Oracle Cloud's legacy metadata address), the benchmarking block, multicast and
  reserved space, IPv6 unique-local and link-local, and every IPv6 form that
  embeds an IPv4 address — v4-mapped in both dotted and hex spelling,
  v4-compatible, v4-translated, NAT64 `64:ff9b::/96` and 6to4.

  Two behavior changes worth noting:
  - IPv6-literal webhook URLs are now classified directly instead of being sent
    through DNS. This fixes a pre-existing hole where `https://[::1]/` was
    _accepted_ — `URL.hostname` returns IPv6 hosts bracketed, and the old regex
    had no bracket handling. Legitimate bracketed public IPv6 targets keep working.
  - A rejected registration returns a generic 422. The specific reason is logged
    server-side rather than returned, so the response cannot be used to probe
    which internal hostnames exist.

  Residual: the guard resolves the name, and the connection resolves it again, so
  a record that changes between the two (DNS rebinding) is not covered. Closing
  that requires pinning the resolved address at connect time.

- Updated dependencies [369839e]
- Updated dependencies [7d3c06d]
- Updated dependencies [797a42b]
- Updated dependencies [7b17174]
- Updated dependencies [06b5a72]
- Updated dependencies [80fcdbe]
- Updated dependencies [48cf10e]
- Updated dependencies [56f68f3]
- Updated dependencies [def9dc6]
- Updated dependencies [8559d5e]
- Updated dependencies [c32632c]
- Updated dependencies [bbd1d37]
- Updated dependencies [23de83f]
- Updated dependencies [59ef17a]
  - @harness-engineering/graph@0.13.0
  - @harness-engineering/core@0.42.0
  - @harness-engineering/types@0.29.0
  - @harness-engineering/intelligence@0.11.3
  - @harness-engineering/local-models@0.7.5

## 0.21.1

### Patch Changes

- 4830b8f: `OrchestratorServer.start()` now rejects when the port cannot be bound, and adopts the OS-assigned port when constructed with `0`.

  `listen()` was called with no `'error'` listener, so a bind failure did two bad things at once: the error surfaced as an unhandled `'error'` event (under a test runner, an "Uncaught Exception" attributed to nothing in particular), and the returned promise never settled. An `EADDRINUSE` collision therefore presented as a multi-minute hang until the caller's timeout, rather than as a bind failure — a real hazard for any embedder that starts the server on a port something else already holds.

  `start()` now attaches one-shot `'error'`/`'listening'` handlers, rejects with the host, port, and underlying cause on failure, and on success adopts the actual bound port so passing `0` yields a usable ephemeral port. The new `boundPort` getter exposes it.

- Updated dependencies [a05b6de]
  - @harness-engineering/graph@0.12.2
  - @harness-engineering/core@0.41.1
  - @harness-engineering/intelligence@0.11.2

## 0.21.0

### Minor Changes

- 5d6436c: ULID identity for sessions and worktree-isolated tasks (#603)

  Add immutable ULID identity for sessions and worktree-isolated tasks. Every
  session and worktree task now gets a collision-free, lexicographically sortable
  ULID at creation (recorded in an additive `identity.json`), plus a human-friendly
  sequential number assigned at completion (session archive / worktree ship). Fully
  backward-compatible and best-effort — the existing slug remains the display label
  and on-disk directory name.

### Patch Changes

- 65d1831: Local stage prompt now renders the detected ecosystem's self-verify commands (mirroring the enforced gate) instead of hardcoded pnpm --filter lines, and the surrounding self-verify prose is ecosystem-neutral (node-specific typecheck guidance is now explicitly scoped to TypeScript/Node packages). Non-node workspaces no longer get contradictory pnpm guidance.
- e44460c: Supply-chain audit: re-tighten drifted security override floors

  The root `pnpm.overrides` security pins had drifted below their currently
  patched versions again (open-ended `>=x` floors resolve to the floor, not the
  latest patch). Bumped the floors and added two new pins, clearing 25 of 30
  `pnpm audit` advisories — all within the current major, no breaking jumps:
  - `hono` `>=4.12.25` → `>=4.12.34` (ReDoS, SSR cross-user disclosure, DoS)
  - `postcss` `>=8.5.10` → `>=8.5.23` (arbitrary `.map` file read ×3)
  - `ip-address` `>=10.1.1` → `>=10.3.1` (SSRF / trust-boundary bypass ×3)
  - `fast-uri` `>=3.1.4` → `>=3.1.5` (host confusion)
  - `undici` `^7.28.0` → `>=7.29.0` (response desync, cache disclosure, CRLF ×4)
  - `brace-expansion@2` `>=2.1.2` → `>=2.1.4`; `brace-expansion@5` `^5.0.6` → `>=5.0.9` (DoS)
  - `js-yaml@3` `>=3.15.0` → `>=3.15.1`; `js-yaml@4` `>=4.2.0` → `>=4.3.1` (quadratic CPU)
  - new: `nanoid` `>=3.3.17` (infinite loop), `react-router` `>=7.18.2 <8` (RSC CSRF bypass)

  Also bumped the direct `react-router` dep in `@harness-engineering/dashboard`
  to `^7.18.2`. The 5 remaining advisories are all the pre-accepted
  `auditExceptions` (esbuild/vite in the vitepress ^5 chain, dev/docs-only).

- Updated dependencies [f231e90]
- Updated dependencies [5d6436c]
  - @harness-engineering/core@0.41.0
  - @harness-engineering/types@0.28.0
  - @harness-engineering/graph@0.12.1
  - @harness-engineering/intelligence@0.11.1
  - @harness-engineering/local-models@0.7.4

## 0.20.0

### Minor Changes

- d59c152: Make the local-dispatch enforced verify gate language-aware.

  The local gate's default verify runner shelled out to `pnpm -w run …`
  unconditionally, so verification failed environmentally for every non-JS
  workspace (pnpm absent / no `package.json`) and blocked the dispatch for a
  reason unrelated to the change under test. A new pure ecosystem detector
  (`detectEcosystem` / `detectEcosystemFromFiles`) classifies a workspace from the
  lockfiles/manifests present — pnpm/npm/yarn (node), uv/poetry/pipenv/pip
  (python), cargo (rust), go, bundler (ruby), maven/gradle (java) — in a
  deterministic priority order, and returns both the dependency-install command
  (for scaffolding a matching `hooks.afterCreate`) and the ordered verify command
  set. The verify runner now dispatches a non-node workspace to its own toolchain
  (e.g. `pytest`, `cargo test`, `go test ./...`) while preserving the existing
  pnpm-scoped, changed-package behavior for node workspaces. An unrecognized
  workspace remains a clean pass (nothing to check). Every choice stays overridable
  via config.

- de52864: Add an orchestrator gateway policy envelope + subprocess env air-gap.

  Every agent subprocess dispatch now carries a `PolicyMetadata` envelope
  (`approvalMode`, `sandboxMode`, `networkMode`, `dangerousFlags[]`, `agentFamily`,
  `agentVersion`) that is stamped as a one-line-per-dispatch governance record into
  `.harness/audit.log` (alongside the existing gateway auth records, discriminated
  by `event: "agent_dispatch"`). The record logs the NAMES of any parent-env vars
  withheld from the subprocess — never their values, never the prompt/payload.

  The load-bearing control: the `claude` backend no longer spawns with
  `env: process.env` (which leaked the orchestrator's ENTIRE environment — every
  unrelated secret — into the agent subprocess). It now spawns with an
  allowlisted environment (`buildSubprocessEnv`) that forwards well-known-safe
  plumbing (PATH/HOME/SHELL/locale/TLS/proxy/temp), the harness runtime + session
  vars (`HARNESS_*`), the agent CLI's own config (`CLAUDE_*`/`ANTHROPIC_*`), git
  tooling (`GIT_*`/`GH_*`/`GITHUB_*`), and cloud model-provider credentials
  (prefix-matched providers plus any `*_API_KEY`), while dropping arbitrary
  unrelated secrets. The allowlist is extensible per-call and via the
  `HARNESS_SUBPROCESS_ENV_ALLOW` escape hatch, with a
  `HARNESS_SUBPROCESS_ENV_UNSAFE_PASSTHROUGH` kill-switch for advisory-only mode.

### Patch Changes

- fc20e42: Auto-triggered retrospection with applyable proposals.

  Archiving a session — the session terminus — now optionally fires a
  retrospection over the archived session corpus and emits _applyable_ skill
  proposals into `.harness/proposals/`, rather than requiring a manual retro run.

  The trigger reuses the existing session-archive lifecycle: `buildArchiveHooks()`
  gains a third `onArchived` step (alongside summary and search-index) that runs a
  new `retrospectArchivedSession()` in `@harness-engineering/orchestrator`. It is
  opt-in and safe — it fires only when a `sessions.retrospection` config block is
  present (`enabled !== false`) and an analysis provider is available, and every
  step remains individually non-fatal. The `manage_state` `archive_session` MCP
  action activates it live when `HARNESS_SESSION_RETROSPECTION` is set and a
  provider resolves; otherwise behaviour is unchanged.

  Emitted proposals are ordinary `SkillProposal` records — the same shape produced
  by `emit_skill_proposal` — so they carry the target (`targetSkill` for
  refinements), the change (`content.diff`, or `content.skillYaml` + `skillMd` for
  new skills), and the rationale (`justification`), and they surface, gate, and
  promote through the unchanged review pipeline. New in
  `@harness-engineering/types`: `RetrospectionProposalDraftSchema` /
  `RetrospectionProposalsResponseSchema` (a projection of the emit input, no
  parallel proposal type) and a `RetrospectionConfig` on `SessionsConfig`.

  Emission only — nothing is auto-applied. Approval and promotion stay a separate,
  human-gated step.

- 18f2180: Break the circular import among the workflow modules
  (`orchestrator-context.ts` ↔ `local-stage-prompt.ts`, and
  `orchestrator-context.ts` → `execute-workflow.ts` → `local-stage-prompt.ts` →
  `orchestrator-context.ts`). The shared `STAGE_PROMPT_TEMPLATE` constant moves to
  a new dependency-free leaf module `workflow/stage-prompt-template.ts`;
  `orchestrator-context.ts` re-exports it (preserving the existing import surface)
  and `local-stage-prompt.ts` now imports it directly from the leaf. This removes
  the shared back-edge that closed both cycles. No runtime behavior change — the
  template string is byte-identical and all exports keep their names.
- 9255687: Deflake timing-sensitive tests that fail intermittently under `test:coverage`.

  Several suites spawn real git/node subprocesses (`baseline-resolver`,
  `derive-repo`, `git-scan`, `hotspot`, event-sourcing `concurrency` in core;
  `claim-coordination` and `orchestrator` integration in orchestrator) and one
  exercises a real HTTP receiver with a retry/backoff path (the core OTLP
  exporter). Under v8 coverage instrumentation plus parallel workers, those
  subprocess spawns are starved of CPU on loaded runners and intermittently blew
  tight timeouts — failing green code and blocking the pre-push gauntlet for every
  PR touching core (orchestrator is `--affected` by any core change).

  The fix is test-only and deterministic:
  - **core**: raise the global vitest `testTimeout` and the separately-budgeted
    `hookTimeout` (git init/cleanup runs in `beforeEach`) to a generous 60s
    ceiling, and widen the OTLP exporter's `vi.waitFor` budgets with a small poll
    interval.
  - **orchestrator**: the package `vitest.config` already sets a generous 90s
    `testTimeout`/`hookTimeout` for exactly this reason, but four
    `claim-coordination` tests and two `orchestrator` integration tests carried
    per-test `{ timeout: 15000 }` overrides that capped them _below_ that global,
    defeating the protection. Those caps are removed so the tests inherit the 90s
    ceiling.

  A larger ceiling only tolerates slow/loaded runners; a genuine hang still fails,
  so it cannot mask a real bug. No assertions were weakened, no tests skipped, and
  coverage is unchanged.

- bfb3500: Deflake orchestrator tests that fail intermittently under `test:coverage`.

  The telemetry-latency p99 budget carried a coverage-relaxation branch keyed on
  `NODE_V8_COVERAGE` / `VITEST_COVERAGE`, but vitest sets neither in the worker
  environment under `--coverage`, so the branch was dead and the strict 5 ms
  budget applied under coverage — where v8 instrumentation plus parallel-worker
  CPU starvation routinely pushes the measured delta past it. The vitest config
  now detects `--coverage` in the CLI argv and forwards it to the worker as
  `HARNESS_COVERAGE`, which the test reads to apply the intended relaxed budget.
  The assertion (exporter overhead is bounded) is preserved, just made
  deterministic under coverage.

  The package's global test/hook timeout ceiling is raised 90s → 120s. Several
  integration/tracker suites run `git init` + commits inside `beforeEach` via
  `execSync`; under full-suite coverage load those subprocess cold-starts
  occasionally blew the 90s hook ceiling on green code. A higher ceiling only
  tolerates a slow/loaded runner — a genuine hang still fails — so it cannot mask
  a real bug.

  The server integration `SC8` test replaced a fixed 1 s sleep (racing the
  asynchronous plan-watcher auto-resolve under load) with a polling `vi.waitFor`,
  so it resolves as soon as the watcher fires and only fails if resolution never
  happens.

  Test-only and deterministic: no source or behavior changes, no assertions
  weakened, no tests skipped, coverage unchanged.

- a42b4f2: Correct stale LMLM candidate-discovery documentation and lock in the
  live-discovery → recommender wiring with regression tests.

  The live-HuggingFace → `RankerCandidate` parser (`parseHfModelToCandidates`),
  the fail-soft discovery function (`discoverCandidates`), and the orchestrator
  glue (`refreshCandidatesLive` → `seedRecommender`, wired at the CLI composition
  root and fired on startup + the operator Refresh button) are all in place — the
  autonomous swap-proposal loop consumes discovered candidates, so it is live, not
  inert. Three source comments (`Orchestrator.modelRecommender`,
  `startRefreshScheduler`, and `createNativeRecommender`) still asserted the
  parser "was never built" and that the recommender is "seeded with an empty
  candidate set"; those claims contradicted the shipped code and are corrected.

  Adds orchestrator integration tests covering the previously-untested glue:
  `refreshCandidatesLive` re-seeds the recommender with discovered,
  allowlist-filtered candidates and the recommender ranks them (proving the loop
  is live), plus the three fail-closed branches — discovery throws, discovery
  yields nothing installable, and no orgs approved — each keeping the standing
  frozen candidates. No runtime behavior change.

- 5c72805: Give maintenance checks a standard machine-parseable findings contract (#691).

  `harness maintenance run` (and the cron orchestrator) previously recovered each
  task's findings COUNT by regex-scanning free-text check output
  (`N findings|issues|violations|errors`, plus a keyword fallback). That is
  fragile: checks like `check-docs` (doc-drift) and `cleanup` (entropy) emit no
  clean count — so doc-drift reported a uniform "1 finding" — and any wording
  change could silently break the count.

  A new shared envelope (`@harness-engineering/types`:
  `MaintenanceFindingsContract` + `formatFindingsContract` / `parseFindingsContract`)
  lets a check subcommand emit its count as structured data
  (`{"findings":N,"check":"...","v":1}`) under a `--findings-json` flag. The
  runner's shared spawn/parse core (`runHarnessCheck`) now prefers that envelope
  over the regex on both clean and non-zero exits, and labels the source
  (`findingsSource: 'contract' | 'regex'`). The legacy regex remains the fallback
  for checks not yet migrated.

  Migrated built-in checks: `check-arch`, `check-deps`, `check-docs`, `cleanup`,
  `check-security`, `cross-check` (their registry `checkCommand`s now pass
  `--findings-json`). Fully additive and backward-compatible — the flag defaults
  off for interactive CLI use and unmigrated checks are unchanged.

- Updated dependencies [88ea428]
- Updated dependencies [21df39b]
- Updated dependencies [0498381]
- Updated dependencies [59590da]
- Updated dependencies [fc20e42]
- Updated dependencies [b83b45b]
- Updated dependencies [b83b45b]
- Updated dependencies [9852aaa]
- Updated dependencies [22c2686]
- Updated dependencies [9255687]
- Updated dependencies [e294b1d]
- Updated dependencies [1e5db59]
- Updated dependencies [991adce]
- Updated dependencies [29bdefe]
- Updated dependencies [f91c9c4]
- Updated dependencies [a6fb723]
- Updated dependencies [af8b56f]
- Updated dependencies [d6c160c]
- Updated dependencies [a42b4f2]
- Updated dependencies [5c72805]
- Updated dependencies [7369e11]
- Updated dependencies [de52864]
- Updated dependencies [a766cda]
- Updated dependencies [2f5d572]
- Updated dependencies [e69f401]
- Updated dependencies [97ddd1c]
- Updated dependencies [817e40c]
- Updated dependencies [ad21769]
- Updated dependencies [d3e725d]
- Updated dependencies [d5760a7]
- Updated dependencies [21a995b]
- Updated dependencies [5c7332f]
- Updated dependencies [3aec4bd]
- Updated dependencies [5a454d5]
- Updated dependencies [c9076aa]
- Updated dependencies [0922728]
- Updated dependencies [c6ee2dc]
- Updated dependencies [a2e4cc6]
  - @harness-engineering/core@0.40.0
  - @harness-engineering/types@0.27.0
  - @harness-engineering/intelligence@0.11.0
  - @harness-engineering/graph@0.12.0
  - @harness-engineering/local-models@0.7.3

## 0.19.0

### Minor Changes

- 2641a7a: feat(orchestrator): the local enforced gate's outcome-eval now actually fires

  The staged local gate (`runLocalWorkflowGate`) already had a blocking
  spec-vs-diff `outcome-eval` step — the harness's own verifier judgment — but it
  silently no-op'd on every fully-local run for two reasons, so a diff that passes
  the tests yet contradicts the spec shipped anyway:
  1. **No provider.** The eval provider came only from `resolveComplexityProvider`,
     which builds nothing unless `intelligence.enabled` is true. A fully-local run
     leaves the intelligence pipeline off, so the provider was `undefined` → skip.
     Now, for the local caller, it falls back to the reasoner via the startup-derived
     analysis env (`HARNESS_ANALYSIS_*`, from the thinking-mode backend) — the same
     `OpenAICompatibleAnalysisProvider` the intelligence factory would build — so the
     gate judges on-device without the full pipeline.
  2. **No spec.** The step keyed on `issue.spec`, but the local model rarely
     registers the roadmap Spec field. It now falls back to the conventional
     `docs/changes/<slug>/proposal.md` the design stage writes, and no-ops only when
     neither a spec file nor a provider resolves.

  This is the right layer for the judgment: an **orchestrator-run gate**, not a
  model-invoked MCP tool — codex cannot call MCP tools (it shell-execs the names),
  so the verify-stage prompt instruction to run `outcome_eval` was inert and is
  removed. A high-confidence `NOT_SATISFIED` blocks and re-dispatches, exactly like
  the Claude/AMR path.

- 0472669: feat(orchestrator): local verify stage delegates impl-vs-spec judgment to outcome_eval

  A staged local workflow's verify stage was told to run `run_code_review` /
  `run_ci_checks` — "do the tests pass?" — but nothing checked whether the
  implementation actually SATISFIES the spec. That let a diff whose behavior
  contradicts the spec through (observed: a rule whose own test marked a
  spec-invalid case as valid; tests were internally consistent but wrong).

  The LOCAL verify-stage prompt now instructs `harness__outcome_eval` with the
  spec path, the accumulated `git diff`, and the test output — an LLM judge (the
  reasoner, via the local analysis provider) that reads the spec's acceptance
  criteria and emits SATISFIED / NOT_SATISFIED, where a high-confidence
  NOT_SATISFIED is blocking and its `unmetCriteria` are folded into the findings.
  A new `specPath` render variable exposes the design spec's path; only the LOCAL
  verify branch references it (the default template and other stages are
  unchanged).

- ab8b378: feat(orchestrator): point the eval MCP tools at the local reasoner

  The eval MCP tools (`acceptance_eval` / `outcome_eval`) can now run their LLM
  judgment against a local `/v1` endpoint, but nothing told them which one — so a
  fully-local run still degraded to an advisory stub.

  At startup the orchestrator now derives the analysis endpoint/model from the
  THINKING-mode backend (the reasoner) and applies it to `process.env`
  (`HARNESS_ANALYSIS_BASE_URL` / `HARNESS_ANALYSIS_MODEL`). Codex spawns with
  `env: process.env`, so the harness MCP server it injects into local execution/
  verify stages picks it up — the verify stage's `outcome_eval` then judges the
  coder's impl-vs-spec via the reasoner, on-device. An explicit operator value
  always wins; a non-local config (no thinking-mode endpoint) is a no-op.

- c5c5247: fix(orchestrator): persist design-stage artifacts (spec/plan) to disk

  The staged workflow computed a `documentPath` (`docs/changes/<slug>/proposal.md`, `…/plans/…`)
  and instructed each DOCUMENT stage to write its `produces:` artifact there — but nothing
  persisted it. The stage output was captured in-memory (for chaining + the resume checkpoint)
  and never written, so a local reasoner that reasons WITHOUT writing the file left the design
  phase hollow: the brainstorming/planning stages ran, yet no proposal or plan ever landed in
  the worktree (observed across every local-autopilot e2e run).

  Add a `persistStageDocument` seam: after a passing document stage, write the captured stage
  output to its `documentPath` when the model did not already write a non-empty file there.
  Guarantees the design phase's artifact exists (best-effort, never clobbers a model-authored
  doc, no-op for non-document stages / empty output / legacy contexts).

  The stages were also **misrouted**: `resolveStageBackend` returned a materialized backend whose
  `.name` is a TYPE label (`ollama`/`codex`), not a routing key. `makeRunner` re-materializes by
  that name and `isLocalBackend` looks it up in the config's backends map — both missed, so every
  design stage silently fell through to `routing.default` (ran on the coder, not the reasoner) AND
  got the Claude-shaped prompt template instead of the local `harness skill run --autonomous`
  template (the real reason codex produced empty worktrees locally). Fixed by returning the routing
  name via `resolveName`.

  The capture itself was also broken for local backends: the stage runner harvests a stage's
  final text only from a `type:'result'` event, but the codex backend surfaced its JSONL only
  as truncated `status` events and the ollama backend never emitted a result on a clean text
  turn — so `run.output` stayed empty and there was nothing to persist. Both backends now emit
  their final assistant text as an untruncated `result` event (codex extracts the final
  `agent_message` across protocol shapes; ollama emits on a clean tool-less turn). Since design
  stages execute via `codex-exec`, the codex path is the load-bearing fix for the local pipeline.

### Patch Changes

- cc0978a: fix(orchestrator): capture a local stage's document when it's emitted as content on a tool-call turn

  A local planning stage produced its plan as assistant `content` on a turn that also called a
  tool (a final read), then never wrote it to a file — so the plan was neither persisted to its
  `documentPath` nor threaded to the next stage. The ollama backend only surfaced a `result`
  event on a clean tool-less turn, so content produced alongside a tool call was lost.

  The backend now captures assistant `content` as a `result` on any turn (tool-call turns
  included), keeping the LONGEST content of the turn-loop (the workflow harvest is last-wins, so
  a monotonic-longest guard makes `run.output` settle on the largest artifact rather than a
  later, chattier line). The `thinking`-trace fallback now applies only when NO content was
  produced the entire turn-loop. `TASK_COMPLETE` still keys on visible content.

- 85de3dc: fix(orchestrator): kill codex's whole process group on stopSession/timeout

  The codex child was spawned without its own process group, so `stopSession`'s
  `SIGKILL` reached only the direct child. A grandchild it spawned (or, in the unit
  test, a shell's `sleep`) survived and kept the stdout pipe open, so draining hung
  past the stage deadline — surfacing as a flaky 10s test timeout in
  `codex.test.ts > stopSession …` on Linux CI (macOS reaped the grandchild, hiding
  the gap). The child is now spawned `detached` (its own group) and both the
  wall-clock timeout and `stopSession` kill the whole group via `process.kill(-pid)`
  (POSIX; Windows falls back to a direct child kill). A stage-deadline abort now
  reliably terminates codex and everything it started.

- 0f64b7d: fix(orchestrator): support `reasoningEffort: 'none'` so the codex backend can drive local coder models

  The codex backend passed `-c model_reasoning_effort` only for `'low' | 'medium' | 'high'`,
  and omitting it fell through to codex's own default — which still sends a reasoning
  request. Newer ollama builds REJECT a reasoning request for a model that does not
  support one, rather than ignoring it: `"qwen3-coder:30b" does not support thinking`
  (`invalid_request_error`). That failed EVERY codex turn against such a model (0 tokens,
  0 turns), silently breaking the entire codex-drives-local-coder path.

  `reasoningEffort: 'none'` is now a first-class value (type, Zod schema, and the codex
  argv builder). It emits `model_reasoning_effort="none"`, which tells codex to omit the
  reasoning field entirely. Verified against ollama `qwen3-coder:30b`: `low` and omission
  both fail the turn; `none` completes it cleanly.

- 14beb17: fix(orchestrator): a stage-deadline abort now actually terminates the codex subprocess

  When a staged workflow aborts a stage at its wall-clock deadline, the runner calls
  `backend.stopSession`. The codex backend's `stopSession` was a no-op and its spawned
  `codex exec` child was referenced only inside `runTurn`, so an aborted codex stage kept
  running to codex's own 30-minute cap — a stage deadline could not stop the work (observed:
  a local verification stage ran ~20 min past its deadline). The codex backend now tracks the
  live child per session and `stopSession` SIGKILLs it, mirroring how the ollama backend
  cancels its in-flight request on abort.

- 369f083: fix(orchestrator): let the outcome-eval judge be a dedicated fast backend

  The local outcome-eval gate (the reasoner-as-judge) derived its analysis endpoint/
  model from the THINKING-mode backend — the reasoner. But a reasoning model (qwen3)
  is unusable as the judge on the OpenAI `/v1` endpoint: reasoning cannot be disabled
  there, so a small token budget returns empty content and a large one stalls for
  minutes. (Fast non-reasoning models judge the same spec-vs-diff correctly in ~8s.)

  `deriveAnalysisEnv` now prefers `routing.intelligence.sel` — the already-designated
  analysis/SEL-layer backend — over `routing.modes.thinking`, falling back to the
  thinking backend only when no analysis backend is configured. So an operator points
  `routing.intelligence.sel` at a fast non-reasoning backend to judge quickly, while
  the reasoner keeps doing design (where thinking-on and slow is fine).

- 6e596de: fix(orchestrator): make the spec-vs-diff eval see the implementation, not noise

  Two related defects in `WorkspaceManager.getIntroducedDiffText` (the diff the
  local gate's `outcome_eval` judge reads) caused false NOT_SATISFIED verdicts on
  correct, passing work:
  1. **Untracked files were invisible.** It diffed with plain `git diff <mergeBase>`,
     which silently omits untracked files — so a brand-NEW file the agent created
     (a new module, not a modification) never reached the judge, which then
     concluded the work was missing. Both `getIntroducedDiff{,Text}` now
     `git add --intent-to-add` first (respects `.gitignore`, leaves contents
     untouched, harmless residual index entries).
  2. **Process artifacts buried the code.** The eval diff also pulled in the design
     stage's proposal/plan (`docs/changes`), roadmap shards (`docs/roadmap.d`), and
     the local `.pnpm-store` — ~280 lines of planning + binary noise dwarfing a
     ~90-line change, so the judge conflated "described in the proposal" with
     "implemented" and reported the new file missing. `getIntroducedDiffText` now
     excludes those process artifacts (the 4c hunk scan keeps the fuller diff).

  Validated end-to-end: with both fixes the local outcome-eval flips from a false
  NOT_SATISFIED to SATISFIED on a correct diff.

- 733c73b: fix(orchestrator): guardrails against local-coder collateral mess

  A weak local coder reliably writes the core change but botches collateral edits,
  which then block a clean ship. Two complementary guardrails:
  - **Stage prompt (coder guidance):** fixes a self-contradictory instruction — it
    told the coder never to use `apply_patch`, which is codex's ONLY edit tool, so
    the guidance was unfollowable and the coder fell back to destructive full-file
    rewrites (e.g. regenerating a shared reference doc, dropping every other entry).
    Reframed to be tool-agnostic: edit surgically with minimal hunks, APPEND to
    existing docs/lists (never regenerate), never create backup copies, and actually
    RUN any test you author (a test with inverted valid/invalid cases fails the gate).
  - **Pipeline (coder-independent backstop):** agent scratch/backup cruft
    (`*.bak`, `*.orig`, `*.tmp`, `*.rej`, `*~`, `temp_*`, `tmp_*`) is now excluded
    from the spec-vs-diff eval (so it can't mislead the judge) and kept OUT of the
    shipped commit (so a PR never carries it), via glob pathspecs — regardless of
    whether the coder cleans up after itself.

- 783a91d: fix(orchestrator): give local DOCUMENT stages a larger deadline than other local stages

  A local DOCUMENT stage (produces `spec`/`plan`) runs on the reasoning backend, which
  faithfully follows the skill's multi-phase process and over-explores — gathering context
  across many turns before writing its artifact. The flat 600s local deadline
  (`LOCAL_STAGE_DEADLINE_MS`) could guillotine it mid-exploration, so the captured output was
  a narration fragment rather than a finished spec/plan. Document stages now default to
  `LOCAL_DOCUMENT_STAGE_DEADLINE_MS` (1200s) while execution/verify/review keep 600s; an
  explicit `stageDeadlineMs` on the workflow decl still overrides, and cloud stages are
  unchanged.

- 6b6840b: fix(orchestrator): give local reasoning stages an adequate deadline + capture thinking-only turns

  A fully-local staged workflow left its design phase empty: the `brainstorming`/`planning`
  stages ran on a local reasoning backend but produced no `proposal.md`/plan. Two causes:
  1. **Deadline too short for a local reasoning model.** The per-stage wall-clock deadline
     defaulted to 120s (`DEFAULT_STAGE_DEADLINE_MS`), which is tuned for cloud models. A local
     reasoning model (e.g. qwen3 with `think:true`) spends ~30-40s per turn processing large
     contexts, so 120s aborted a design/plan stage after only ~3 turns — while it was still
     gathering context, BEFORE it wrote its spec/plan — yielding an empty artifact and cascading
     to an empty execution stage. A stage routed to a LOCAL (on-device) backend now defaults to
     `LOCAL_STAGE_DEADLINE_MS` (600s, ~15 turns of headroom); cloud stages are unchanged
     (byte-identical to the old 120s default), and an explicit `stageDeadlineMs` on the workflow
     decl still overrides both.
  2. **A reasoning model's thinking-only turn was dropped.** The native `/api/chat` `thinking`
     field (a reasoning model's chain-of-thought, separate from `content`) was discarded during
     response normalization. When such a model ends a tool-less turn with empty `content` but a
     populated `thinking`, its output is now captured as the stage's `result` (falling back to
     `thinking` only when `content` is empty) instead of being lost — so the persist/thread-forward
     path has something to work with. Completion (`TASK_COMPLETE`) still keys on visible `content`.

- a758a0b: fix(orchestrator): remove scratch cruft (not just add-exclude) before ship

  Restores the ship-time scratch-file removal that was orphaned when the tidiness
  guardrails landed without their follow-up commit. Excluding cruft from `git add`
  is insufficient — the eval diff's `git add --intent-to-add` had already marked it,
  and lint-staged's pre-commit stash then fails ("Entry not uptodate. Cannot
  merge"), blocking the ship. `markUntrackedIntentToAdd` no longer marks scratch
  files, and the ship physically removes them (index + disk) before committing.

- 4276030: Refresh stale `pnpm.overrides` security pins to clear 3 un-triaged HIGH CVEs surfaced by a supply-chain audit.

  Several override floors had drifted below current patched versions, so `pnpm audit` still reported vulnerable resolved versions despite the pins being present. Bumped, all within the current major (no breaking upgrades):
  - `fast-uri` `>=3.1.2` → `>=3.1.4 <4` — clears host-confusion via backslash authority delimiter + failed IDN canonicalization (2 × HIGH; resolved 3.1.2 → 3.1.4)
  - `brace-expansion@2` (previously unmanaged) → `>=2.1.2 <3` — clears DoS via exponential-time expansion (HIGH; resolved 2.0.3 → 2.1.2)
  - `@hono/node-server` `>=2.0.4` → `>=2.0.10` — clears serve-static path traversal + unauthenticated WebSocket-handshake memory-leak DoS (2 × moderate; resolved 2.0.4 → 2.0.11)
  - `body-parser` (previously unmanaged) → `>=2.3.0` — clears limit-bypass DoS (low; resolved 2.2.2 → 2.3.0)

  Audit summary: 11 advisories (4 high, 5 moderate, 2 low) → 5 advisories (1 high, 3 moderate, 1 low). Every remaining advisory maps to an existing documented `auditExceptions` entry (all esbuild/vite, dev-only and mostly Windows-only, no in-major patch available). The last remaining HIGH (vite `server.fs.deny`, residual vite-5 via vitepress) is left as an accepted exception; the real fix is upgrading vitepress off vite 5, tracked separately.

- Updated dependencies [0f64b7d]
- Updated dependencies [931cca0]
- Updated dependencies [21325cf]
- Updated dependencies [52e42cb]
- Updated dependencies [0921ca1]
- Updated dependencies [bc96342]
- Updated dependencies [0f2ab19]
  - @harness-engineering/types@0.26.0
  - @harness-engineering/core@0.39.0
  - @harness-engineering/graph@0.11.12
  - @harness-engineering/intelligence@0.10.2
  - @harness-engineering/local-models@0.7.2

## 0.18.0

### Minor Changes

- bb4de5e: feat: surgical-edit path for local/codex agents + apply the ollama-campaign lessons

  A local model driven through Codex has no working `apply_patch` (freeform variant is
  grammar-constrained / GPT-5-only; the function variant is not offered to third-party
  OSS models), so it falls back to shell redirection that clobbers files — observed live
  deleting a barrel `index.ts`. This adds the missing pieces:
  - **`edit_file` MCP tool** (`@harness-engineering/cli`) — exact `old_string` → `new_string`
    surgical replace with a unique-match guard and clear, recoverable errors; refuses
    ambiguous/missing matches instead of guessing. Ships in `harness-mcp`; opt-in via a
    server's `tools` allowlist.
  - **Staged-workflow prompt** now steers local agents to PREFER an exact-edit tool
    (`harness__edit_file` or equivalent) **if present**, and otherwise to edit surgically
    and never rewrite whole files or use `cat >`/`echo >>`/`apply_patch` — degrades
    gracefully for adopters who don't enable the tool.
  - **`reasoningEffort`** on the `codex` backend (`-c model_reasoning_effort`) — a hands-on
    coder wants `'low'`.
  - **Docs:** a codex-backend + `edit_file` section in the multi-backend-routing guide,
    including the sampling constraint (Codex owns the request and auto-pulls the model, so
    sampling params cannot be injected the way endpoint backends do).

  Also locks in the within-run worktree-preservation contract (a gate-block re-dispatch
  reuses the ONE worktree so the agent's uncommitted progress survives) with a regression
  test — the earlier ollama-path bug wiped the worktree every re-dispatch.

- bb4de5e: feat(orchestrator): enforce doc coverage in the local/codex gate

  The enforced local gate ran only `typecheck + lint + test`, so the autopilot's
  definition of "done" was narrower than a real ship: a new public module (e.g. a new
  ESLint rule) passed the gate yet failed the repo's own doc-drift check in real CI,
  because the harness counts a source file documented only when a `docs/` markdown
  references its basename. The gate could green work that a real merge blocks.

  Add a diff-relative doc-coverage step after verify: it fails when a change ADDS a
  public source file (under a package `src/`, excluding tests / barrels / type-only
  decls / config) whose basename is not referenced anywhere under `docs/`. Conservative
  by design — only newly-added files, lenient "mention" match, and fail-OPEN on any scan
  error — so it forces ship-ready docs without spurious blocks. The staged-workflow
  prompt now also tells the model to document new public modules as part of the change.

### Patch Changes

- bb4de5e: fix(orchestrator): reasoner unstick advisory now actually delivers (native think:false, ~9× faster)

  The reasoner unstick advisory (escalate a stuck local coder to the thinking model for a
  diagnosis + fix) was calling the reasoner with `disableThinking: false` — forcing Ollama's
  `/v1` + structured-output + `<think>` path, which takes ~60s warm and far longer cold or
  under model contention (codex holding the coder model). It blew the timeout and was skipped
  every time (observed cx4: 2/2 skipped), so the coder retried blind — the escalation was a
  no-op in practice.

  Switch the advisory to `disableThinking: true`, which the analysis provider already routes
  through Ollama's native `/api/chat think:false` path. Benchmarked on qwen3.6:27b: the same
  diagnosis in ~6.5s vs ~59s — a fast diagnosis that ARRIVES beats a perfect one that times
  out, and the reasoner is a capable diagnostician (a stronger model than the coder) even
  without the `<think>` trace. `/no_think` over `/v1` was also measured and is ignored (68–164s),
  confirming native is the only reliable fast route.

- e35a11b: fix(orchestrator): unload the coder before the reasoner unstick call (free the GPU)

  On a single-GPU box the coder (codex's execution model) and the reasoner can't both be
  resident. The unstick's reasoner call must swap the coder out, and in a run that swap is
  starved past its budget — Ollama serves one request at a time and the just-finished coder
  is still resident — so the advisory timed out and was skipped every time (observed cx4–cx7),
  never reaching the coder. The provider path itself is correct (verified in isolation); the
  failure is purely GPU contention at the moment the advisory fires.

  Before the reasoner call, explicitly unload the execution model from Ollama
  (`/api/generate` with `keep_alive: 0`) so the reasoner loads into free VRAM with nothing to
  evict; codex reloads the coder on the next dispatch. Best-effort and never throws.

- Updated dependencies [bb4de5e]
  - @harness-engineering/types@0.25.0
  - @harness-engineering/core@0.38.1
  - @harness-engineering/graph@0.11.11
  - @harness-engineering/intelligence@0.10.1
  - @harness-engineering/local-models@0.7.1

## 0.17.0

### Minor Changes

- f460e42: feat(orchestrator): staged design/plan/review stages produce committed documents (true autopilot)

  A local staged run was collapsing the lifecycle into "every stage writes code" — the
  brainstorming and planning stages jumped straight to implementation, so no spec/plan/
  review documents ever landed in the PR, and there was no separation of concerns.

  The local stage prompt now branches on the stage's declared output: a DOCUMENT stage
  (`produces: spec | plan | review | verify | …`) is instructed to write ONLY a concise
  markdown artifact to `docs/autopilot/<identifier>/<produces>.md` and NOT to write
  implementation code; a CODE stage (`produces: impl`) keeps the self-verify behavior and
  writes code. The document path is computed in `renderStagePrompt` and threaded into the
  template. Result: a brainstorm→autopilot run produces a real spec, plan, and review that
  land in the pull request as the durable record of each stage — implementation happens
  only in the execution stage, against those documents.

- 1de3ce4: feat(orchestrator): add a `codex` backend that drives a local model via Codex CLI

  A controlled experiment (2026-07) showed the bottleneck for local-model convergence
  was our bespoke scaffold, not the model: same model (qwen3-coder:30b), same task,
  Codex's apply_patch scaffold shipped a clean multi-file change where the OllamaBackend
  tool loop went needs-human 5×. Confirmed across two models (qwen3-coder 266 tests green,
  qwen3.6 270 green).

  This adds a `codex` backend type — `{ type: 'codex', model, localProvider?, command?,
timeoutMs? }` — that drives a local model through `codex exec --oss --local-provider
<provider> -m <model>`. Unlike the endpoint backends it owns no turn loop: `codex exec`
  runs the whole agentic session in one invocation and the backend reports success on
  exit 0, surfacing codex's `--json` events as status events for the recorder/black-box.
  Foundational piece; wiring the enforced local gate + per-phase routing to treat a codex
  execution stage as local-execution is a follow-up.

- 84bd986: feat(orchestrator): route a codex execution stage through the enforced local gate + ship

  Wires the `codex` backend (#946) into the local execution lifecycle. Adds
  `isLocalExecutionBackend` — a superset of `isLocalEndpointBackend` that also includes
  `codex` (which drives a local model but has no `endpoint`) — and uses it at the two
  gate/ship decision sites (`runLocalWorkflowGate`, `settleWorkflowSuccess`). A codex
  execution stage now goes through the same enforced gate (verify: typecheck+lint+test,
  then outcome-eval) and ship path as a local-endpoint stage.

  This gate is load-bearing, not cosmetic: a live trial showed codex can report a hollow
  success — it shipped a syntax error in a file it edited while claiming the gate passed.
  The orchestrator's independent enforced gate is exactly what catches that and blocks/
  retries. Codex stays OUT of the endpoint-only sites (resolver wiring, local-indirection
  prompt template) since it has no endpoint and takes a direct task prompt.

- 84bd986: feat(orchestrator): expose MCP servers (context7 + curated harness tools) to the codex backend

  The `codex` execution backend drove the local model with only Codex's built-in
  tools — no context7 (live library docs) and no harness MCP tools — unlike the
  ollama path, which curates a lifecycle tool set. A local coder therefore had no
  way to look up how existing code narrows a type or handles an API, and stalled on
  fixes that hinge on that context.

  `CodexBackendDef` (and `CodexBackendOptions`) now accept `mcpServers?: McpServerSpec[]`.
  Each spec is injected per-invocation via `codex exec -c mcp_servers.<name>.command/
args/env/enabled_tools/startup_timeout_sec` — so the codex path reaches tool-parity
  with the ollama path WITHOUT mutating the user's global `~/.codex/config.toml`. A
  spec's `tools` allowlist maps to codex's per-server `enabled_tools`, keeping a broad
  server (e.g. harness-mcp's ~95 tools) narrowed to a high-value set the local model
  can navigate.

- 77815a8: Make `ollama` the default local backend and add `disableReasoning`. The scaffolded configs (`harness.orchestrator.md`, `harness.config.json`, templates) now route the `local` backend to `type: ollama` (the native OllamaBackend that actually drives tool-calling models) instead of `type: pi`. A new `disableReasoning?: boolean` option on the ollama backend appends ` /no_think` to each user turn so Qwen3-family reasoning models skip `<think>` traces — Ollama's `/v1` ignores the `reasoning:false` knob, so without this a reasoning model burns its output budget thinking and never emits a tool call. With it, a stock `qwen3:32b` config is productive out of the box (no custom Modelfile needed).

  Also fixes three release blockers found in a live local-dispatch e2e that made autonomous local dispatch unsafe:
  - **`ollama` is now recognized as a local backend everywhere.** A shared `isLocalEndpointBackend` guard (true for `local` | `pi` | `ollama`) replaces the inline `type === 'local' || type === 'pi'` checks that silently excluded the new native backend. A `type: ollama` dispatch now (a) renders the LOCAL bash-shaped shim prompt template instead of the Claude template, (b) runs the enforced local workflow gate instead of a no-op, and (c) is discovered by local-model detection so outcome-eval can find a local model. Resolver-model wiring covers `ollama` too.
  - **TASK_COMPLETE completion semantics.** `OllamaBackend.runTurn` no longer treats a no-tool-call final message as success unconditionally. It returns `success: true` only when the final message signals completion via a distinctive `TASK_COMPLETE` marker (matched as a whole token); otherwise it returns `success: false` so the runner re-prompts the model to continue. This prevents a model that stopped after doing nothing from ending the workflow. `DEFAULT_SYSTEM_PROMPT` now instructs the model accordingly.
  - **Empty-diff gate halt.** The local workflow gate now halts BEFORE verify when the agent produced no workspace changes, returning `no changes produced — the agent completed without implementing anything`. This stops an empty diff from trivially passing verify and being marked done.

- f460e42: feat(orchestrator): autonomous ship goes THROUGH the real gates (no --no-verify)

  Reverses the earlier `--no-verify` shortcut. The autonomous ship now commits and
  pushes through the real pre-commit + pre-push gates — exactly what a human push
  hits — and fixes what they flag instead of bypassing them. The ship worktree builds
  the CLI (`afterCreate`) so `harness ci check` actually runs, and `git()` now surfaces
  the hook's output on failure so a block (missing changeset, formatting, arch
  regression) flows into the staged-gate retry feedback. The local execution stage is
  told to make the change mergeable — add a Changesets entry for a publishable package,
  format, and fix new arch regressions — so the run converges on a genuinely mergeable
  PR rather than one that skipped the release gate.

- f460e42: feat(orchestrator): distill gate-failure feedback so retries see the actual assertion diffs

  The enforced local gate threads its failure output into the next retry's prompt so
  the model can fix what broke. That output was truncated head+tail at 4000 chars —
  which, for a modern test runner with many files, keeps the passing-file tree (head)
  and the summary tally (tail) but drops the failing tests' `Expected`/`Received`
  assertion diffs, which sit in the MIDDLE. Observed live (a local run reached
  264/267 passing and could not close 3 specific failures across 7 gated retries
  because it only ever saw the failures' NAMES, never why they failed).

  `distillGateFailure` extracts the failure-relevant regions instead — tsc
  `error TS…` lines, per-test failure markers plus their following assertion diffs,
  and lint error rows — always preserving the trailing summary, and dropping the
  passing noise. Framework-general (tsc / eslint / vitest / jest) and degrades
  gracefully: output with no recognizable failure markers falls back to the prior
  head+tail behavior, and small output is returned verbatim. Extracted to a dedicated
  `workflow/gate-feedback` module (`truncateGateOutput` re-exported for surface
  stability).

- c4c1dd3: feat(local-models): harness-fit probe — empirical agentic evidence for model recommendation

  The local-model recommender ranks candidates by benchmark evidence plus a thin
  agentic probe that only checks _"can the model emit a `tool_call`?"_ and _"is one
  turn fast enough?"_. A live 3-way head-to-head proved this necessary-but-insufficient
  for autonomous coding: `llama3.3:70b` **passes** the tool-calling gate and is fast,
  yet it **narrated instead of acting** (one tool call, no artifact, gate never green),
  while the smaller `gpt-oss:20b`/`qwen3.6:27b` **acted and converged**. No benchmark or
  thin-probe signal predicted that — only running the real harness did.

  The **harness-fit probe** supplies the missing empirical evidence. It runs a
  benchmark-shortlisted candidate through a small contained coding task **on the real
  harness**, judges convergence (the task's own acceptance command) plus act-vs-narrate
  metrics from the recording stream, and maps them to a coarse `buildQuality ∈ [0, 1]`
  (converged → HIGH, acted-not-converged → MID, narrated → LOW). That number feeds the
  **already-wired** `buildQuality` slot in the `agenticScore` composition — **no
  ranker-math change** — so at equal benchmark score an act-and-converge model out-ranks
  a narrate-only one for autonomous dispatch, while the default `score` ordering is
  untouched.
  - **Pure policy + injected runner (dependency inversion).** `local-models` owns the
    pure parts — the `buildQuality` mapping (`scoreBuildQuality`), the cost-gating policy
    (`selectProbeTargets` / `isProbeDue` / `isCacheFresh` / `probeCacheKey`), the portable
    task-suite schema + `DEFAULT_HARNESS_FIT_TASKS`, and the `HarnessFitRunner` interface.
    The concrete single-dispatch runner (Ollama backend + throwaway workspace + acceptance
    gate, reading the stream for act-vs-narrate metrics) is implemented in the orchestrator
    and injected at the composition root, so `local-models` never depends on the orchestrator.
  - **Single-dispatch convergence micro-probe.** The act-vs-narrate signal is decisive in
    one dispatch; best-of-1, cheapest real signal.
  - **Cost-gated (opt-in, top-N, cadence, cache, prefilter).** Disabled by default
    (`localModels.harnessFit.enabled`). When enabled, only the benchmark top-N are probed
    (never the full set), on a cadence (not every refresh), with `buildQuality` cached by
    model+version and VRAM-unfit / `toolCalling:false` candidates prefiltered out.
  - **Fail-open everywhere.** Any probe error/timeout/pull-failure leaves `buildQuality`
    undefined ⇒ no ranking effect; the refresh is never broken and the pool is never blocked.
  - **Config surface.** New optional `localModels.harnessFit` block (added to both the TS
    type and the Zod schema so it survives config parse) — `enabled`, `topN`, `cadenceMs`,
    `cacheTtlMs`, optional `taskIds`. Adopter-portable probe tasks self-describe their
    acceptance command, so a probe runs in any adopter project.
  - **Wired at the composition root (the probe actually fires).** `startRefreshScheduler`
    constructs the `HarnessFitProbeRunner`, a persistent `HarnessFitCacheFileStore` under
    `~/.harness/local-models/` (buildQuality cache + cadence timestamp), and a
    `reRankWithBuildQuality` binding that re-runs the SAME ranker over the held candidate
    set with probed `buildQuality` threaded in — passing them as the tick's `harnessFit`
    deps ONLY when `localModels.harnessFit.enabled` (config→deps translation:
    `cadenceMs → intervalMs`, `taskIds → tasks`). Disabled/absent ⇒ no deps are passed and
    the tick is byte-identical to before.
  - **Bounded (no hangs).** The runner enforces an overall per-probe wall-clock timeout
    (default 5 min) around both the dispatch and the acceptance-command spawn — `maxTurns`
    bounds turn count but not wall time, so a hung model or hanging acceptance is aborted
    into a fail-open `error` result instead of blocking the refresh tick.
  - **Converged-without-artifact is suspect.** A converged verdict only scores HIGH when the
    model actually touched a file; a trivially-passing acceptance with no artifact drops to
    MID/LOW rather than earning the top band.

  See ADR 0081 (harness-fit probe: benchmarks pre-filter, the harness judges agentic fitness).

- fac4261: feat(lmlm): probe + store per-model agentic tool-calling capability; require it for build routing

  The pool ranked local models purely on benchmark scores, so a model that can't drive an agentic
  build (it emits tool calls as TEXT the coding-agent SDK can't parse — e.g. qwen2.5-coder:7b) could
  rank top and silently no-op a build. Bake the capability into the pool so selection is aware of it:
  - **`probeToolCalling`** (`local-models`) — cheap-first: gate on Ollama `/api/show` `capabilities`
    (free; no `tools` ⇒ `false` with no inference), then one `/v1` tool-schema call to confirm the
    model actually emits native `tool_calls` (catches the "claims tools but emits text" false
    positive). Any failure ⇒ `undefined` (unknown ⇒ fail-open). The single-call FORMAT probe is
    deterministic, unlike the flaky multi-turn agentic loop.
  - **`PoolEntry.toolCalling?`** — additive, round-trips via the existing clone/loader; written once
    per model by the scheduler re-score (an injected probe seam) and never re-probed once decided.
  - **`poolStateToCandidates(state, profile, { requireToolCalling })`** — excludes entries known not
    to tool-call (`false`), keeping `true` + unprobed (`undefined`, fail-open).
  - **`LocalModelResolver`** requires tool-calling for AGENTIC (tier) use-cases only — a build never
    routes to a text-only model; triage/classification (which needs no tool-calling) is untouched.
  - The orchestrator binds the probe to the local backend endpoint when starting the refresh
    scheduler.

  Verified live: the probe returns `false` for qwen2.5-coder:7b and `true` for qwen3:8b / qwen3:32b.
  This makes the config-ordering fallback a belt-and-suspenders rather than the primary guard.

- fac4261: Local backend runs the full harness workflow (gated). A `local`/`pi` dispatch now renders a backend-specific dispatch template (`harness.orchestrator.local.md`). Rather than paraphrasing the workflow inline, that template is a thin indirection shim that delivers the REAL skills over bash: the pi agent runs `harness skill run <name> --autonomous` (which prints the verbatim `SKILL.md`, no MCP required) and follows a `/harness:X` → `harness skill run harness-X` redirect. The new `--autonomous` flag on `harness skill run` prepends an autonomous-decider preamble so a headless agent runs each skill (including brainstorming) at full rigor but decides every fork itself and records it in the spec — with a PR-flag safety valve for low-confidence and strategy-contradiction forks, and no mid-run human pause; absent the flag, skill-run output is byte-identical to before. The orchestrator ENFORCES the verify + outcome-eval gates itself (`runLocalWorkflowGate` in `finalizeNormalCompletion`): a red verify or a high-confidence `NOT_SATISFIED` verdict routes through the existing `emitWorkerExit('error')` retry branch (re-prompt on retry, `needs-human` on budget exhaustion) so poor local output halts rather than ships. Template selection (`resolvePromptTemplate`) falls back to the default Claude template when the local file is absent, and the Claude/AMR completion path is unchanged (the gate is a no-op for non-local backends). A config flag `agent.routing.workflowGates: local | primary` routes the local outcome-eval gate to a stronger provider (default local SEL; the AMR caller is unaffected). See ADRs 0070/0071/0072.
- 3e5f0ca: Add a per-server MCP tool allowlist for the local `ollama` agent. A broad
  MCP server floods a local model with tools — in a live e2e the harness MCP
  alone exposed 95 tools and `qwen3-coder:30b` over-explored without cleanly
  signalling completion. `mcpServers[].tools?: string[]` narrows a server to
  named tools (filtered on the server's own pre-namespacing tool name);
  unset ⇒ all tools (byte-identical to before). Requested-but-unexposed names
  warn once and are skipped (graceful). When the aggregated tool set
  (built-ins + MCP) exceeds a threshold, the backend logs a one-line advisory
  pointing at `tools` — no hard cap. The scaffolded local configs narrow the
  harness example to a read-oriented set (`code_search`, `ask_graph`,
  `review_changes`, `outcome_eval`, `gather_context`).
- f460e42: feat(orchestrator): per-stage persona system prompts for the local staged workflow

  The cloud autopilot delegates each lifecycle phase to a dedicated persona subagent
  (harness-planner, -verifier, -code-reviewer …) whose role physically cannot bleed.
  The local staged path drives a single model and cannot spawn subagents, so every
  stage ran under the same generic identity with its role reduced to a
  `(reasoning mode)` label in the user turn.

  This threads a per-stage persona into the backend SYSTEM prompt (the wiring already
  existed — `startSession` honors `systemPrompt`; the runner just never passed one):
  spec/plan stages get a no-code author/planner role, execution a self-verifying
  senior-engineer role, verification an INDEPENDENT auditor that does not fix code,
  and review an adversarial reviewer that commits nothing. Applied on the local path
  only; the cloud path renders byte-identical (undefined → default). This is the
  local analog of subagent delegation and reinforces the document/review/code
  stage-kind split.

- a0ef808: feat(orchestrator): add native Ollama agentic backend

  Add a production `OllamaBackend` (`type: 'ollama'`) that owns its
  `/v1/chat/completions` tool loop instead of embedding the pi-coding-agent SDK.
  `startSession` seeds conversation state with a system prompt; `runTurn` drives
  the inner agentic loop (call model → execute native `tool_calls`
  [`bash`/`write_file`/`read_file`, sandboxed to the workspace with
  path-traversal rejection] → append tool results → repeat until the model stops
  calling tools), yielding `tool_execution_start`/`tool_execution_end`/`usage`
  events and accumulating token usage. Wired through the config schema, the
  backend factory, and the analysis-provider factory. This drives Ollama-served
  tool-calling models (e.g. qwen3) that the pi/codex SDKs fail against.

- a06a08e: Improve the OllamaBackend agent's editing loop with two wrapper fixes:
  - **`edit` tool** for surgical, targeted file edits (exact `old_string` → `new_string`
    replacement with a uniqueness guard), mirroring Claude Code's `Edit` semantics. The local
    coding agent previously had only `write_file` (full-file overwrite), which forced whole-file
    rewrites for every change and caused it to thrash and reintroduce errors on multi-step tasks.
    `write_file` remains for creating new files; the default system prompt now steers the model to
    prefer `edit` for changing existing files.
  - **Failure-prioritized tool-output truncation.** Tool output is now truncated keeping both the
    head and (a larger) tail, and the budget is raised from 4000 to 8000 chars. Previously a
    head-only chop discarded the trailing failure diffs and summary that `vitest`/`tsc` print last —
    so the model was asked to fix failures it could not read.
  - **Progress-based turn termination.** The per-`runTurn` iteration cap was a flat count (50) that
    terminated runs still making progress — a less-capable local model needs more read→edit→test
    cycles than a frontier model, so a low cap is backwards. The cap is now a high runaway backstop
    (150) and ordinary termination is progress-based: a run ends early only when the model repeats
    the identical tool call for several consecutive turns (genuine thrash).

- 545e818: Give the local `ollama` backend agent access to MCP-server tools. The
  `OllamaBackend` previously drove the model with only three built-in tools
  (`bash`, `read_file`, `write_file`), so a local model coded from stale
  training memory — in a live e2e it wrote a deprecated
  `@typescript-eslint/utils` `RuleTester` import when the current API lives at
  `@typescript-eslint/rule-tester`. A new opt-in `mcpServers?: McpServerSpec[]`
  field on the ollama backend def (`{ name, command, args?, env?, cwd? }`) lets
  the agent use tools from any configured MCP server alongside its built-ins.
  - The backend hosts one in-process `@modelcontextprotocol/sdk` `Client` per
    configured server over `StdioClientTransport`, connected concurrently (with
    a bounded timeout) at session start and closed at session end.
  - Each server's tools are merged into the model's tool set **namespaced** as
    `<server>__<tool>`; the MCP `inputSchema` passes through as the OpenAI
    function `parameters` unchanged, and a built-in name wins on collision.
  - Tool calls forward to `client.callTool`, heartbeat-wrapped so a slow MCP
    call never trips the stall detector; an `isError` result is surfaced with an
    `ERROR:` prefix so the model can self-correct.
  - **Graceful degradation:** a server that fails to connect or list is skipped
    with a warning — the session still runs on the built-ins plus every server
    that did start, so one flaky server never breaks a dispatch.
  - `harness-mcp` (and any server without an explicit `cwd`) is spawned with
    `cwd =` the agent's workspace, so harness's own code-intelligence tools
    operate on the code the agent is editing.

  With `mcpServers` unset the backend is byte-identical to before (built-ins
  only). The scaffolded local configs ship a commented `context7` + `harness`
  example; see `docs/guides/multi-backend-routing.md#mcp-tools` and ADR 0073.

- 3b2b8ba: OllamaBackend now drives the model over native `/api/chat` (honors `num_ctx`/`think`/`keep_alive`), autosizes `num_ctx` from the model's declared max and available hardware, sends native `think:false` for reasoning-off (retiring the `/no_think` hack), and adds optional `numCtx`/`maxContextTokens`/`numPredict`/`keepAlive` config.
- f460e42: feat(orchestrator): local (Ollama) agent reads the worktree AGENTS.md/CLAUDE.md — repo conventions like a cloud session

  A cloud (Claude Code) dispatch auto-reads `AGENTS.md`/`CLAUDE.md` into its context, so
  it knows the repo's conventions — including that specs go to `docs/changes/<slug>/
proposal.md`. The local Ollama agent got only a generic "you are a coding agent"
  system prompt with ZERO repo context, so it never learned the conventions and invented
  paths (e.g. writing the spec to `packages/.../specs/`). The Ollama backend now reads
  `AGENTS.md` + `CLAUDE.md` from the worktree at session start and prepends them to the
  system prompt (head-truncated to a budget for the local context window, since the
  conventions live near the top). This aligns the local agent with the cloud path and
  fixes convention-following at the root rather than hardcoding individual paths.

- f460e42: feat(orchestrator): configurable sampling params (temperature/top_p/top_k) for the Ollama backend

  The Ollama backend previously sent only `num_ctx` in the native `/api/chat` `options`,
  so every local model ran at Ollama's default sampling (~temp 0.8) — too hot for precise
  agentic coding. `OllamaBackendDef` now accepts optional `temperature`, `topP`, and `topK`,
  threaded into the request `options` (unset ⇒ model default, byte-identical to before).

  Motivation: current Qwen guidance for thinking-mode / precise coding is temp 0.6 /
  top_p 0.95 / top_k 20; running a coder at default temperature measurably increases
  error rate. This lets an operator tune each local backend for its role.

- 402d56f: Add three proven agent-tool affordances to the OllamaBackend, matching Claude Code / Codex:
  - **Bash exit code.** A non-zero command exit is now annotated (`[command exited with code N]`) so
    the local model can tell success from failure without parsing output.
  - **Read paging + line numbers.** `read_file` output is line-numbered (`<n>\t<content>`, reference
    only) and accepts optional `offset` (1-based start line) and `limit` params, so large files can be
    read in chunks instead of returning a truncated whole-file blob. It also reports a clean
    "file not found" instead of throwing.
  - **Edit `replace_all`.** The `edit` tool takes an optional `replace_all: true` to change every
    occurrence (e.g. renaming a symbol) instead of requiring a unique match; the default remains the
    unique-match guard.

- 143fb32: feat(orchestrator): flight-recorder black-box — durable per-run forensic records

  The orchestrator now writes a first-class, always-on "black-box" for every run
  (one process lifetime) to `<workspace.root>/../black-box/<runId>/run.json`,
  alongside the existing per-issue streams. Each record pins **provenance** (git
  HEAD/subject/branch, node version, resolved backends + routing) so a run's
  outcome is falsifiable against exactly which code and config produced it, plus
  each unit's terminal **verdict** (`shipped` / `needs-human` / `gate-blocked`)
  with the gate/verify reason and a gate-block count — data that previously lived
  only in stdout and in-memory retry state.

  Read it back with the new `harness orchestrator black-box` command:
  - `harness orchestrator black-box list` — recorded runs, newest first
  - `harness orchestrator black-box show <runId>` — provenance, per-unit verdicts,
    convergence (gate-blocks + reason), and tool-use aggregated from the run's
    recording streams

  Capture is best-effort and never throws — a recorder failure cannot break a
  dispatch. Provenance git probes degrade to `null` outside a git repo, so the
  feature is portable to any adopter running the orchestrator.

- 0c8af29: Finish per-phase backend routing for staged local workflows. A staged workflow's
  design stages (`cognitiveMode: thinking`) now route to `routing.modes.thinking`'s
  backend and execution stages to `routing.default`, via the existing
  `BackendRouter.route()` per-stage path. A routed local-endpoint backend
  (`local`/`pi`/`ollama`) now renders a local-aware stage prompt that uses the
  `harness skill run <skill> --autonomous` indirection instead of the Claude-shaped
  "perform the skill" template. `validateWorkflowConfig` now rejects a staged-decl
  stage whose `cognitiveMode` has no `routing.modes`/`routing.skills` mapping.
  Unstaged workflows and single-backend configs are byte-identical to before.
- f460e42: feat(orchestrator): reasoner unstick advisory — escalate a stalled local executor to the thinking model

  When the local execution model (a non-thinking coder) fails the enforced gate
  repeatedly, re-prompting the same session with the same failure does not help —
  observed live (af7): the coder could not fix a precisely-surfaced TS2532 across 7
  self-correction retries. The cloud autopilot escalates a stuck task (stronger tier /
  independent agent); the local analog, using the models we already run, is a
  reasoner→coder handoff.

  After a few failed self-corrections (and while retry budget remains), the orchestrator
  now asks the REASONER (the `routing.modes.thinking` backend — the model used for
  design/plan/review, run with reasoning ON) to diagnose the failure and prescribe a
  concrete fix, given the task, the introduced diff, and the exact gate failure. That
  diagnosis+fix is prepended to the coder's next-attempt feedback as senior guidance.
  Best-effort and fully guarded: no reasoner configured, provider unavailable, or a bad
  response degrades to the prior behavior (the raw distilled failure), never throwing.

- 2e78d78: Recency-aware local-model discovery. Discovery is now a wide net: per approved org it merges HuggingFace `trending` (new/hot) with `downloads` (established), dedupes by model id, and caps at the per-org limit, then hands the union to the benchmark ranker — instead of pre-filtering by cumulative downloads, which crowded out brand-new leaders before they could be scored. A failing `trending` call falls back to `downloads` (discovery never breaks). The `allowedOrgs` allowlist gains `openai`, `zai-org`, `THUDM`, `moonshotai` so the current-leader orgs can be considered. The benchmark ranker is unchanged — this only widens what reaches it.
- 84bd986: feat(orchestrator): resume-from-failed-stage checkpoint for staged workflows

  Previously, when the enforced local gate blocked a staged unit, the re-dispatch re-ran
  the ENTIRE lifecycle from stage 0 — regenerating the spec + plan (non-deterministically)
  on every execution failure. That both wastes the slow reasoner and, worse, moves the
  target: the execution stage never iterates against a stable spec/plan + accumulated
  feedback, because the whole design resets underneath it each retry. This mirrors the
  cloud autopilot's own retry model, which re-runs the failed task against a plan approved
  once — not the whole lifecycle.

  Adds a `checkpoint?: boolean` stage flag: once a `checkpoint: true` stage passes, its
  output is checkpointed per unit and REUSED on later gate-block re-dispatches instead of
  regenerated. Mark the design stages (brainstorm/plan) `checkpoint: true` so an execution
  gate failure retries only execution onward against a FIXED spec/plan. The checkpoint is
  cleared on every terminal (ship or needs-human), so a fresh pickup regenerates. Default
  false — omit for byte-identical prior behavior.

- 1c95956: Preserve the workspace across within-run retries so a verification-failure retry no longer discards the agent's partial progress. `ensureWorkspace` previously removed the git worktree on every dispatch (correct for an orchestrator restart, but it wiped uncommitted work when the tick loop re-dispatched a failed unit, so units could never converge). It now takes a `preserve` option and returns `{ path, reused }`: a dispatch of a unit already provisioned in this process reuses the existing worktree (skipping remove/add/seed and the `afterCreate` hook), while a fresh dispatch — and every dispatch after a restart, since the in-process `dispatchedThisRun` set is empty then — still wipes and recreates from the base ref (anti-stale guarantee intact). `beforeRun` and the workspace config-injection scan still run on every dispatch. Single-dispatch and unstaged workflow paths are byte-identical.
- f8c9dd9: Staged local units now converge instead of looping. A staged workflow whose last stage routes to a local-endpoint backend (`local`/`pi`/`ollama`) previously marked itself "done" after every stage merely ran, then wiped its worktree at settle — destroying real-but-incomplete work before any retry, and, because the row never shipped a PR to reach `done`, re-dispatching forever.

  The staged settle now reuses the single-dispatch enforced gate:
  - **Real acceptance gate.** `settleWorkflowSuccess` routes a local last-stage unit through the same `runLocalWorkflowGate` (empty-diff → verify/acceptance → outcome-eval) the single-dispatch path uses — one convergence contract, not a diff-only heuristic. The #886 empty-diff halt is subsumed as step 0. A new optional `StagedWorkflowDecl.acceptance` shell command overrides the default `verify` mechanical step (exit 0 ⇒ pass; nothing project-specific is baked in).
  - **Convergent retry.** On gate FAIL the workspace is preserved (no wipe, no `success → in_review`), the failure reason is threaded into the next prompt, and the unit re-dispatches through the same retry seam (lane `blocked`, so `blocked → claimed` re-claims). Work accumulates across preserved retries. Bounded by the new optional `agent.routing.maxLocalStageRetries` (default 5); on exhaustion the unit escalates to the `needs-human` terminal and the tick stops re-selecting it.
  - **Deterministic ship.** On gate PASS the orchestrator commits the accumulated work, pushes an `orchestrator/<identifier>` branch, and opens a PR (`shipWorkspace`), then takes the existing success finalize so `cleanWorkspaceWithGuard` preserves the branch + PR and the PR merge auto-dones the row. The shipped unit is recorded in `completed` — the same guard the single-dispatch normal exit uses — so it is not re-dispatched (double-shipped) while its `in_review` row is still in-progress.

  Non-local/primary staged units and the single-dispatch path are byte-identical (`success → in_review` human-review semantics unchanged; the gate is a no-op off the local path). The #886 empty-diff halt still fires. Adds `StagedWorkflowDecl.acceptance` and `RoutingConfig.maxLocalStageRetries` to `@harness-engineering/types` (both wired into the orchestrator Zod config schema). See ADR 0079/0080.

- fac4261: fix(triage): select the local model from the LMLM pool (reasoning-ranked), not the static config list

  `harness roadmap triage` resolved its local model from `agent.backends.local.model[0]` — a
  fixed, hand-maintained list — so triage could stay pinned to a weak model even after the Local
  Model Lifecycle Manager pool had installed and ranked a stronger one. The live orchestrator does
  not have this problem: its `LocalModelResolver` derives candidates from the pool via
  `poolStateToCandidates(snapshot, profile)`. This brings the same pool-first pick to the one-shot
  CLI triage path so the CLI and live agents agree on the model.
  - The report/brainstorm now prefer the pool's top-ranked model for the **`reasoning`** profile
    (the triage gate's safety rests on reasoning-grade complexity judgment). In a real dogfood run,
    this flipped an item the weak model mis-read as `trivial`/dispatchable to a correct
    `moderate` → held-to-human — without any config change.
  - The static `agent.backends.*.model` list remains the documented **fallback** for pool-less
    adopters and non-Ollama backends; a missing/empty/broken pool degrades to it silently (never an
    error). An explicit `--model` still wins; explicit cloud (`intelligence.provider`) backends
    ignore the local pool pick.
  - Orchestrator now re-exports the pool-state primitives (`PoolStateStore`,
    `poolStateToCandidates`, `DEFAULT_POOL_STATE_PATH`, `PoolState`, `RankProfile`) so the CLI reads
    the persisted pool without a new CLI→local-models package edge.

- 8786245: Bring #843's trustworthiness guarantees to the staged local-dispatch path: a staged unit that produces an empty workspace diff now halts to needs-human instead of being marked done; no-cognitiveMode execution stages route to `routing.default` (not the design reasoner) while explicitly-hinted and design stages keep their routing; the LOCAL stage prompt drives the model to produce its declared output. Unstaged workflows and the single-dispatch path are byte-identical.

### Patch Changes

- 84bd986: fix(orchestrator): codex backend uses `--sandbox workspace-write`, not the dangerous full bypass

  The initial `codex` backend (#946) ran `codex exec --dangerously-bypass-approvals-and-sandbox`.
  A live trial surfaced a failure mode: on an exploratory task codex spawned an interactive
  command and the session aborted with `write_stdin failed: stdin is closed for this session`.
  Switching to `--sandbox workspace-write` fixes it (0 such errors in a re-run) while STILL
  letting codex apply edits and run the gate — verified by 21 in-session `pnpm typecheck lint
test` invocations under the sandbox. exec mode already runs approval-free (`approval:
never`), reads are unrestricted (the pnpm store resolves), and writes are confined to the
  worktree — appropriate since the orchestrator dispatches codex into an isolated worktree.
  Also less dangerous than the full bypass.

- f460e42: fix(orchestrator): config scanner no longer fail-closes dispatch on a doc mention of eval()

  The pre-dispatch workspace config scanner scans `CLAUDE.md` / `AGENTS.md` and kept
  `SEC-INJ-001` (eval / Function constructor) at blocking severity. Agent-guidance docs
  routinely NAME `eval()` as an example of what NOT to do, and a markdown file cannot
  execute it — so a single documentation mention fail-closed EVERY dispatch
  ("Config scan blocked dispatch: SEC-INJ-001"). `SEC-INJ-001` now joins `SEC-AGT-006`
  in the config-scanner's documentation-downgrade set (taint, not block), mirroring the
  existing treatment of security-measure documentation. Genuine injection categories
  (hidden-unicode `INJ-UNI-*`, re-role `INJ-REROL-*`) still block.

- f460e42: fix(orchestrator): document stages write to the exact docs/changes path; review stages commit nothing

  Two fidelity fixes for the local staged autopilot, from observing a real ship: the model
  put the spec/plan in `tmp/` (despite AGENTS.md + the skill both saying `docs/changes/`)
  and committed a `review.md` to the repo root. Local models don't reliably follow the
  convention even when it's in context, so:
  - **Document stages** (spec/plan) are now handed the EXACT harness path
    (`docs/changes/<slug>/proposal.md`, `docs/changes/<slug>/plans/<slug>-plan.md`) and told
    not to use `tmp/` or the package folder.
  - **Review/verify stages** are a distinct kind: run the review/check tools
    (`run_code_review`/`review_changes`/`run_ci_checks`) and report findings as feedback —
    do NOT write or commit a report file.

- f460e42: fix(orchestrator): harness-fit probe filesTouched was always 0 (HIGH band unreachable)

  `extractPath` in the harness-fit probe runner sliced the tool-call event content from
  the first `{` to end-of-string and `JSON.parse`d it. But the OllamaBackend (the only
  backend the probe builds) records the content as `Calling write_file({...})` — with a
  trailing `)` — so the parse always threw and `filesTouched` was structurally always 0.
  Since `scoreBuildQuality` gates HIGH on `converged && filesTouched > 0`, NO local model
  could ever score HIGH: every acting/converging model collapsed to MID (0.5), silently
  under-rating the model-suitability ranker's buildQuality signal. Bound the slice to the
  last `}` so the trailing `)` is excluded. Adds a regression test using the real
  name-wrapped content format (the existing tests missed it by passing bare JSON).

- 840f92c: Fix local ollama backends silently losing their MCP tools. `buildLocalLikeWithResolver` (the factory path used when a local backend declares a prefer-and-fallback `model: [...]` array) dropped `mcpServers` (and `numCtx`/`maxContextTokens`/`numPredict`/`keepAlive`) that `createBackend` passes — so a local model configured with e.g. a `context7` docs server got zero MCP tools. Now mirrored. Also bump the MCP connect timeout 15s→30s so an `npx -y <pkg>` MCP server (which cold-starts in ~20s on first run) is no longer silently skipped, and augment a local agent's system prompt to name its aggregated MCP tools and tell it to use them for unfamiliar APIs/conventions/errors. Together these make live documentation tools actually reach a local model — its top failure mode is knowledge/recency gaps only live docs can fill.
- f460e42: fix(orchestrator): retry gh pr create + tell local executor to leave a clean diff

  Two fixes toward shippable local PRs:
  - **PR-create retry.** A branch that has just been pushed can be briefly invisible
    to `gh pr create` ("No commits between …" / not-found), which dropped a converged
    ship into the resumable "pushed but no PR" limbo. `shipWorkspace` now retries the
    PR create (bounded, overridable backoff), absorbing that push→PR propagation race
    and transient API blips.
  - **Clean-diff instruction.** The local staged-execution prompt now tells the agent
    to delete scratch/debug files it created and to never touch files unrelated to the
    work item — so a converged unit produces a reviewable PR, not one carrying
    `debug-*.js` clutter.

- f460e42: feat(orchestrator): local execution stages self-verify (typecheck + lint + full tests) before finishing

  The local staged-execution prompt now includes an explicit "definition of done": if
  the stage changed code, run typecheck + lint + the FULL package test suite for each
  changed package and fix every failure before stopping — rather than leaning on the
  (slow, sometimes-insufficient) gate→retry loop. It names the two failure modes that
  repeatedly blocked local runs: type errors tests miss (vitest runs through esbuild,
  which strips types, so tests pass while `tsc` fails) and inventory/count assertions
  elsewhere in the suite that a new rule/export invalidates. This makes staged local
  convergence markedly more reliable — the model catches its own errors in-session
  instead of discovering them one gate-block at a time.

- 3be9a98: Fix the identity-path `stageDecisionFor` seam (added in the prior patch) so it
  actually populates the local staged gate's locality signal. It resolved the
  backend from the materialized backend's `.name`, but a materialized backend hard-
  codes `.name` to its TYPE label (`OllamaBackend.name === 'ollama'`,
  `LocalBackend.name === 'local'`), which does not key `agent.backends`. So the def
  lookup missed and `run.decision` stayed unset — leaving the prior fix inert: a
  fully-local (no-`routing.policy`) staged unit still completed without shipping and
  looped. `stageDecisionFor` now resolves the authoritative routing key via
  `backendFactory.resolveName(useCase)` (the same key the settle gate looks the def
  up under). The regression test now uses a factory whose `resolveName` returns a
  routing key distinct from the backend's `.name`, so a revert to reading `.name`
  would fail the test.
- 23ed8fc: Fix two defects that prevented a fully-local staged unit from ever shipping through
  the enforced convergence gate:
  1. **Local staged gate skipped without AMR.** `settleWorkflowSuccess` derives
     `isLocal` (whether to run the acceptance gate + ship) from
     `runs[last].decision?.backendName`, but the workflow engine only populated
     `run.decision` on the adaptive-router path. On the identity-fallback path — used
     whenever `routing.policy` is absent, i.e. the default (AMR-off) config —
     `run.decision` was left unset, so `isLocal` was underivable and the entire
     gate+ship block was skipped. The unit completed all stages, went to `in_review`,
     never shipped, and looped via reconciliation re-dispatch. The engine now
     synthesizes the identity-path decision (backend name + type) via a new
     `stageDecisionFor` context seam, with no extra decision-bus emission.
  2. **Local verify gate did not build changed packages first.** A package whose
     lint/test consume its own compiled output (e.g. an eslint-plugin whose flat
     config dogfoods its built `dist`) false-failed with `Cannot find module` on a
     freshly `pnpm install`ed-but-unbuilt worktree — blocking correct code on a stale
     dist. The per-package `build→typecheck→lint→test` loop is extracted into an
     injectable `verifyChangedPackages` helper with unit coverage for build-first
     ordering and short-circuit-on-failure.

- c80086a: refactor(ollama): flatten the native `/api/chat` adapter to clear the complexity budget

  #855 landed the native transport in `OllamaBackend` and pushed two functions past
  the repo complexity budget: `fromNativeResponse` (cyclomatic 12 > warn 10) and
  `toNativeMessages` (nesting depth 5 > warn 4). Extract two small same-file helpers —
  `nativeUsage` (native token counts → internal `usage`) and `toNativeToolCalls`
  (assistant tool-calls string-args → object-args) — and give `normalizeNativeToolCalls`
  a block body. Both functions now sit under budget and the aggregate complexity/nesting
  counts return to their pre-#855 baseline. Behavior-neutral: all 31 ollama backend tests
  pass unchanged.

- fac4261: fix(orchestrator): register the local provider credential so PiBackend can actually run a local build

  `PiBackend` handed the pi-coding-agent SDK an inline model under a synthetic `harness-local`
  provider but never registered a credential for it. The SDK resolves auth by PROVIDER (auth.json /
  env / runtime override) — the model's `headers`/`apiKey` fields do NOT satisfy that gate — so a
  local build failed immediately with "No API key found for harness-local" unless an operator had
  manually run `/login`. This silently blocked the entire local-model build path out of the box.

  `startSession` now creates an in-memory `AuthStorage`, registers the endpoint's key for
  `harness-local` via `setRuntimeApiKey` (the configured `apiKey`, or `ollama` — Ollama ignores the
  value; a real key is threaded through for vLLM/LM-Studio deployments that enforce one), and passes
  it to `createAgentSession`.

  Found by a live end-to-end test: with this fix a local model (qwen3:32b via Ollama) drives a real
  agentic build — `write` + `bash` tool calls producing a correct, self-verified module.

- c1c0b30: fix(orchestrator): give the reasoner unstick advisory a generous timeout

  The reasoner unstick advisory (#937) fired correctly on a stalled retry but its call
  was killed by the general `intelligence.requestTimeoutMs` (90s default) — observed live
  (af8): `reasoner unstick advisory skipped … "Request timed out"`. A thinking reasoner
  (e.g. qwen3.6 with reasoning ON) produces its structured diagnosis in minutes, and over
  Ollama's `/v1` endpoint the thinking cannot be disabled, so the model reasons well past
  90s before answering. Floor the advisory's timeout at 300s (never shortening a larger
  operator-configured value) so it actually delivers its guidance instead of silently
  degrading to the raw retry. It only fires on a genuine stall, so the occasional
  multi-minute wait is worth avoiding a needs-human escalation.

- 3d4c9da: fix(orchestrator): durably suppress the self-referential SEC-INJ-001 FP in config-scanner

  The `harness` CI check (`ci check --skip arch`) has been red on main because the
  security scanner flags `config-scanner.ts`'s OWN documentation — a JSDoc comment that
  names `eval(` while explaining the SEC-INJ-001 rule the scanner downgrades. It's a
  self-referential false positive that prior commits kept dodging by rewording the
  comment (whack-a-mole: each reword changes the finding hash → "new" finding → fails
  again). Replace the reword with the sanctioned, durable `// harness-ignore SEC-INJ-001`
  inline suppression (same pattern `injection-patterns.ts` uses for its own detector),
  so the finding stays acknowledged permanently. This greens the `harness` CI job.

- bd850a8: chore(security): suppress self-referential SEC-\* scanner false positives

  Reword comment-only false positives and add inline `harness-ignore`
  suppressions for the security scanner's own definitional patterns
  (`injection-patterns.ts`) and the anti-bypass hooks that necessarily name the
  flags they block. Comment/suppression-only — no runtime behavior change.

- c62e59c: fix(orchestrator): thread the prior gate failure into staged retry prompts (staged-local convergence)

  On a staged workflow retry after a gate block, the executor was never told _why_
  the previous attempt failed. The single-agent dispatch path appends the gate/verify
  reason to its prompt, but the staged path renders fresh per-stage prompts via
  `renderStagePrompt` and dropped it — so on every retry the model got the identical
  task with no feedback and reproduced the same failure (e.g. passing tests while a
  `tsc` narrowing error kept the gate red). `buildWorkflowContext` now threads
  `priorGateFailure` into every stage prompt as a "fix this first" preamble that also
  reminds the model the gate runs typecheck + lint + tests, not tests alone. This is
  what lets the staged local retry loop actually converge.

- fac4261: fix(triage): don't label a deferred open-decisions lever as "no provider (offline)"

  The cheap-first report holds obviously-out-of-band items (scope-too-large, not-in-band) before
  spending an LLM call, so their open-decisions lever runs without a provider and printed
  `open-decisions: no provider (offline)` — misleading, since a provider WAS available and the
  lever was simply deferred, not missing/mis-configured.

  New `ProbeDeps.modelDeferred` hint (threaded through `triageIssue`): when a model is available
  but its levers were deferred for a cheap pass, the reason reads `not evaluated (item held before
the model pass)`. A genuinely offline run (`--offline` / no provider wired) still reads
  `no provider (offline)`. Wording only — the lever value stays `unknown` and the gate never
  dispatches on an unread lever either way.

- fac4261: fix(triage): stop truncating reasoning-model output — the LLM levers now produce real verdicts

  The complexity tie-break, the open-decisions lever, and the brainstorm fork generator each
  capped the model at a tiny `max_tokens` (256 / 512 / 512). A reasoning model (Qwen3 et al.)
  emits a `<think>` trace BEFORE the JSON, so those caps truncated mid-reasoning →
  `finish_reason: length` → empty content. The failure was then swallowed:
  - `llmTiebreak` catches the error and returns a hardcoded `{ level: 'moderate', confidence: 'low' }`,
  - the open-decisions lever degrades to `unknown`,
  - the brainstorm fork halts as `error`.

  So on a reasoning model the triage levers never ran on the real output — the "verdict" was a
  fail-safe fallback that only _looked_ like a judgment. Non-reasoning models (which emit no think
  trace) fit the tiny caps and masked the bug.

  Raised each cap to 4096. `max_tokens` is a ceiling, not a target — a non-reasoning model still
  stops at ~14 tokens — so this is free on the fast path and only spends tokens when a model
  actually reasons. Verified end-to-end: on Qwen3 the semantic-read lever now returns a real
  `simple/high` (was the `moderate/low` fallback) and the open-decisions lever surfaces real
  decisions (was `assessment failed`).

- Updated dependencies [c14320e]
- Updated dependencies [1de3ce4]
- Updated dependencies [84bd986]
- Updated dependencies [4bd325b]
- Updated dependencies [77815a8]
- Updated dependencies [d965516]
- Updated dependencies [afd1099]
- Updated dependencies [7d05321]
- Updated dependencies [bad5b81]
- Updated dependencies [0c9a304]
- Updated dependencies [c4c1dd3]
- Updated dependencies [af503e4]
- Updated dependencies [fac4261]
- Updated dependencies [fac4261]
- Updated dependencies [3e5f0ca]
- Updated dependencies [1db2507]
- Updated dependencies [a0ef808]
- Updated dependencies [545e818]
- Updated dependencies [3b2b8ba]
- Updated dependencies [f460e42]
- Updated dependencies [2e78d78]
- Updated dependencies [809d327]
- Updated dependencies [e3bd99e]
- Updated dependencies [84bd986]
- Updated dependencies [5038b56]
- Updated dependencies [e203b5e]
- Updated dependencies [dc3c932]
- Updated dependencies [bd850a8]
- Updated dependencies [f8c9dd9]
- Updated dependencies [fac4261]
- Updated dependencies [fac4261]
- Updated dependencies [fac4261]
- Updated dependencies [fac4261]
  - @harness-engineering/core@0.38.0
  - @harness-engineering/types@0.24.0
  - @harness-engineering/intelligence@0.10.0
  - @harness-engineering/graph@0.11.10
  - @harness-engineering/local-models@0.7.0

## 0.16.0

### Minor Changes

- 2880b3a: feat(lmlm): probe + store per-model agentic tool-calling capability; require it for build routing

  The pool ranked local models purely on benchmark scores, so a model that can't drive an agentic
  build (it emits tool calls as TEXT the coding-agent SDK can't parse — e.g. qwen2.5-coder:7b) could
  rank top and silently no-op a build. Bake the capability into the pool so selection is aware of it:
  - **`probeToolCalling`** (`local-models`) — cheap-first: gate on Ollama `/api/show` `capabilities`
    (free; no `tools` ⇒ `false` with no inference), then one `/v1` tool-schema call to confirm the
    model actually emits native `tool_calls` (catches the "claims tools but emits text" false
    positive). Any failure ⇒ `undefined` (unknown ⇒ fail-open). The single-call FORMAT probe is
    deterministic, unlike the flaky multi-turn agentic loop.
  - **`PoolEntry.toolCalling?`** — additive, round-trips via the existing clone/loader; written once
    per model by the scheduler re-score (an injected probe seam) and never re-probed once decided.
  - **`poolStateToCandidates(state, profile, { requireToolCalling })`** — excludes entries known not
    to tool-call (`false`), keeping `true` + unprobed (`undefined`, fail-open).
  - **`LocalModelResolver`** requires tool-calling for AGENTIC (tier) use-cases only — a build never
    routes to a text-only model; triage/classification (which needs no tool-calling) is untouched.
  - The orchestrator binds the probe to the local backend endpoint when starting the refresh
    scheduler.

  Verified live: the probe returns `false` for qwen2.5-coder:7b and `true` for qwen3:8b / qwen3:32b.
  This makes the config-ordering fallback a belt-and-suspenders rather than the primary guard.

- ef62251: Local backend runs the full harness workflow (gated). A `local`/`pi` dispatch now renders a backend-specific dispatch template (`harness.orchestrator.local.md`). Rather than paraphrasing the workflow inline, that template is a thin indirection shim that delivers the REAL skills over bash: the pi agent runs `harness skill run <name> --autonomous` (which prints the verbatim `SKILL.md`, no MCP required) and follows a `/harness:X` → `harness skill run harness-X` redirect. The new `--autonomous` flag on `harness skill run` prepends an autonomous-decider preamble so a headless agent runs each skill (including brainstorming) at full rigor but decides every fork itself and records it in the spec — with a PR-flag safety valve for low-confidence and strategy-contradiction forks, and no mid-run human pause; absent the flag, skill-run output is byte-identical to before. The orchestrator ENFORCES the verify + outcome-eval gates itself (`runLocalWorkflowGate` in `finalizeNormalCompletion`): a red verify or a high-confidence `NOT_SATISFIED` verdict routes through the existing `emitWorkerExit('error')` retry branch (re-prompt on retry, `needs-human` on budget exhaustion) so poor local output halts rather than ships. Template selection (`resolvePromptTemplate`) falls back to the default Claude template when the local file is absent, and the Claude/AMR completion path is unchanged (the gate is a no-op for non-local backends). A config flag `agent.routing.workflowGates: local | primary` routes the local outcome-eval gate to a stronger provider (default local SEL; the AMR caller is unaffected). See ADRs 0070/0071/0072.
- 723072d: fix(triage): select the local model from the LMLM pool (reasoning-ranked), not the static config list

  `harness roadmap triage` resolved its local model from `agent.backends.local.model[0]` — a
  fixed, hand-maintained list — so triage could stay pinned to a weak model even after the Local
  Model Lifecycle Manager pool had installed and ranked a stronger one. The live orchestrator does
  not have this problem: its `LocalModelResolver` derives candidates from the pool via
  `poolStateToCandidates(snapshot, profile)`. This brings the same pool-first pick to the one-shot
  CLI triage path so the CLI and live agents agree on the model.
  - The report/brainstorm now prefer the pool's top-ranked model for the **`reasoning`** profile
    (the triage gate's safety rests on reasoning-grade complexity judgment). In a real dogfood run,
    this flipped an item the weak model mis-read as `trivial`/dispatchable to a correct
    `moderate` → held-to-human — without any config change.
  - The static `agent.backends.*.model` list remains the documented **fallback** for pool-less
    adopters and non-Ollama backends; a missing/empty/broken pool degrades to it silently (never an
    error). An explicit `--model` still wins; explicit cloud (`intelligence.provider`) backends
    ignore the local pool pick.
  - Orchestrator now re-exports the pool-state primitives (`PoolStateStore`,
    `poolStateToCandidates`, `DEFAULT_POOL_STATE_PATH`, `PoolState`, `RankProfile`) so the CLI reads
    the persisted pool without a new CLI→local-models package edge.

### Patch Changes

- 723072d: fix(orchestrator): register the local provider credential so PiBackend can actually run a local build

  `PiBackend` handed the pi-coding-agent SDK an inline model under a synthetic `harness-local`
  provider but never registered a credential for it. The SDK resolves auth by PROVIDER (auth.json /
  env / runtime override) — the model's `headers`/`apiKey` fields do NOT satisfy that gate — so a
  local build failed immediately with "No API key found for harness-local" unless an operator had
  manually run `/login`. This silently blocked the entire local-model build path out of the box.

  `startSession` now creates an in-memory `AuthStorage`, registers the endpoint's key for
  `harness-local` via `setRuntimeApiKey` (the configured `apiKey`, or `ollama` — Ollama ignores the
  value; a real key is threaded through for vLLM/LM-Studio deployments that enforce one), and passes
  it to `createAgentSession`.

  Found by a live end-to-end test: with this fix a local model (qwen3:32b via Ollama) drives a real
  agentic build — `write` + `bash` tool calls producing a correct, self-verified module.

- 723072d: fix(triage): don't label a deferred open-decisions lever as "no provider (offline)"

  The cheap-first report holds obviously-out-of-band items (scope-too-large, not-in-band) before
  spending an LLM call, so their open-decisions lever runs without a provider and printed
  `open-decisions: no provider (offline)` — misleading, since a provider WAS available and the
  lever was simply deferred, not missing/mis-configured.

  New `ProbeDeps.modelDeferred` hint (threaded through `triageIssue`): when a model is available
  but its levers were deferred for a cheap pass, the reason reads `not evaluated (item held before
the model pass)`. A genuinely offline run (`--offline` / no provider wired) still reads
  `no provider (offline)`. Wording only — the lever value stays `unknown` and the gate never
  dispatches on an unread lever either way.

- 723072d: fix(triage): stop truncating reasoning-model output — the LLM levers now produce real verdicts

  The complexity tie-break, the open-decisions lever, and the brainstorm fork generator each
  capped the model at a tiny `max_tokens` (256 / 512 / 512). A reasoning model (Qwen3 et al.)
  emits a `<think>` trace BEFORE the JSON, so those caps truncated mid-reasoning →
  `finish_reason: length` → empty content. The failure was then swallowed:
  - `llmTiebreak` catches the error and returns a hardcoded `{ level: 'moderate', confidence: 'low' }`,
  - the open-decisions lever degrades to `unknown`,
  - the brainstorm fork halts as `error`.

  So on a reasoning model the triage levers never ran on the real output — the "verdict" was a
  fail-safe fallback that only _looked_ like a judgment. Non-reasoning models (which emit no think
  trace) fit the tiny caps and masked the bug.

  Raised each cap to 4096. `max_tokens` is a ceiling, not a target — a non-reasoning model still
  stops at ~14 tokens — so this is free on the fast path and only spends tokens when a model
  actually reasons. Verified end-to-end: on Qwen3 the semantic-read lever now returns a real
  `simple/high` (was the `moderate/low` fallback) and the open-decisions lever surfaces real
  decisions (was `assessment failed`).

- Updated dependencies [2880b3a]
- Updated dependencies [ef62251]
- Updated dependencies [723072d]
- Updated dependencies [723072d]
- Updated dependencies [723072d]
- Updated dependencies [723072d]
  - @harness-engineering/local-models@0.6.0
  - @harness-engineering/types@0.23.0
  - @harness-engineering/intelligence@0.9.0
  - @harness-engineering/core@0.37.1
  - @harness-engineering/graph@0.11.9

## 0.15.1

### Patch Changes

- Updated dependencies [f5cbdec]
  - @harness-engineering/intelligence@0.8.0

## 0.15.0

### Minor Changes

- eb74585: feat(triage): roadmap auto-triage — four-gate closed-loop autonomous dispatch (default-off)

  Adds an opt-in system that scores roadmap items, autonomously dispatches the ones it
  can confidently and cheaply scope, and routes everything needing human judgment to a
  human. Entirely default-off (`roadmap.autoTriage.enabled`, byte-identical when off).

  Four gates, ascending in evidence:
  - **Scoping probe** (`intelligence/triage`): four corroborating levers (graph-grounded
    scope / semantic read / open-decisions / precedent). Fail-closed — any `unknown`
    lever holds to a human.
  - **Autonomous brainstorm**: compact fork-loop on the local SEL model; halts unless
    per-fork `confidence==='high'`, hardened with N-sample self-consistency (unstable
    recommendation → forced low). Produces a spec or a halt handoff; executes nothing.
  - **Dispatch + ratchet stage 1**: marks items for the existing orchestrator pickup
    (no new dispatch path); nothing executes without an explicit human go.
  - **Post-diff retrospective**: extends the AMR 4c quality feeder — grades the actual
    diff against the pre-dispatch prediction, blocks+escalates mispredicts, records the
    outcome. Closes the loop; the precedent lever and evidence-gated ratchet (capped at
    v1 stage 2 — no auto-merge) self-calibrate from recorded outcomes.

  New CLI: `harness roadmap triage` (read-only report), `--brainstorm`, and
  `triage approve`. New config section `roadmap.autoTriage`.

### Patch Changes

- cf3420a: fix(routing): `harness routing trace` shows the AMR-effective backend, not the identity default

  `trace --complexity <level>` displayed `decision.backendName` — the identity/default
  chain pick — as the "Backend", so a `trivial` task under AMR showed `primary`/claude
  even though it routes to the `fast`/local backend (the `$0` cost already reflected
  local, making Backend↔cost inconsistent). The trace handler already computed the
  tier-selected backend (`costedBackendName` via the same `selectCheapestQualifying`
  real dispatch uses); the CLI just ignored it and the server didn't return its type.
  - Server: the trace response now also carries `costedBackendType` alongside
    `costedBackendName`.
  - CLI: under a `--complexity`/`--risk` dry-run, the `Backend:` line shows the
    tier-selected backend + type (what real dispatch would use), and notes when AMR
    overrides the identity pick. Non-AMR traces are unchanged.

  Routing behavior itself was always correct — this is a display/observability fix so
  `trace` reflects what the orchestrator actually dispatches.

- Updated dependencies [eb74585]
  - @harness-engineering/types@0.22.0
  - @harness-engineering/core@0.37.0
  - @harness-engineering/intelligence@0.7.0
  - @harness-engineering/graph@0.11.8
  - @harness-engineering/local-models@0.5.2

## 0.14.0

### Minor Changes

- 4cf05b1: fix(orchestrator): wire the AMR config-file surface — accept backend `capabilities` + `routing.policy`

  AMR's types (`BackendDef.capabilities`, `RoutingConfig.policy`) and the engine that
  reads them shipped, but the config-file Zod validators were never extended, so a
  config carrying them was **rejected** ("Unrecognized key(s)") by both `harness
validate` and the orchestrator loader — you could not enable AMR from
  `harness.config.json` / `harness.orchestrator.md` at all (only via the runtime
  `PUT /api/v1/routing/policy` endpoint). The AMR guide's config-file example was
  therefore aspirational.
  - `BackendDefSchema` gains an optional `capabilities` (`BackendCapabilitiesSchema`:
    tier / costPer1kTokens / privacyClass / contextWindow / vision? / toolUse?),
    `.strict()` so config typos fail loudly.
  - `RoutingConfigSchema` gains an optional `policy` (`RoutingPolicySchema`).
  - The `PUT /routing/policy` route now **imports** the canonical `RoutingPolicySchema`
    instead of its own copy, so the config-file and HTTP-endpoint validation can never
    drift again. (The route-local copy had a 3-value `privacyFloor` enum, silently
    **missing `pooled-isolated`** — now fixed as a side effect.)
  - Additive + default-off: a config without `capabilities`/`policy` validates and
    behaves byte-identically. A compile-time guard + a full-config `validateWorkflowConfig`
    round-trip test (the front door that was never exercised) pin the fix.

## 0.13.0

### Minor Changes

- 681e173: feat(adaptive-model-routing): provider-neutral capability-tier routing (AMR Phases 1–4)

  Adds Adaptive Model Routing — provider-neutral, capability-tier-based backend
  selection driven by task complexity — behind a **default-off** gate. It is fully
  **opt-in**: with no `routing.policy` in `harness.config.json`, `AdaptiveRouter`
  is never constructed, the complexity classifier never runs, and routing is
  byte-identical to the shipped `BackendRouter` (no new spans, LLM calls, or latency).
  - **types**: additive `BackendCapabilities`, `ComplexityVerdict`, `RoutingRequest`,
    `RoutingPolicy`, `RoutingError` (codes `privacy-no-match` / `escalation-exhausted`);
    optional `capabilities?` on `BackendDef`; optional `complexity` / `tierRequired` /
    `estCostUsd` on `RoutingDecision`. `RoutingValue` is **not** widened — tier resolution
    lives entirely in the AMR layer (backward-compatible). `RoutingError` is now the single
    error family for AMR routing failures: the orchestrator's `PrivacyNoMatch` extends it
    (carrying `code: 'privacy-no-match'`), so it is catchable/narrowable as either — a
    backward-compatible refinement (`PrivacyNoMatch` is still an `Error` with the same
    `name`/`code`).
  - **intelligence**: a complexity cascade (static pass → `fast` LLM tie-break →
    confidence-gated `standard` escalation) emitting a `ComplexityVerdict`, plus pure
    `deriveRequiredTier` resolution (matrix → D5 blast-radius `strong` veto →
    low-confidence up-bump → D8 budget clamp → D10 escalation floor). The LLM never
    influences the final tier.
  - **orchestrator**: `AdaptiveRouter` wraps `BackendRouter` (which is unchanged), a
    capability registry + cheapest-qualifying selection that fails **closed** on
    privacy/allowlist exclusion, enriched `routing:decision` telemetry, and a vertical
    `EscalationState` (D10/SC16) that climbs a coherence unit's floor tier on repeated
    quality failures (monotonic, `strong`-capped). Live dispatch routes through
    `AdaptiveRouter` only when a `routing.policy` is present. Both routing hard-fails now
    **surface to a human** via the `needs-human` interaction queue (not just a log): a
    fail-closed `PrivacyNoMatch` at the dispatch boundary emits a distinct
    `routing:no-tier-match` steward escalation (never recorded as a transport failure, never
    fed to escalation) and, because it is deterministic (config-driven privacy floor /
    allowlist that cannot succeed on re-dispatch), is **terminal** — the unit moves to the
    `canceled` lane with no retry enqueued rather than looping through escalate-then-retry.
    An exhausted `strong`-ceiling re-crossing emits `routing:escalation-exhausted`
    (D10 hard-fail-to-human).
  - **cli**: `harness routing trace --complexity <level> --risk <band>` dry-runs a
    routing decision (prints derived tier + chosen backend without dispatching), with
    client-side enum validation.

  Split-routing (D6/SC4) and the live quality-gate fan-in into escalation (Phase 4c)
  are deferred — see `docs/changes/adaptive-model-routing/proposal.md` "Deferred
  follow-ups". No behavior changes for existing single-backend or multi-backend
  configs.

- 42f771f: feat(orchestrator): split-routing `expects` narrows the prior-stage text channel (4b)

  `expects` was declared, schema-valid, and documented on workflow stages but had no
  runtime effect — the text channel threaded _every_ prior stage's output into
  _every_ later stage's prompt. This activates it as a sound, opt-in filter:
  - **Runtime:** a stage that declares `expects: <label>` now receives **only** that
    one upstream artifact in its prompt (instead of all priors) — leaner prompts and
    a smaller prompt-injection surface. Omitting `expects` keeps the full-priors
    default, byte-identical to before. If the named producer emitted no output, the
    channel is simply empty (never a crash).
  - **Config-load validation:** a new cross-field refinement on
    `StagedWorkflowDeclSchema` rejects an `expects` that does not name a `produces`
    from an **earlier** stage (catches label typos, forward references, and
    self-references), with the error path pointed at the offending `stages[i].expects`.

  Note on scope: this deliberately does **not** add file-path artifact threading.
  All stages share one worktree, so files a stage writes are already on disk for
  later stages; a `produces: { files: [...] }` manifest would only add a redundant
  hint. The real gap was that `expects` did nothing — now it does.

- f004f04: feat(orchestrator): opt-in LLM spec-satisfaction verdict for single-agent escalation (4c v2)

  Adds the second sound quality-verdict source named in ADR 0069 — an LLM
  spec-satisfaction (outcome-eval) judgment — behind a new **default-off** flag
  `routing.policy.acceptanceEval.enabled`. It complements the always-on
  baseline-relative security-defect feeder shipped earlier.
  - On a normal single-agent exit, **after** the cheap security scan comes back clean
    (so a defect never wastes a model call), the orchestrator runs the shared
    `OutcomeEvaluator` over the introduced diff vs the spec's success-criteria
    section and feeds `quality-fail` **only** on a high-confidence NOT_SATISFIED
    verdict (`authority === 'blocking'`, derived in TypeScript — an LLM-forged
    `authority` is stripped at the evaluator's strict-parse boundary).
  - **Conservative + guarded:** SATISFIED / INCONCLUSIVE / lower-confidence /
    no-spec / no-provider / empty-diff / any error → neutral (never a premature
    `quality-pass`). Fully no-op when AMR is off or the flag is unset.
  - **No new model plumbing:** reuses the SEL-layer `AnalysisProvider` the live
    complexity classifier already builds inline (ADR 0069's "orchestrator can't run a
    model inline" no longer holds). New surface is minimal: a `WorkspaceManager.getIntroducedDiffText`
    raw-diff accessor (merge-base relative, seeded overlay excluded via git pathspec),
    a pure `outcomeVerdictToQualityFail` mapper, and the `acceptanceEval` policy field.

  Still deferred: escalation on general logic quality beyond security defects +
  spec-satisfaction. `RoutingPolicy` gains `acceptanceEval?: { enabled; model? }`
  (also accepted on `PUT /api/v1/routing/policy`).

- d8df71d: AMR single-agent quality escalation is now live (completes ADR 0069). The
  escalation mechanism + seam were already complete; this adds the _sound_
  quality-verdict source that was missing: a **baseline-relative** security scan of
  the diff a single-agent dispatch introduced.

  On a normal single-agent exit, when AMR is active, the orchestrator scans only the
  **added lines** of the agent's changes (working-tree diff vs the merge-base of the
  worktree and the base ref, so a base branch that advanced mid-dispatch never
  attributes other merges to the agent; the seeded handoff overlay is excluded). A
  **new error-severity** security finding on an added line → `quality-fail`, which
  climbs the coherence unit's escalation floor. This is sound (not approximate)
  because every security rule is single-line, so per-added-line matching yields
  exactly the findings the agent introduced — pre-existing patterns never count.

  Success stays escalation-neutral (never a premature `quality-pass`, per ADR 0069).
  Fully guarded — any git/scan error degrades to neutral, never breaking completion —
  and a **no-op when AMR is off** (dispatch stays byte-identical). Staged workflows
  already escalate on their per-stage gate; this is the single-agent equivalent.

  Adds `WorkspaceManager.getIntroducedDiff` and `SecurityScanner.scanFileContent`
  (fileGlob-aware in-memory scanning).

- ec649e6: feat(adaptive-model-routing): D8 hard budget cap — force `fast` / surface to a steward at the cap

  Turns the AMR budget from a purely soft, single-step degrade into a cap that
  actually bites at 100% of `capUsd`, while staying **opt-in / default-off** (no
  `routing.policy.budget` ⇒ dispatch is byte-identical).
  - **Hard floor (`degrade`/`pause`):** at/above `capUsd`, the tier is forced all the
    way to `fast` (not just one step). Sound because it only ever routes _cheaper_
    than the existing soft clamp, and it sits **below** the D5 blast-radius veto, so a
    security-forced `strong` task still stays `strong`. `pause` behaves as `degrade`
    here — true blocking admission remains deferred.
  - **`human` mode:** at/above the cap, `AdaptiveRouter.route()` throws a fail-closed
    `RoutingError('budget-exhausted')` **before** selecting a backend (an un-routed
    dispatch spends nothing). The dispatch boundary surfaces the unit once to a
    steward as `routing:budget-exhausted` and drives it terminal — no auto-retry into
    the same cap (mirrors the `privacy-no-match` terminal path). Raise `capUsd` via
    `PUT /api/v1/routing/policy` and re-queue to resume.
  - **Observability:** `RoutingBudgetStatus` gains an `exhausted` flag; `harness
routing status` shows an `EXHAUSTED` state once spend crosses the cap.

  Behavior change to note in release notes: existing `budget` policies that were
  only ever degrading one step will now force `fast` (or surface to a steward, for
  `human`) once spend reaches the cap. It remains a lagging cap under concurrency —
  not an admission gate.

- abbaa89: AMR operator observability. Adds a live routing status surface so operators
  running adaptive routing can see spend, degradation, and escalation — previously
  only routing _decisions_ were inspectable.
  - **`GET /api/v1/routing/status`** (`read-telemetry`) — the live operator view:
    whether AMR is active, budget **spend-vs-cap** (using the monotonic accumulator
    that actually drives the D8 clamp, not the telemetry ring sum), the coherence
    units that have climbed their escalation floor, and the active provider
    allowlist. Always 200; an inactive payload when AMR is off.
  - **`harness routing status`** — renders that payload (budget bar, `DEGRADING`
    flag, escalated-unit table, allowlist).
  - **`harness routing telemetry`** — renders the existing `/routing/telemetry`
    projection with a per-tier distribution and per-decision cost breakdown.

  New: `AdaptiveRouter.getStatus()`, `Orchestrator.getRoutingStatus()`,
  `EscalationState.climbedUnits()`, and the `RoutingStatus` / `RoutingBudgetStatus`
  / `RoutingEscalationUnit` types. Read-only; no dispatch behavior change.

- ea36b3c: AMR Phase 5 — orchestrator routing endpoints (closes the Shuttle mutual-deferral seam).

  Adds the harness side of the routing control-plane contract so the Shuttle SaaS
  control plane can push per-container policy and drain telemetry against a real
  orchestrator (was mock-only):
  - **`PUT /api/v1/routing/policy`** (`admin` scope) — Zod-validates a `RoutingPolicy`
    and hot-swaps the live `AdaptiveRouter` via `Orchestrator.ingestRoutingPolicy`,
    preserving accumulated `EscalationState` climbed floors across the update. An
    empty `{}` policy restores default-off. Returns 204.
  - **`GET /api/v1/routing/telemetry`** (`read-telemetry` scope) — projects the
    enriched routing-decision ring into the Shuttle wire shape
    (`{ decisions, spentUsd }`, `RoutingTelemetry`/`RoutingTelemetryDecision`),
    fixing the cross-repo `RoutingDecision` mismatch that would have drained zero rows.
  - **`RoutingPolicy.allowedProviders`** — new optional provider-type allowlist; wires
    the previously-dormant `selectCheapestQualifying` allowlist branch (fail-closed).

  Default-off is preserved: with no policy pushed, `adaptiveRouter` stays `null` and
  dispatch is byte-identical. All additive — existing routing/dispatch behavior is
  unchanged.

- d40e0a0: Make the AMR budget clamp (D8) live. `AdaptiveRouter` now keeps a monotonic
  spend accumulator — the sum of `estCostUsd` over every routing decision — and
  `route()` reads it before deriving a tier, so `deriveRequiredTier`'s budget
  clamp fires as spend accrues. Previously the router's `budgetState` was an
  un-wired `{ spentUsd: 0 }` stub, so a `routing.policy.budget` had no effect at all.

  This is a **soft degrade signal, not a hard ceiling**, and only affects
  orchestrators with a `budget` set (opt-in):
  - **Lagging under concurrency.** The clamp reads spend accrued from prior
    dispatches; a burst of concurrent dispatches can overshoot `capUsd` before the
    clamp engages. It nudges routing cheaper as spend climbs — it does not gate
    admission.
  - **Single-step degrade.** Budget pressure lowers the tier by exactly one step
    and never below the D5 blast-radius veto floor (a sensitive-path task stays
    `strong` regardless of overspend).
  - **Monotonic** (deliberately not the bounded `projectTelemetry` ring-sum) so a
    long run can't evict early spend and un-clamp. Persists across `setPolicy`, so
    lowering `capUsd` mid-run clamps immediately and irreversibly.

  With no budget the accumulator still advances but the clamp no-ops (routing
  unchanged). New `AdaptiveRouter.getSpentUsd()` returns the effective spend.

- 787e033: Complete split-routing (4b): real per-stage prompt rendering + prior-output
  threading. The workflow stage-execution engine previously passed each stage the
  bare **skill name** as its prompt and threaded nothing between stages (`priorOutputs`
  returned `{}`). Now:
  - Each stage gets a **rendered prompt** (the work item + the stage's skill/role +
    the outputs of prior stages) via a pure `PromptRenderer` bound in
    `buildWorkflowContext` (no layer-cycle). The engine falls back to the skill name
    only when no renderer is present (fake/legacy contexts), so behavior is
    byte-identical there.
  - Each stage's **final assistant message** is captured (from the runner's last
    `result` event, the same extraction the single-agent path uses) into a new
    `StageRun.output`, and threaded to later stages keyed by the stage's `produces`
    label (D4 **text**-artifact threading).

  File-artifact threading (`produces`/`expects` as workspace paths) remains a
  separate, deferred contract — the text channel covers the common case.

- 0c8e2ac: feat(split-routing): workflow stage-execution engine with per-stage AMR routing (AMR Phase 4b)

  Adds split-routing — a declarative multi-stage workflow engine that runs a
  coherence unit's stages sequentially on one worktree, routing each stage
  independently through Adaptive Model Routing — behind a **doubly-opt-in,
  default-off** gate. With no `>= 2`-stage workflow declared in `agent.workflows`
  _and_ no `routing.policy` set, `dispatchIssue` is **byte-identical** to the shipped
  single-agent path (SC4): `workflowFor` is a pure, side-effect-free matcher, so
  calling it on every dispatch cannot change non-workflow behavior.
  - **types**: additive `WorkflowStep` / `WorkflowExecutionPlan` / `StageRun`
    (per-stage `sessionId` + `tokens` for per-stage cost capture) and
    `StagedWorkflowDecl` / `WorkflowConfig.workflows` (the declarative producer with
    optional `match` grain and per-stage `stageDeadlineMs`). No existing type is
    widened.
  - **orchestrator**: the `executeWorkflow` engine (`execute-workflow.ts`) driving
    `AgentRunner.runSession` per stage with engine-owned per-stage
    session/recorder/abort/tokens; per-stage `route()` sharing one `coherenceUnit`
    with a **cumulative** `EscalationState` floor; separated failure mechanisms
    (retry cap-1 at a bumped tier, mid-workflow transport error = terminal without
    wiping completed-stage artifacts, per-stage deadline); an atomic single-exit
    lifecycle guaranteeing exactly one claim / lane entry / terminal transition per
    unit for every exit path (all-pass, stage terminal-fail, engine throw) with no
    orphaned `running`/`claimed` (SC5). Live dispatch enters the engine only when a
    `>= 2`-stage workflow matches and a `routing.policy` is present; `workflowFor` is
    the single match authority (returns the plan plus the matched decl's
    `stageDeadlineMs`). `AdaptiveRouter` / `BackendRouter` remain byte-unchanged (SC8).

  Per-stage prompt rendering and D4 `produces → expects` artifact-context threading
  are **stubbed** in this phase — `runStageSession` passes the bare `step.skill` as
  the prompt and `priorOutputs` returns `{}`, so stages currently operate off the
  shared worktree file-state with a skill-name prompt. Real per-stage `PromptRenderer`
  invocation + structured output threading, plus parallel stages, stage-local
  retry-in-place, partial-resume, and rich auto-producers are follow-ups — see
  `docs/changes/split-routing/proposal.md` "Deferred follow-ups". No behavior changes
  for existing single-agent or single-stage configs.

### Patch Changes

- ede964d: Reduce cyclomatic complexity across dashboard pages/components, local-models,
  orchestrator, and cli hooks via behavior-preserving extraction. No public API,
  CLI contract, or runtime behavior changes; security-sensitive sentinel hooks
  verified byte-identical in their detection rules. Resolves 18 baselined
  architecture complexity violations and clears three new complexity regressions.
- ee1f44a: Fix a persistent SEC-INJ-001 false positive that reddened the `harness` CI check
  on `main` and every branch off it. The security scanner's `eval/Function`
  pattern (`/\beval\s*\(/`) matched the prose substring `eval (` in a code comment
  (`execute-workflow.ts`: "Phase 3 gate eval (SC6-c)"), flagging it as
  error-severity arbitrary-code-execution. Reworded the comment to "gate
  evaluation" — no behavior change; the security check now passes cleanly.
- Updated dependencies [681e173]
- Updated dependencies [f004f04]
- Updated dependencies [d8df71d]
- Updated dependencies [ec649e6]
- Updated dependencies [abbaa89]
- Updated dependencies [ea36b3c]
- Updated dependencies [ede964d]
- Updated dependencies [787e033]
- Updated dependencies [0c8e2ac]
  - @harness-engineering/intelligence@0.6.0
  - @harness-engineering/types@0.21.0
  - @harness-engineering/core@0.36.0
  - @harness-engineering/local-models@0.5.1
  - @harness-engineering/graph@0.11.7

## 0.12.0

### Minor Changes

- db24d89: fix(lmlm): async model install with WebSocket download progress

  Operator model install (`POST /api/v1/local-models/pool/install`) now returns
  `202 { disposition: 'installing' }` as soon as the pull is accepted and streams
  byte-level download progress plus the terminal outcome over a new
  `local-models:install` WebSocket topic, instead of blocking the HTTP response for
  the entire `ollama pull`.

  This fixes the `502 Orchestrator proxy error: fetch failed (cause: Headers Timeout
Error)` that a multi-GB pull triggered — the dashboard reverse-proxy's undici
  `headersTimeout` (~5 min) fired because no response headers were sent until the
  pull completed. The Recommendations panel now renders a live download progress bar
  and surfaces retryable install errors.

  Approving an `add`/`swap` model **proposal** (`POST /api/v1/proposals/:id/approve`)
  also installs the target, so it shares the same async treatment: it returns `202`
  and streams the download over `local-models:install`, and the Pending Proposals row
  shows the same progress bar instead of hanging the Approve button until the proxy
  times out. (`evict` approvals and rejects stay synchronous.)

  The Recommendations panel also gains a **Refresh** button that triggers a
  force-refresh tick (`POST /api/v1/local-models/refresh`) to recompute
  recommendations on demand and refetch the panel.

  Fixes a refresh-tick ordering bug where the pool was diffed against the ranking
  **before** the re-ranked scores were written back. A freshly-installed member
  enters the pool at `currentScore: 0` until its first re-rank, so diffing first
  produced phantom swap proposals justified as "replace a pool member scoring 0"
  (and inflated `scoreDelta`s). The tick now re-scores the pool before diffing.

- eb8435f: fix(lmlm): resilient model installs — resumable pulls, restart recovery, and lineage scoring

  Three follow-ups to the async operator install (#775):
  - **Resumable pulls.** `OllamaInstallAdapter` gains opt-in retry-with-resume
    (`maxPullRetries` / `pullRetryBackoffMs` / `pullRetryMaxBackoffMs`; the
    orchestrator enables 5). A multi-GB `ollama pull` that loses its `/api/pull`
    stream mid-download — most often the host sleeping mid-install — re-issues the
    pull (ollama resumes from cached blobs) instead of dead-ending in an error. The
    budget counts consecutive non-progressing attempts, so any forward byte progress
    resets it; a canceled request or a missing model still fails fast.
  - **Restart recovery.** A model add/swap approval marks its proposal `installing`
    (new `ModelProposalStatus`) for the duration of the pull. If the orchestrator
    restarts mid-download, startup finds the `installing` proposals and re-drives them
    — `onApproveModelProposal` is idempotent, so ollama resumes the pull (or no-ops if
    it already finished) and progress streams to a reconnecting dashboard. The status
    reverts to `open` on a retryable failure, and the approve route rejects a
    re-approve while `installing`.
  - **Lineage score interpolation.** A candidate with no direct benchmark used to
    floor to `score: 0` while labelled `evidence: 'interpolated'` (a misnomer), so real
    models like `Qwen/Qwen3-8B-GGUF` showed "score 0 · interpolated" and churned the
    pool once installed. The ranker now infers a score from same-series siblings by
    parameter count (linear in size, clamped to the measured range, dampened by `'low'`
    benchmark confidence so it never outranks a direct measurement); only a series with
    no measured sibling still scores 0.

- 134b055: feat(lmlm): live HuggingFace candidate discovery on startup + Refresh button

  The recommendation candidate list was a bundled, human-curated `candidates.json`
  imported statically at build. The orchestrator now refreshes it **live from
  HuggingFace** — on startup (in the background, non-blocking) and on the operator's
  **Refresh** button — while keeping the frozen list as the offline-safe fallback.
  - New `discoverCandidates()` in `@harness-engineering/local-models` composes the
    existing HF client + GGUF parser and **merges the curated `ollamaName`/`family`
    tags** from the frozen snapshot back in — the HF API doesn't carry them, and a
    candidate without an `ollamaName` isn't installable, so an un-mappable model is
    dropped rather than surfaced as a broken row.
  - The orchestrator seeds the recommender from the frozen list immediately, then
    swaps in live results when discovery returns; `POST /api/v1/local-models/candidates/refresh`
    re-discovers + re-seeds + re-ranks on demand. Fail-closed: any HF error or empty
    result keeps the current candidates.
  - The dashboard **Refresh** button now triggers the live refresh (one button = "get
    the latest").
  - Discovery defaults to a no-op on the `Orchestrator` (so tests make no network
    calls); the CLI's `orchestrator run` wires the real implementation.

  Delivers the `lmlm-live-hf-candidate-discovery` roadmap item. Note: discovery
  refreshes/ranks the **curated** model set — onboarding a brand-new installable
  model still needs its `ollamaName` mapping added (a deliberate curation boundary).

- caf3d70: feat(lmlm): wire pi (LM Studio) backend into runtime feedback + warming

  The pool-consumption work landed runtime feedback (LRU `lastUsedAt` + circuit
  breaker) and model warming for the `local` (Ollama) backend only; the `pi`
  (LM Studio / OpenAI-compatible) backend had freshness but not these. This closes
  the gap so both backends behave identically:
  - `PiBackend` gains `onModelUsed` / `onModelFailed` seams, fired best-effort with
    the session's resolved model on turn success / failure (or timeout). The
    orchestrator's existing `getModelUsageHooksFor` binding now flows to `pi`, so a
    completed pi turn stamps `lastUsedAt` and clears the resolver's circuit breaker,
    and a failed pi turn feeds the breaker.
  - Warming now covers `pi` via `defaultWarmModelViaCompletion` — a 1-token chat
    completion that JIT-loads the model, since LM Studio has no `keep_alive`
    primitive. `local` keeps using Ollama's native `keep_alive`.

  Both hooks are best-effort (a throwing hook never breaks a turn) and only fire
  when a model name is resolved.

- be3c714: feat(lmlm): consume pooled models freshly — event-driven refresh, live analysis model, score-seed, runtime feedback, task-aware selection, warming

  The pool install side was fast, but consumption was pull-based and static: a
  newly installed model wasn't used by agents for up to a poll cycle and by the
  analysis pipeline never (until restart), a fresh entry sat at `currentScore: 0`,
  runtime outcomes didn't feed back, and selection ignored the ranker's per-task
  profiles. This wires the pool through to inference.
  - **Freshness loop** — `LocalModelResolver.refresh()` debounce-re-probes on a
    `local-models:pool` mutation, so an install/swap is resolvable in seconds. The
    analysis provider reads its model live per request (`getModel` seam) instead of
    snapshotting once at construction, unless the operator pinned a layer model.
  - **Score-seed** — an installed pool entry seeds `currentScore` from its ranked
    score rather than `0`, so an explicitly-installed model isn't buried until the
    next re-rank.
  - **Runtime feedback** — `lastUsedAt` is stamped on real inference; a model that
    fails N consecutive inferences is deprioritized until it recovers.
  - **Task-aware selection** — per-profile pool scoring (general/coding/reasoning)
    routes each use-case to its best-fit pooled model, degrading to composite score
    when the benchmark snapshot lacks profile tags.
  - **Warming** — the resolver best-effort warms a newly selected model
    (`keep_alive`) so the next dispatch isn't a cold start.

  See `docs/changes/lmlm-pool-consumption/proposal.md` and the task-aware selection
  ADR under `docs/knowledge/decisions/`.

### Patch Changes

- Updated dependencies [7527285]
- Updated dependencies [db24d89]
- Updated dependencies [f3a4d31]
- Updated dependencies [eb8435f]
- Updated dependencies [134b055]
- Updated dependencies [f3a4d31]
- Updated dependencies [be3c714]
  - @harness-engineering/core@0.35.0
  - @harness-engineering/local-models@0.5.0
  - @harness-engineering/types@0.20.0
  - @harness-engineering/intelligence@0.5.0
  - @harness-engineering/graph@0.11.6

## 0.11.2

### Patch Changes

- d0ccf48: fix(lmlm): estimate on-disk size for operator install instead of a pre-pull inspect

  The Recommendations "Install" action 404'd on every model with a misleading "no longer available on HuggingFace" error. The route built the install proposal with `diskImpactGb: 0`, which drove the pool to resolve the on-disk size via `installer.inspect` (ollama `/api/show`) — a call that only succeeds for models already pulled locally, so a fresh install target always 404'd into `failed_target_missing` before the download began. The route now sizes the proposal via `estimateDiskGb` from the matched candidate (params + quant), matching the automated proposal engine, so the install proceeds to the pull.

## 0.11.1

### Patch Changes

- d4c77d6: security: remediate open Dependabot advisories
  - dashboard: bump `react-router` to `^7.15.1` (fixes HIGH RCE via vendored turbo-stream and `__manifest` DoS) and `vite` to `^6.4.3`.
  - orchestrator: bump `liquidjs` to `^10.26.0` (fixes CRITICAL RCE) and `@earendil-works/pi-coding-agent` to `^0.79.0` (fixes HIGH local privilege escalation).
  - Root `pnpm.overrides` sweep the remaining transitive advisories (undici, hono, qs, shell-quote, tmp, js-yaml, brace-expansion, protobufjs, @babel/core, uuid, vite@6, @grpc/grpc-js); dev-only, vitepress-pinned residuals are recorded in `auditExceptions`.

## 0.11.0

### Minor Changes

- bae23ad: feat(lmlm): install & remove models directly from the dashboard panel

  Adds operator-initiated pool mutation to the LMLM dashboard — an **Install**
  action on Recommendations rows and a **Remove** action on Pool-card members — so
  the operator no longer has to hand-edit config or use the CLI.
  - **Backend:** two convenience routes, `POST /api/v1/local-models/pool/install`
    and `POST /api/v1/local-models/pool/remove`, gated by the same
    `manage-proposals` scope as approve/reject. Both are modeled as user-initiated
    **auto-approved model proposals**, reusing the existing `onApproveModelProposal`
    core — so the pool guards (`not_allowed`/`budget_exceeded` → `409`), the
    in-use evict-deferral (`202 deferred`), and the audit trail all apply, and
    proposals remain the single pool-mutation channel (ADR 0011).
  - **Dashboard:** an Install button per recommendation (an already-pooled model
    shows "installed"), a Remove button per pool member (with a "removes after the
    current run" note when the model is in use). Byte-level pull progress over WS
    is a deferred enhancement; install shows an indeterminate "Installing…" state.
  - **Types:** `PoolInstallRequest`, `PoolRemoveRequest`, `PoolMutationDisposition`,
    `PoolMutationResult`.

- a9c8994: feat(lmlm): wire pool bounds seed + candidate source so the Local Models cards populate

  Completes the two deferred wiring gaps that left the dashboard's Pool and
  Recommendations cards permanently empty when LMLM is enabled.
  - **Pool bounds seed (Phase 1):** the orchestrator now applies the operator's
    configured `localModels.pool` bounds (disk budget + org/family allowlist) to
    the pool store on startup, after `PoolStateStore.load()` so declarative config
    wins over stale persisted bounds. Previously `PoolManager.configurePool()` had
    no caller and the pool defaulted to `diskBudgetGb: 0`, blocking every install.
  - **Candidate source (Phase 2):** a new `candidates` module in
    `@harness-engineering/local-models` — a GGUF→`RankerCandidate` parser, a
    bundled human-curated frozen candidate snapshot (offline-safe, deterministic),
    and an allowlist-aware selector — feeds the recommender, which was previously
    constructed with an empty candidate list. Live HuggingFace discovery runs in a
    new on-demand `scripts/refresh-model-candidates.mjs` generator (fail-closed),
    never in CI.
  - **Recommendations card formatting:** VRAM and tok/s render to one decimal and
    scores as whole numbers, instead of leaking full float precision (e.g.
    `44.15923222899437 GB` → `44.2 GB`).

### Patch Changes

- Updated dependencies [bae23ad]
- Updated dependencies [a9c8994]
- Updated dependencies [cfc06d2]
  - @harness-engineering/types@0.19.0
  - @harness-engineering/local-models@0.4.0
  - @harness-engineering/core@0.34.1
  - @harness-engineering/graph@0.11.5
  - @harness-engineering/intelligence@0.4.3

## 0.10.0

### Minor Changes

- 965cfd3: Local Model Lifecycle Manager (LMLM) backend: hardware-aware ranking + pool
  manager + Ollama installer in the new `@harness-engineering/local-models`
  package; generalized discriminated `ProposalSchema` (`kind: 'skill' | 'model'`,
  backward-compatible on read) in types + the shared proposal store in core;
  background refresh scheduler with silent drift reconciliation, the
  `/api/v1/local-models/*` read routes, kind-aware approve/reject, and
  `local-models:{pool,proposal}` WS topics in the orchestrator; and the
  `harness models {status,suggest,pool,proposals,approve,reject,install,evict,refresh}`
  CLI. Opt-in via `localModels.enabled`; default-off behavior is unchanged.

### Patch Changes

- Updated dependencies [965cfd3]
  - @harness-engineering/local-models@0.3.0
  - @harness-engineering/types@0.18.0
  - @harness-engineering/core@0.34.0
  - @harness-engineering/graph@0.11.4
  - @harness-engineering/intelligence@0.4.2

## 0.9.2

### Patch Changes

- Updated dependencies [fc0220f]
- Updated dependencies [3d772e9]
  - @harness-engineering/core@0.33.0
  - @harness-engineering/types@0.17.0
  - @harness-engineering/graph@0.11.3
  - @harness-engineering/intelligence@0.4.1

## 0.9.1

### Patch Changes

- Updated dependencies [abcd026]
- Updated dependencies [52a2410]
- Updated dependencies [0c3d8ed]
  - @harness-engineering/core@0.32.1

## 0.9.0

### Minor Changes

- 854b142: Event-sourced state model with a deterministic reducer (#598).

  Replaces the mutated `.harness/state.json` with an append-only event log
  (`state.events.jsonl`) + a deterministic reducer composed of pure projections
  (`coreState` / `lanes` / `audit`) + a materialized snapshot (`state.snapshot.json`).
  Concurrent writers append lock-free with a collision-free `(seq, writerId)` total
  order, eliminating the last-write-wins clobbering of the previous read-modify-write
  model. Legacy `state.json` is migrated via a one-time `state_imported` genesis event.

  Adds an explicit guarded lane state machine for orchestrator/autopilot task lanes
  (`planned → claimed → in_progress → in_review → done`, plus `blocked`/`canceled`)
  with dependency, evidence-for-terminal, and forced-transition guards; the
  orchestrator persists lane transitions durably via the core log.

  Subsumes the Append-Only Session Audit Trail (GH-580): verbatim user input and
  approval prompt/response pairs are captured as audit events. The born-deduplicated
  `events.jsonl` is retired — the observability timeline now derives from the audit
  projection, and skill-lifecycle telemetry is relocated to
  `.harness/metrics/skill-events.jsonl`.

  BREAKING (internal): the deprecated `saveState`/`loadState` exports are removed;
  all state reads/writes now flow through the event-sourced store.

- 4df8934: Add an on-demand maintenance pipeline: `harness maintenance run [taskId...]` and the `/harness:maintenance-pipeline` skill.

  The command runs the maintenance that is actually **overdue** (computed from each task's cron schedule + `history.json`) in a **report-first**, infra-free sweep — no orchestrator, gateway, or `ClaimManager` required. `--all`/`--only`/`--skip` scope selection, `--json` emits a consolidated `ConsolidatedReport` (also written to `.harness/maintenance/last-run-summary.json`), and exit codes are CI-friendly (`0` completed, `1` a task failed to execute, `2` invalid invocation).

  Built on a single shared executor: a `mode: 'report' | 'fix'` parameter on `TaskRunner` (default `fix` leaves cron unchanged), a `selectTasks` overdue/eligibility selector with an `excludeFromHumanSweep` flag on task definitions, and a shared `runHarnessCheck` core used by both the CLI and the cron scheduler. `--fix` dispatches the real maintenance agent dispatcher when an `agent.backends` backend is configured, and skips honestly otherwise.

  This work also corrected pre-existing bugs that affected the cron scheduler too: maintenance check commands now resolve through the harness binary (previously ENOENT), check-execution failures are reported as `failure` instead of being masked as `success`, and two misconfigured built-in checks (`cross-check`, `stale-constraints`) gained real read-only CLI subcommands. ADRs 0049 (one executor, two callers) and 0050 (report-first on-demand) document the design.

- 863df8f: Phase 4 of the roadmap shard store: route every roadmap writer and content
  reader through `RoadmapStore`.

  In sharded mode (`docs/roadmap.d/` present) each logical mutation now rewrites
  exactly one shard file (conflict-free by construction) and regenerates the
  aggregate; in monolith mode the on-disk `docs/roadmap.md` is byte-for-byte
  unchanged. Every writer captures `before = structuredClone(roadmap)` and
  persists via `applyRoadmapDiff(store, before, after)`, so only the rows that
  actually changed are written.

  Migrated onto the store:
  - `manage_roadmap` (add / update / remove / promote / sync / groom) and the
    show/query readers, preserving the unblock-only cascade, async external sync,
    and first-claim-wins refusal.
  - `autoSyncRoadmap` and `sync-engine` `fullSync` (now takes a project root) with
    per-shard writeback; the assignee-lifecycle invariant holds on every write.
  - Content readers: `prediction-engine`, `publish-analyses`, `sync-analyses`.
  - Dashboard roadmap reader (`gather/roadmap`) and content writers
    (`routes/actions` claim + status).
  - Orchestrator roadmap writers (`/api/roadmap/append` and the
    `RoadmapTrackerAdapter` claim / release / mark-complete), preserving
    compare-and-set, idempotency, and the RMH005 assignee invariant.

  Behavioral note — prediction engine: routing the roadmap read through the store
  also corrected the path it reads from (`<root>/roadmap.md` →
  `<root>/docs/roadmap.md`). Previously `computeSpecImpacts` always failed to load
  and returned no impacts, so spec-impact adjustments were effectively dead; the
  engine now folds spec impacts into the adjusted forecasts (and warning
  severities) as originally designed.

  New core APIs: `RoadmapStore.removeFeature`, `resolveRoadmapStore` /
  `resolveRoadmapStoreForFile` (mode-detection factories), `applyRoadmapDiff`,
  `roadmapAggregatePath`, and a node-fs roadmap IO adapter.

  The read-source guard (invariant R) is tightened to also catch DYNAMIC-path
  readers/writers — code that threads a `roadmapPath`/`roadmapFile` variable into a
  raw filesystem read/write rather than spelling the `roadmap.md` literal — and its
  allowlist has shrunk to its permanent floor (store + regenerator + factory, the
  git/merge tooling, and non-content path references).

### Patch Changes

- 97b55db: Add a real `LinearGraphQLClient`, replacing the `LinearGraphQLStub` that only `console.log`ged the query and returned an empty object. The client POSTs the operation to Linear's GraphQL endpoint (`https://api.linear.app/graphql`, overridable) with the API key in the `Authorization` header, and normalizes all three failure modes — transport throw, non-2xx HTTP (with a truncated body), and a GraphQL `errors` array — into a single `Err`, returning `Ok(data)` on success. `fetch` is injectable for testing. `LinearGraphQLStub` is retained but `@deprecated`.

  Scope note: this is the authenticated GraphQL transport. Wiring a full `linear` tracker _kind_ (mapping Linear issues to `TrackedFeature` and implementing the tracker-client interface) is a larger follow-up that builds on this client.

- 924490c: Wire the maintenance `AgentDispatcher` to a real agent session. It was a stub that only logged "skill dispatch integration pending" and returned `{ producedCommits: false, fixed: 0 }`, so agent/skill-based maintenance tasks silently did nothing while the check/command runners worked.

  A new `createAgentDispatcher` (extracted to `maintenance/agent-dispatcher.ts` for unit-testability) resolves the named backend from `agent.backends` via `createBackend`, drives a multi-turn `AgentRunner` session over the skill prompt in the worktree, and measures the outcome by diffing `HEAD` before/after — commit count (`git rev-list --count`), not the agent's self-report, is the source of truth for `fixed`/`producedCommits`. An unknown/unconfigured backend name degrades to a logged no-op instead of crashing the scheduler.

- 4790454: Extract a shared `makeBackendResolver` helper (orchestrator package) used by both the CLI's `harness maintenance run --fix` backend resolution and the orchestrator's `createMaintenanceTaskRunner`, removing the duplicated `name → createBackend(def) | null` resolve logic that could drift. Behavior is unchanged.
- 757bfac: Implement `Last-Event-ID` reconnection for the `GET /api/v1/events` SSE stream, which was deferred ("clients lose events across reconnects"). Previously each frame carried a _random_ `id`, so a reconnecting client's `Last-Event-ID` pointed at nothing replayable.

  A per-bus `SseEventLog` is now the single subscriber to the event bus: it stamps every event with a monotonic, gap-free sequence id, keeps the most recent events in a bounded in-memory ring buffer (default 1024), and fans them out to connected streams. A client that reconnects with `Last-Event-ID: <seq>` (browser `EventSource` sends this automatically) replays every buffered event strictly after that id — with no gap and no duplicate — before live delivery resumes. A non-numeric/absent `Last-Event-ID` (e.g. a legacy client) resumes live with no replay. The buffer is in-memory and bounded, so a server restart or an outage longer than the buffer simply resumes live from the next event, exactly like a first-time connection; the wire contract is unchanged so a durable store can replace the ring buffer later.

- Updated dependencies [854b142]
- Updated dependencies [d80871f]
- Updated dependencies [09524aa]
- Updated dependencies [c68b780]
- Updated dependencies [4df8934]
- Updated dependencies [645f21e]
- Updated dependencies [863df8f]
- Updated dependencies [863df8f]
- Updated dependencies [863df8f]
- Updated dependencies [863df8f]
- Updated dependencies [863df8f]
  - @harness-engineering/core@0.32.0
  - @harness-engineering/intelligence@0.4.0
  - @harness-engineering/types@0.16.2
  - @harness-engineering/graph@0.11.2

## 0.8.4

### Patch Changes

- 32bc061: feat(roadmap): assignee means "who is executing" — set at execution, not selection

  Establish the invariant **`assignee ≠ null ⟺ status == in-progress`**, owned by a
  single core authority (`packages/core/src/roadmap/assignee-lifecycle.ts`), so the
  roadmap assignee always names the _current executor_ (human or machine) and never a
  future-intended owner.
  - **New core authority** exports `isMachineAssignee`, `assigneeInvariantHolds`,
    `isClaimableBy`, `claim` (compare-and-set, first-claim-wins), `release`, and
    `setStatus` (auto-clears the assignee on any transition away from in-progress).
  - **roadmap-pilot** no longer writes the assignee at selection; **harness-execution**
    claims at execution start (stopping cleanly when identity is unresolvable). This fixes
    the orchestrator silently skipping pilot-touched items.
  - **Machine claims never use the GitHub assignee field**: outbound sync drops the
    authenticated-user launder, inbound sync never clobbers a live `orchestrator-*` claim.
    The dead `getAuthenticatedUser` path is removed.
  - **Enforcement:** new health rule **RMH005** fails `harness validate` on any
    non-in-progress row carrying an assignee; `groom` auto-clears such rows.
  - The orchestrator completion path and inbound status sync now route status changes
    through `setStatus()`, so a completed/synced row releases its machine claim instead of
    leaving an invariant-violating `done`+`orchestrator-*` row. `manage_roadmap update`
    surfaces a refused claim explicitly (`claimed: false`, `isError`) under first-claim-wins.

  See ADR-0045 (`docs/knowledge/decisions/0045-assignee-is-an-execution-claim.md`).

- e16d5fa: fix(orchestrator): batch open-PR checks to avoid exhausting GitHub's API rate limit

  `filterCandidatesWithOpenPRs` issued one `gh pr list --search "closes #N"` query
  per candidate on every tick. Every `gh pr list` form is served by GitHub's GraphQL
  API and draws from the shared ~5000/hr budget, so the per-issue fan-out exhausted
  the limit on busy boards. Once exhausted, every check threw, the fail-open path
  passed all candidates through, and PR-guarded issues were redispatched (duplicate
  work).

  Checks are now batched: one `gh pr list --repo X --state open --json body` call
  per distinct repo (via `fetchOpenPRClosures`), with closing-issue references parsed
  locally — collapsing N requests/tick into one per repo. Identifier-only candidates
  keep the per-candidate `--head` lookup; non-GitHub externalId candidates now
  correctly fall back to branch lookup instead of always passing through. Fail-open
  behavior is preserved.

- Updated dependencies [32bc061]
  - @harness-engineering/core@0.31.0

## 0.8.3

### Patch Changes

- 8e8e7c1: fix(orchestrator): seed brainstorm handoff artifacts into fresh worktrees

  New worktrees are checked out from a committed remote ref (e.g. `origin/main`),
  so they did not inherit the uncommitted artifacts of the brainstorm →
  orchestrator handoff — the proposal under `.harness/proposals/` and the promoted
  row in `docs/roadmap.md`. A dispatched agent saw the roadmap entry (the tracker
  reads the live working tree) but could not find its proposal and stalled.

  `WorkspaceManager.ensureWorkspace` now seeds those paths from the root working
  tree into each fresh worktree (best-effort: missing sources skipped, copy
  failures swallowed). Seed paths default to `['.harness/proposals',
'docs/roadmap.md']`, are overridable via the new `WorkspaceConfig.seedPaths`,
  and the orchestrator derives the roadmap entry from the configured tracker
  `filePath` so a non-default roadmap location is still carried over.

- Updated dependencies [8e8e7c1]
  - @harness-engineering/types@0.16.1
  - @harness-engineering/core@0.30.1
  - @harness-engineering/graph@0.11.1
  - @harness-engineering/intelligence@0.3.1

## 0.8.2

### Patch Changes

- a6f7cd3: Migrate Gemini backend from the deprecated `@google/generative-ai@0.24.1` to `@google/genai@^2.0.4`. Upstream stopped publishing the old package. Public API of `GeminiBackend` is unchanged. Wraps the new `chunk.text` getter in a per-chunk try (the new SDK throws on non-text chunks like function calls), preserves accumulated token counters in the error path, and adds an empty-key guard to `healthCheck` to match `startSession`.
- Updated dependencies [8128981]
- Updated dependencies [9bbf0a3]
- Updated dependencies [d11e2e6]
- Updated dependencies [07c399b]
- Updated dependencies [4b2f910]
- Updated dependencies [f5ec94d]
- Updated dependencies [ca706f5]
  - @harness-engineering/core@0.30.0
  - @harness-engineering/intelligence@0.3.0

## 0.8.1

### Patch Changes

- 1cc843b: Fix HTTP 403 on `POST /api/chat`. Commit 261c4afc (2026-05-14) flipped the orchestrator scope check from default-permit to default-deny, but `/api/chat` was never added to `requiredScopeForRoute` — every chat request, including admin in unauth-dev mode, was hitting the unmapped-route 403 branch and breaking the dashboard "Discuss the escalation…" panel. Maps `/api/chat` (and the rewrite target `/api/chat-proxy`) to `trigger-job`, and broadens the chat-proxy handler URL match to accept both names so the `/api/v1/chat-proxy` alias no longer falls through to 404. Includes regression tests in `scopes.test.ts` covering both paths.
- ee2f6a0: Close stall-detector gap for zero-event agents.

  The stall detector in `asyncTick` short-circuited when `session?.lastTimestamp` was null, with the comment "still initializing." This left no upper bound on initialization: any dispatched agent that emits zero session events (silent crash, broken backend stream, hung subprocess before first stdout) sat in `state.running` indefinitely. Over a long-running orchestrator process these zero-event entries accumulated until `running.size >= maxConcurrentAgents`, at which point `canDispatch` silently returned false for every new candidate and the roadmap appeared to be ignored. Restart wiped the in-memory map and dispatch resumed — matching the user-observed "restart fixes it" workaround.

  Extracts detection into a pure `detectStalledIssues` helper that falls back to `entry.startedAt` when `session.lastTimestamp` is null. Zero-event agents now stall-detect after `stallTimeoutMs` since dispatch and follow the existing retry/escalate path that removes them from `running`.

- Updated dependencies [c17ad8b]
- Updated dependencies [99b5cbf]
- Updated dependencies [7c66168]
- Updated dependencies [5f9ed8c]
- Updated dependencies [7353b60]
- Updated dependencies [318b878]
- Updated dependencies [af56053]
- Updated dependencies [aaefe1b]
  - @harness-engineering/core@0.29.0
  - @harness-engineering/graph@0.11.0
  - @harness-engineering/types@0.16.0
  - @harness-engineering/intelligence@0.2.7

## 0.8.0

### Minor Changes

- 1fd39a6: Re-export workflow Zod schemas (`BackendDefSchema`, `RoutingConfigSchema`, `RoutingValueSchema`) and local-model probe primitives (`defaultFetchModels`, `normalizeLocalModel`, `LocalModelResolver`, `LocalModelResolverOptions`, `ResolverLogger`) so the cli's unified craft LLM provider config and the craft skill family can validate `agent.backends` / `agent.routing` and resolve `/v1/models` against the same source of truth the orchestrator runtime uses. Additive API surface only.

### Patch Changes

- Updated dependencies [39bfd73]
  - @harness-engineering/core@0.28.2

## 0.7.0

### Minor Changes

- dcca2ce: Spec B (Granular Task→Backend Routing): per-skill + per-cognitive-mode routing axes with fallback chains, BackendRouter chain-walk emitting RoutingDecision records, config validator (hard error + warn semantics), dispatch-site wiring with `HARNESS_BACKEND_OVERRIDE` env hint, RoutingDecisionBus with bounded ring buffer, 3 HTTP routes + WS topic `routing:decision`, `harness routing {config,trace,decisions}` CLI + `harness skill run --backend`, dashboard `/routing` panel (4 cards + WS + polling fallback), 5 ADRs (0029-0033). RoutingValue schema widening is additive/non-breaking (scalar form preserves byte-identical pre-Spec-B behavior).

### Patch Changes

- bbc164f: Make harness skills and personas discoverable in Codex CLI, and fix a long-standing scanner false-positive flood.

  **@harness-engineering/cli** (minor): the Codex slash-command adapter now writes to `~/.codex/skills/<name>/SKILL.md` with the YAML frontmatter Codex's skill discovery requires; all 50 harness skills are reachable via `$harness-debugging`, `/skills`, and auto-trigger. The agent-definitions adapter emits real Codex subagent TOMLs at `~/.codex/agents/<name>.toml` (12 personas) so they appear in `/agent`. Both surfaces previously wrote dead files Codex ignored.

  **@harness-engineering/core** (patch): `SecurityScanner` now honors `// harness-ignore SEC-XXX: justification` on the line above the flagged code, matching the convention already in use across the repo. Previously only same-line annotations were recognized, so every prior-line annotation silently re-fired the suppressed rule.

  **@harness-engineering/orchestrator** / **@harness-engineering/dashboard** (patch): annotate the previously-flagged `JSON.parse` and `writeFile` sites with the explanatory `// harness-ignore` comments the scanner now reads correctly. No runtime behavior change.

  Also includes an infra fix to `.husky/pre-push` so nvm's Node takes precedence over Homebrew's on PATH (otherwise `better-sqlite3` fails to load under a newer Homebrew Node and blocks every push).

- 16048ad: Bump protobufjs to ^7.6.1, fast-xml-parser to >=5.7.0, ip-address to >=10.1.1 (and other transitive CVE fixes) via `pnpm.overrides` in root package.json.

  Clears 4 high CVEs (all protobufjs code-injection/prototype-pollution/DoS — vulnerable <=7.5.5) and several moderate CVEs that the existing `pnpm-workspace.yaml` `overrides:` block was failing to enforce — pnpm 8.x reads `pnpm.overrides` in `package.json` but ignores the same key in workspace.yaml.

  Direct dependency bumps surfaced by the pin: `vite ^6.3.0 -> ^6.4.2` in dashboard, `ws ^8.20.0 -> ^8.21.0` in orchestrator. Both are patch-level upstream fixes (path traversal, uninitialized memory disclosure).

  Updates `auditExceptions` to remove the 8 protobufjs entries that were documented as "blocked by @google/genai → protobufjs ^7.5.4 pin" — the actual constraint is `^7.5.4` (i.e., `>=7.5.4 <8.0.0`), which permits 7.6.1. The rationale was stale. Orchestrator and intelligence test suites pass under protobufjs 7.6.1; @google/genai@1.50.1 has no observable break.

  Audit summary: 19 advisories (4 high, 14 moderate, 1 low) -> 7 advisories (0 high, 6 moderate, 1 low). Remaining moderates are all transitive via vitepress (vite ^5 pin), turbo 2.9.6, or deep transitives (brace-expansion, uuid, qs) — separate effort if pursued.

- Updated dependencies [d1c9bda]
- Updated dependencies [bbc164f]
- Updated dependencies [573c23b]
- Updated dependencies [0eac8eb]
- Updated dependencies [dcca2ce]
  - @harness-engineering/graph@0.10.0
  - @harness-engineering/core@0.28.1
  - @harness-engineering/types@0.15.0
  - @harness-engineering/intelligence@0.2.6

## 0.6.1

### Patch Changes

- bce809f: Stop the file-backed roadmap orchestrator from claiming roadmap items already
  assigned to another developer or another orchestrator. `selectCandidates`
  now accepts an optional `selfAssignee` and skips items whose `assignee` is a
  third party. `RoadmapTrackerAdapter.claimIssue` no-ops the write when a
  third party currently holds the assignee, so the existing
  `ClaimManager.claimAndVerify` verify step reads back the unchanged file and
  returns `'rejected'` instead of silently overwriting the assignment.

## 0.6.0

### Minor Changes

- 4aa241f: Hermes Phase 2: Custom maintenance jobs + pre-launch OSV malware guard + disk hygiene

  Extends `MaintenanceScheduler` beyond the 21 built-in tasks with user-defined
  `customTasks` in `harness.orchestrator.md`. Adds a pre-launch OSV malware
  guard via `harness mcp-guard check`, and broadens `harness cleanup-sessions`
  into a per-target `.harness/` disk-hygiene sweep.

  **New surfaces:**
  - `CustomTaskDefinition` + `CheckScriptDefinition` + `OutputRetentionConfig` +
    `CleanupConfig` + `OsvGuardConfig` types (`@harness-engineering/types`).
  - `RunResult.origin: RunOrigin` discriminated provenance tag set by the
    scheduler / CLI / API / chain entry point.
  - `TaskOutputStore` persists per-run outputs to
    `.harness/maintenance/<task-id>/outputs/<iso>.json` with last-N + maxAgeDays
    retention. Default 50 runs / 30 days, overridable per-task.
  - `CheckScriptRunner` spawns arbitrary executables and parses a JSON status
    envelope (`{status, findings?, wakeAgent?, message?, outputs?}`) from the
    last non-empty stdout line.
  - `ContextResolver` injects `## Upstream context` (from `contextFrom`) and
    `## Reference skills` (from `inlineSkills`) into the agent prompt, with a
    warn-then-truncate token budget.
  - `validateCustomTasks` runs at orchestrator boot: cycle detection across the
    merged `contextFrom` graph, per-type required-field checks, skill / script
    existence (when injected), kebab-case task IDs, no-collision with built-ins.
  - `createOsvClient` (`@harness-engineering/core`) — OSV.dev REST client with
    24h disk cache (`.harness/cache/osv/`), fail-open default, `strict` mode.
  - `harness mcp-guard check [--strict] [--json]` CLI subcommand. Exits 2 on any
    `MAL-*` advisory match against an `.mcp.json` `mcpServers` `npx`-launched
    package. Suitable as a `pre-mcp-launch` hook from host plugin manifests.
  - `harness mcp-guard cache clear` subcommand.
  - `harness cleanup-sessions --all` / `--include` / `--exclude` extension.
    Default no-flag behavior unchanged. Registered targets: `sessions` (24h),
    `cache` (7d), `maintenance` (30d), `dashboard-state` (14d), `snapshots`
    (14d), `analyzer-output` (7d).
  - `harness maintenance list` / `harness maintenance show <task-id>` CLI
    subcommands.

  **Backwards compatibility:** All 21 built-in tasks run through the legacy
  `CheckCommandRunner` + `CommandExecutor` paths unchanged. New fields on
  `TaskDefinition` / `RunResult` / `MaintenanceConfig` are optional. The
  `harness maintenance run <task-id>` CLI subcommand and `/api/v1/jobs/maintenance/{id}/*`
  routes are deferred to a follow-up that lands alongside the Phase 0 Gateway API.

  **Knowledge artifacts:**
  - ADR 0015 — Custom maintenance task model.
  - `docs/knowledge/orchestrator/custom-maintenance-jobs.md`.
  - `docs/knowledge/cli/pre-launch-osv-guard.md`.

- c3653ff: Hermes Phase 4: Skill proposal / refinement loop with provenance + soundness gate

  Agent-emitted skill proposals routed through a review queue gated by a
  mechanical soundness check before promotion to the catalog. Closes the
  K1 killer-adoption row from the Hermes adoption meta-spec.

  **New surfaces:**
  - MCP tool `emit_skill_proposal` (tier `standard`) — writes
    `.harness/proposals/<id>.json` and emits `proposal.created`. Emit is
    non-blocking; the soundness gate fires on approve, not on emit.
  - CLI `harness proposals list|show|approve|reject` for queue management
    plus one-shot `harness backfill-skill-provenance` migration that
    stamps `provenance: user-authored` on every pre-Phase-4 catalog skill.
  - Dashboard `/s/proposals` page with inline content, gate findings,
    approve / reject / edit / run-gate actions; reviewer-UX budget < 30s
    per proposal.
  - Seven gateway routes under `/api/v1/proposals/*` (list / get /
    run-gate / approve / reject / edit) — reads use `read-status`,
    mutations require the new `manage-proposals` scope (8th entry in
    `SCOPE_VOCABULARY` and `TokenScopeSchema`).
  - Three lifecycle events (`proposal.created` / `approved` / `rejected`)
    fan out via the Phase 0 webhook bus and Phase 3 notification sinks
    with envelope derivers.
  - Maintenance task `proposal-provenance-backfill` (housekeeping #4,
    Feb 31 cron so the loop never fires automatically).

  **Strict invariants:** `kind` ↔ content shape (new-skill ⇒
  skillYaml+skillMd; refinement ⇒ targetSkill+diff); gate freshness
  < 24h before promotion; refinement edits must diverge from git HEAD
  before approval stamps provenance; provenance enum is closed
  (`community | agent-proposed | user-authored`, expansion requires ADR
  amendment).

  **Skills-mode soundness review degradation:** v1 ships mechanical
  structural checks (kebab-case name, parseable skill.yaml, SKILL.md
  bounds, unified-diff well-formedness). The full
  `harness:soundness-review --mode skill` vocabulary is a follow-up spec;
  both implementations share the same finding shape so the swap is
  purely additive.

  **Test coverage:** 75 new tests across five packages (types schema 15,
  core store + usage 9, MCP tool 8, CLI subcommand 6 + backfill 6,
  orchestrator gate 6 + promote 7 + events 4 + routes 10, envelope
  derivers 4 new rows). Existing scopes test passes with the new
  vocabulary entry.

  ADRs: 0016 (workflow), 0017 (token scope). Knowledge nodes:
  `skill-proposals.md`, `skill-provenance.md`. Spec + plan at
  `docs/changes/hermes-phase-4-skill-proposals/`.

  **Incidental fix:** Replaces a fixed 150ms wait in
  `packages/orchestrator/src/server/webhooks-integration.test.ts` with a
  poll loop. The fixed wait flaked under coverage instrumentation and
  blocked the Phase 4 pre-push hook.

### Patch Changes

- c94bac8: Harden `harness update` against empty `npm view` responses and migrate to the renamed `@earendil-works/pi-coding-agent` SDK.
  - `getLatestVersionAsync` now rejects when `npm view <pkg> dist-tags.latest`
    returns empty stdout. Previously a transient registry hiccup rendered as
    `cli: v2.4.5 → v` in the update banner; now the package is silently
    skipped by the caller's `Promise.allSettled`.
  - `@mariozechner/pi-coding-agent@^0.73.1` → `@earendil-works/pi-coding-agent@^0.74.1`
    (the maintainer renamed the package family). Eliminates 4 of 6 npm
    deprecation warnings during `harness update`. The 2 remaining
    (`prebuild-install`, `node-domexception`) are transitives through
    `better-sqlite3` and `@google/genai` respectively — out of our control
    until upstream bumps.

  No behavior change beyond the deprecation cleanup.

- Updated dependencies [4aa241f]
- Updated dependencies [c3653ff]
  - @harness-engineering/types@0.14.0
  - @harness-engineering/core@0.28.0
  - @harness-engineering/intelligence@0.2.5

## 0.5.0

### Minor Changes

- 3d6e340: Hermes Phase 1: Session Search + Insights

  Adds a SQLite FTS5 full-text index over `.harness/sessions/` and
  `.harness/archive/sessions/`, plus an LLM-generated retrospective summary
  written to `<archive>/llm-summary.md` when a session is archived, plus a
  composite `harness insights` aggregator covering health / entropy / decay /
  attention / impact.

  **New CLI:**
  - `harness search "<query>"` — FTS5 + BM25 over indexed session memory.
  - `harness insights` — composite project report.

  **New MCP tools:**
  - `search_sessions` (tier: core)
  - `summarize_session` (tier: standard — LLM-spend implication)
  - `insights_summary` (tier: core)

  **New config (optional, all defaults are sensible):**

  ```jsonc
  {
    "sessions": {
      "search": { "indexedFileKinds": [...], "maxIndexBytesPerFile": 262144 },
      "summary": { "enabled": true, "inputBudgetTokens": 16000, "timeoutMs": 60000 }
    }
  }
  ```

  **Backwards compatible:** existing `harness.config.json` files validate
  unchanged; `archiveSession()`'s second argument is optional.

  Dashboard Search + Insights pages are deferred to follow-up roadmap item
  `hermes-phase-1.1-dashboard-ui`. See
  `docs/changes/hermes-phase-1-session-search/proposal.md` and the
  companion ADR
  `docs/knowledge/decisions/0013-hermes-phase-1-session-memory-architecture.md`.

- 2481e59: Hermes Phase 3: Multi-sink notifications + doctor hardening

  Generalizes `CINotifier` into a `NotificationSink` interface, ships Slack
  (incoming-webhook) as the first concrete in-tree adapter, adds a
  `wrap_response` envelope formatter for platform-shape delivery, and extends
  `harness doctor` with four content-aware checks (hook syntax, baseline
  freshness, session-taint corruption, live pings).

  **New surfaces:**
  - `NotificationSink` interface + `eventTypeMatches` glob matcher
    (`@harness-engineering/core`).
  - `wrapResponse(event)` envelope formatter with per-event-type handlers
    (`@harness-engineering/core`).
  - `SlackSink` and `CIGithubSink` adapters
    (`@harness-engineering/core`).
  - `SinkRegistry` + `wireNotificationSinks` orchestrator wiring
    (`@harness-engineering/orchestrator`).
  - New config block on `WorkflowConfig.notifications` with Zod schemas
    exposed from `@harness-engineering/types`.
  - `harness notifications test` CLI subcommand
    (`@harness-engineering/cli`).
  - `harness doctor` gains hook-syntax, baseline-freshness, session-taint,
    and `--live` ping checks.

  **Backwards compatible:** existing `harness.config.json` files validate
  unchanged; orchestrator boot constructs the registry only when
  `notifications.sinks` is non-empty.

  See `docs/changes/hermes-phase-3-notifications/proposal.md` for the
  full design.

- 2602530: Hermes Phase 5 — Dispatch Hardening.
  - Adds `IsolationTier` (`'none' | 'container' | 'remote-sandbox'`) as the fourth routing axis on `BackendRouter`. Configs may declare `routing.isolation.{none,container,remote-sandbox}` and tasks may issue `{ kind: 'isolation', tier }` queries.
  - Adds two new backend types: `SshBackendDef` (key-based SSH agent dispatch) and `ServerlessBackendDef` with the first `'oci'` adapter (`OciServerlessBackend` — cold-starts OCI images via `docker`/`podman`).
  - Adds per-task cost ceiling: `TaskDefinition.costCeiling = { maxUsd, warnAtPct? }` with abort-on-exceed. `RunResult.costUsd` records cumulative spend. `CostCeilingMonitor` (singleton, telemetry-driven) emits `'abort'` at the turn boundary when cumulative cost exceeds the ceiling; the dispatched task fails with `error === 'cost_ceiling_exceeded'`.
  - ADRs `0013-dispatch-isolation-tier` and `0014-cost-ceiling-policy` document the decisions.
  - Knowledge docs added under `docs/knowledge/orchestrator/` for dispatch-isolation, cost-ceiling, backends-ssh, and backends-serverless.

  No breaking changes. All existing routing use cases (`tier`, `intelligence`, `maintenance`, `chat`) resolve identically; configs without `routing.isolation` fall through to `routing.default`. Tasks without `costCeiling` execute as before.

### Patch Changes

- Updated dependencies [3d6e340]
- Updated dependencies [2481e59]
- Updated dependencies [2602530]
  - @harness-engineering/types@0.13.0
  - @harness-engineering/core@0.27.0
  - @harness-engineering/intelligence@0.2.4

## 0.4.6

### Patch Changes

- Updated dependencies [2724dfe]
  - @harness-engineering/core@0.26.4

## 0.4.5

### Patch Changes

- Updated dependencies [1796528]
  - @harness-engineering/core@0.26.3

## 0.4.4

### Patch Changes

- Updated dependencies [48e0b5b]
  - @harness-engineering/types@0.12.0
  - @harness-engineering/core@0.26.2
  - @harness-engineering/intelligence@0.2.3

## 0.4.3

### Patch Changes

- Updated dependencies [7ae0561]
  - @harness-engineering/core@0.26.1

## 0.4.2

### Patch Changes

- Updated dependencies [bed30c4]
- Updated dependencies [56176cd]
  - @harness-engineering/core@0.26.0

## 0.4.1

### Patch Changes

- 38fa742: fix(dashboard,orchestrator): surface `err.cause` in proxy 502s and reject WHATWG bad ports at startup (#287)

  The dashboard proxy was returning opaque `Orchestrator proxy error: fetch failed` 502s for every request when the orchestrator listened on a port the WHATWG fetch spec marks as "bad" (e.g. `10080`, `6000`, `6666`). `curl` does not enforce the bad-ports list, so the port appeared reachable from the shell — turning a one-line config fix into a multi-hour goose chase (see issue #287).

  **`@harness-engineering/core`:**
  - New `shared/port.ts` exports `WHATWG_BAD_PORTS` (frozen canonical list from [the fetch spec](https://fetch.spec.whatwg.org/#port-blocking)), `isBadPort(port)`, and `assertPortUsable(port, label?)`. `assertPortUsable` throws a clear, actionable error directing the user to choose a different port and linking the spec.

  **`@harness-engineering/dashboard`:**
  - `orchestrator-proxy.ts`: extracted `formatProxyErrorMessage(err)` that surfaces `err.cause.message` / `err.cause.code` alongside the base message. A `fetch failed` from a bad port now reads `Orchestrator proxy error: fetch failed (cause: bad port)`; `ECONNREFUSED`, `ENOTFOUND`, etc. are visible the same way.
  - `getOrchestratorTarget()` logs a one-time `console.error` at resolution time if the configured target port is on the bad-ports list, so the failure mode is announced at startup rather than only per-request.
  - `serve.ts`: calls `assertPortUsable(port, 'dashboard API')` before `serve()` so the dashboard refuses to start on an unreachable port.

  **`@harness-engineering/orchestrator`:**
  - `server/http.ts#start()`: calls `assertPortUsable(this.port, 'orchestrator')` before `httpServer.listen()` so the orchestrator refuses to start on a bad port. The `harness orchestrator start` flow now fails loudly with a clear message instead of starting, appearing healthy to `curl`, and silently breaking every dashboard request.

- Updated dependencies [38fa742]
- Updated dependencies [bb7658b]
  - @harness-engineering/core@0.25.0
  - @harness-engineering/graph@0.9.0
  - @harness-engineering/intelligence@0.2.2

## 0.4.0

### Minor Changes

- 287ca16: feat(roadmap): tracker-only roadmap mode (file-less)

  Adds opt-in file-less roadmap mode where the configured external tracker is canonical, eliminating `docs/roadmap.md` as a multi-session conflict surface. See [`docs/changes/roadmap-tracker-only/proposal.md`](https://github.com/Intense-Visions/harness-engineering/blob/main/docs/changes/roadmap-tracker-only/proposal.md) and ADRs 0008–0010.

  **`@harness-engineering/core`:**
  - New `packages/core/src/roadmap/tracker/` submodule: `IssueTrackerClient` interface lifted from orchestrator, `createTrackerClient(config)` factory, body-metadata block parser/serializer, ETag store with LRU eviction, conflict-detection policy, and `GitHubIssuesTrackerAdapter` for file-less mode.
  - New `packages/core/src/roadmap/mode.ts` with `getRoadmapMode(config)` helper.
  - New `packages/core/src/roadmap/load-tracker-client-config.ts` (canonical home for tracker-config loading; replaces three duplicates in cli/dashboard/orchestrator).
  - New `packages/core/src/roadmap/migrate/` namespace: body-diff, history-event hashing, plan-builder, idempotent runner.
  - New `packages/core/src/validation/roadmap-mode.ts` with `validateRoadmapMode` enforcing `ROADMAP_MODE_MISSING_TRACKER` and `ROADMAP_MODE_FILE_PRESENT`.
  - New `scoreRoadmapCandidatesFileLess` in `packages/core/src/roadmap/pilot-scoring.ts` (priority + createdAt sort, deliberate D4 semantic break).
  - Config schema: `roadmap.mode: "file-backed" | "file-less"` (optional, defaults to `"file-backed"`).
  - Fixes pre-existing `TS2322` in `packages/core/src/roadmap/tracker/adapters/github-issues.ts` (`updateInternal` return shape) and `TS2379` in `packages/cli/src/commands/validate.ts` (call site against `RoadmapModeValidationConfig` widened to accept `undefined`).

  **`@harness-engineering/orchestrator`:**
  - New tracker kind `tracker.kind: "github-issues"` in workflow config selects `GitHubIssuesTrackerAdapter` (see ADR 0010 for the kind-schema decoupling rationale vs `roadmap.tracker.kind: "github"`).
  - `createTracker()` dispatches on `tracker.kind`; the Phase 4 stub at orchestrator constructor is removed.
  - Roadmap-status (S5) and roadmap-append (S6) endpoints translate `ConflictError` to HTTP `409 TRACKER_CONFLICT` shape; React surface lands in a follow-up.

  **`@harness-engineering/cli`:**
  - New `harness roadmap` command group with `harness roadmap migrate --to=file-less [--dry-run]` subcommand. One-shot, dry-run-capable, idempotent migration that creates GitHub issues for unmigrated features, writes body metadata blocks, posts deduplicated history comments, archives `docs/roadmap.md`, and flips `roadmap.mode`.
  - `manage_roadmap` MCP tool is mode-aware: in file-less mode, dispatches through `IssueTrackerClient` instead of touching `docs/roadmap.md`.
  - `harness validate` runs the two new cross-cutting rules `ROADMAP_MODE_MISSING_TRACKER` and `ROADMAP_MODE_FILE_PRESENT`.

  **Documentation:**
  - Three ADRs added under `docs/knowledge/decisions/`: 0008 (tracker abstraction in core), 0009 (audit history as issue comments), 0010 (`tracker.kind` schema decoupling).
  - New knowledge domain `docs/knowledge/roadmap/` with three entries: `file-less-roadmap-mode` (business_concept), `tracker-as-source-of-truth` (business_rule), `roadmap-migration-to-file-less` (business_process).
  - `docs/guides/roadmap-sync.md` gains a `## File-less mode` section.
  - `docs/reference/configuration.md`, `docs/reference/cli-commands.md`, `docs/reference/mcp-tools.md`, and `AGENTS.md` updated.
  - Migration walkthrough at `docs/changes/roadmap-tracker-only/migration.md` (shipped in Phase 5).
  - Proposal §F2 wording reworded to "best-effort detection" per Phase 2 D-P2-B.

### Patch Changes

- ed16b44: feat(roadmap): dashboard conflict UX for file-less roadmap mode (Phase 7 — file-less GA blocker)

  Closes the last file-less GA blocker by making HTTP 409 `TRACKER_CONFLICT` responses a first-class, accessible UX surface in the dashboard, and aligning the orchestrator's `roadmap-append` endpoint to emit the same conflict shape as the dashboard's claim endpoints (REV-P4-4, Option A).

  **`@harness-engineering/dashboard`:**
  - New `TrackerConflictBody` type, `isTrackerConflictBody` guard, and exported `CONFLICT_TOAST_TEMPLATE` constant in `src/shared/types.ts`.
  - New Zustand `toastStore` (`src/client/stores/toastStore.ts`) with single-toast supersession via a monotonic `seq` counter so repeat conflicts always re-trigger the refresh effect.
  - New `fetchWithConflict` helper (`src/client/utils/fetchWithConflict.ts`) returning a discriminated-union `{ ok: true, data } | { ok: false, status, conflict?, error? }` so every caller of an endpoint that can emit TRACKER_CONFLICT (S3, S5, S6) dispatches identically.
  - New `scrollToFeatureRow` helper (`src/client/utils/scrollToFeatureRow.ts`): smooth-scrolls the contested row into the viewport, focuses it, and applies a 2-second `data-conflict-highlight` pulse-ring (degraded fallback when the row is no longer in the DOM).
  - New `ConflictToastRegion` component (`src/client/components/ConflictToastRegion.tsx`) with `role="status"`, `aria-live="polite"`, `aria-atomic="true"`, and an explicit Dismiss button.
  - `FeatureRow` now exposes `data-external-id="<externalId>"` and `tabIndex={-1}` on its root element so the conflict resolver can locate and focus the contested row without lifting refs.
  - `ClaimConfirmation` recognizes the TRACKER_CONFLICT shape: dispatches a toast event, closes via `onCancel`, and never invokes `onConfirm` on conflict.
  - `Analyze.tsx`'s "Add to roadmap" path is routed through a new `appendToRoadmap` helper that uses `fetchWithConflict`, so an S6 conflict surfaces via the same toast pathway.
  - `Roadmap.tsx` mounts `ConflictToastRegion`, handles the refetch via `GET /api/roadmap` with `cache: 'no-store'`, dispatches the override into a `refreshedData` state, and drives the smooth-scroll-and-focus on the next animation frame; the manual override is cleared on the next SSE `lastUpdated` tick so live updates resume.
  - CSS keyframes fallback for `data-conflict-highlight` ring animation in `index.css`.

  **`@harness-engineering/orchestrator`:**
  - `roadmap-append` (S6) now translates `ConflictError` from `client.create()` into HTTP `409 { error, code: 'TRACKER_CONFLICT', externalId, conflictedWith, refreshHint: 'reload-roadmap' }` (D-P7-A). Previously it emitted a generic 502. This closes REV-P4-4 by giving the dashboard a single uniform conflict shape across S3 (`/api/actions/roadmap/claim`), S5 (`/api/actions/roadmap-status`), and S6 (`/api/roadmap/append`).

  **Documentation:**
  - `docs/knowledge/dashboard/claim-workflow.md` gains a "Conflict UX" section describing the toast, auto-refetch, and scroll-to-row choreography for the file-less branch (step 4).

  **Roadmap status:** With Phase 7 landed, the `tracker-only` roadmap (file-less mode) is feature-complete; manual browser verification of the toast, screen-reader announcement, focus, and pulse-ring is operator-side QA.

- Updated dependencies [287ca16]
  - @harness-engineering/core@0.24.0

## 0.3.2

### Patch Changes

- Updated dependencies [ba8da2e]
- Updated dependencies [54d9494]
- Updated dependencies [a1df67e]
  - @harness-engineering/core@0.23.8

## 0.3.1

### Patch Changes

- Updated dependencies
  - @harness-engineering/graph@0.8.0
  - @harness-engineering/core@0.23.7
  - @harness-engineering/intelligence@0.2.1

## 0.3.0

### Minor Changes

- 8825aee: Local model fallback (Spec 1)

  `agent.localModel` may now be an array of model names; `LocalModelResolver` probes the configured local backend on a fixed interval and resolves the first available model from the list. Status is broadcast via WebSocket (`local-model:status`) and exposed at `GET /api/v1/local-model/status`. The dashboard surfaces an unhealthy-resolver banner on the Orchestrator page via the `useLocalModelStatus` hook.
  - **`@harness-engineering/types`** — `LocalModelStatus` type; `localModel` widened to `string | string[]`.
  - **`@harness-engineering/orchestrator`** — `LocalModelResolver` (probe lifecycle, idempotent loop, request timeout, overlap guard); `getModel` callback threaded through `LocalBackend` and `PiBackend` so backends read the resolved model at session/turn time instead of from raw config; `createAnalysisProvider` local branch routed through the resolver; `GET /api/v1/local-model/status` route and `local-model:status` WebSocket broadcast.
  - **`@harness-engineering/dashboard`** — `useLocalModelStatus` hook (WebSocket primary, HTTP fallback); `LocalModelBanner` rendered on the Orchestrator page when the resolver reports unhealthy.

- 8825aee: Multi-backend routing (Spec 2)

  The orchestrator now accepts a named `agent.backends` map and a per-use-case `agent.routing` map, replacing the single `agent.backend` / `agent.localBackend` pair. Routable use cases: `default`, four scope tiers (`quick-fix`, `guided-change`, `full-exploration`, `diagnostic`), and two intelligence layers (`intelligence.sel`, `intelligence.pesl`). Multi-local configurations are supported with one `LocalModelResolver` per backend. A single-runner dispatch path replaces the dual-runner split.
  - **`@harness-engineering/types`** — `BackendDef` union (`local` | `pi` | external types), `RoutingConfig`, `NamedLocalModelStatus`.
  - **`@harness-engineering/orchestrator`** — `BackendDefSchema` and `RoutingConfigSchema` (Zod); `migrateAgentConfig` shim for legacy `agent.backend` / `agent.localBackend` (warn-once at startup); `createBackend` factory; `BackendRouter` (use-case → backend resolution with intelligence-layer fallback); `AnalysisProviderFactory` (routed `BackendDef` → `AnalysisProvider`, distinct PESL provider); `OrchestratorBackendFactory` wrapping router + factory + container; `validateWorkflowConfig` SC15 enforcement; `Map<name, LocalModelResolver>` with per-resolver `NamedLocalModelStatus` broadcast; `GET /api/v1/local-models/status` array endpoint (singular `/local-model/status` retained as deprecated alias); `PiBackend` `timeoutMs` plumbed via `AbortController`.
  - **`@harness-engineering/intelligence`** — `IntelligencePipeline` accepts a distinct `peslProvider` so the SEL and PESL layers can resolve to different backends.
  - **`@harness-engineering/dashboard`** — `useLocalModelStatuses` (renamed from singular) consumes `/api/v1/local-models/status` and merges `NamedLocalModelStatus[]` by `backendName`; the Orchestrator page renders one `LocalModelBanner` per unhealthy backend.

  **Deprecation:** `agent.backend` and `agent.localBackend` continue to work via the migration shim, which synthesizes `agent.backends.primary` / `agent.backends.local` plus a `routing` map mirroring `escalation.autoExecute`. Hard removal lands in a follow-up release per ADR 0005.

### Patch Changes

- Updated dependencies [8825aee]
- Updated dependencies [8825aee]
  - @harness-engineering/types@0.11.0
  - @harness-engineering/intelligence@0.2.0
  - @harness-engineering/core@0.23.6

## 0.2.17

### Patch Changes

- Updated dependencies [18412eb]
  - @harness-engineering/graph@0.7.1
  - @harness-engineering/core@0.23.5
  - @harness-engineering/intelligence@0.1.5

## 0.2.16

### Patch Changes

- Updated dependencies [3bfe4e4]
  - @harness-engineering/graph@0.7.0
  - @harness-engineering/core@0.23.4
  - @harness-engineering/intelligence@0.1.4

## 0.2.15

### Patch Changes

- Updated dependencies
  - @harness-engineering/graph@0.6.0
  - @harness-engineering/core@0.23.3
  - @harness-engineering/intelligence@0.1.3

## 0.2.14

### Patch Changes

- e3dc2e7: Add runtime validation for JSON.parse calls flagged by security scan
  - orchestrator: validate persisted maintenance history with Zod schema instead of bare Array.isArray check
  - dashboard: add structural type guards (object + discriminator check) before casting parsed WebSocket/SSE messages

## 0.2.13

### Patch Changes

- f62d6ab: Add `no-process-env-in-spawn` ESLint rule and fix env leak in chat-proxy
  - New rule detects `process.env` passed directly to child process spawn calls, preventing environment variable leaks
  - Fix env leak in orchestrator chat-proxy identified by the new rule

- f62d6ab: SSE streaming and chat-proxy fixes
  - Emit SSE events from CLI assistant message content blocks
  - Update chat-proxy tests to use streaming event format
  - Suppress unused mapContentBlock warning
  - Harden workspace cleanup guard against false escalations

- f62d6ab: Supply chain audit — fix HIGH vulnerability, bump dependencies, migrate openai to v6
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
  - @harness-engineering/graph@0.5.0
  - @harness-engineering/intelligence@0.1.2
  - @harness-engineering/core@0.23.2
  - @harness-engineering/types@0.10.1

## 0.2.12

### Patch Changes

- refactor: decompose `orchestrator.ts` (1,882 → 1,313 lines) by extracting intelligence pipeline runner and completion handler into dedicated modules (`intelligence/pipeline-runner.ts`, `completion/handler.ts`)
- refactor: replace barrel imports from `./core/index` with direct imports from source modules (`state-machine`, `state-helpers`, `model-router`, `analysis-archive`, `analysis-comment`, `published-index`) to make dependency chains explicit
- refactor: introduce `OrchestratorContext` interface for shared dependency injection into extracted sub-services

## 0.2.11

### Patch Changes

- fix(ci): cross-platform CI fixes for Windows test timeouts and coverage scripts
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @harness-engineering/core@0.23.0
  - @harness-engineering/types@0.10.0
  - @harness-engineering/intelligence@0.1.1

## 0.2.10

### Patch Changes

- ad48d91: Fix orchestrator state reconciliation, stale worktree reuse, and dashboard production proxy

  **@harness-engineering/orchestrator:**
  - Reconcile completed/claimed state against roadmap on each tick: completed entries are released after a grace period when they reappear as active candidates, and orphaned claims are released when escalated issues leave active candidates
  - Always recreate worktrees from latest base ref on dispatch instead of reusing stale worktrees from before an orchestrator restart
  - Add `analyses/`, `interactions/`, `workspaces/` to `.harness/.gitignore` template so orchestrator runtime directories are never committed

  **@harness-engineering/dashboard:**
  - Proxy orchestrator API and WebSocket in production mode (`harness dashboard run`), not just in Vite dev server — fixes dashboard failing to connect to orchestrator in production
  - Fix CORS to allow non-loopback HOST bindings

  **@harness-engineering/cli:**
  - Add `--orchestrator-url` flag to `harness dashboard` command for configuring the orchestrator proxy target

## 0.2.9

### Patch Changes

- 1d0fdd8: Rename orchestrator config file from WORKFLOW.md to harness.orchestrator.md. The workflow loader error messages and default template reflect the new name.

## 0.2.8

### Patch Changes

- Harden orchestrator, rate limiter, and container security defaults.

  **@harness-engineering/orchestrator:**
  - Extract PR detection from `Orchestrator` into standalone `PRDetector` module
  - Fix rate-limiter stack overflow risk by replacing `Math.min(...spread)` with `reduce`
  - Ensure rate limit delays are always >= 1ms
  - Default container network to `none` and block privileged Docker flags
  - Fix stale claim detection: missing timestamp now treated as stale
  - Fix scheduler to only record `lastRunMinute` on task success
  - Add error handling for `ensureBranch`/`ensurePR`/agent dispatch in task-runner
  - Add resilient `rebase --abort` recovery in pr-manager

  **@harness-engineering/core:**
  - Fix `contextBudget` edge cases (zero total tokens, zero `originalSum` during redistribution)
  - Parse `npm audit` stdout on non-zero exit in `SecurityTimelineManager`
  - Add security rule tests (crypto, deserialization, express, go, network, node, path-traversal, react, xss)

  **@harness-engineering/cli:**
  - Break `StepResult` type cycle between `setup.ts` and `telemetry-wizard.ts` via `setup-types.ts`

- Updated dependencies [f1bc300]
- Updated dependencies
  - @harness-engineering/core@0.22.0

## 0.2.7

### Patch Changes

- Updated dependencies [802a1dd]
  - @harness-engineering/core@0.21.4

## 0.2.6

### Patch Changes

- Reduce Tier 2 structural violations and fix exactOptionalPropertyTypes errors
- Updated dependencies
- Updated dependencies
  - @harness-engineering/core@0.21.2
  - @harness-engineering/types@0.9.1

## 0.2.5

### Patch Changes

- Updated dependencies
  - @harness-engineering/types@0.7.0
  - @harness-engineering/core@0.17.0

## 0.2.4

### Patch Changes

- Multi-platform MCP expansion, security hardening, and release readiness fixes

  **@harness-engineering/cli (minor):**
  - Multi-platform MCP support: add Codex CLI and Cursor to `harness setup-mcp`, `harness setup`, and slash command generation
  - Cursor tool picker with `--pick` and `--yes` flags using `@clack/prompts` for interactive tool selection
  - TOML MCP entry writer for Codex `.codex/config.toml` integration
  - Sentinel prompt injection defense hooks (`sentinel-pre`, `sentinel-post`) added to hook profiles
  - `--tools` variadic option for `harness mcp` command
  - Fix lint errors in hooks (no-misleading-character-class, unused imports, `any` types)
  - Fix cost-tracker hook field naming (snake_case → camelCase alignment)
  - Fix test gaps: doctor MCP mock, usage fetch mock, profiles/integration hook counts

  **@harness-engineering/core (minor):**
  - Usage module: Claude Code JSONL parser (`parseCCRecords`), daily and session aggregation
  - Security scanner: session-scoped taint state management, `SEC-DEF-*` insecure-defaults rules, `SEC-EDGE-*` sharp-edges rules
  - Security: false-positive verification gate replacing suppression checks, `parseHarnessIgnore` helper
  - Fix lint: eslint-disable for intentional zero-width character regex in injection patterns

  **@harness-engineering/types (minor):**
  - Add `DailyUsage`, `SessionUsage`, `UsageRecord`, and `ModelPricing` types for cost tracking
  - Export aggregate types from types barrel

  **@harness-engineering/orchestrator (patch):**
  - Integrate sentinel config scanning into dispatch pipeline
  - Fix conditional spread for optional line property

- Updated dependencies
  - @harness-engineering/core@0.16.0
  - @harness-engineering/types@0.6.0

## 0.2.3

### Patch Changes

- **README added** — Architecture diagram, quick start guide, core concepts (event-sourced state machine, candidate selection, agent backends, workspace management), and full API reference.
- **Cross-platform path fix** — `GraphConstraintAdapter` path normalization for consistent separators.
- Updated dependencies
  - @harness-engineering/core@0.13.1

## 0.2.2

### Patch Changes

- Fix circular dependency between orchestrator and http server modules
- Updated dependencies
  - @harness-engineering/core@0.13.0

## 0.2.1

### Patch Changes

- Updated dependencies
  - @harness-engineering/core@0.12.0

## 0.2.0

### Minor Changes

- # Orchestrator Release & Workspace Hardening

  ## New Features
  - **Orchestrator Daemon**: Implemented a long-lived daemon for autonomous agent lifecycle management.
    - Pure state machine core for deterministic dispatch and reconciliation.
    - Multi-tracker support (Roadmap adapter implemented).
    - Isolated per-issue workspaces with deterministic path resolution.
    - Ink-based TUI and HTTP API for real-time observability.
  - **Harness Docs Pipeline**: Sequential pipeline for documentation health (drift detection, coverage audit, and auto-alignment).

  ## Improvements
  - **Documentation Coverage**: Increased project-wide documentation coverage to **84%**.
    - Comprehensive JSDoc/TSDoc for core APIs.
    - New Orchestrator Guide and API Reference.
    - Unified Source Map reference for all packages.
  - **Workspace Stability**: Resolved all pending lint errors and type mismatches in core packages.
  - **Graceful Shutdown**: Added signal handling and centralized resource cleanup for the orchestrator daemon.
  - **Hardened Security**: Restricted orchestrator HTTP API to localhost.

### Patch Changes

- Updated dependencies
  - @harness-engineering/core@0.11.0
  - @harness-engineering/types@0.3.0
