# Harness Execution

> Execute a plan task by task with atomic commits, checkpoint protocol, and persistent knowledge capture. Stop on blockers. Do not guess. <!-- not-a-pause: skill summary line, not a step -->

## When to Use

- When an approved plan exists (output of harness-planning) and implementation should begin
- When resuming execution of a previously started plan after a context reset
- When `on_new_feature` or `on_bug_fix` triggers fire and a plan is already in place
- NOT when no plan exists (use harness-planning first)
- NOT when the plan needs revision (update the plan first, then resume execution)
- NOT when exploring or brainstorming (use harness-brainstorming)
- NOT for ad-hoc single-task work that does not follow a plan

## Process

### Pause points

Every point below where this skill stops for the human carries a marker line, `_Pause point (<class>): resolve per the Pause Protocol._` followed by a `<!-- pause: <class> -->` comment. Resolve each one with the Pause Protocol: `agents/skills/templates/pause-protocol.md` (also shipped in the harness CLI package at `dist/agents/skills/templates/pause-protocol.md`).

- Re-read autonomy at every pause point: `gather_context({ path, session, include: ["autonomy"] })`.
- `irreversible` and `gate` pauses stop at every autonomy level.
- A `ceremony` or `judgment` pause auto-resolves only when autonomy is `trusted`, the pause states a recommendation, a `judgment` fork passed the self-audit, and `record_auto_decision` returned `recorded: true`. In every other case, pause exactly as written below.
- If you cannot read the protocol or resolve autonomy, pause.

### Iron Law

**Execute the plan as written. If the plan is wrong, stop and fix the plan — do not improvise.**

Deviating mid-execution introduces untested assumptions, breaks atomicity, and makes progress untraceable. If a task cannot be completed as written, that is a blocker. Record it and stop.

---

### Argument Resolution

When invoked by autopilot (or with explicit arguments), resolve paths before starting:

1. **Session slug:** If `session-slug` argument provided, set `{sessionDir} = .harness/sessions/<session-slug>/`. Pass to `gather_context({ session: "<session-slug>" })`. All state/handoff writes go to `{sessionDir}/`.
2. **Plan path:** If `plan-path` argument provided, read plan from that path. Otherwise, discover from `{sessionDir}/handoff.json` (read upstream planning output) or search `docs/changes/<topic>/plans/` (preferred) and `docs/plans/` (legacy fallback).

When no arguments are provided (standalone invocation), discover plan from `docs/changes/<topic>/plans/` (or legacy `docs/plans/`) or prompt. Global `.harness/` paths used as fallback.

---

### Phase 1: PREPARE — Load State and Verify Prerequisites

**Apply autonomy flags first (D17).** Before any subagent dispatch and before the first marked point below: if this skill was invoked with `--supervised`, call `manage_state({ action: "set-autonomy", path, session, level: "supervised" })`; if with `--audit`, call it with `audit: true`. Flags only lower autonomy: on `--trusted` or `--no-audit`, change nothing and print the raise hint from the Pause Protocol. Then read autonomy with `gather_context({ path, session, include: ["autonomy"] })`. With no session slug nothing can auto-resolve, so there is nothing to lower.

1. **Load the plan.** If `plan-path` argument was resolved, read from that path. Otherwise read from the resolved discovery location (`docs/changes/<topic>/plans/` preferred, `docs/plans/` legacy fallback). Identify total task count and checkpoints.

2. **Gather context in one call.** Use `gather_context` to load all working context:

   ```json
   gather_context({
     path: "<project-root>",
     intent: "Execute plan tasks starting from current position",
     skill: "harness-execution",
     session: "<session-slug-if-known>",
     include: ["state", "learnings", "handoff", "graph", "businessKnowledge", "sessions", "validation"]
   })
   ```

   If session slug is known, include `session` to scope reads/writes to `.harness/sessions/<slug>/`. If unknown, omit it — falls back to `.harness/`. Returns `state` (current position, null = fresh start), `learnings` (prior insights — do not ignore), `handoff` (context from previous skill), `graph` (business_fact nodes and module dependencies), `businessKnowledge` (documented domain knowledge from `docs/knowledge/`), `validation` (project health). Use graph and businessKnowledge context to inform implementation decisions — especially when tasks reference domain rules or business logic. Failed constituents return null with errors in `meta.errors`.

3. **Review prior decisions and questions.** Check `decisions` and `openQuestions` from the planning session (loaded via `sessions` in gather_context). Resolved questions provide context for task execution. Open questions may require escalation before proceeding.

4. **Load session summary for cold start.** If resuming (session slug known):
   - Call `listActiveSessions()` to read the session index.
   - Call `loadSessionSummary()` for the target session.
     _Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->
   - If ambiguous, present the index and ask which session to resume. Ask in plain text — do not elevate this to `AskUserQuestion` (the session index can exceed its 4-option cap and a natural header like "Pick session" can exceed its 12-char cap, rendering the call as ERR).

5. **Check for known dead ends.** Review `learnings` tagged `[outcome:failure]`. Warn if any match current plan approaches.

6. **Verify prerequisites** for the current task:
   - Dependency tasks marked complete in state?
   - Referenced files exist?
   - Test suite passes? Run `harness validate` for clean baseline.

6b. **Knowledge health check.** If `docs/knowledge/` exists and the knowledge graph is available, run the knowledge pipeline in detect-only mode for domains touched by the current plan. If contradictions exist (severity: critical), treat as a blocker — knowledge must be reconciled before implementation. If gaps exist, surface as a warning but do not block execution.

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

7. **If prerequisites fail,** do not proceed. Report what is missing and which task is blocked.

### Graph-Enhanced Context (when available)

When a knowledge graph exists at `.harness/graph/`:

- `query_graph` — check file overlap between tasks for conflict detection
- `get_impact` — understand blast radius before executing a task
- `compute_blast_radius` — before executing tasks that touch shared modules, simulate failure propagation to anticipate side effects
- `predict_failures` — before risky tasks (large blast radius, many file touches), check which constraints are trending toward violation

Fall back to file-based commands if no graph is available.

---

### Uncertainty Surfacing

When you encounter an unknown during task execution, classify it immediately:

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **Blocking:** Cannot complete the task as written without resolving this (e.g., referenced file doesn't exist, spec behavior undefined for this scenario). STOP. Record as a blocker and report.
- **Assumption:** Can proceed if assumption is stated (e.g., "the API returns JSON, not XML"). Document the assumption in the commit message. If wrong, the task must be revisited.
- **Deferrable:** Does not affect the current task (e.g., whether a later task will need a different approach). Note in learnings for future tasks.

Do not improvise past unknowns. An assumption that turns out wrong is cheaper than an improvised solution that hides the unknown.

**Read-only constraint for Phase 1:** Phase 1 PREPARE is research and state loading. Do not write production code, create files, or make commits during PREPARE. If prerequisites fail, report the failure — do not attempt to fix prerequisites yourself.

### Phase 2: EXECUTE — Implement Tasks Atomically

Report progress with: `**[Phase N/M]** Task N — <description>`

#### Step 0: Claim the roadmap item (execution-start claim)

Execution start is the one true "who is working on this now" moment — so this is
where the `assignee` is written, **not** at selection (roadmap-pilot no longer
assigns). The invariant is `assignee ≠ null ⟺ status == in-progress`, enforced by
RMH005 (`harness validate`).

1. **Resolve `currentUser`** the same way roadmap-pilot does: the `--user` argument
   if provided, else `git config user.name` (fall back to `git config user.email`).
2. **If `docs/roadmap.md` exists and a row matches this plan** (match by the row's
   `Spec`/`Plan` path or the feature name from the handoff/spec):
   _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
   - **If `currentUser` cannot be resolved, STOP** with an actionable message —
     "Set your identity via `git config user.name`/`user.email` (or pass `--user`)
     before starting execution" — rather than claiming with a null owner (S4-002).
     Leave the row `planned` and unassigned.
   - Otherwise claim it:

     ```json
     manage_roadmap({
       path: "<project-root>",
       action: "update",
       feature: "<feature-name>",
       status: "in-progress",
       assignee: "<currentUser>"
     })
     ```

     This routes through the assignee-lifecycle `claim()` chokepoint
     (first-claim-wins: if the row is already `in-progress` under a different
     owner, the claim is a no-op and you should treat the item as taken).

   - If no roadmap row matches this plan (e.g. ad-hoc execution), skip the claim.

#### Step 0.5: Plan parallelization (standard automatic parallelism)

Before the per-task loop, decide the safe parallel structure so independent tasks dispatch concurrently by default (no human typing "in parallel").

1. Collect this run's tasks with their `files`, `dependsOn`, and optional `owns` (from the plan's task headers — `owns` comes from the `**Owns:**` line) and call the `plan_parallelization` MCP tool (`{ path, tasks, depth: 1 }`). It returns `ParallelizationPlan` (`waves[]`, `serialized[]`, `cyclic[]`, `narration`, `ownershipForecast`). Forwarding `owns` lets the deterministic owns-overlap forecast add implicit DAG edges and surface overlapping-ownership pairs in `ownershipForecast`; omit it for tasks that declare none.
   _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
2. If `cyclic` is non-empty, STOP and escalate (dependency cycle = plan defect). Do not execute.
3. Emit `narration` (announce-and-proceed — do not pause).
4. Run `serialized` tasks first (serially, in order — cross-bucket prerequisites), then process `waves` **in array order** (topologically sorted; do not reorder, do not key off `firing` alone).
   _Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->
5. Per wave: `auto-dispatch` (multi-task) → dispatch the wave via **harness-parallel-agents** with worktree-per-unit isolation (`docs/guides/agent-worktree-patterns.md`), announce and proceed; `confirm` → one plain-text confirmation, then parallel or serial per the answer; `serialize` / single-task → run through the per-task loop below serially.
6. **Serial fallback preserved:** when independent tasks < `minWaveSize` (default 3), a `confirm` is declined, or no graph is available and the human does not confirm, run every task through the per-task loop below serially — the standing "when in doubt, run serially" default.

Tasks dispatched into a parallel wave are executed by harness-parallel-agents' focused agents; tasks that fall to serial run through the loop below unchanged.

For each task, starting from current position:

1. **Read task instructions completely** before writing any code.

1b. **Load skill context for annotated tasks.** If the task has a `**Skills:**` annotation:

- For `apply` tier skills: note the skill name in the task context. The skill may provide patterns or approaches to follow during implementation.
- For `reference` tier skills (type: `knowledge`): load the skill's SKILL.md content as supplementary context. Cap at 3 reference skills per task to manage context budget.
- Use the skill content to inform implementation decisions but follow the plan's exact instructions as written. Skill context provides background knowledge, not overriding instructions.

1c. **Auto-inject knowledge skills.** If the plan was produced with skill recommendations (`docs/changes/<feature>/SKILLS.md`), run `recommend_skills` with `task` set to the current task's description (and `recentFiles` to the files it touches). Without `task` it returns no knowledge skills. If the response includes `autoInjectKnowledge` entries, load those knowledge skills as supplementary context alongside any explicitly annotated skills. This ensures domain-specific business rules, API patterns, and framework conventions are available during implementation without manual annotation on every task.

2. **Follow instructions exactly.** The plan contains exact file paths, code, and commands. Execute as written.

3. **TDD rhythm:**
   - Write the test as specified
   - Run test — observe it fail (for the right reason)
   - Write the implementation as specified
   - Run test — observe it pass
   - Run `harness validate`

4. **Commit atomically.** One commit per task. Use the plan's commit message, or write a descriptive one.

5. **Run mechanical gate.** After each commit, run `assess_project`:

   ```json
   assess_project({ path: "<project-root>", checks: ["validate", "deps", "lint"], mode: "summary" })
   ```

   Then run the test suite. Binary pass/fail:
   - **All pass** → proceed to next task.
   - **Any fail** → retry with error context (max 2 attempts).
     _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
   - **Still failing** → record in `.harness/failures.md`, escalate, stop.

6. **Update state after each task.** Write to `.harness/state.json`:

   ```json
   {
     "schemaVersion": 1,
     "position": { "phase": "execute", "task": "Task N" },
     "progress": { "Task 1": "complete", "Task 2": "complete", "Task 3": "in_progress" },
     "lastSession": { "date": "YYYY-MM-DD", "summary": "Completed Tasks 1-2, starting Task 3" }
   }
   ```

7. **Check the context budget (mid-turn trip wire).** After each task, evaluate this turn's resident tokens with `evaluateContextBudget(usedTokens, window)` from `@harness-engineering/core` (classify on TOTAL resident tokens = input + output + tool results; prefer the model's real cumulative usage counter, fall back to `chars/4`). Act on the verdict:
   - **`ok`** — proceed to the next task normally.
   - **`warn`** — converge: finish the unit cleanly, then flush `state.json` / `handoff.json` to disk before continuing. Do not start large new tool-output-heavy work without flushing first.
     _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
   - **`trip`** — STOP. Do not push a task-executor past a `trip`. Write a **distilled** handoff (summarized state and next-step, not a raw-truncated tail — a raw tail drops the middle, per _Lost in the Middle_) and hand off for **cold re-dispatch** into a fresh subagent seeded with that distilled state.

   Anchors are window-keyed (absolute resident tokens): `1m` window warn 250K / trip 350K; `200k` window warn 80K / trip 100K; `local` (≤128K) warn ~30% / trip ~37.5%. Utilization is display-only; the trip fires on the absolute token count.

8. **Handle checkpoints** per the checkpoint protocol below.

---

### Checkpoint Protocol

Three checkpoint types. Each requires pausing execution.

_Pause point (ceremony): resolve per the Pause Protocol._ <!-- pause: ceremony -->
**`[checkpoint:human-verify]` — Show and Confirm**

Stop. Present the confirmation in plain text in your reply — do NOT route this through `emit_interaction`, `AskUserQuestion`, or any tool. `emit_interaction` records the prompt but does not display it to the human (the client collapses the call to "Called harness" and the rendered text only returns to the model); `AskUserQuestion` is Claude-Code-only and caps headers at 12 chars / 4 options. Plain text in your own message is the only channel that reliably reaches the human across every tool (Claude Code, Cursor, Codex, Gemini CLI).

_Pause point (ceremony): resolve per the Pause Protocol._ <!-- pause: ceremony -->

```markdown
Task N complete. Output: <summary>. Continue to Task N+1?

Context: <test output or diff summary>
Impact: Continuing proceeds to next task. Declining pauses for review.
Risk: low

Proceed? (yes/no)
```

_Pause point (ceremony): resolve per the Pause Protocol._ <!-- pause: ceremony -->
Wait for human confirmation.

_Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->
**`[checkpoint:decision]` — Present Options and Wait**

_Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->
Stop. Present the decision in plain text in your reply — do NOT route this through `emit_interaction`, `AskUserQuestion`, or any tool. `emit_interaction` records the prompt but does not display it to the human (the client collapses the call to "Called harness" and the rendered text only returns to the model); `AskUserQuestion` is Claude-Code-only and caps headers at 12 chars / 4 options. Plain text in your own message is the only channel that reliably reaches the human across every tool (Claude Code, Cursor, Codex, Gemini CLI).

Present the options as a markdown table so tradeoffs are scannable, state your recommendation, then STOP and wait for the human's reply:

```markdown
### Decision needed: Task N requires a decision: <description>

|            | A) <option A>   | B) <option B>   |
| ---------- | --------------- | --------------- |
| **Pros**   | <option A pros> | <option B pros> |
| **Cons**   | <option A cons> | <option B cons> |
| **Risk**   | low             | medium          |
| **Effort** | low             | medium          |

**Recommendation:** A) <option A> (confidence: medium) — <why>.
```

_Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->
Wait for human choice.

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
**`[checkpoint:human-action]` — Instruct and Wait**

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
Stop. Tell the human exactly what to do (e.g., "Create an API key at [URL] and paste it here"). State: "Task N requires your action: [instructions]. Let me know when done." Wait for confirmation.

---

### Phase 3: VERIFY — Two-Tier Validation

**Quick gate (default):** The mechanical gate in Phase 2 Step 5 IS the standard verification. Every task commit must pass it. No additional step needed for normal execution.

**Deep audit (on-demand):** When `--deep` is passed or at milestone boundaries, invoke `harness-verification` for 3-level audit:

1. **EXISTS** — Do claimed artifacts actually exist?
2. **SUBSTANTIVE** — Do they contain meaningful, correct content (not stubs)?
3. **WIRED** — Are they integrated (imported, routed, tested, reachable)?

If deep audit fails, treat as blocker. Record and stop.

After all tasks pass:

```json
emit_interaction({
  path: "<project-root>",
  type: "transition",
  transition: {
    completedPhase: "execution",
    suggestedNext: "verification",
    reason: "All plan tasks executed and verified",
    artifacts: ["<created/modified files>"],
    requiresConfirmation: false,
    summary: "<tasks completed summary>",
    qualityGate: {
      checks: [
        { name: "all-tasks-complete", passed: true, detail: "<N>/<N> tasks" },
        { name: "harness-validate", passed: true },
        { name: "tests-pass", passed: true }
      ],
      allPassed: true
    }
  }
})
```

---

### Phase 4: PERSIST — Save Progress and Learnings

All session-scoped files use `{sessionDir}/` when session is known, otherwise `.harness/`. Session-scoped files include: `handoff.json`, `state.json`, `learnings.md`, `artifacts.json`.

1. **Update state** with current position, progress, and `lastSession`:

   ```json
   { "lastSession": { "lastSkill": "harness-execution", "pendingTasks": ["Task 4", "Task 5"] } }
   ```

**Graph Refresh:** If `.harness/graph/` exists, run `harness graph scan [path]` after code changes. Skipping causes stale graph query results.

1b. **Knowledge reconciliation.** After code changes committed and graph refreshed, run the knowledge pipeline in extract-only mode to stage any new business signals discovered in the code (validation rules, API contracts, test descriptions) for future materialization. This keeps the knowledge graph current with what was actually implemented. Skip if no `docs/knowledge/` directory exists.

2. **Append tagged learnings** to `learnings.md`. Tag every entry:

   ```markdown
   ## YYYY-MM-DD — Task N: <task name>

   - [skill:harness-execution] [outcome:success] What was accomplished
   - [skill:harness-execution] [outcome:gotcha] What was surprising
   - [skill:harness-execution] [outcome:decision] What was decided and why
   ```

3. **Record failures** in `failures.md` if any task was escalated after retry exhaustion. Include approach attempted and why it failed.

4. **Write handoff.** Write to the session-scoped path when session slug is known, otherwise fall back to global:
   - Session-scoped (preferred): `.harness/sessions/<session-slug>/handoff.json`
   - Global (fallback, **deprecated**): `.harness/handoff.json`

   > **[DEPRECATED]** Writing to `.harness/handoff.json` is deprecated. In autopilot sessions, always write to `.harness/sessions/<slug>/handoff.json`.

   ```json
   {
     "fromSkill": "harness-execution",
     "phase": "execute",
     "timestamp": "YYYY-MM-DDTHH:MM:SSZ",
     "summary": "Completed Tasks 1-3. Task 4 blocked on missing API endpoint.",
     "completed": ["Task 1", "Task 2", "Task 3"],
     "pending": ["Task 4", "Task 5"],
     "blockers": ["Task 4: /api/notifications endpoint not implemented"]
   }
   ```

5. **Write session summary** for cold-start restoration via `writeSessionSummary(projectPath, sessionSlug, { session, lastActive, skill, phase, status, spec, plan, keyContext, nextStep })`.

6. **Sync roadmap (mandatory when present).** If `docs/roadmap.md` exists, call `manage_roadmap` with `sync` and `apply: true`. Do not use `force_sync: true`. If unavailable, fall back to `syncRoadmap()` from core and warn. If no roadmap, skip silently.

7. **Learnings are append-only.** Never edit or delete previous learnings.

8. **Auto-decision summary (SC11).** If `.harness/sessions/<session-slug>/auto-decisions.jsonl` does not exist, print nothing. Otherwise run `harness autonomy log --session <session-slug>`. If its output contains a line starting `No auto-decisions recorded`, print nothing more; otherwise print the output verbatim. If the command fails or is not recognised, print `Auto-decision summary unavailable (<reason>); raw log: .harness/sessions/<session-slug>/auto-decisions.jsonl` and never report zero decisions you did not read.

9. **Auto-transition to verification.** When ALL tasks complete (not mid-plan), call:

   ```json
   emit_interaction({ path: "<project-root>", type: "transition", transition: { completedPhase: "execution", suggestedNext: "verification", reason: "All plan tasks executed and verified", artifacts: ["<created/modified files>"], requiresConfirmation: false, summary: "<tasks completed summary>", qualityGate: { checks: [{ name: "all-tasks-complete", passed: true }, { name: "harness-validate", passed: true }, { name: "tests-pass", passed: true }, { name: "no-blockers", passed: true }], allPassed: true } } })
   ```

   Immediately invoke harness-verification without waiting for user input.

   **Important:** Only emit when all tasks complete. If stopped due to blocker/checkpoint/partial completion, write handoff and stop instead.

---

### Stopping Conditions

Non-negotiable. When any condition is met, stop immediately.

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **Hit a blocker.** Task cannot be completed as written. Do not guess or improvise. Record and report: "Blocked on Task N: [issue]. The plan needs to be updated."

  _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **Test failure after implementation.** Do not retry blindly. Diagnose root cause. Fix if within task scope; otherwise stop.

  _Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->

- **Unclear instruction.** Do not interpret ambiguity. Ask: "Task N says [quote]. I interpret this as [interpretation]. Correct?"

  _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **Harness validation failure.** Do not proceed. Fix the violation before moving on.

  _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **Three consecutive failures.** Task design is likely wrong. Report: "Task N failed 3 times. Root cause: [analysis]. Plan may need revision."

## Session State

This skill reads/writes session sections via `manage_state`:

| Section       | R/W  | Purpose                                                                         |
| ------------- | ---- | ------------------------------------------------------------------------------- |
| terminology   | both | Domain terms for consistent naming; adds terms discovered during implementation |
| decisions     | both | Planning decisions for context; records implementation decisions                |
| constraints   | both | Constraints to respect boundaries; adds constraints discovered during coding    |
| risks         | both | Risks for awareness; updates status as mitigated or realized                    |
| openQuestions | both | Questions for context; resolves questions answered by implementation            |
| evidence      | both | Prior evidence; writes file:line citations, test outputs, diff references       |

**Write:** After each task, append relevant entries. Write evidence for every significant technical assertion. Mark openQuestions as resolved when answered.

**Read:** During PREPARE, read all sections via `gather_context` with `include: ["sessions"]`.

## Evidence Requirements

Claims about task completion, test results, or code behavior MUST cite evidence:

1. **File reference:** `file:line` format (e.g., `src/services/notification-service.ts:42`)
2. **Test output:** Actual command and output (e.g., `$ npx vitest run ... → PASS (8 tests)`)
3. **Diff evidence:** Before/after with file path for modifications
4. **Harness output:** `harness validate` output as project health evidence
5. **Session evidence:** Write to `evidence` section via `manage_state` after each task

**When to cite:** After every task completion. Every commit claim must be backed by test output or file reference.

**Uncited claims:** Prefix with `[UNVERIFIED]`. Uncited claims are flagged during review.

## Harness Integration

- **`harness validate`** — Run after every task. Mandatory. No task complete without passing.
- **`gather_context`** — PREPARE phase: load state, learnings, handoff, validation in one call.
- **`harness check-deps`** — Run when tasks add new imports/modules.
- **`harness state show`** — View current position and progress.
- **`harness state learn "<message>"`** — Append a learning from CLI.
- **State/Learnings files** — Session-scoped when session known, otherwise `.harness/`. State updated after every task; learnings append-only.
  _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
- **Roadmap claim** — Phase 2 Step 0: `manage_roadmap update` with `status: in-progress` + `assignee: <currentUser>` claims the item at execution start (the assignee = "who is executing" invariant). Stop if `currentUser` is unresolvable. Marking the row `done` later auto-clears the assignee via the lifecycle `setStatus` chokepoint — never leave a non-in-progress row assigned (RMH005).
- **Auto-done (do NOT hand-mark rows done)** — A row reaches `done` automatically when the implementing PR merges and closes its linked issue: the merge-triggered auto-done reconciler flips exactly that shard via `External-ID` (CI Action authoritative; `harness roadmap reconcile` is the offline fallback). Execution should claim the row `in-progress` and let the merge drive it to `done` — do not call `manage_roadmap update status:done` by hand. See knowledge [`merge-triggered-auto-done.md`](../../../../docs/knowledge/roadmap/merge-triggered-auto-done.md). In sharded mode (`docs/roadmap.d/` present) the claim writes one shard and regenerates the aggregate.
- **Roadmap sync** — After plan completion, `manage_roadmap sync` with `apply: true`. Mandatory when roadmap exists. No `force_sync: true`.
- **`emit_interaction`** — Auto-transition to harness-verification at plan completion.

## Success Criteria

- The roadmap item is claimed at execution start (`status=in-progress` + `assignee=<currentUser>`) when a matching row exists; execution stops with an actionable message if `currentUser` is unresolvable
- Every task executed in order, atomically, one commit per task
- `.harness/state.json` accurately reflects position and progress
- `.harness/learnings.md` has entries for sessions with non-trivial discoveries
- `harness validate` passes after every task
- Checkpoints honored: execution paused at every `[checkpoint:*]` marker <!-- not-a-pause: success criterion restating checkpoint behaviour -->
- No improvisation: tasks executed as written, or stopped with blocker reported
- All stopping conditions respected

## Red Flags

| Flag                                                                   | Corrective Action                                                                                                                      |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| "The plan says X but Y would be cleaner — I'll improvise"              | STOP. Iron Law: execute the plan as written. If the plan is wrong, stop and fix the plan. Improvising introduces untested assumptions. |
| "I'll skip the test for this task since it's just configuration"       | STOP. The TDD rhythm is not optional. Configuration changes need tests too — they prove the config does what the task requires.        |
| "I'll handle this edge case the plan didn't mention"                   | STOP. Unplanned work is scope creep. If the edge case matters, it's a plan deficiency — record it as a blocker.                        |
| `// TODO: come back to this` or `// skipped for now` in committed code | STOP. Every commit must be atomic and complete for its task. TODOs in committed code are incomplete tasks disguised as progress.       |

## Rationalizations to Reject

| Rationalization                                                                                                | Reality                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "The plan says to do X, but doing Y would be cleaner -- I will improvise"                                      | The Iron Law states: execute the plan as written. If the plan is wrong, stop and fix the plan. Improvising mid-execution introduces untested assumptions.       |
| "This task depends on Task 3 which I know is done, so I can skip verifying prerequisites"                      | Prerequisites must be verified mechanically, not from memory. Check that dependency tasks are marked complete in state and that referenced files exist.         |
| "The checkpoint is just a confirmation step and the output looks correct, so I will auto-continue"             | Checkpoints are non-negotiable pause points. If a task has a checkpoint marker, execution must pause (per the Pause Protocol).                                  |
| "Harness validate passed on the previous task and nothing changed structurally, so I can skip it for this one" | Validation runs after every task with no exceptions. Each task may introduce subtle architectural drift that only harness validate catches.                     |
| "The task failed but I can see the fix — I'll apply it and move on without recording a blocker"                | A failed task is a blocker. Record it, report it, and stop. Applying unplanned fixes mid-execution makes progress untraceable and may cascade into later tasks. |
| "Phase 1 prerequisites are missing but I can create them as part of this task"                                 | PREPARE is read-only. Missing prerequisites mean a prior task or the plan is deficient. Report the gap — do not fix prerequisites during execution setup.       |

## Examples

### Example: Executing a 5-Task Notification Plan

**Session Start (fresh):**

```
Read plan: docs/changes/notifications/plans/2026-03-14-notifications-plan.md (5 tasks)
Read state: .harness/state.json — not found (fresh start, Task 1)
Read learnings: .harness/learnings.md — not found
Run: harness validate — passes. Clean baseline.
```

**Task 1: Define notification types**

```
1. Create src/types/notification.ts with Notification interface
2. harness validate — passes
3. Commit: "feat(notifications): define Notification type"
4. Update state: { position: Task 2, progress: { "Task 1": "complete" } }
```

**Task 2: Create notification service (TDD)**

```
1. Write test: src/services/notification-service.test.ts
2. Run test: FAIL — NotificationService not defined (correct)
3. Implement: src/services/notification-service.ts
4. Run test: PASS
5. harness validate — passes
6. Commit: "feat(notifications): add NotificationService.create"
7. Update state: { position: Task 3, Tasks 1-2 complete }
```

**Task 3: Add list and expiry (TDD) — has checkpoint**

```
[checkpoint:human-verify] — "Tasks 1-2 complete. Tests pass. Continue to Task 3?"
Human: "Continue."
1. Write tests: list by userId, filter expired
2. Run tests: FAIL (not implemented)
3. Implement list() and isExpired()
4. Run tests: PASS
5. harness validate — passes
6. Commit: "feat(notifications): add list and expiry"
7. Append learning: [gotcha] Date comparison needed UTC normalization
```

**Context reset (resume at Task 4):**

```
Read state: position Task 4, Tasks 1-3 complete
Read learnings: "Date comparison needed UTC normalization"
harness validate — passes. Resume Task 4.
```

## Gates

Hard stops. Violating any gate means the process has broken down.

- **Phase 1 PREPARE is read-only.** Do not write production code, create files, or commit during preparation. If prerequisites are missing, report the gap — do not fix it yourself.
- **No execution without a plan.** If no plan exists, do not start. Use harness-planning.
- **No improvisation.** Execute as written. Do not add "improvements" not in the plan.
- **No skipping tasks.** Tasks are dependency-ordered. Execute in order.
- **No skipping validation.** `harness validate` after every task. No exceptions.
- **No ignoring checkpoints.** `[checkpoint:*]` markers require pausing. No auto-continue.
  _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
- **No guessing past blockers.** Cannot complete as written? Stop. Report. Do not invent workarounds.
- **State must be updated.** After every task, state must reflect new position.

## Escalation

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **Task fails, fix outside scope:** "Task N failed because [reason]. Fix requires changes to [outside scope]. Plan needs updating at Tasks [X, Y]."

  _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **Plan references missing files:** "Task N references [file] which does not exist. Plan may need regeneration."

  _Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->

- **Tests pass but behavior seems wrong:** "Task N passes all tests, but I notice [observation]. Should I investigate?"

  _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **State corrupted:** If state says Task 5 complete but code missing, report inconsistency. Re-verify from Task 1 if needed.

  _Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->

- **Human wants to skip ahead:** "Skipping Task N means Tasks [X, Y] may fail. Update the plan to remove the dependency?" Get explicit approval.

## Trace Output (Optional)

When `.harness/gate.json` has `"trace": true` or `--verbose` is passed, append to `.harness/trace.md`:

```markdown
**[PREPARE 14:32:07]** Loaded plan with 5 tasks, resuming from Task 3.
**[EXECUTE 14:32:15]** Task 3 committed; gate passed first attempt.
**[VERIFY 14:35:42]** Deep audit at milestone; all 3 levels passed.
**[PERSIST 14:35:50]** State updated, handoff written with 2 pending tasks.
```

For human debugging only. Not required for normal execution.
