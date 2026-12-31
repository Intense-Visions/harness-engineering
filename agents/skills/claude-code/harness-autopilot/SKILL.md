# Harness Autopilot

> Lightweight orchestrator — dispatches isolated phase-agents, tracks state, chains artifacts between phases. Delegates all planning/execution/verification/review to dedicated persona agents.

## When to Use

- After a multi-phase spec is approved and you want automated phase execution
- When a project has 2+ implementation phases requiring repeated skill invocations
- NOT for single-phase work (use harness-execution directly)
- NOT when the spec is not yet approved (use harness-brainstorming first)
- NOT for CI/headless execution (conversational skill)

## Persona Agents

| Skill                   | `subagent_type`                                                                                                                                                                                                                                                                             | State(s)             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| harness-planning        | `harness-planner`                                                                                                                                                                                                                                                                           | PLAN                 |
| harness-execution       | `harness-task-executor`                                                                                                                                                                                                                                                                     | EXECUTE              |
| harness-verification    | `harness-verifier`                                                                                                                                                                                                                                                                          | VERIFY               |
| **harness-integration** | **`harness-verifier`**                                                                                                                                                                                                                                                                      | **INTEGRATE**        |
| harness-code-review     | `harness-code-reviewer` (`compliance`, `bug`, `architecture`, and the single `light` reviewer), `harness-security-reviewer` (`security`), and, when the calibration activates them, `harness-adversarial-reviewer`, `harness-typescript-strict-reviewer`, `harness-frontend-races-reviewer` | REVIEW, FINAL_REVIEW |

**Iron Law:** Autopilot delegates, never reimplements. If writing plan/execute/verify/review logic, STOP — delegate via `subagent_type`. Always use dedicated persona agents, never general-purpose agents. At REVIEW and FINAL_REVIEW, preparing review context (harness-code-review's mechanical, context and calibration phases), dispatching one reviewer per record and collecting their findings files is orchestration, not reimplementation: this session writes no finding of its own. <!-- not-a-pause: self-correction against reimplementing skills -->

### Lifecycle skill hooks (project-declared) — `skillHooks`

A project may attach **additional skills, commands, and prompts** at lifecycle points of any hook-supporting skill via the top-level `skillHooks` block in `harness.config.json`. This is the general framework; autopilot is its flagship consumer (the review case below is the primary worked example). Resolution/normalization is shared in `@harness-engineering/core` (`resolveSkillHooks` + the hook input-context helpers) so every hook-supporting skill honors the same contract.

```jsonc
// harness.config.json
{
  "skillHooks": {
    "harness-autopilot": {
      "before:EXECUTE": [
        "preflight-skill", // bare string = a `skill` hook (shorthand)
        { "type": "command", "run": "pnpm lint", "blocking": true },
        {
          "type": "prompt",
          "text": "Prefer existing helpers in packages/core/util over new ones.",
        },
      ],
      "after:REVIEW": [{ "type": "skill", "skill": "canary-cassandra", "blocking": true }],
      "after:FINAL_REVIEW": ["canary-cassandra"],
      "on:failure": [{ "type": "command", "run": "scripts/notify.sh" }],
    },
  },
}
```

**Autopilot's hookable event vocabulary.** Event keys follow the grammar `^(before|after|on):[A-Za-z0-9_-]+$`. Autopilot's phase states are `PLAN`, `EXECUTE`, `VERIFY`, `INTEGRATE`, `REVIEW`, and `FINAL_REVIEW`. Hooks are **wired today at exactly four points**: `before:EXECUTE`, `after:REVIEW`, `after:FINAL_REVIEW`, and `on:failure` (at the failure path — see EXECUTE recovery and the review hard-halt). The remaining phase boundaries (`before:PLAN`/`after:PLAN`, `after:EXECUTE`, `before:VERIFY`/`after:VERIFY`, `before:INTEGRATE`/`after:INTEGRATE`, `before:REVIEW`) share the same grammar and resolver but are **not yet wired** — a hook configured at an unwired event is a **no-op** (silently skipped, not hard-halted) until that boundary is wired, which is a documented follow-up. Configure only the four wired events for guaranteed firing; the hard-halt false-green protection applies at those wired points.

**Three hook kinds.** Each array entry is a bare skill-name string (shorthand for a `skill` hook) or one of three discriminated objects. All object kinds accept `"enabled": false` to park a hook without deleting it (a disabled hook is skipped — never a hard halt):

- **`skill`** — `{ "type": "skill", "skill": "<name>", "blocking"?: bool }`. Dispatch that skill as an additional subagent (the LLM path). Its brief MUST include the same context the built-in persona/reviewer gets (see Hook context).
- **`prompt`** — `{ "type": "prompt", "text": "<text>" }`. Mechanically APPEND `text` to that phase's persona-agent prompt/context. Purely declarative — runs no process, has no pass/fail, always non-blocking. (Static text in v1; `{{token}}` templating is RESERVED v2.)
- **`command`** — `{ "type": "command", "run": "<shell>", "blocking"?: bool }`. Mechanically RUN the command at the hook point via the harness command-runner (honoring cwd), capturing exit code + stdout/stderr into the phase record. Deterministic, no LLM.

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
**Blocking & hard-halt policy (per kind).**

- **`skill`** — an unresolvable/undispatchable skill (typo, not installed) is a **HARD HALT**, not a silent skip and not an overridable finding: record it in `.harness/failures.md`, set the stage status to failed, and stop (resumable once config is fixed). Findings block per the default-blocking policy (review/verify events default `blocking:true`, else `false`; a per-entry `blocking` overrides).
- **`command`** — distinguish two failure modes: **(a)** the command CANNOT be spawned (binary missing / spawn error) = **HARD HALT**, same class as an unresolvable skill; **(b)** the command RAN and exited non-zero = a normal **finding**, blocking per the default-policy/override (NOT a hard halt).
- **`prompt`** — never blocks and never halts (it is only text; an empty `text` is a config-validation error).

**Hook context (input contract).** When autopilot fires a hook it threads the invocation context, assembled once by the shared module:

| Env var (for `command`)  | Meaning                                  |
| ------------------------ | ---------------------------------------- |
| `HARNESS_HOOK_EVENT`     | the event key, e.g. `after:REVIEW`       |
| `HARNESS_HOOK_SKILL`     | the host skill, e.g. `harness-autopilot` |
| `HARNESS_PHASE`          | the current phase/state, when known      |
| `HARNESS_PROJECT_ROOT`   | absolute project root                    |
| `HARNESS_SESSION_DIR`    | the session directory, when known        |
| `HARNESS_CHANGED_FILES`  | newline-separated list of changed files  |
| `HARNESS_PLAN_PATH`      | the active plan path, when known         |
| `HARNESS_FAILURE_REASON` | set only on `on:failure`                 |

- **`command`** hooks receive this context as those env vars AND the same context as a JSON object on **stdin** for structured consumers. Absent values are UNSET env keys (no empty-string placeholders). Conditional/glob scoping is achievable today by a command self-gating on `$HARNESS_CHANGED_FILES` (a dedicated conditional-glob field is RESERVED v2).
- **`skill`** hooks receive the same context (event, session dir, changed files, plan path) in the subagent brief, reusing whatever context the built-in `harness-code-reviewer` dispatch already threads.
- **`prompt`** hooks are the static text, appended verbatim.

**Generic dispatch pattern (one pattern, every event).** At each hookable point, resolve and run the project's hooks:

1. `hooks = resolveSkillHooks(config, "harness-autopilot", "<before|after|on>:<STATE>")` (empty ⇒ no-op; absent/empty config preserves today's exact behavior — no regression).
2. For each hook in order, by kind: **`prompt`** → append `text` to this phase's persona prompt; **`command`** → run via the command-runner with the hook env + JSON stdin (cannot-spawn ⇒ hard halt; ran-and-non-zero ⇒ finding); **`skill`** → dispatch as an additional subagent with a brief carrying the hook context.
3. Merge `command`/`skill` findings into this phase's aggregation, honoring each hook's `blocking`.

**Extension contract — how a skill becomes hook-supporting.** (1) Declare its event vocabulary in its own SKILL.md; (2) at each lifecycle point call `resolveSkillHooks(config, "<this-skill>", "<event>")`; (3) honor the blocking + hard-halt rules and pass the hook input-context. `harness-autopilot` and `harness-code-review` are the wired reference consumers; remaining skills (brainstorming, fleets, ...) follow as a follow-up.

**RESERVED (v2).** Per-iteration granularity (`after:EXECUTE:task`, `after:dispatch:item` — a phase-level hook fires once per phase, not per item), a `"*"` wildcard outer key ("hooks for every skill"), and `{{token}}` prompt templating.

**Canary detectors auto-wire at REVIEW / FINAL_REVIEW (default, zero-config, forward-wired).** When canary is present, autopilot's two review moments run canary's **deterministic test detectors** — `canary-savant` (test order-dependence / shared-state leakage), `canary-blackhawk` (temporal dependence: wall-clock, timezone, DST, Feb 29), `canary-katana` (tests deleted or newly skipped by the change), and `canary-cassandra` (vacuous tests / assertions that cannot fail) — **alongside `harness-code-reviewer`, never replacing it**. These are the SPECIFIC detectors named by the feature request (distinct from a general-purpose test reviewer, which finds brittleness/anti-patterns but structurally cannot find a self-comparing assertion or an order-dependent pass). This is an **additional default layer**, not new config: it fires only when canary is detected, reusing the exact `skillHooks` dispatch/context path.

> **Forward-wired — these are harness-OPTIMISTIC defaults, not guaranteed-installed skills.** A detector that is not installed is **skipped, never a hard halt** — the opposite of a user's typo'd hook — and each **auto-activates** once canary ships it and it reports as installed. Canary ships all four as of **7.2.0**. Availability is matched **prefix-insensitively**, so a catalog reporting the plugin-qualified `canary:canary-cassandra` wires the same detector as the bare name. **Report the denominator and treat a surprising `0/4` as a finding, not as the expected state** — an earlier version of this note asserted that canary shipped none of the four, which made a silent zero read as correct behaviour long after it had stopped being true.

- **Detect canary once per review.** Call the `canary_probe` MCP tool; `status: "available"` ⇒ canary present. `degraded`/absent ⇒ canary absent, and the effective hooks are exactly today's configured `skillHooks` (no regression).
- **Determine which detectors are installed.** Check the available skill catalog for each of the four detector names (the same way you know whether any other skill is dispatchable). Pass the installed set as `availableSkills` below — this is what makes the wiring forward-compatible and resolve-and-filter, rather than optimistic-and-halt.
- **Resolve effective review hooks via the merged resolver.** Instead of the bare `resolveSkillHooks` at `after:REVIEW` / `after:FINAL_REVIEW`, autopilot uses `resolveReviewHooksWithCanary(config, "harness-autopilot", "<after:REVIEW|after:FINAL_REVIEW>", { canaryPresent, availableSkills })` (from `@harness-engineering/core`). It returns the project's configured hooks FIRST, then appends only the **installed** canary detectors, dropping any detector the project already declares (the explicit entry wins — no double dispatch). Use `planCanaryReviewDetectors(canaryPresent, event, availableSkills)` to get the `{ wired, skipped, expected }` split for the denominator report. Wired detectors are ordinary blocking `skill` hooks, dispatched and aggregated through the **same** path as any configured hook.
- **A not-installed canary default detector is SKIPPED, never a hard halt.** Because a canary default is harness-optimistic (forward-wired), a detector whose skill is not installed is filtered out by the resolver and simply recorded as skipped. It must NOT set the review to failed and must NOT halt. This is distinct from the **user-declared `skillHooks` hard-halt** below.
- **A USER-declared unresolvable hook still HARD-HALTS.** A skill a project explicitly lists in `skillHooks` (including a detector name typed by hand) that cannot be dispatched is the same false-green class as any configured `skill` hook: record it in `.harness/failures.md`, set the review status to failed, and halt with "cannot verify". The distinction is intent: harness-optimistically-defaulted-but-not-yet-shipped = skip; user-declared-but-unresolvable = hard halt.
- **A project can override or park any detector.** Re-declaring a detector in `skillHooks` (e.g. `{ "type": "skill", "skill": "canary-cassandra", "blocking": false }`) overrides its `blocking`; declaring it `{ ..., "enabled": false }` parks it entirely (the `enabled: false` contract applies to the auto-wired defaults too — a parked detector is skipped, never re-injected). Dedup is by raw declared name, so both cases suppress the default.
- **Report the denominator, including skips.** State how many detectors ran of how many were expected and why any were skipped (e.g. "canary detectors: 0/4 ran — 4 skipped: not installed in this canary version"), so a partial or forward-wired run is never presented as a full one.
- Detectors wire **only** at `after:REVIEW` and `after:FINAL_REVIEW`; no other phase boundary gains them.

**Craft domains auto-wire at REVIEW / FINAL_REVIEW (default, zero-config, forward-wired, ADVISORY).**
The craft family's ceiling-layer critique runs automatically at autopilot's two review moments,
**alongside** `harness-code-reviewer` and the canary detectors, never replacing either. Resolve
`resolveReviewHooksWithCraft(config, "harness-autopilot", "<after:REVIEW|after:FINAL_REVIEW>", { changedFiles, availableSkills, alreadyRanFor })`
(from `@harness-engineering/core`), and use
`planCraftReviewDomains(hostSkill, event, changedFiles, availableSkills, opts)` for the
`{ wired, skipped, expected, files }` split.

- **ADVISORY, NOT BLOCKING.** Craft hooks are emitted `blocking: false` **by contract** — NOT
  `defaultBlocking(event)`, which is the canary default sitting one file away. Craft findings are
  surfaced in the review report and do **not** contribute to the `error`/`warn` severity counts and
  do **not** gate PHASE_COMPLETE. A taste judgment never blocks.
- **DIFF-SCOPED — forward `files`, and forward them as ABSOLUTE paths.** Read `plan.files[skill]`
  (the domain's owned, already-normalized subset) and forward it as the craft skill's `files`
  argument, together with a `promptBudget` where that domain's MCP tool accepts one (see each
  craft skill's "Invoked as a review hook" section; `mcp__harness__design_craft` does not — it
  accepts **neither `promptBudget` nor `maxFiles`**, so bound it with `phases` / `mode` instead or
  it runs all three phases over 13 rubrics with no ceiling). `plan.files` holds **repo-relative
  POSIX** paths — **resolve each entry against the project root first**; absolute is correct for
  every domain and REQUIRED for one. Forwarding them unresolved behaves DIFFERENTLY by domain:
  the nine collector-based domains resolve a relative entry against the tool's `path` (never
  the process CWD), so they still read the in-diff file
  (`packages/cli/tests/shared/craft/relative-files-scope.test.ts`), while
  `mcp__harness__design_craft` has no collector, resolves a relative entry against the process
  CWD, and THROWS `ENOENT` out of `runCritique`, which has no try/catch
  (`packages/cli/tests/design-craft/phases/files-path-form.test.ts`).
  Never call `rule.owns()` yourself: it is correct only on repo-relative POSIX paths, and on raw VCS
  output it yields false negatives and, worse, false positives (a `dist\…` build artifact leaks in).
- **NO DIFF CONTEXT, NO ACTIVATION.** When the changed-file set is unknown, nothing activates and
  every domain is reported `no-diff-context`. Do not fall back to a repository walk.
- **ONCE PER PHASE PER DIFF.** The cap is per RESOLUTION, so two review moments can otherwise
  dispatch up to 2x `maxDomains` on the same code. At `after:FINAL_REVIEW`, pass the domains wired
  at `after:REVIEW` as `alreadyRanFor` **when the changed-file set is unchanged**; they are then
  reported `already-run`. If the diff changed between the two moments, pass nothing — a domain
  should re-run after fixes land.
- **A not-installed craft domain is SKIPPED, never a hard halt.** Craft defaults are
  harness-optimistic (forward-wired), exactly like the canary detectors: the resolver filters them
  out and they are recorded in the denominator. A **USER-declared unresolvable hook still
  HARD-HALTS.** Availability is matched prefix-insensitively, so a catalog reporting
  `harness-claude:code-craft` wires the same domain as the bare name.
- **A craft hook that FAILS at runtime is recorded, and the review does not fail.** Record it in
  `{sessionDir}/reviews/phase-{N}/hook-<hook name>.json` and in the denominator; an advisory reviewer that crashed is
  a missing opinion, not a broken gate.
- **A project can override or park any domain.** Declaring it in `skillHooks` wins (no double
  dispatch); `{ "enabled": false }` parks it. Dedup is by canonical name — note that
  `harness-design-craft` is the only craft skill whose canonical name carries the `harness-`
  prefix, so declaring `design-craft` does NOT suppress it.
- **Report the denominator, including skips.** State how many domains activated of how many were
  expected and why each was skipped — e.g. "craft domains: 2/3 activated, 1 skipped:
  unsupported-language". A surprising `0/M` renders as `0/M`, never as silence.
- Craft domains wire **only** at `after:REVIEW` and `after:FINAL_REVIEW`; no other phase boundary
  gains them.

## Rigor Levels

Set at INIT (`--fast` / `--thorough`); persists for session. Default: `standard`.

| State        | `fast`                          | `standard`            | `thorough`                      |
| ------------ | ------------------------------- | --------------------- | ------------------------------- |
| PLAN         | Skip skeleton pass              | Default               | Always skeleton with approval   |
| APPROVE_PLAN | Signal-based (same as standard) | Signal-based          | Review forced (every plan)      |
| EXECUTE      | Skip scratchpad                 | Scratchpad >500 words | Verbose scratchpad              |
| VERIFY       | `harness validate` only         | Full pipeline         | Expanded checks                 |
| INTEGRATE    | WIRE only                       | Full tier-appropriate | Full + every ADR draft reviewed |

Rigor decides how much is checked; autonomy decides who approves (see the Pause Protocol, D2). `--fast` never approves a plan or INTEGRATE on its own.

### Pause points

Every point below where this skill stops for the human carries a marker line, `_Pause point (<class>): resolve per the Pause Protocol._` followed by a `<!-- pause: <class> -->` comment. Resolve each one with the Pause Protocol: `agents/skills/templates/pause-protocol.md` (also shipped in the harness CLI package at `dist/agents/skills/templates/pause-protocol.md`).

- Re-read autonomy at every pause point: `gather_context({ path, session, include: ["autonomy"] })`.
- `irreversible` and `gate` pauses stop at every autonomy level.
- A `ceremony` or `judgment` pause auto-resolves only when autonomy is `trusted`, the pause states a recommendation, a `judgment` fork passed the self-audit, and `record_auto_decision` returned `recorded: true`. In every other case, pause exactly as written below.
- If you cannot read the protocol or resolve autonomy, pause.

## State Machine

```
INIT → ASSESS → PLAN → APPROVE_PLAN → EXECUTE → VERIFY → INTEGRATE → REVIEW → PHASE_COMPLETE
                                                                                  │
                                                                           [next phase?]
                                                                            │           │
                                                                         ASSESS   FINAL_REVIEW → OUTCOME_EVAL → DONE
```

The session's learnings are written and committed at the last PHASE_COMPLETE, before FINAL_REVIEW, and every fix commit at FINAL_REVIEW or OUTCOME_EVAL carries its own learnings, so the cold final review reads them and the stamp covers them. Autopilot never marks the roadmap row done: the merge does (Roadmap row, DONE step 4). DONE commits nothing, changes no tracked file and leaves the tree clean.

---

### INIT

1. Resolve spec path (argument or prompt).
2. Derive session slug: strip `docs/`, drop `.md`, replace `/` and `.` with `--`, lowercase. Set `sessionDir = .harness/sessions/<slug>/`.
3. **Apply autonomy flags first (D17).** Before any subagent dispatch and before the first marked point below: if this skill was invoked with `--supervised`, call `manage_state({ action: "set-autonomy", path, session, level: "supervised" })`; if with `--audit`, call it with `audit: true`. Flags only lower autonomy: on `--trusted` or `--no-audit`, change nothing and print the raise hint from the Pause Protocol. Then read autonomy with `gather_context({ path, session, include: ["autonomy"] })`. With no session slug nothing can auto-resolve, so there is nothing to lower.
4. Check for existing state: read `{sessionDir}/autopilot-state.json`. If present and not DONE: report "Resuming from `{currentState}`, phase {N}: {name}." Apply schema migration if `schemaVersion < 5` (backfill missing fields). Jump to recorded state.
5. Fresh start: read spec, parse `## Implementation Order` for phases (`### Phase N: Name` + `<!-- complexity: low|medium|high -->`, default: `medium`). Capture `startingCommit` via `git rev-parse HEAD`, as the full 40-character sha. Write `autopilot-state.json` (schemaVersion: 5, currentState: "ASSESS", currentPhase: 0) with one `phases[]` entry per phase, in spec order, in the shape "Session state" below gives.
6. Flags: `--fast` → `rigorLevel: "fast"`. `--thorough` → `rigorLevel: "thorough"`. `--review-plans` → `reviewPlans: true`. Both flags together → reject with error.
7. Call `gather_context({ path, skill: "harness-autopilot", session: slug, include: ["state", "learnings", "handoff", "graph", "businessKnowledge", "sessions", "validation", "autonomy"] })`.
8. → ASSESS.

**Session state.** This is the part of `autopilot-state.json` that code reads (types `AutopilotSessionState` and `AutopilotPhaseEntry` in `@harness-engineering/types`, schema `AutopilotSessionStateSchema` in `@harness-engineering/core`; the review commands read it once per run, through one reader that applies that schema field by field). INIT writes it for a spec with two phases as:

```json
{
  "schemaVersion": 5,
  "currentState": "ASSESS",
  "currentPhase": 0,
  "startingCommit": "0000000000000000000000000000000000000001",
  "specPath": "docs/changes/security-scanner/proposal.md",
  "phases": [
    {
      "index": 0,
      "name": "Core Scanner",
      "complexity": "low",
      "status": "pending",
      "planPath": null
    },
    {
      "index": 1,
      "name": "Rule Engine",
      "complexity": "high",
      "status": "pending",
      "planPath": null
    }
  ],
  "decisions": []
}
```

- INIT writes each `phases[]` entry as `{ index, name, complexity, status, planPath }`. Fields added later sit beside these and code ignores them. `index` is the entry's 0-based position in the list. `name` is the heading's name without its number, a string, and is required. `complexity` and `status` are strings. `planPath` is a string, or `null` until the plan exists.
- **One number names a phase: its 0-based position in `phases[]`.** `index`, `currentPhase`, the `N` of the review directory `reviews/phase-N/`, the `phase` of a review decision record and `{N}` in every brief, message and path of this skill are that same number. The first phase is phase 0. A spec heading `### Phase 1: Core Scanner` is therefore phase 0: its review directory is `phase-0` and its decisions carry `"phase": 0`. The number in a spec heading is never used as an identifier.
- `startingCommit` is the full 40-character sha. A value that is not one is read as no starting commit, as if the field were absent.
- Never move or delete an entry after INIT: the positions are the identifiers. A phase that is dropped keeps its entry with `status: "skipped"`, and its review is recorded as skipped: a `skipped` decision with `"reason": "dropped"` (Review records, Decision records), so the stamp shows `skipped (dropped)` for it rather than `MISSING`. Any commits the dropped phase made stay on the branch: the next phase review starts at the last reviewed phase head before them, and the final review covers the whole change.
- `harness review-provenance render` takes the reviews the session calls for from this list: `phase-0`, `phase-1` and so on in order, then `final-all`. An entry that states an `index` other than its position (numbered from 1, a duplicate, a string) makes that set unknown: the stamp prints the note `expected reviews unknown (phase entry N states an index other than its 0-based position), so a phase review that never ran is not shown`, where `N` is the position of the wrong entry, and it can then show no `MISSING` phase row (the `final-all` row is always shown: every session calls for a final review). An entry with no string `name` does the same with `(phase entry N is malformed)`. An entry with no `index` is read by its position.

---

### After every dispatch

After every subagent dispatch (planner, task-executor, verifier, integration, reviewers, hooks), read `{sessionDir}/handoff.json` `blockers` and `concerns`.

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

If any blocker starts with `audit-disagreement:`, the subagent hit a self-audit disagreement it could not settle headless (Pause Protocol, Escalation): present both positions from `concerns` to the human in plain text and wait for their choice. This escalation stops at every autonomy level. It is not a failure: it never enters the EXECUTE retry path, and the same unit is never re-dispatched to settle it. Once the human answers, record the answer per the Pause Protocol (Escalation) and resume the state that dispatched the unit, passing the answer to it as context.

_Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->

If any blocker starts with `judgment-fork:`, the subagent reached a judgment fork it could not audit (Pause Protocol, Handing a fork back). Resolve it here as a `judgment` pause per the Pause Protocol, using the options and recommendation from `concerns`. In `trusted` mode, run the self-audit in this session and auto-take only on agreement. Then remove that `judgment-fork:` blocker from `{sessionDir}/handoff.json`, so nothing later (for example the orchestrator) reads it as unresolved, and resume the state that dispatched the unit, passing the decision to it as context. Like a disagreement, it is not a failure and never enters the EXECUTE retry path.

---

### ASSESS

1. Read current phase at `currentPhase`.
2. If `planPath` set and file exists: → APPROVE_PLAN.
3. **Intelligence-enhanced complexity assessment.** Before routing by complexity, refine the annotation with signals from available tools:
   - Run `predict_failures` on the phase domain to check if constraints are trending toward violation — high failure probability suggests upgrading complexity.
   - Run `compute_blast_radius` on files the phase is likely to touch — large blast radius (>15 affected modules) suggests upgrading to `high`.
   - If the orchestrator is running, request intelligence analysis via `POST /api/analyze` with the phase title/description to get CML complexity scores and PESL simulation results. Use CML `structuralComplexity > 0.7` or PESL `riskScore > 0.6` as triggers to upgrade complexity routing.
   - If no orchestrator, the MCP tool signals above are sufficient.
4. Complexity routing:
   - `low`/`medium`: auto-plan via harness-planner → PLAN.
     _Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->
   - `high`: pause with two options: **auto-plan via harness-planner** (recommended: the planner's own forks are marked and audited, and APPROVE_PLAN still applies) → PLAN, as for `low`/`medium`; or **interactive planning**: instruct "Run `/harness:planning` interactively, then re-invoke `/harness:autopilot`." and wait for re-invocation.
5. Update `currentState: "PLAN"`.

---

### PLAN

**Auto-plan (low/medium):** Dispatch harness-planner:

```
subagent_type: "harness-planner"
prompt: "Phase {N}: {name}. Spec: {specPath}. Session: {sessionSlug}. Rigor: {rigorLevel}. Follow harness-planning. Write plan to docs/changes/<topic>/plans/ (topic from specPath; legacy docs/plans/ if spec is outside docs/changes/). Write {sessionDir}/handoff.json when done."
```

On return: read `planPath` from `{sessionDir}/handoff.json`. Complexity override check: `low` + tasks>10 or checkpoints>3 → `"medium"`; tasks>20 or checkpoints>6 → `"high"`. Update state `planPath`. → APPROVE_PLAN.

_Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->
**Interactive plan (high):** Check for plan file at `docs/changes/<topic>/plans/*{phase-name}*` (or legacy `docs/plans/*{phase-name}*`) or `planPath` in handoff. If found: update `planPath` → APPROVE_PLAN. If not: remind and wait.

---

### APPROVE_PLAN

1. Gather: task count, checkpoint count, concerns from `{sessionDir}/handoff.json` (default `[]`).
2. `"fast"` → same signals as `"standard"` (D2: `--fast` reduces checking; it never approves on its own).
3. `"thorough"` → force `shouldPauseForReview = true`.
   _Pause point (ceremony): resolve per the Pause Protocol._ <!-- pause: ceremony -->
4. Signals (any true → pause; all false → auto-approve):
   - `reviewPlans: true`
   - `phase.complexity === "high"`
   - `phase.complexityOverride !== null`
   - Handoff `concerns` non-empty
   - Task count > 15
   - Knowledge gaps: `harness knowledge-pipeline --domain <phase-domain>` reports `totalGaps > 0` and `--fix` was not run during planning
5. **Auto-approve:** emit report (mode, complexity, concerns, task count). Record decision with signal snapshot in `decisions[]`. → EXECUTE.
   _Pause point (ceremony): resolve per the Pause Protocol._ <!-- pause: ceremony -->
6. **Pause:** show triggered signals. Ask "Approve? (yes / revise / skip phase / stop)." Record decision. Route accordingly. If `reviewPlans` is `true`, this approval never auto-resolves: the human asked to see every plan.

---

### EXECUTE

**Pre-dispatch: `before:EXECUTE` hooks.** Resolve `resolveSkillHooks(config, "harness-autopilot", "before:EXECUTE")` and run each hook in order by kind (see Lifecycle skill hooks): a `prompt` hook appends its text to the task-executor brief; a `command` hook runs via the command-runner with the hook env + JSON stdin (cannot-spawn ⇒ hard halt to `.harness/failures.md`; ran-and-non-zero ⇒ a finding, blocking per its policy — surface it before dispatching); a `skill` hook runs as a pre-flight subagent. This is the non-review generality proof: hooks fire at a non-review phase too. Empty/absent ⇒ no-op.

**Pre-dispatch: plan parallelization (standard automatic parallelism).** Before dispatching tasks, decide the safe parallel structure. This is orchestration, not reimplementation — autopilot chooses HOW to dispatch; the persona agents still do the work.

1. Collect the phase's tasks with their `files`, `dependsOn`, and `owns` (from the plan's task headers — `owns` comes from the optional `**Owns:**` line). Call the `plan_parallelization` MCP tool:

   ```json
   {
     "path": "<project-root>",
     "tasks": [{ "id": "task-1", "files": ["..."], "dependsOn": [], "owns": ["src/api/**"] }],
     "depth": 1
   }
   ```

   It returns a `ParallelizationPlan`: `waves[]` (each `{ tasks, severity, firing, analysisLevel }`), `serialized[]`, `cyclic[]`, `narration`, and `ownershipForecast`. Forwarding each task's `owns` lets the cheap deterministic owns-overlap check contribute implicit edges to the wave DAG and surface any overlapping ownership pairs in `ownershipForecast`. Omit `owns` for tasks that declare none — it stays a no-op.

   _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

2. **If `cyclic` is non-empty:** STOP. Surface the cycle and route back to PLAN/APPROVE_PLAN (a dependency cycle is a plan defect). Do not dispatch.

3. **Announce (announce-and-proceed):** emit `narration` verbatim. Do NOT pause here — announcing is not a gate.

4. **Dispatch in dependency order — prerequisites first, then waves in array order:**
   - First, run every task in `serialized` (high-severity-group / cycle-adjacent members) **serially**, one `harness-task-executor` per task, in listed order. These are cross-bucket prerequisites: they MUST complete before any wave that depends on them.
   - Then process `waves` **in array order**. The `waves` array is already topologically sorted (earlier waves are prerequisites of later ones). Do NOT reorder waves and do NOT key dispatch off the `firing` field alone — the Phase-2 cross-bucket cap (a wave depending on a serialized/cyclic task is downgraded to `confirm` and marked "cross-bucket prerequisite gates this wave" in `narration`) is only sound if serialized/cyclic ran first and waves run in order. <!-- not-a-pause: describes wave ordering, not a human ask -->

5. **For each wave, honor its `firing`:**
   - `auto-dispatch` (multi-task): emit that wave's line from `narration`, then dispatch the wave via the **harness-parallel-agents** skill with **worktree-per-unit isolation** per `docs/guides/agent-worktree-patterns.md` ("Worktree-per-Milestone" / "Parallel Agent Work": one worktree per task, sequential commits, squash-merge at integrate). **Announce and proceed — do NOT stop for confirmation.** <!-- not-a-pause: auto-dispatch proceeds without a human -->
     _Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->
   - `confirm`: surface the wave and its `narration` line, then take exactly ONE plain-text confirmation — "Dispatch wave [{tasks}] in parallel? (yes / serial)". `yes` → dispatch via harness-parallel-agents (worktree-per-unit). `serial` or decline → run the wave's tasks serially (`harness-task-executor` each). Record the choice in `decisions[]`.
   - `serialize`, or any single-task wave: run serially via `harness-task-executor`, exactly as today.

6. **Serial fallback is preserved** when a phase has fewer than `minWaveSize` (default 3) independent tasks, when a `confirm` is declined, or when no graph is available and the human does not confirm — honoring the standing "when in doubt, run serially" default. <!-- not-a-pause: describes the fallback after a declined confirm -->

Each dispatched unit (parallel wave or serial task) then follows the existing per-task contract below (state.json per task, checkpoints, retry budget).

Dispatch harness-task-executor:

```
subagent_type: "harness-task-executor"
prompt: "Phase {N}: {name}. Plan: {planPath}. Session: {sessionSlug}. Rigor: {rigorLevel}. Update {sessionDir}/state.json per task. Write {sessionDir}/handoff.json when done or blocked."
```

**Checkpoints:**

_Pause point (ceremony): resolve per the Pause Protocol._ <!-- pause: ceremony -->

- `[checkpoint:human-verify]` → show output, confirm, resume.

_Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->

- `[checkpoint:decision]` → present options, record choice, resume.

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- `[checkpoint:human-action]` → instruct user, wait for confirmation, resume.

After each passing checkpoint: `commitAtCheckpoint()`.

**Outcome:** All tasks complete → VERIFY. A handoff blocker starting `audit-disagreement:` or `judgment-fork:` is not a task failure; handle it per After every dispatch. Task fails → retry logic:

- Attempt 1: read error, apply obvious fix, re-dispatch for failed task.
- Attempt 2: expand context — read related files, check `learnings.md`, re-dispatch.
- Attempt 3: full context — test output, imports, plan instructions, re-dispatch.
  _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
- Budget exhausted: recovery commit (`[autopilot][recovery]` prefix in message), record in `.harness/failures.md`. **Fire `on:failure` hooks** — `resolveSkillHooks(config, "harness-autopilot", "on:failure")` — passing the hook context with `HARNESS_FAILURE_REASON` set to the failure summary (a `command` hook e.g. `scripts/notify.sh` is the natural use; these are advisory and never block the failure path). Then ask: "fix manually and continue / revise plan / stop." The same `on:failure` fan-out runs whenever autopilot writes a hard-halt/failure to `.harness/failures.md` (e.g. an unresolvable review hook).

---

### VERIFY

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- `"fast"`: run `harness validate`. Pass → INTEGRATE. Fail → surface to user.
- `"standard"`/`"thorough"`: dispatch harness-verifier:
  ```
  subagent_type: "harness-verifier"
  prompt: "Phase {N}: {name}. Session: {sessionSlug}. Rigor: {rigorLevel}. Verify and report pass/fail with findings."
  ```
  _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
  Pass → INTEGRATE. Fail → ask "fix / stop." Verification is never skipped. `fix`: re-enter EXECUTE (retry budget resets).

---

### INTEGRATE

1. Resolve tier: `max(plan.integrationTier, derived-from-execution)`. If tier escalated: notify human with "Tier escalated from `{planned}` to `{derived}`: {reason}."
2. Dispatch harness-integration skill:
   ```
   subagent_type: "harness-verifier"
   prompt: "Phase {N}: {name}. Session: {sessionSlug}. Tier: {tier}.
            Plan: {planPath}. Verify integration per harness-integration skill."
   ```
3. **Rigor interaction:**
   - `"fast"`: WIRE sub-phase only, no ADR drafting.
   - `"standard"`: Full tier-appropriate checks (WIRE + MATERIALIZE + UPDATE per tier).
   - `"thorough"`: Full checks + human reviews every ADR draft + force knowledge graph verification.
4. Pass → REVIEW.
   _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
5. Fail → report incomplete items. Ask "fix / skip integration / stop":
   - **fix:** re-enter EXECUTE with integration-specific fix tasks, then re-VERIFY, re-INTEGRATE. Retry budget resets.
   - **skip:** record decision in `decisions[]`, proceed to REVIEW (human override).
   - **stop:** save state and exit.

---

### Review records

REVIEW and FINAL_REVIEW share the rules in this section. The fields of the receipt and of a findings file, and every failure code of the gate, are defined in harness-code-review, "Review Receipt".

**Who writes what.** Every reviewer brief names the review directory, the moment and the reviewed head. A dispatched reviewer writes only its own findings file. The session that dispatched it (this one) writes `receipt.json`, runs the gate and records attribution; harness-code-review states the same rule for the reviewer's side. For a `light` review the dispatched reviewer runs harness-code-review Phase 2 (MECHANICAL) and Phase 3 (CONTEXT) itself. For a `full` review this session runs Phases 2, 3 and 3.5 once and hands each reviewer its context bundle. Every dispatched reviewer lists in `examinedFiles` only files that `git diff --name-only --no-renames -z {base}..{head}` prints (with `-z` git prints a path with a non-ASCII character as it is, not quoted, which is the form the gate compares), and validates its own findings file before it returns with `harness check-review-receipt --findings {file} --base {base} --head {head}` (harness-code-review, "Reviewer findings files", says what it checks and prints), so a slip in the file is caught by the reviewer that made it and not by the receipt gate. The reviewer corrects its file only for a code about the file's content; for `HEAD_MISMATCH`, `WORKTREE_DIRTY`, `EMPTY_DIFF`, `DIFF_UNRESOLVED` or any other code that is not about the file's content it edits nothing and reports the code to this session, which fixes the range or the tree (Clean tree; REVIEW step 1; FINAL_REVIEW step 2) and dispatches the reviewer again.

**Mechanical phase and its hook point.** harness-code-review Phase 2 has a hook point of its own, `after:mechanical`. Phase 2 runs in this session for a `full` review and in the dispatched reviewer for a `light` one, but the project's configured `skillHooks` for `harness-code-review` at `after:mechanical` are run by this session, the one that orchestrates the review, for both tiers: a dispatched reviewer cannot dispatch, so a `light` reviewer never runs them (its brief says so). Run them over `{base}..{head}` as harness-code-review describes, after the mechanical checks pass. Their output goes to `hook-<hook name>.json` in the review directory, and their findings stay outside the receipt and its `blocking` and `advisory` counts, as every hook's do; for a `full` review they also join the mechanical exclusion set. The craft domains that harness-code-review auto-wires at `after:mechanical` do **not** run there under autopilot: autopilot is the host of the review, so craft resolves once, at REVIEW step 5 (`after:REVIEW`) or at FINAL_REVIEW (`after:FINAL_REVIEW`), and its output goes to `hook-<hook name>.json` in the review directory and to the craft denominator. Never resolve craft at both points for one review. The canary detectors follow the same rule: they run once, at `after:REVIEW` or `after:FINAL_REVIEW`, and never also at `after:mechanical`.

**Clean tree.** A review reads the working tree, but its receipt is bound to one commit. Before step 1 of REVIEW and of FINAL_REVIEW, commit or discard every change to a tracked file: `git status --porcelain --untracked-files=no` must print nothing. The gate fails `WORKTREE_DIRTY` when tracked files differ from HEAD, and so does each reviewer's self-check with `--base` and `--head`. Untracked files, such as the review directory, do not count.

**Findings files.** Each is `{ schemaVersion: 1, reviewerId, base, head, examinedFiles, findings }`. `head` is the 40-character sha of the commit the reviewer read and must equal the receipt's `diff.head`: a file without it is invalid (`FINDINGS_FILE_INVALID`) and a file written at another head fails `FINDINGS_HEAD_MISMATCH`. `base` is the 40-character sha of the range's base the brief gave, and must equal the receipt's `diff.base`: a file without it is invalid, and a file written for another range fails `FINDINGS_BASE_MISMATCH`, so a review over a narrower range cannot pass by rewriting the receipt's base. Give every brief `{base}` and `{head}` as resolved shas, never as the word `HEAD`. Finding ids are unique across the whole review (`DUPLICATE_FINDING_ID` otherwise), so every brief tells its reviewer to start each id with its reviewer id.

**Security and adversarial briefs.** Before dispatching the `security` reviewer and, when the calibration activates it, the `adversarial` reviewer, read `THREAT_MODEL.md` at the repository top level. When it exists, paste its text into both briefs under the line `Threat model:`; when it does not, write `Threat model: none (no THREAT_MODEL.md at the repository top level)` and dispatch anyway: its absence never blocks a review. Both briefs say that an attack outside the stated threat model is recorded as a `suggestion` whose title begins `Documented limit:`, never as a blocking finding. The `security` brief adds the rules of harness-code-review, "Threat model and exploit proof": every finding names its attacker (`outside-contributor`, `third-party-repository`, `compromised-dependency`, `other-tenant`, `local-user`, `malicious-session` or `honest-mistake`); No exploit, no blocking finding: a `critical` or `important` finding carries `exploit: { attacker, steps, observed, reproduction? }`, from a probe or a throwaway repository run against the built artifact with its actual output recorded as `observed`, never sending anything to an external service and never touching the real repository; without one it is a `suggestion` at most, titled `Unproven: …`, and its self-check and the gate fail `SECURITY_FINDING_UNPROVEN`. The `adversarial` brief asks for the same `exploit` on its abuse-case findings; the gate does not check them, and the human weighs a blocking abuse case without one as unproven. Probe isolation, in both the `security` and the `adversarial` brief: every probe runs in a scrubbed environment (`env -i PATH="$PATH" HOME="$SCRATCH" TMPDIR="$SCRATCH/tmp" GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1`, `$SCRATCH` and `$SCRATCH/tmp` created fresh under the session's scratch directory, no token, API key or `SSH_AUTH_SOCK`) and offline where the platform allows (the sandbox inside `env -i`), because for an `outside-contributor` PR the code it triggers is the attacker's. The scrub removes environment-carried credentials only: files and the keychain stay readable by the user's uid, and writes outside the scratch directory are not prevented (harness-code-review, Probe isolation, shows how to narrow that). This is instructed, not enforced (ADR 0141).

**Counts.** The receipt's `blocking` and `advisory` are counted over the reviewer findings files as written: every finding counts once, `critical` and `important` are blocking, `suggestion` is advisory, and nothing is merged by file or line. VALIDATE and DEDUP shape the report this session presents. They never edit a findings file, never change these counts and never clear a blocking finding on their own: **every blocking finding a reviewer file holds is fixed, overridden by the human, or dismissed by a recorded decision** (Decision records, below), including one VALIDATE judged a false positive (it is proposed for dismissal, never dropped). So the receipt and the stamp can show a blocking finding that the validated list no longer holds; a `dismissed` decision is what explains the difference. The attribution log leaves such a finding out when it is recorded after the dismissal (REVIEW step 7) and logs only how many were left out. The receipt's `blocking` is the number to decide on, at REVIEW steps 7 and 8 and at FINAL_REVIEW steps 4 and 5.

**Hook findings.** The findings of an `after:REVIEW` or `after:FINAL_REVIEW` hook (a canary detector, a craft domain, a configured `skillHooks` entry) are written to their own `hook-<hook name>.json` file in the review directory. A hook file is not a reviewer findings file: it is never listed in the receipt's `reviewers`, its findings are never in the receipt's `blocking` or `advisory`, and the gate, the stamp's Blocking column and the attribution log never read it. A hook finding still blocks per that hook's own policy, in the fix-or-override question at the end of the review state. The human sees a blocking hook finding in the review report printed before that question and in the PHASE_COMPLETE or DONE summary; on the PR it appears only if it was overridden, as the `findings` decision in the stamp's Override column, so name the hook and its findings in that decision's `rationale`. Craft findings are advisory and never block.

**Fix rounds.** A review that runs again for the same phase, or again as the final review, after a fix commit is a new round at a new head. The round of a review is 1 + the number of `round-R/` archives in its review directory (`R` a positive integer without leading zeros), and nothing else: not whether the directory holds a receipt now. Only a fix commit starts a new round. A review run again at the same head (after a crash, to rewrite the receipt's counts, or as a `re-run` after a failed gate) stays in its round: it archives nothing, and its reviewers and this session overwrite that round's files. Before dispatching:

1. If the review directory holds a `.round-*.partial` staging directory, an archive was interrupted: before anything else, whether or not the directory holds a `receipt.json`, run `harness check-review-receipt --archive-round {review directory}`, which completes or undoes it (below). Then, if the review directory holds a `receipt.json` and HEAD is not that receipt's `diff.head`, the round it records has ended: archive it with `harness check-review-receipt --archive-round {review directory}`. Archive only after a round wrote a receipt. The command moves every regular file directly in the directory (`receipt.json`, every reviewer file, every `hook-*.json`) into `round-R/`, where `R` is 1 + the rounds already archived, and prints `archived round R into round-R/; the next review is round R+1` (`--json`: `{ ok, archived, next }`). It moves the files into a staging directory first and renames that to `round-R/` in one step, moving `receipt.json` last. An error moves the files back, so the round is archived whole or not at all. An interruption (the session dies mid-archive) leaves the staging directory `.round-R.partial`: the gate fails `ROUND_ARCHIVE_INTERRUPTED` while it exists, and the next `--archive-round` finishes the archive (`completed an interrupted archive of round R`, when the staging directory holds the receipt and every findings file it names; it is archived as round R even when files have been written into the review directory since, and those stay there: a receipt among them was written as the wrong round, so rewrite it with the next round the command printed, as **rewrite receipt** does) or moves its files back and then archives. It refuses, exit 1, when the directory holds no `receipt.json` (a round that wrote no receipt is not a round), when that receipt is not a readable review receipt or not a regular file, when it names a findings file that is not a regular file directly in the directory (the archive moves only those), when a staging directory is not the next archive's, holds a receipt that is unreadable or lacks a findings file it names, or (holding no receipt) holds a file the review directory also holds (the staged copy is the ended round's, the other a newer attempt's: stop for the human), when HEAD is still the head it reviewed (a fix round needs a fix commit), when the path is not a review directory (`phase-N` or `final-all` under `.harness/sessions/<slug>/reviews/`, or a directory directly under `.harness/reviews/`), and when the archives present are not numbered `round-1` to `round-(R-1)`. When it refuses the ended round's receipt as unreadable (also after undoing an interrupted archive), rewrite that `receipt.json` from the round's findings files at the head they record (as **rewrite receipt** does), then run `--archive-round` again; stop for the human only if that is impossible, and never delete it. Every other refusal stops for the human. Never move files into an archive by hand, never name a file in one as a `findingsPath`, and never put one beside the review directory: an entry of `reviews/` named `phase-…` is read as a review of its own.
2. Dispatch **every** required reviewer again at the new head, with the same briefs, carrying no finding from the round before. A reviewer whose findings were all fixed still runs. No file of the round before is reused: its `head` is the old commit, and the gate fails it (`FINDINGS_HEAD_MISMATCH`).
3. Write the new receipt with `"round"` set to the next round the command printed (1 + the archives) and `"priorRounds"` listing every archived round once: `{ "round": r, "head": "<diff.head of round-r/receipt.json>", "blocking": <the blocking findings in round-r's findings files> }`, counting each file once (when one of them cannot be read, the `blocking` of `round-r/receipt.json`). The gate checks both against the archives beside the receipt, recounting each archived round's blocking findings from its findings files the same way: archives not numbered `round-1` to `round-n`, or a `round` other than 1 + the archives, fail `ROUND_MISMATCH`; a `priorRounds` that does not list exactly the archived rounds with their own receipts' heads and their findings files' blocking counts fails `PRIOR_ROUNDS_MISMATCH` (as does an archive with no readable `receipt.json`); and a round after the first whose `diff.head` is the head the round before it reviewed fails `ROUND_SAME_HEAD`. The stamp keeps the earlier totals in its Blocking column (`0; round 2; round 1: 3 blocking`).

An attempt that wrote no receipt is not a round: a failed mechanical phase, and a stop or a crash after the archive and before the receipt is written, leave the round number where it was, because it is counted from the archives. Archive nothing for such an attempt (with no `receipt.json` there is nothing to archive, and the command refuses), except that a `.round-*.partial` in the review directory means a crash interrupted an archive: run `--archive-round` then, as step 1 says, and it completes or undoes that archive whether or not a `receipt.json` is there: the review that follows has the same round, and every required reviewer it dispatches rewrites any file the attempt left. A decision of an earlier round therefore never applies to the new receipt: it carries the earlier round's number.

`{base}` stays the same between the rounds of a phase review. For the final review, resolve it again (FINAL_REVIEW step 2): it is the merge base in every round, so a round after a fix reads the whole change again and never the fix alone. A review decision taken in round `R` carries `"round": R` (Decision records, below).

**Decision records.** `harness review-provenance render` reads review decisions out of `decisions[]` in `autopilot-state.json` with a typed parser (`ReviewDecisionRecordSchema`, from `@harness-engineering/core`), keyed by the review they belong to and by its round. There are four kinds. Write each in exactly this shape.

A failed receipt gate that the human overrode:

```json
{
  "state": "REVIEW",
  "phase": 0,
  "round": 1,
  "kind": "gate",
  "codes": ["FINDINGS_FILE_MISSING"],
  "rationale": "why the human accepted the failed gate",
  "decidedBy": "human"
}
```

Blocking findings that the human chose to ship with:

```json
{
  "state": "FINAL_REVIEW",
  "round": 2,
  "kind": "findings",
  "rationale": "which findings were overridden, and why",
  "decidedBy": "human"
}
```

Blocking findings that were set aside without a fix:

```json
{
  "state": "REVIEW",
  "phase": 1,
  "round": 1,
  "kind": "dismissed",
  "findingIds": ["bug-empty-input"],
  "rationale": "why they do not apply",
  "decidedBy": "human"
}
```

A review that was not run: its range changed no files (`"reason": "empty"`, with `head`, the commit the range was found empty at), or its phase was dropped from the plan (`"reason": "dropped"`, no `head`):

```json
{
  "state": "REVIEW",
  "phase": 1,
  "round": 1,
  "kind": "skipped",
  "reason": "empty",
  "head": "9f1c2ab0d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8",
  "rationale": "the phase changed no files: git diff --name-only printed nothing",
  "decidedBy": "unaudited"
}
```

- `state` is `REVIEW` or `FINAL_REVIEW`. `phase` is required for `REVIEW` and is the phase's 0-based position in `phases[]`, the same number as the `N` of its review directory (INIT, Session state): the record belongs to the review `phase-N`. A decision for the first phase carries `"phase": 0`. A `FINAL_REVIEW` record belongs to `final-all`.
- `round` is the round of the review the decision was taken in: 1 + the `round-R/` archives in its review directory, which is the receipt's `round` when it has one that passed the round check. Write it on every record. A decision applies only to the receipt of its own round: an override or a dismissal taken in round 1 does nothing to the round 2 receipt, even for the same failure code or the same finding id. A record with no `round` is read as round 1, so one taken in a fix round and written without it applies to nothing. The stamp picks a row's decisions by the round the gate counts from the archives, never by the `round` the receipt states, so a receipt that misstates its round fails `ROUND_MISMATCH` and still shows the decisions of its real round.
- `rationale` is a non-empty string for every kind.
- `codes` (kind `gate`) lists every failure code the gate raised, each spelled as the gate prints it. The stamp marks a failed gate `(overridden)` only when every code it fails with at render time is in the `codes` of a `gate` record for that review and round; an override taken for one failure does not cover another raised later.
- `findingIds` (kind `dismissed`) lists the ids of the findings as the reviewer files hold them.
- `reason` (kind `skipped`) is `empty` or `dropped`; only a phase is dropped, and a `FINAL_REVIEW` record with `"reason": "dropped"` is unreadable. `head` (kind `skipped`, optional) is the full 40-character sha the range was found empty at. The stamp recomputes an `empty` skip's range at that head (a phase from the base the gate would demand of it there, the final review from the final base there): `skipped (empty)` when it lists no file, `skipped (empty; range not empty)` when it does, `skipped (empty; unverified)` when there is no `head` or git cannot say; for the final review it counts the commits after that head only on a `skipped (empty)` row. A `skipped` record of a review that has no receipt makes its row one of those or `skipped (dropped)`; a review that does have a receipt shows the receipt, and the record is only listed in its Override cell.
- `decidedBy` says who took the decision, and every record this skill writes carries it: `"human"` when the human answered the question, `"audited"` when, in trusted mode, the blind-then-refute self-audit of the Pause Protocol ran, agreed with the recommendation, and `record_auto_decision` recorded it with audit status `agreed`, and `"unaudited"` when an agent took it with no audit. This skill writes only `human` and `audited`, and `audited` only for a dismissal (the next paragraphs say when); a `gate` or `findings` override is always the human's. The one exception is a `skipped` record: a review skipped as empty is recorded `"decidedBy": "unaudited"`, because git, not a judgment, found the range empty, and a phase dropped at the human's request is recorded `"decidedBy": "human"`. A `decidedBy` of any other value, `unknown` included, makes the record unreadable. A record with no `decidedBy` key at all (written before the field existed) that is otherwise valid is read, as decided by `unknown`: the stamp writes `(decider unknown)` after it, flags it in the Blocking column (`, 1 decider unknown`) and counts it in the note `decision provenance unknown: N review decisions were recorded without decidedBy`. The stamp writes the decider after every decision, `(human)`, `(audited)` or `(unaudited)`, and flags in the Blocking column the dismissed findings whose dismissal is `unaudited` (`2 (1 dismissed, 1 unaudited)`).
- The reader keeps only these fields. Others (`chosen`, `at`) may be added; they are never read and never reach the stamp or its JSON. A `fix`, `re-run` or `stop` choice, a `run light` demotion (REVIEW step 3) and DONE's `ship unreviewed` are not review decisions: record them with none of the three kinds and without `chosen: "override"`.
- A record that does not match cannot be read. That includes the shape earlier versions of this skill wrote (`{ chosen: "override", question }` with no `kind`), a `decidedBy` other than the three values, a `gate` record with no `codes`, a `dismissed` record with no `findingIds`, an empty `rationale`, a `REVIEW` record with no `phase`, a `codes` entry that is not one of the gate's failure codes (`HEAD_MISSMATCH`), and a `round` that is not a positive integer. The stamp then prints `overrides could not be read from autopilot-state.json` and shows `unknown`, not `none`, in the Override column of every review that has no readable decision, a row with no receipt (`MISSING`, `receipt missing`) included. A review that does have readable decisions shows them after `unknown, at least` (`unknown, at least 1 override, 0 dismissals: …`): the unreadable record could be one of its own, so its counts are floors.
- A record that parses and belongs to no review is an orphan, and the stamp says so in a note under the table. A decision whose `phase` names no review of the session (`"phase": 1` written for the first phase of a one-phase session, because the spec heading said "Phase 1") prints `orphan decision: 1 recorded for phase-1, which is not a review of this session` (the number is how many such records there are), and the row it was meant for shows no decision. A record that carries one of the three kinds under a state other than `REVIEW` or `FINAL_REVIEW` prints `orphan decision: kind dismissed recorded under state DONE, which is not a review state`. A decision for a review the session calls for that has not run yet is not an orphan. When the reviews the session calls for are unknown (a note under the table says why), a decision for a review that has no directory is not called an orphan either: the stamp prints `decision without a row: N recorded for phase-N, which has no review directory; whether the session calls for that review is unknown`.
- A decision of another round than the receipt's is counted in the Override column (`1 from other rounds`) and is not written out.

**Every blocking finding in a reviewer file ends one of three ways** before its review state is left: it is sent to fix (and the next round reads the fix), it is covered by a `findings` decision, or it is named in a `dismissed` decision. The finding still counts: the stamp shows it as `3 (2 dismissed)` in the Blocking column and as `dismissed <ids> (<decider>): <rationale>` in the Override column. A blocking count with no fix round, no `findings` decision and no dismissal beside it is a finding nobody accounted for.

_Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->

**A dismissal is a decision, and this session does not take it alone.** VALIDATE and DEDUP only _propose_: each `critical` or `important` finding they discard, downgrade or drop, and each one this session would otherwise leave out of the fix, is a proposed dismissal. Setting it aside is a `judgment` pause (REVIEW step 7, FINAL_REVIEW step 4): one question that lists every proposed dismissal with its id, severity, file, title and the reason for setting it aside, and states a recommendation for each (dismiss, or keep as blocking). In supervised mode the human answers. In trusted mode a dismissal is taken without the human only when the blind-then-refute self-audit actually ran and agreed and `record_auto_decision` returned `recorded: true` with audit status `agreed`; such a record carries `decidedBy: "audited"`. In every other case the question goes to the human, at every autonomy level, and the answer is recorded with `decidedBy: "human"`: when the audit disagreed or raised a blocking objection, when this session cannot spawn the auditor (its tool list has no subagent-spawning tool), when audit is off, and when `record_auto_decision` refused the entry. The Pause Protocol's audit statuses `unavailable` and `off` let some other judgment forks proceed; they never let a dismissal of a blocking finding proceed, because neither is an audit that agreed. A dismissal is never written as `unaudited`. For each finding the answer dismisses, record one `dismissed` decision with its `findingIds`, the reason as `rationale`, the round of the review and `decidedBy`. A finding the answer keeps is blocking in the fix-or-override question. No `dismissed` record is written before the question is answered, and running out of fix attempts is never a reason to dismiss.

**What the stamp prints.** `harness review-provenance render --session <slug>` prints one row for every review the session calls for and one for every review directory that exists, phases in order and then `final-all`. It reads `autopilot-state.json` once, and that one reading gives the expected reviews, the decisions and the starting commit every row is gated with. A review directory is named `phase-N` (N without leading zeros: `phase-01` and `phase-2b` are not review directories) or `final-all`; any other entry under `reviews/` gets no row and is counted in the note `entries under reviews/ that are not review directories, skipped: N`. Its cells have fixed forms:

- **Rows without a review.** A review the session calls for that has no directory is a `MISSING` row. A review directory without a readable receipt is a row too, with the Gate cell `receipt missing` (no `receipt.json`), `receipt invalid` (JSON that is not a receipt), `receipt unreadable (<reason>)`, `receipt outside repository` (the receipt is in another git repository than the one the stamp runs in) or `receipt outside project`. A review with no receipt that a `skipped` decision covers is `skipped (empty)`, `skipped (empty; range not empty)`, `skipped (empty; unverified)` or `skipped (dropped)` instead of `MISSING` or `receipt missing`. None of these rows counts as reviewed. Such a row still shows the review's decisions: its Override cell is `-` when the decisions were read and none names the review, `unknown` when they could not be read, and otherwise the counts and decisions below: of round 1 + the `round-R/` archives in its directory, with the rest counted `from other rounds`, when there are archives, else over every round (nothing says which round it is). Its Gate cell ends ` (overridden)` when a `gate` decision recorded for that review lists the code the row fails with: `RECEIPT_MISSING` for `MISSING` and `receipt missing`, `RECEIPT_INVALID` for `receipt invalid` and `receipt unreadable (<reason>)`, `RECEIPT_OUTSIDE_REPO` for `receipt outside repository`, `GATE_ERROR` for `receipt outside project` (`MISSING (overridden)`). A `skipped` row has no gate to override.
- **Gate.** `pass at <sha>`, `FAIL: <codes>` or `FAIL: <codes> (overridden)`, with at most six codes and then `, +M more`. On the `final-all` row each of the three forms is followed by `, +N commits not reviewed` when commits follow the reviewed head, on a passing row, a failing row and an overridden row alike, and by `, +? commits not reviewed (count unavailable)` when git could not count them. A `final-all` row without a receipt that was read (`MISSING`, `receipt …`, overridden or not, `skipped (…)`) ends the same way, counting from the base the final gate would demand at HEAD, the merge base with the default branch or else `startingCommit` (`receipt missing (overridden), +3 commits not reviewed`), from the `head` its `skipped` decision recorded only on a `skipped (empty)` row, and with `(count unavailable)` when no base is known.
- **Diff.** The range, then `(base: starting-commit)` when the receipt declares it, then a gap. A phase's base is compared with the base the gate demands of it, by the rule of REVIEW step 1: the head of the nearest earlier phase with a usable receipt (a `MISSING` row, a row without a readable receipt, a receipt that is not a valid phase receipt and one whose head a rebase took off the branch are passed over, not a reset): a different base shows `(gap: base is not the head phase-N reviewed)`, N being that earlier phase. When no earlier phase has a usable receipt, the base is compared with `startingCommit`, whatever the phase's number: a different base shows `(gap: base is not the session starting commit)`. A gap is why that row's gate fails `PHASE_BASE_MISMATCH`; a row whose gate fails `PHASE_BASE_UNKNOWN` shows no gap.
- **Blocking.** `3`, `3 (2 dismissed)`, with `, 1 unaudited` and `, 1 decider unknown` inside the parentheses when dismissals of those deciders cover blocking findings, then `; round 2; round 1: 3 blocking` after a fix round. `at least 3; not loaded: bug` when a reviewer's findings file did not load, so the count is a floor.
- **Override.** `none`, `unknown`, or the counts first (`, 1 skip` after the dismissals for a `skipped` record, and the whole prefixed `unknown, at least` when a decision of the session could not be read) and then the decisions of the receipt's round, each followed by its decider (`skipped (empty) (unaudited): <rationale>` for a skip): `2 overrides, 1 dismissal: gate (REQUIRED_REVIEWER_NOT_RUN) (human): <rationale>; findings (human): <rationale>; dismissed bug-help-text (audited): <rationale>`. Decisions of other rounds are counted and not written out: `0 overrides, 1 dismissal, 1 from other rounds: dismissed bug-empty-input (human): <rationale>`. At most six decisions are written, then `; +N more`; a rationale longer than 120 characters ends with `…`. The counts are never cut, so the number of overrides and dismissals is always on the stamp.
- **Free text** (a rationale, a finding id) is made inert before it is printed, so it cannot add markup, a URL, a mention, a `#` or `GH-` issue reference or math to a PR body (a bare run of 7 to 40 hex characters and a repository's own autolink reference such as `ABC-123` are left as written, and GitHub may still link them): invisible and control characters are removed, `#` and `GH-` before a digit get a space after them, `@` becomes `(at)`, and `$`, `;`, the backtick and the markup characters are written as numeric character references (`;` because it separates the decisions of the Override cell). The guide `docs/guides/review-provenance.md` lists every rule.
- **Notes** under the table say what the table cannot show: an orphan decision, a decision for a review with no row when the expected reviews are unknown, decisions that could not be read, decisions recorded without `decidedBy`, a phase list the expected reviews could not be taken from, entries under `reviews/` that are not review directories.

A stamp read back out of a PR body (by `harness pre-merge-brief` and by `harness review-attribution record`) is unauthenticated: anyone who can edit the body can write any stamp, so it is shown as stated, never as verified. The reader is best effort and does not render the page. It looks for the opening marker on a line of its own after an empty line (or at the very start), the heading `### Review provenance` on the next line, the table under it and then its notes, and the closing marker on a line of its own after an empty line, none of it inside an HTML comment, a code block or a raw HTML block. A marker anywhere else (in a paragraph, a list item, a quote, a link reference definition) is text, and so is anything inside the markers that is not the table or its notes, or is indented four or more columns. It fails closed on the constructs it knows: when `<details` or `</details` appears anywhere before the body's last marker (GitHub shows a `<details>` collapsed; a code span, a comment or a code block counts too), or there an HTML comment opener shares its line with a backtick, leaves a comment open without starting its line or reopens one after a `-->`, a line starts with `<noscript`, `<template`, `<select` or `<rp`, an HTML block (a block tag, or a tag alone on its line) holds a line that opens a fence, a raw HTML block or a comment, or a fence sits in a list item or a quote that may end before it, the body is read as ambiguous and no stamp in it is read. A body crafted to show one stamp and hide another is not caught in every form; that is forging, which the stamp being unauthenticated already allows in plain view. A body that shows two or more stamps is read as conflicting and none is read, and a body over 262144 characters is not read. Each of the three is a state of its own, never "no stamp" and never a pass. Place the command's output in the body as printed, once, with an empty line above and below it, never inside `<details>` and with no `<details>` above it.

**Retry.** After a failed receipt gate, `re-run` acts on every failure code as this table says. Four actions: **re-run all** (fix what the row names, then dispatch every required reviewer again over the corrected range, as Fix rounds says; each findings file records the base and head it was written for, so none from the old range is kept), **re-run named** (dispatch again only the reviewers the failures name, HEAD unchanged), **rewrite receipt** (write `receipt.json` again from the findings files as they stand, changing no finding and no file) and **stop for the human** (no action repairs it: report it and offer `override` or `stop` only). When the failures call for different actions, take the widest: stop for the human, then re-run all, then re-run named, then rewrite receipt; and when HEAD has moved since the review, re-run all whatever the codes, as a fix round (Fix rounds: archive the ended round first). After any action, rewrite the receipt and gate it again. No action changes `tier`, `moment`, a reviewer's `required`, `coldContext`, `priorFindingsSupplied` or the range to make a failing receipt pass.

| Code                         | Action                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `RECEIPT_MISSING`            | rewrite receipt (no reviewer file either: re-run all)                                                                                                                                                                                                                                                                                                                                                              |
| `RECEIPT_INVALID`            | rewrite receipt                                                                                                                                                                                                                                                                                                                                                                                                    |
| `RECEIPT_OUTSIDE_REPO`       | run the gate again from the worktree that holds the receipt; nothing is rewritten                                                                                                                                                                                                                                                                                                                                  |
| `GATE_ERROR`                 | correct the tool call (`path`, `receipt`, `moment`) and gate again; if the tool threw, stop for the human                                                                                                                                                                                                                                                                                                          |
| `MOMENT_MISMATCH`            | re-run all, with briefs that name the moment the directory states                                                                                                                                                                                                                                                                                                                                                  |
| `MOMENT_UNKNOWN`             | re-run all in the session review directory (`phase-{N}` or `final-all`)                                                                                                                                                                                                                                                                                                                                            |
| `HEAD_MISMATCH`              | re-run all at the current HEAD                                                                                                                                                                                                                                                                                                                                                                                     |
| `WORKTREE_DIRTY`             | commit or discard every change to a tracked file (Clean tree), then re-run all                                                                                                                                                                                                                                                                                                                                     |
| `REQUIRED_REVIEWER_NOT_RUN`  | re-run named                                                                                                                                                                                                                                                                                                                                                                                                       |
| `CORE_REVIEWER_MISSING`      | stop for the human (a `full` roster without a core reviewer is not repaired by adding a record)                                                                                                                                                                                                                                                                                                                    |
| `LIGHT_TIER_ROSTER`          | stop for the human                                                                                                                                                                                                                                                                                                                                                                                                 |
| `TIER_DEMOTED`               | rewrite receipt with `demotion` when the demotion was decided (REVIEW step 3); otherwise stop for the human                                                                                                                                                                                                                                                                                                        |
| `DUPLICATE_REVIEWER`         | rewrite receipt, one record per reviewer                                                                                                                                                                                                                                                                                                                                                                           |
| `UNKNOWN_REVIEWER`           | rewrite receipt without the record (an id that is no reviewer, such as `learnings`, has no reviewer record)                                                                                                                                                                                                                                                                                                        |
| `FINAL_NOT_FULL`             | stop for the human (this session cannot run `full`)                                                                                                                                                                                                                                                                                                                                                                |
| `FINAL_NOT_COLD`             | re-run all, with cold briefs                                                                                                                                                                                                                                                                                                                                                                                       |
| `FINAL_PRIOR_FINDINGS`       | re-run all, with briefs that carry no earlier finding                                                                                                                                                                                                                                                                                                                                                              |
| `FINAL_BASE_NOT_MERGE_BASE`  | resolve the base again (FINAL_REVIEW step 2), then re-run all                                                                                                                                                                                                                                                                                                                                                      |
| `TARGET_UNRESOLVED`          | name a `--target` that resolves (FINAL_REVIEW step 2), then re-run all                                                                                                                                                                                                                                                                                                                                             |
| `TARGET_OWN_BRANCH`          | name the branch this one merges into as `--target` (FINAL_REVIEW step 2), then re-run all                                                                                                                                                                                                                                                                                                                          |
| `STARTING_COMMIT_UNKNOWN`    | record the session's `startingCommit`, resolve the base again, then re-run all                                                                                                                                                                                                                                                                                                                                     |
| `PHASE_BASE_MISMATCH`        | take the phase base again (REVIEW step 1), then re-run all                                                                                                                                                                                                                                                                                                                                                         |
| `PHASE_BASE_UNKNOWN`         | record the new `startingCommit` (REVIEW step 1, After a rebase), then re-run all                                                                                                                                                                                                                                                                                                                                   |
| `ROUND_MISMATCH`             | rewrite receipt with `round` as 1 + the archives; when the archives are not numbered `round-1` to `round-n`, stop for the human                                                                                                                                                                                                                                                                                    |
| `PRIOR_ROUNDS_MISMATCH`      | rewrite receipt with `priorRounds` read from the archives (each one's receipt `diff.head` and its findings files' blocking findings, each file once, or its receipt's `blocking` when one cannot be read); when an archive has no readable receipt, stop for the human                                                                                                                                             |
| `ROUND_SAME_HEAD`            | stop for the human (no fix commit was made, so this is not a fix round; nothing is archived by hand)                                                                                                                                                                                                                                                                                                               |
| `ROUND_ARCHIVE_INTERRUPTED`  | before any other row: run `harness check-review-receipt --archive-round {review directory}` to finish or undo the archive, then gate again; when it undoes the archive and then refuses the ended round's receipt as unreadable, rewrite that receipt at its old head from its findings files and run it again (Fix rounds, step 1); for any other refusal, or when that rewrite is impossible, stop for the human |
| `DIFF_BASE_NOT_ANCESTOR`     | resolve the base again (REVIEW step 1 or FINAL_REVIEW step 2), then re-run all                                                                                                                                                                                                                                                                                                                                     |
| `DIFF_UNRESOLVED`            | stop for the human                                                                                                                                                                                                                                                                                                                                                                                                 |
| `EMPTY_DIFF`                 | no review: skip as empty, as REVIEW step 1 or FINAL_REVIEW step 2 says, with its decision recorded                                                                                                                                                                                                                                                                                                                 |
| `FINDINGS_FILE_MISSING`      | re-run named                                                                                                                                                                                                                                                                                                                                                                                                       |
| `FINDINGS_PATH_INVALID`      | rewrite receipt with `findingsPath` as `<reviewerId>.json`                                                                                                                                                                                                                                                                                                                                                         |
| `FINDINGS_FILE_SHARED`       | rewrite receipt with each reviewer's own `findingsPath`                                                                                                                                                                                                                                                                                                                                                            |
| `FINDINGS_FILE_INVALID`      | re-run named                                                                                                                                                                                                                                                                                                                                                                                                       |
| `FINDINGS_REVIEWER_MISMATCH` | re-run named                                                                                                                                                                                                                                                                                                                                                                                                       |
| `FINDINGS_HEAD_MISMATCH`     | re-run named                                                                                                                                                                                                                                                                                                                                                                                                       |
| `FINDINGS_BASE_MISMATCH`     | re-run named                                                                                                                                                                                                                                                                                                                                                                                                       |
| `EXAMINED_FILES_EMPTY`       | re-run named                                                                                                                                                                                                                                                                                                                                                                                                       |
| `EXAMINED_OUTSIDE_DIFF`      | re-run named                                                                                                                                                                                                                                                                                                                                                                                                       |
| `DUPLICATE_FINDING_ID`       | re-run named: the reviewers whose files hold a repeated id                                                                                                                                                                                                                                                                                                                                                         |
| `SECURITY_FINDING_UNPROVEN`  | re-run named: `security`, which proves each finding the failure names with an exploit or downgrades it to `suggestion`                                                                                                                                                                                                                                                                                             |
| `COUNTS_MISMATCH`            | rewrite receipt                                                                                                                                                                                                                                                                                                                                                                                                    |

---

### REVIEW

**1. Select the tier (computed, not asked).** The phase diff runs from `{base}` to `{head}`: `{base}` is the `diff.head` of the receipt of the nearest earlier phase that has a usable one, passing over a phase that was skipped or whose review wrote no receipt, a receipt that cannot be read or is not a valid phase receipt, and a receipt whose `diff.head` is not an ancestor of HEAD (a rebase rewrote it), and `startingCommit` when no earlier phase has a usable receipt (as for the first phase); `{head}` is `git rev-parse HEAD`. Both are resolved 40-character SHAs. A commit made between two reviewed phases, or by a phase that was never reviewed, is therefore inside the next phase's diff, and the stamp compares the base in the same way and shows any other base as a gap. The gate recomputes this base from the same files: a phase receipt whose `diff.base` is not it fails `PHASE_BASE_MISMATCH`, and when no base can be named (no usable earlier receipt and no `startingCommit`, or a `startingCommit` that is not an ancestor of HEAD) it fails `PHASE_BASE_UNKNOWN`. **After a rebase** (the branch was rebased onto its target, as when the unit below it merged), the old `startingCommit` and the earlier receipts' heads are off the branch: record the new starting commit in `autopilot-state.json`: the merge base with the default branch, or with the target branch of a stacked branch, as the `Review base:` line of `harness review-tier --moment final` (with the same `--target` as FINAL_REVIEW step 2) prints it, a full 40-character sha. The next phase review covers everything since it. In a fix round the base stays and `{head}` is the new HEAD. Run `harness review-tier --base {base} --head {head} --complexity {complexity} --rigor {rigorLevel}` (`{complexity}` is the phase's assessed complexity; add `--pipeline-runner` when the `run_code_review` tool is callable in this session; `--json` prints the result as JSON) and use its output: the tier, its reasons and the backend. The command runs git from the repository top level and reads `review.backend` from the `harness.config.json` at that top level (a `harness.config.json` in a subdirectory, such as an example project's, is not read), so it prints the same tier and backend from any directory of the repository. It gathers the diff, every commit message of `{base}..{head}` and the package entry points itself and applies `selectReviewTier` (from `@harness-engineering/core`). A diff larger than git's output buffer gives `full` with the reason `diff-too-large`, never `light` and never an error. **An empty phase is not reviewed.** When `{base}` equals `{head}`, or `git diff --name-only --no-renames -z {base}..{head}` prints nothing, the phase made no change and there is nothing to review: run no review and write no receipt, record in `decisions[]` a `skipped` decision (Review records, Decision records): `"state": "REVIEW"`, the phase, `"round": 1`, `"kind": "skipped"`, `"reason": "empty"`, `"head": "{head}"`, a `rationale` and `"decidedBy": "unaudited"`; the stamp shows the row as `skipped (empty)`. Then go to PHASE_COMPLETE. The next phase's base is unchanged, because a phase that wrote no receipt is passed over. `harness review-tier` exits 1 on such a range (`changes no files`); that exit is this case, never a range to fix. If the command exits non-zero on a range that does change files, it could not compute a tier (an unresolvable `{base}` or `{head}`, a range git cannot list): do not assume `light`; fix the range and run it again. The rules below describe what the command computes; apply them by hand only when the CLI is unavailable. The phase is `full` when any of these holds, and `light` otherwise:

- the diff, a changed path or any commit message of the range matches at least one risk keyword (harness-code-review `references/risk-keywords.md`). The diff's content is read as text whatever git attributes say, so a file marked `-diff` or `binary` cannot hide a keyword. The command decides which commit-message trailers are left out of the match: identity trailers only, as harness-code-review "Review tier and dispatch" states the rule. Any other trailer is matched like the rest of the message, so a closing `Security: the token check now runs first` line still makes the phase `full`;
- the diff touches a package entry point: `src/index.ts` at a package root, or a file named in a `package.json` `exports`, `main` or `bin` field of the reviewed head (a moved or renamed entry point counts, because its old path is in the diff; a field that points into a build directory, `dist/`, `build/`, `lib/` or `out/`, names its source under `src/` with the same stem, so changing `src/bin/x.ts` behind `./dist/bin/x.js` counts);
- the phase's assessed complexity is `high`;
- `rigorLevel` is `thorough`.

Print the command's `Review tier:` line, for example `Review tier: full (risk-keyword:token, complexity:high)`.

**2. Resolve the backend.** Use the `Review backend:` line of the same command: it reads `review.backend` from the repository top's `harness.config.json`, or from the file the global `-c` option names (default `"agent"`; any other value is an error, exit 1) and resolves it (`resolveReviewBackend`). `"pipeline"` applies to a `full` review only: a `light` review always resolves to the agent backend, a rule `resolveReviewBackend` holds in core, so every caller gets the same answer. For a `full` review the pipeline is used only when the `run_code_review` tool is callable in this session, which the command learns from `--pipeline-runner`; otherwise it prints `agent`, marked `DEGRADED` when the pipeline was configured and no runner resolved: run the agent backend and record `backend: "agent"` in the receipt. When the CLI is unavailable, read the key and apply this rule by hand.

**3. Run the review from this session; do not hand the whole skill to one subagent.** A dispatched reviewer has no way to dispatch reviewers of its own, so the fan-out is issued here. Create `{sessionDir}/reviews/phase-{N}/`, where `{N}` is `currentPhase`, the phase's 0-based position (`phase-0` for the first phase). `Phase {N}` in every prompt and report below is that same 0-based number, matching the review directory; the spec's `### Phase N:` headings are numbered from 1, so the spec's Phase 1 is `Phase 0` and `phase-0` here. If it already holds a `receipt.json` and HEAD is not its `diff.head`, the round that receipt records has ended and this review is a fix round: archive it as Review records, Fix rounds, says before dispatching. At the same head the review stays in that round and overwrites its files. The round of this review is 1 + the `round-R/` archives in the directory. Who writes which file is the one rule in Review records, Who writes what.

- **`light`:** one dispatch.

  ```
  subagent_type: "harness-code-reviewer"
  prompt: "Phase {N}: {name}. Session: {sessionSlug}. Follow harness-code-review in dispatched mode: review-dir {sessionDir}/reviews/phase-{N}/, moment phase, tier light, base {base}, head {head}. Diff: git diff {base}..{head}. Run its Phase 2 (MECHANICAL) and Phase 3 (CONTEXT) yourself, then the compliance and bug-detection passes. Classify every critical or important finding per harness-code-review references/attribution-rubric.md (findingClass, escapedFrom). Write only your findings file, {sessionDir}/reviews/phase-{N}/compliance-bug.json, as { schemaVersion: 1, reviewerId: \"compliance-bug\", base: \"{base}\", head: \"{head}\", examinedFiles, findings }, where examinedFiles lists only files that git diff --name-only --no-renames -z {base}..{head} prints and that you read, and every finding id starts with compliance-bug-. Before you return, run harness check-review-receipt --findings {sessionDir}/reviews/phase-{N}/compliance-bug.json --base {base} --head {head}. If it reports a code about the file's content, correct the file and run it again until it prints PASS. If it reports HEAD_MISMATCH, WORKTREE_DIRTY, EMPTY_DIFF, DIFF_UNRESOLVED or any other code that is not about the file's content, do not edit the file: stop and report the code to the dispatching session. State the result. Run no `skillHooks` of harness-code-review: the dispatching session runs them. If your Phase 2 fails (harness validate, typecheck or tests), write no findings file and return a report whose first line is MECHANICAL FAILED, followed by each failing check. Write no receipt.json, run no receipt gate and record no attribution: the dispatching session does. Report findings (critical / important / suggestion)."
  ```

- **`full`, agent backend:** run harness-code-review Phase 2 (MECHANICAL), Phase 3 (CONTEXT) and Phase 3.5 (CALIBRATE DEPTH) in this session. Then issue one dispatch per reviewer, in parallel: `compliance`, `bug`, `security`, `architecture`, plus each conditional reviewer the calibration activates (`adversarial`, `typescript-strict`, `frontend-races`).

  ```
  subagent_type: "<reviewer persona>"
  prompt: "Phase {N}: {name}. Session: {sessionSlug}. You are the {reviewerId} reviewer ONLY (harness-code-review Phase 4, the {reviewerId} section). Review-dir {sessionDir}/reviews/phase-{N}/, moment phase, base {base}, head {head}. Diff: git diff {base}..{head}. Context: {reviewer context bundle}. Classify every critical or important finding per harness-code-review references/attribution-rubric.md (findingClass, escapedFrom). Write only {sessionDir}/reviews/phase-{N}/{reviewerId}.json as { schemaVersion: 1, reviewerId, base: \"{base}\", head: \"{head}\", examinedFiles, findings }, where base is the base you were given, head is the commit you read, examinedFiles lists only files that git diff --name-only --no-renames -z {base}..{head} prints and that you read, and every finding id starts with {reviewerId}-. Before you return, run harness check-review-receipt --findings {sessionDir}/reviews/phase-{N}/{reviewerId}.json --base {base} --head {head}. If it reports a code about the file's content, correct the file and run it again until it prints PASS. If it reports HEAD_MISMATCH, WORKTREE_DIRTY, EMPTY_DIFF, DIFF_UNRESOLVED or any other code that is not about the file's content, do not edit the file: stop and report the code to the dispatching session. State the result. Run no mechanical check and write no receipt.json. Report findings (critical / important / suggestion)."
  ```

  Personas: `harness-code-reviewer` for `compliance`, `bug` and `architecture`; `harness-security-reviewer` for `security`; `harness-adversarial-reviewer`, `harness-typescript-strict-reviewer` and `harness-frontend-races-reviewer` for the conditional reviewers. For `security` and `adversarial`, add to the brief the threat model and the exploit rules (Review records, Security and adversarial briefs).

- **`full`, pipeline backend:** call `run_code_review` with the phase diff, then write one findings file per reviewer from its findings, as harness-code-review "Review tier and dispatch" describes (every page of findings, grouped by `domain` and `subagent`, with the attribution labels set here). Every required reviewer gets a file, with `findings: []` when its domain returned nothing.

- **This session has no subagent-spawning tool:** it cannot fan out. Run harness-code-review's single-context `light` review in this session (its mechanical and context phases included, then the compliance and bug-detection passes), write `compliance-bug.json` with `head` set to `{head}`, validate it with the same self-check (`harness check-review-receipt --findings {file} --base {base} --head {head}`), and record `tier: "light"` whatever step 1 computed. This is not dispatched mode: nothing dispatched this session, and it writes the receipt itself in step 4. Never record `full` for a review whose reviewers did not each run in their own dispatch. When step 1 computed `full`, running `light` is a demotion, decided as the next paragraph says.

_Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->
**A demotion is a decision, never silent.** When step 1 computed `full` and this session has no subagent-spawning tool, report the computed tier and its reasons and ask "run light / stop" (recommendation: `run light`, because a session without the tool cannot run `full`; `stop` lets the human resume in a session that can dispatch). In supervised mode this stops for the human. In trusted mode the recommendation is taken only as the Pause Protocol allows and is recorded with `record_auto_decision`. On `run light`, record the decision in `decisions[]` (the state, the phase, `demotion: no-subagent-tool`, the computed reasons, and who decided) and record `demotion: "no-subagent-tool"` in the receipt: a `light` receipt whose `computedTier` is `full` fails `TIER_DEMOTED` without it. Name every demoted phase in the PHASE_COMPLETE summary and at DONE. `stop`: save state and exit.

When it dispatches reviewers, this session prepares context, issues the dispatches and collects the files. It writes no finding of its own and never writes a dispatched reviewer's findings file: a reviewer that returned no file, and did not report a failed mechanical phase, is `ran: false`.

**If the mechanical phase fails, there is no review to gate.** harness-code-review Phase 2 ends the review when `harness validate`, the typecheck or the tests fail. That is a red check, not a failed receipt gate and not a finding to override. It reaches this session three ways, and the rule is the same for all of them:

- `full`, agent backend, or a session with no subagent-spawning tool: this session ran Phase 2 and saw the failure itself. Dispatch no reviewer.
- `light`, dispatched: the reviewer ran Phase 2, wrote no findings file and returned a report whose first line is `MECHANICAL FAILED`, with each failing check. Do not record it as `ran: false`.
- `full`, pipeline backend: `run_code_review` reported `stoppedByMechanical`.

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
In every case write no `receipt.json`, do not run `harness check-review-receipt`, do not run `review-attribution record`, and record no `kind: "gate"` decision: there is no gate failure to override, so `override` is not offered. Report each failing check with its output and ask "fix / stop." `fix`: re-enter EXECUTE with the failing checks as the work; REVIEW then starts again at step 1. No receipt was written for this attempt, so it is not a round: the review that follows keeps this attempt's round number (1 + the `round-R/` archives; Review records, Fix rounds). `stop`: save state and exit; the stamp then shows this review as a row whose Gate cell reads `receipt missing`.

Then run harness-code-review Phase 5 (VALIDATE) and Phase 6 (DEDUP + MERGE) over the union of the reviewer files. They shape the report and never edit a reviewer file; they clear no blocking finding (Review records, Counts). Note the id of every `critical` or `important` finding they discard, downgrade or drop: each is a proposed dismissal, settled in step 7 before REVIEW is left (Review records).

**4. Write the receipt** to `{sessionDir}/reviews/phase-{N}/receipt.json` (fields and an example: harness-code-review, "Review Receipt"). Set `moment: "phase"`, the tier and backend from steps 1 and 2, `computedTier` and `tierReasons` as step 1 printed them (`tier` and `reasons` in `--json`; the `Review tier:` line otherwise), `diff.base` and `diff.head` as resolved 40-character SHAs, `coldContext` and `priorFindingsSupplied` as what was done: with dispatched reviewers `coldContext: true` and `priorFindingsSupplied: false` (no reviewer brief above carries findings from an earlier review); when this session reviewed in its own context (no subagent-spawning tool) and has seen the findings of any earlier review, which it always has after a fix, `coldContext: false` and `priorFindingsSupplied: true`, `round` and `priorRounds` in a fix round (Review records, Fix rounds), the `blocking` and `advisory` counts over the reviewer findings files as written (every finding once: `critical` and `important` are blocking, `suggestion` is advisory, nothing is merged by location; the gate recounts them and fails on a mismatch), and one record per reviewer: `required: true` for every reviewer the tier and the activation set call for, `ran: true` only when its findings file exists, `findingsPath` relative to the receipt directory. List a conditional reviewer the calibration left inactive with `required: false`, `ran: false` and a `skippedReason`. A reviewer whose dispatch failed is `required: true`, `ran: false`: the gate then fails and names it. A `light` receipt lists exactly one required reviewer and its id is `compliance-bug`; any other roster fails `LIGHT_TIER_ROSTER`. Every reviewer id is one of the known reviewers (the core four, the three conditional reviewers, `compliance-bug`); any other id fails `UNKNOWN_REVIEWER`. A hook file (`hook-<hook name>.json`, below) is never a reviewer record and its findings are never in these counts.

**5. Run each effective `after:REVIEW` hook.** This step belongs to REVIEW only: FINAL_REVIEW does not run it and runs its own `after:FINAL_REVIEW` hooks instead. Probe canary once (`canary_probe`; `status: "available"` ⇒ present), determine which of the four detectors are installed, and resolve `resolveReviewHooksWithCanary(config, "harness-autopilot", "after:REVIEW", { canaryPresent, availableSkills })` (from `@harness-engineering/core`). This returns the project's configured `skillHooks` (default none) followed by canary's **installed** deterministic detectors when canary is present — see "Canary detectors auto-wire" under Lifecycle skill hooks. When canary is absent it returns exactly the configured hooks (no regression). Run each hook in order by kind (see Lifecycle skill hooks): a `skill` hook is dispatched as an extra reviewer, a `command` hook runs via the command-runner, a `prompt` hook appends its text to the review brief. For a `skill` hook:

**Also resolve craft's advisory domains at this moment.** Call
`resolveReviewHooksWithCraft(config, "harness-autopilot", "after:REVIEW", { changedFiles, availableSkills })`
and `planCraftReviewDomains("harness-autopilot", "after:REVIEW", changedFiles, availableSkills)` —
see "Craft domains auto-wire" under Lifecycle skill hooks. Dispatch each wired domain as an extra
reviewer with its own `plan.files[skill]` **resolved to absolute paths**, plus a `promptBudget`
where that domain's MCP tool accepts one (`mcp__harness__design_craft` does not), and
merge its findings as **non-blocking** advisory output that does not count toward severity. Record
which domains wired; they are the `alreadyRanFor` input at FINAL_REVIEW.

```
subagent_type: "<hook skill name>"
prompt: "Phase {N}: {name}. Session: {sessionSlug}. Domain review. Context: {hook context}. Report findings (critical / important / suggestion)."
```

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
If a **user-declared** hooked skill cannot be dispatched (typo / not installed), or a `command` hook cannot be spawned (missing binary), do **not** skip it silently and do **not** offer it as an overridable finding: record it in `.harness/failures.md`, set the review status to failed, and halt REVIEW with "cannot verify" — a **hard halt** (see Lifecycle skill hooks, above). (A `command` that RAN and exited non-zero is instead a normal finding, blocking per policy — not a hard halt.) A **harness-default canary detector** that is not installed is the exception: it was already filtered out by `resolveReviewHooksWithCanary` (forward-wired, graceful skip) and is recorded as skipped in the denominator, never a hard halt. Persist each hook's findings as `{sessionDir}/reviews/phase-{N}/hook-<hook name>.json` so provenance survives. A hook file is not a reviewer findings file: the receipt does not list it and does not count it (Review records, Hook findings). Its findings still block per the hook's own policy: add them to the fix / override decision below, beside the blocking findings of the reviewer files. Report the detector denominator (how many hooks ran of how many were expected, and how many were skipped-not-installed) so a partial or forward-wired run is never presented as complete. Report the craft denominator in the same breath ("craft domains: N/M activated, K skipped: <reasons>") — a not-installed or unsupported-language craft domain is a graceful skip recorded in the denominator, never a hard halt and never a blocking finding.

**6. Gate the receipt.** Run `harness check-review-receipt {sessionDir}/reviews/phase-{N}` (or the `check_review_receipt` tool; decide on its `pass` field alone, as harness-code-review "Review Receipt" describes: `failures` is absent on a pass, one object for one failure and a list for several). The review directory decides the moment, and nothing a caller passes changes it: `phase-{N}` is a phase review and `final-all` is the final review. A receipt whose `moment` says otherwise fails `MOMENT_MISMATCH`. Pass no `--moment` flag and no `moment` argument for a session review directory: one that agrees with the directory changes nothing, and one that disagrees fails `MOMENT_MISMATCH` (`the receipt directory is the phase review, but --moment says final; the directory decides`). The flag exists for a receipt in a directory that states no moment, such as a copy made elsewhere, which fails `MOMENT_UNKNOWN` without it. A missing receipt fails the gate, as does a required reviewer that did not run, a reviewer id that is not a known reviewer (`UNKNOWN_REVIEWER`), a `light` roster other than the single reviewer `compliance-bug`, a `round` or `priorRounds` that does not match the `round-R/` archives (`ROUND_MISMATCH`, `PRIOR_ROUNDS_MISMATCH`), a fix round at the head the round before it reviewed (`ROUND_SAME_HEAD`) or an archive left interrupted beside it (`ROUND_ARCHIVE_INTERRUPTED`), a findings file that is absent, invalid, outside the diff or written at another head (`FINDINGS_HEAD_MISMATCH`), a finding id used twice, `blocking` or `advisory` counts that differ from the findings files, a `diff.base` that is not an ancestor of the head or is not the phase base of step 1 (`PHASE_BASE_MISMATCH`, `PHASE_BASE_UNKNOWN`), a HEAD that moved after the review, and tracked files that differ from HEAD (`WORKTREE_DIRTY`). Every code is listed in harness-code-review, "Review Receipt". When the gate passes, attribution is recorded in step 7, after the dismissals are settled, and only then.

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
If the receipt gate fails, REVIEW may not be left. Report each failure and the reviewer it names, then ask "re-run / override / stop." `re-run`: act on every failure as the Retry table says (Review records, Retry); when a code there says stop for the human, `re-run` is not offered. `override`: record a `kind: "gate"` decision for this phase in `decisions[]`, in the shape Review records, Decision records, gives, with the round of this review, `decidedBy: "human"` (a gate pause never auto-resolves) and `codes` listing every failure code the gate raised; the provenance stamp shows the failed gate as overridden only while every code it fails with is listed. An overridden gate records nothing in the attribution log: do not run `review-attribution record` for it. `stop`: save state and exit.

_Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->
**7. Settle dismissals, then record attribution.** When VALIDATE, DEDUP or this session proposes to set a blocking finding of a reviewer file aside without a fix, put the dismissal question of Review records with a recommendation for each finding; who may answer it, and the `decidedBy` each answer is recorded with, are set out there. Record one `kind: "dismissed"` decision for what the answer dismisses, with `phase: {N}`, the round of this review and `decidedBy`. A finding the answer keeps is blocking in step 8. Then, when the gate of step 6 passed (never for a failed or overridden gate), record attribution: `harness review-attribution record --receipt {sessionDir}/reviews/phase-{N}`. Recording after the dismissals makes the measure cleaner: the command leaves out the blocking findings that this review's `dismissed` decisions of this round name, and logs only their number (`dismissed`). It runs the gate itself and refuses a receipt that fails it (exit 1, nothing appended): a review that failed its gate is not a measurement. It takes the review's label from the directory name; pass no `--review`. Each call appends a new run, and runs of one review at one head are merged as a union, never replaced (harness-code-review, "Record attribution"). A failed append (an I/O error, or a log place the command refuses) is logged and never fails the review. An exit 1 that says the repository has no main worktree (a worktree of a bare repository) or is not a git repository, after the gate of step 6 passed, is not a gate refusal either: nothing is recorded; say so in the PHASE_COMPLETE summary and go on.

**8. Decide on the blocking findings** that remain: every blocking finding of the reviewer findings files (the receipt's `blocking`) that step 7 did not dismiss, whatever VALIDATE judged of it, plus the blocking hook findings of step 5.

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
No blocking (every blocking finding of the receipt was dismissed in step 7, or there was none, and no hook finding blocks) → PHASE_COMPLETE. Blocking → ask "fix / override / stop." `fix`: re-enter EXECUTE; the review that follows is a fix round (Review records, Fix rounds). `override`: record a `kind: "findings"` decision for this phase in `decisions[]`, in the shape Review records, Decision records, gives, with the round of this review and `decidedBy: "human"` → PHASE_COMPLETE. REVIEW is never left with a blocking finding of a reviewer file that was neither sent to fix, nor covered by that override, nor dismissed in step 7.

All review output for the phase lives in `{sessionDir}/reviews/phase-{N}/`. The older shapes (`{sessionDir}/phase-{N}-review.json`, `phase-{N}-review-round-{M}.json`) are never written. No code reads them; their one reader is the labelling step of FINAL_REVIEW in this skill, when it resumes an older session.

---

### PHASE_COMPLETE

1. Present summary: name, tasks completed, retries used, verification result, integration report (`{sessionDir}/phase-{N}-integration.json`), review findings count, the review's tier and, when it ran `light` below a computed `full` (`demotion: "no-subagent-tool"`), that demotion with its reasons, elapsed time.
2. Record in `history[]`: phase index, name, startedAt, completedAt, tasksCompleted, retriesUsed, verificationPassed, integrationPassed, reviewFindings.
3. Mark phase `complete` in state. Clear scratchpad: `clearScratchpad({ session, phase, projectPath })`.
4. Sync roadmap: `manage_roadmap sync apply:true` (skip if no roadmap; never `force_sync: true`).
5. Write session summary: `writeSessionSummary(projectPath, sessionSlug, { session, lastActive, skill: "harness-autopilot", phase, status, spec, plan, keyContext, nextStep })`.
   _Pause point (ceremony): resolve per the Pause Protocol._ <!-- pause: ceremony -->
6. More phases: "Phase {N} complete. Next: {N+1}: {name} ({complexity}). Continue? (yes / stop)." `yes` → increment `currentPhase`, reset `retryBudget`, → ASSESS. `stop` → save and exit.
7. No more phases: write what the session learned, commit it, then → FINAL_REVIEW. Append the session's learnings to `.harness/learnings.md` and call `promoteSessionLearnings(projectPath, sessionSlug)`; if learnings count > 30, suggest `harness learnings prune`. The append is idempotent: skip every entry `.harness/learnings.md` already holds for this session, so a resumed session or a second pass never writes one twice. Commit those tracked changes in one commit of their own (`chore: session learnings`) before FINAL_REVIEW, so the cold final review reads them like any other change of the PR and the stamp covers them. If a hook blocks that commit, stop and report it to the human: never go on to FINAL_REVIEW with a dirty tree. Do not mark the roadmap row done here or later: a row done before the ship gates have passed is a claim no gate checked (Roadmap row, DONE step 4). After this step a tracked file changes only in a fix commit (FINAL_REVIEW step 5, OUTCOME_EVAL), which carries its own learnings: DONE commits nothing. **A known limit: fleet siblings.** Sessions of one fleet that each append to `.harness/learnings.md` conflict on it when their PRs land one after another. A lane that resolves that conflict by hand makes a merge that is not a clean merge of the base (a commit of the PR's own, so the stamp is `stamp-stale`): it returns to FINAL_REVIEW step 1, and renders the stamp again (DONE step 4), so its stamp is current again.

---

### FINAL_REVIEW

1. Set `currentState: "FINAL_REVIEW"`, `finalReview.status: "in_progress"`.
2. Resolve the cold diff with the command the gate shares its resolver with: `harness review-tier --moment final --session {sessionSlug}` (add `--pipeline-runner` when the `run_code_review` tool is callable in this session, and `--json` for JSON). Take `{base}` and `{head}` from its output and from nothing else: the `Review base:` line names the base and its source, `Review base: <sha> (merge-base; …)` or `Review base: <sha> (starting-commit; …)` (`base` and `baseSource` in JSON), and `{head}` is the `Review head:` line, the commit the base was computed at (`head` in JSON). Record that base as `diff.base`, and when the source is `starting-commit` also record `diff.baseSource: "starting-commit"`. The gate demands exactly this base: the default-branch merge base whenever one resolves (any other base fails `FINAL_BASE_NOT_MERGE_BASE`, whatever `baseSource` says), and the session's starting commit only when none resolves. It accepts `baseSource: "starting-commit"` only when no default-branch merge base resolves AND `diff.base` is the `startingCommit` of this session's `autopilot-state.json`: another base fails `FINAL_BASE_NOT_MERGE_BASE`, and a receipt whose session records no full `startingCommit` fails `STARTING_COMMIT_UNKNOWN`. Never pick a base by hand. When this branch's PR targets another unmerged branch rather than the default branch (a stacked PR), add `--target <that branch's remote-tracking ref>` (such as `origin/feat/parent`; a sha, a HEAD-relative name, a local branch or a tag is refused, and so is this branch's own remote-tracking branch, exactly `refs/remotes/<remote>/<this branch's name>` for a configured remote, whose merge base is this branch's last pushed commit; this branch's upstream is fine when it is the parent, as it is for a branch created with `git checkout -b <branch> origin/<parent>`) to this command, and record the full ref it prints (`target` in JSON, `against refs/remotes/…` on the `Review base:` line) as `diff.target` in the receipt. The base is then the merge base with that ref, so the final review covers this branch's commits and not its parent's, and the gate reads the target from the receipt, so the gate step below takes no flag for it. When the command prints `Review base: unresolved (<why>)` (`baseUnresolved` in JSON) no base the gate would accept is known: fix what the reason names (pass `--session`, give a valid session name, name a `--target` that is a remote-tracking branch that resolves, resolve the head) and run it again. The merge base is taken from this clone's remote-tracking refs as they stand: the gate does not fetch, and those refs are only as trustworthy as the session that could rewrite them. In a fix round run the command again at the new head; the base is the merge base again. At every moment the gate also requires `diff.base` to be an ancestor of `diff.head` (`DIFF_BASE_NOT_ANCESTOR`). **An empty final range is not reviewed.** When the command exits 1 with `the final range <base>..<head> is empty (it changes no files)`, the branch changes nothing against its base and there is nothing to review: run no review and write no receipt, record in `decisions[]` a `skipped` decision: `"state": "FINAL_REVIEW"`, `"round": 1`, `"kind": "skipped"`, `"reason": "empty"`, `"head"` that head, a `rationale` naming that base and `"decidedBy": "unaudited"` (the stamp's final row is then `skipped (empty)`, followed by the commits made after that head), set `finalReview.status: "skipped-empty"` and go to OUTCOME_EVAL. That exit is this case, never a range to fix. A receipt over an empty range fails `EMPTY_DIFF`, so a review dispatched over one could only leave by an override.
3. Run a **cold, `full`** review from this session. The final review is always `full`: `--fast` does not lower it, and the tier is not recomputed here (the command of step 2 prints `full` whatever the rigor, and the backend on its `Review backend:` line). Follow REVIEW step 2 (backend), step 3 (run the review, including what to do when the mechanical phase fails) and step 4 (write the receipt), and no other REVIEW step: REVIEW step 5, the `after:REVIEW` hooks, is not run here, and the gate, the hooks and the dismissals of the final review are written out below. The differences in steps 2 to 4:
   - the review directory is `{sessionDir}/reviews/final-all/`; when it already holds a `receipt.json` whose `diff.head` is not HEAD, this is a fix round: archive it first (Review records, Fix rounds);
   - every reviewer brief carries the cold diff and that reviewer's context bundle, and nothing from earlier reviews: no prior findings, no per-phase summary, no coherence-only focus. Each reviewer does the full hunt of its domain over the whole diff;
   - the receipt records `moment: "final"`, `tier: "full"`, `coldContext: true`, `priorFindingsSupplied: false`. These are claims about what was done, not settings: if any brief did carry earlier findings, record `priorFindingsSupplied: true` and `coldContext: false`, and the gate fails. A session that reviews in its own context has seen the phase reviews' findings, so it records `coldContext: false` and `priorFindingsSupplied: true` here;
   - the receipt records `computedTier: "full"` and `tierReasons` as step 2 printed them;
   - a session with no subagent-spawning tool cannot produce a `full` review. It records `tier: "light"` and `demotion: "no-subagent-tool"` as REVIEW step 3 says, the final gate fails (`FINAL_NOT_FULL`), and the gate stop below applies. It never records `full`;
   - a failed mechanical phase is handled as REVIEW step 3 says: no reviewer, no receipt, no gate override, and the question "fix / stop", where `fix` dispatches harness-task-executor as step 5 below does and counts against the same fix budget. When that budget is already spent, `fix` is not offered: report the failing checks and that the budget is spent, and offer `stop`; a fix the human commits by hand, followed by a resume, re-enters FINAL_REVIEW at step 1.

   ```
   subagent_type: "<reviewer persona>"
   prompt: "Final review. You are the {reviewerId} reviewer ONLY (harness-code-review Phase 4, the {reviewerId} section). Review-dir {sessionDir}/reviews/final-all/, moment final, base {base}, head {head}. Diff: git diff {base}..{head}. Context: {reviewer context bundle}. Classify every critical or important finding per harness-code-review references/attribution-rubric.md (findingClass, escapedFrom). Write only {sessionDir}/reviews/final-all/{reviewerId}.json as { schemaVersion: 1, reviewerId, base: \"{base}\", head: \"{head}\", examinedFiles, findings }, where base is the base you were given, head is the commit you read, examinedFiles lists only files that git diff --name-only --no-renames -z {base}..{head} prints and that you read, and every finding id starts with {reviewerId}-. Before you return, run harness check-review-receipt --findings {sessionDir}/reviews/final-all/{reviewerId}.json --base {base} --head {head}. If it reports a code about the file's content, correct the file and run it again until it prints PASS. If it reports HEAD_MISMATCH, WORKTREE_DIRTY, EMPTY_DIFF, DIFF_UNRESOLVED or any other code that is not about the file's content, do not edit the file: stop and report the code to the dispatching session. State the result. Run no mechanical check and write no receipt.json. Report findings (critical / important / suggestion)."
   ```

   Personas, as at REVIEW: `harness-code-reviewer` for `compliance`, `bug` and `architecture`; `harness-security-reviewer` for `security`; `harness-adversarial-reviewer`, `harness-typescript-strict-reviewer` and `harness-frontend-races-reviewer` for the conditional reviewers the calibration activates. For `security` and `adversarial`, add to the brief the threat model and the exploit rules (Review records, Security and adversarial briefs). These baseline reviewers always run; the `after:FINAL_REVIEW` hooks below run alongside them and never replace them.

   After every reviewer has returned, and not before, read the per-phase findings (`{sessionDir}/reviews/phase-*/`, or the older `{sessionDir}/phase-{N}-review.json` shapes in an older session) and mark each final finding whose file and start line match a per-phase finding as `previously-raised` in `finalReview.findings`. The label is bookkeeping: it never removes a finding or lowers its severity.

   Gate the receipt: `harness check-review-receipt {sessionDir}/reviews/final-all` (or the `check_review_receipt` tool; decide on its `pass` field alone). The directory `final-all` decides the moment: it is the final review, so a receipt there that says `phase` fails `MOMENT_MISMATCH`, and so does passing `--moment phase` (or the tool's `moment: "phase"`) for it. No flag makes a receipt in `final-all` anything but a final receipt. For a final review the gate also fails unless `tier` is `full`, `coldContext` is true and `priorFindingsSupplied` is false, it fails unless `diff.base` is the base of step 2 (`FINAL_BASE_NOT_MERGE_BASE`, `STARTING_COMMIT_UNKNOWN`; `TARGET_UNRESOLVED` when the recorded `diff.target` is not a remote-tracking branch that resolves, `TARGET_OWN_BRANCH` when it is this branch itself), and it fails when HEAD moved after the review. Its PASS line names the ref the base was measured against. When the gate passes, attribution is recorded in step 4, after the dismissals are settled, and only then.

   _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

   If the receipt gate fails, FINAL_REVIEW may not be left. Report each failure and the reviewer it names, then ask "re-run / override / stop." `re-run`: act on every failure as the Retry table says (Review records, Retry); when a code there says stop for the human, `re-run` is not offered. `override`: record a `kind: "gate"` decision with `state: "FINAL_REVIEW"`, the round of this review and `decidedBy: "human"` in `decisions[]`, in the shape Review records, Decision records, gives, with `codes` listing every failure code the gate raised; the provenance stamp shows the failed gate as overridden only while every code it fails with is listed. An overridden gate records nothing in the attribution log: do not run `review-attribution record` for it. `stop`: save state and exit.

   Then run **each effective `after:FINAL_REVIEW` hook** — `resolveReviewHooksWithCanary(config, "harness-autopilot", "after:FINAL_REVIEW", { canaryPresent, availableSkills })` (configured `skillHooks` plus canary's **installed** deterministic detectors when canary is present; exactly the configured hooks when absent) — over the same `{base}..{head}` diff. Run each by kind; a `skill` hook is dispatched as an extra reviewer:

   Resolve craft's advisory domains here too:
   `resolveReviewHooksWithCraft(config, "harness-autopilot", "after:FINAL_REVIEW", { changedFiles, availableSkills, alreadyRanFor })`.
   `alreadyRanFor` is the set of craft domains wired at this phase's `after:REVIEW` **when the
   changed-file set is unchanged** — craft resolves once per phase per diff, and the budget is
   per-resolution, so omitting it lets the same code be critiqued twice. Domains passed this way are
   reported `already-run` in the denominator, not silently absent. If the final diff differs
   from the REVIEW diff, pass nothing. Craft findings merge into `finalReview.findings` as
   **non-blocking advisory** output and never set the final-review status to failed.

   ```
   subagent_type: "<hook skill name>"
   prompt: "Final domain review. Diff: git diff {base}..{head}. Session: {sessionSlug}. Context: {hook context}. Report findings (critical / important / suggestion)."
   ```

   _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

   An unresolvable **user-declared** hooked skill (a typo, a not-installed declared skill) or an un-spawnable `command` hook is a FINAL_REVIEW failure, not a skip, and not an overridable finding — record it in `.harness/failures.md`, set the final-review status to failed, and hard-halt with "cannot verify" rather than reporting a green final review that silently dropped a configured hook. A harness-default canary detector that is not installed is instead forward-wired: `resolveReviewHooksWithCanary` already filtered it out, so it is a graceful skip recorded in the denominator, never a FINAL_REVIEW failure. (A `command` that ran and exited non-zero is a normal blocking finding, not a hard halt.) Hook findings are written to `{sessionDir}/reviews/final-all/hook-<hook name>.json` and merge into the same `finalReview.findings` aggregation; they are not reviewer findings files and are not in the receipt's counts (Review records, Hook findings). Report the detector denominator (including skipped-not-installed) so a partial or forward-wired run is never presented as complete.

   _Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->

4. Settle dismissals, record attribution, then set the status. When VALIDATE, DEDUP or this session proposes to set a blocking finding of a reviewer file aside without a fix, put the dismissal question of Review records with a recommendation for each finding, exactly as REVIEW step 7 does (the same rule for who may answer it, and the same `decidedBy`). Record one `kind: "dismissed"` decision for what the answer dismisses, with `state: "FINAL_REVIEW"`, the round of this review and `decidedBy`. When the gate of step 3 passed (never for a failed or overridden gate), record attribution now: `harness review-attribution record --receipt {sessionDir}/reviews/final-all`, which leaves out the findings those dismissals name, as REVIEW step 7 describes; an exit 1 for no main worktree or no git repository after a passing gate records nothing, is not a gate refusal, and is reported at DONE. Then, when no blocking finding remains (every blocking finding of the receipt was dismissed, or there was none, and no hook finding blocks), store the findings in `finalReview.findings` and set `finalReview.status` from every review decision recorded with `state: "FINAL_REVIEW"`, in this round and in every earlier round of the final review:
   - `"overridden"` when any of them is a `gate` or a `findings` override: a final review whose receipt gate failed and was overridden is never `"passed"`, even with no blocking finding;
   - `"passed-with-dismissals"` when there is no override and any of them is a `dismissed` decision, in any round: a final review in which a blocking finding was dismissed is never `"passed"`, even when a later round did not raise that finding again;
   - `"passed"` only when there is none: nothing of the final review was set aside.

   Any of the three → OUTCOME_EVAL. A final review whose receipt still counts a blocking finding that was not dismissed is never given a status here, whatever VALIDATE judged of the finding: it goes to step 5, where it is fixed or the human's override is recorded in `decisions[]` (Review records, Counts).

   _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

5. Blocking: ask "fix / override / stop."
   - `fix`: increment `finalReview.retryCount`. Dispatch harness-task-executor: "Fix these blocking findings: {findings with file, line, title}. Session: {sessionSlug}. Commit each fix atomically." Run `harness validate`. **Learnings of a fix.** The fix commit carries what the fix taught: append those learnings to `.harness/learnings.md` and call `promoteSessionLearnings(projectPath, sessionSlug)` in the same commit as the fix (amend the executor's last fix commit, or commit them with it), with the same idempotent append and the same rule for a hook that blocks the commit as PHASE_COMPLETE step 7, before FINAL_REVIEW step 1 is entered again. Re-run FINAL_REVIEW from step 1, as a new round at the new head (Review records, Fix rounds): every reviewer runs again and the receipt records `round` and `priorRounds`.
   - `override`: record a `kind: "findings"` decision with `state: "FINAL_REVIEW"`, the round of this review and `decidedBy: "human"` in `decisions[]`, in the shape Review records, Decision records, gives. Set `"overridden"` → OUTCOME_EVAL. The findings dismissed in step 4 keep their own `dismissed` records.
   - `stop`: save state and exit (resumable).

   **One fix budget.** `finalReview.retryCount` counts every `fix` taken at FINAL_REVIEW and every `fix` taken at OUTCOME_EVAL, in one counter that is never reset: three fix attempts in total for the ship boundary, however many review rounds they produce. When it already stands at 3, `fix` is no longer offered at either state: record the exhaustion in `.harness/failures.md`, report that the budget is spent, and offer "override / stop" only. An exhausted budget changes nothing else. It does not lower a finding's severity, it does not skip the final review of the commits already made, and it is never a reason to dismiss a finding: a dismissal goes through step 4 on the finding's merits.

6. **Any commit after the final review returns here.** The final receipt is for one commit, its `diff.head`. A commit made after it (a final-review fix, an OUTCOME_EVAL fix, a fix for a hook finding, a commit made by hand) has been read by no final review, and the stamp's `final-all` row then ends `, +N commits not reviewed` whatever its gate result (`pass at <sha>, +N commits not reviewed`, `FAIL: <codes>, +N commits not reviewed`, `FAIL: <codes> (overridden), +N commits not reviewed`), never a bare result. Return to step 1 and run the final review again at the new head before OUTCOME_EVAL is entered or re-entered. DONE checks this once more before the PR.

---

### OUTCOME_EVAL

The blocking post-execution **spec-satisfaction gate** — the harness's ship gate. It fires ONCE per session, after FINAL_REVIEW and before DONE, judging the WHOLE change against the spec. (It runs at the ship boundary, not per phase: a per-phase judgment would spuriously fail while later phases are still outstanding.) It runs at every rigor level — the gate is not weakened by `--fast`.

1. Set `currentState: "OUTCOME_EVAL"`.
2. **Gather the evidence (required).** Capture the cumulative change as a unified diff: `git diff {startingCommit}..HEAD`. Capture the most recent test-runner output retained from VERIFY; if none is retained, re-run the project test command and capture stdout+stderr. Resolve the head sha via `git rev-parse HEAD`.
3. **Invoke the gate.** Call the `outcome_eval` MCP tool:

   ```json
   {
     "specPath": "<spec path>",
     "diff": "<git diff {startingCommit}..HEAD>",
     "testOutput": "<captured test output>",
     "commit": "<git rev-parse HEAD>"
   }
   ```

   Supplying real `diff` and `testOutput` is mandatory — omitting them degrades the verdict to INCONCLUSIVE/advisory, a silent false-negative that defeats the gate. The tool persists the verdict as an `execution_outcome` node (keyed by `commit`) and returns `verdict`, `confidence`, `judgedAgainst`, `rationale`, `unmetCriteria`, and the TS-derived `authority`.

4. **Honor the TS-derived authority — never the LLM.** `authority` is computed in TypeScript from `(verdict, confidence)`; read it, never recompute or override it.
   - `authority === "advisory"` (all `SATISFIED`, all `INCONCLUSIVE`, and every `medium`/`low` `NOT_SATISFIED`): record the verdict in `finalReview` and proceed → DONE. An advisory `NOT_SATISFIED` is surfaced for human attention but does not halt.
     _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
   - `authority === "blocking"` (a high-confidence `NOT_SATISFIED`, and ONLY that): HALT before DONE. Report `unmetCriteria` and ask "fix / override / stop."
     - `fix`: increment `finalReview.retryCount`, the one fix budget FINAL_REVIEW step 5 describes (three attempts shared by both states; when it is spent, `fix` is not offered here and the choices are `override` and `stop`). Dispatch harness-task-executor to address the unmet criteria and run `harness validate`. The fix commit carries its own learnings, as FINAL_REVIEW step 5 says (Learnings of a fix). The fix is a commit no final review has read, so return to FINAL_REVIEW step 1 (a new round at the new head) and re-enter OUTCOME_EVAL only after that review's gate passes.
     - `override`: record the rationale in `decisions[]` — the audit trail for shipping over a blocking verdict → DONE.
     - `stop`: save state and exit (resumable).
5. **Never block on infrastructure noise.** A provider failure, a missing/unjudgable spec, or an absent `ANTHROPIC_API_KEY` degrades to `INCONCLUSIVE`/advisory and proceeds — surface the degradation to the human, but do not halt.

---

### DONE

1. Present: total phases, tasks, retries, time, `finalReview.status` (`passed`, `passed-with-dismissals`, `overridden` or `skipped-empty`) + findings count, every override and, beside the overrides, every dismissal (the `gate`, `findings` and `dismissed` decisions of each phase review and of the final review, with finding ids, reasons, rounds and deciders), every review demoted to `light` below a computed `full` (with its reasons), and the OUTCOME_EVAL verdict (`verdict` / `confidence` / `authority`, plus any recorded override).
2. **Auto-decision summary (SC11).** If `.harness/sessions/<session-slug>/auto-decisions.jsonl` does not exist, print nothing. Otherwise run `harness autonomy log --session <session-slug>`. If its output contains a line starting `No auto-decisions recorded`, print nothing more; otherwise print the output verbatim. If the command fails or is not recognised, print `Auto-decision summary unavailable (<reason>); raw log: .harness/sessions/<session-slug>/auto-decisions.jsonl` and never report zero decisions you did not read.

   _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

3. **Commits after the final review.** Read `diff.head` from `{sessionDir}/reviews/final-all/receipt.json` and run `git rev-list --count <that head>..HEAD`. `0`: go on. Anything else: the branch holds commits no final review read. When that receipt is absent, unreadable or holds no full `diff.head` (FINAL_REVIEW was left by an override of `RECEIPT_MISSING` or `RECEIPT_INVALID`), every commit of the branch since the base the final gate would demand is unreviewed: run `harness review-tier --moment final --session {sessionSlug}`, take the base from its `Review base:` line (the merge base with the default branch, or `startingCommit` only when no merge base resolves; `base` in JSON), count `git rev-list --count <that base>..HEAD` and ask the same question; when it prints no base, the count is unavailable: say so and ask the same question. When the final review was skipped as empty, count from the head its decision recorded: `git rev-list --count <that head>..HEAD`, but only when that range is still empty (`git diff --name-only <that base>..<that head>` prints nothing, `<that base>` being the base the same command prints with `--head <that head>`); otherwise count from the final base as above. Never read a count from a receipt of an earlier round as this one's. Report the count and ask "re-review / ship unreviewed / stop." `re-review`: return to FINAL_REVIEW step 1. `ship unreviewed`: record the choice in `decisions[]` (state `DONE`, with no review `kind`: a `kind` under that state would be an orphan decision on the stamp) and go on; the stamp's final row will end `, +N commits not reviewed` after its gate result, whether that result is a pass, a failure or an overridden failure, and the same after `MISSING`, `receipt missing`, `receipt invalid` (overridden or not) or `skipped (…)` when there is no receipt (counted, as in this step, from the final base, or from the head the skip recorded only on a `skipped (empty)` cell, whose range the stamp found empty), and that text stays in the PR body. `stop`: save state and exit. This skill makes no commit in DONE and changes no tracked file: the learnings were committed at the last PHASE_COMPLETE and with each fix, before the final review read the branch, the roadmap row is marked done by the merge (step 4), and steps 5 to 7 write only session files git ignores (the handoff and the session summary). DONE leaves the tree clean, so a standalone review can run in this checkout at the PR head. Any commit of the PR's own after the stamp leaves the stamp describing an older commit, so a standalone review of the PR is recorded as `stamp-stale` and the PR drops out of the per-PR measure of `harness review-attribution report`. If something was committed to the PR branch after the body was written, the stamp in the body no longer describes the head: render it again and report its new final row to the human. A clean merge of the base branch into the PR branch (GitHub's "Update branch", or a `git merge` of the base that needed no conflict resolution) is not such a commit: attribution checks that the merge's tree is exactly the automatic merge of its two parents, and reads a stamp whose final review is followed only by such merges as still describing the PR. A merge that resolved a conflict by hand, or carries any other change, is a commit of the PR's own: `stamp-stale`.

   _Pause point (irreversible): resolve per the Pause Protocol._ <!-- pause: irreversible -->

4. Ask "Create a PR? (yes / no)." When creating the PR, include a bare closing line `Closes #<N>` where `<N>` is the issue number from the roadmap row's `External-ID`. The keyword MUST sit IMMEDIATELY before the ref — no intervening words (`Closes #<N>`, never `Closes roadmap #<N>`), or GitHub will not link/close the issue and roadmap auto-done will skip the row.
   - **Provenance stamp.** Before writing the PR body, run `harness review-provenance render --session <session-slug>` and place its output verbatim in the PR body, with an empty line above and below it. If the body already holds a stamp (a PR created earlier, a stamp rendered again after a commit), replace that block, markers included, with the new one; never append a second stamp, because a body that shows two stamps is read as `conflicting` and neither is read. Do not put `<details` or `</details`, or an HTML comment opener on a line with a backtick, anywhere above the stamp: a reader then cannot tell what the page shows and reads no stamp (`ambiguous`). It is the block between `<!-- harness:review-provenance -->` markers, opening with the heading `### Review provenance`: one row per review the session's phase list calls for (`MISSING` for a review that has no directory) and one per review directory (a directory without a readable receipt is a row whose Gate cell says `receipt missing`, `receipt invalid` or `receipt unreadable (<reason>)`), with tier, reviewers whose findings file loaded of required, diff range, coverage (the diff files a required reviewer examined), the receipt gate's result (re-run by the command: `pass at <sha>`, or `FAIL` with its codes), blocking findings by class and escaped-from stage with dismissals and earlier rounds, and the Override cell, which starts with the number of overrides and dismissals. Review records, "What the stamp prints", gives every cell form. The command resolves the session from the top level of the worktree, so it prints the same stamp from any directory of the repository. Do not edit a row, the heading or the markers, and do not wrap the block in an HTML comment: a `FAIL` on the stamp is the record, and a reader recognises the stamp only in the form the command printed. The command accepts a reviewed head that is an ancestor of HEAD, so a rebase or a squash after the reviews makes every row it rewrote read `FAIL: HEAD_MISMATCH` (a phase row usually also `PHASE_BASE_UNKNOWN`), and an amend the rows whose head was the amended commit: do not rewrite the branch's history between the final review and the PR, and if it was rewritten, run FINAL_REVIEW again. That restores only the final row: the earlier phase rows keep `FAIL: HEAD_MISMATCH` (their reviews read commits that are no longer on the branch, and nothing re-reviews them), so say in the PR body that the phase reviews predate the rewrite and that the final row is the review of the change as it ships; the same holds after a rebase REVIEW step 1 made mid-session. The command re-runs every gate rule except two: the head may be an ancestor of HEAD, and the working tree is not checked (`WORKTREE_DIRTY` never appears on the stamp, because the tree the command runs in is not the tree any review read; `check-review-receipt` checked it when each review state was left). The stamp is this session's statement and nothing authenticates it in a PR body: CI cannot recompute it, because the receipts stay on this machine. If the command fails, write `Review provenance unavailable (<reason>)` in the body instead; never leave it out silently.
   - **Roadmap row.** Autopilot never marks the row done, and nothing in DONE writes the roadmap. With a sharded roadmap (`docs/roadmap.d/` exists), merge-triggered auto-done marks the row done when the PR merges and closes its linked issue; say so in the summary. With a monolith `docs/roadmap.md`, tell the human to mark the row done after the PR merges (nothing is committed for it now). With no roadmap, say nothing.
5. Write final handoff to `{sessionDir}/handoff.json`. The learnings were written and committed at the last PHASE_COMPLETE and with each fix commit; DONE writes no learnings and no other tracked file: a tracked change now would be a commit no final review read, or a dirty tree that stops the standalone review.
6. Check the tree is clean: `git status --porcelain --untracked-files=no` prints nothing. If it prints anything, something in DONE changed a tracked file: report it to the human and do not commit it.
7. Write final `writeSessionSummary()`. Set `currentState: "DONE"` in autopilot-state.json.

---

## Process

**Prompt the human in plain text** — every phase-continue and human-decision interaction in this skill is plain text only. Do not elevate to `AskUserQuestion`: natural headers like "Continue phase" exceed its 12-char cap, rendering the call as ERR.

1. **INIT** — Resolve spec, derive session slug, check for existing state, parse phases.
   _Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->
2. **ASSESS** — Route by complexity: low/medium auto-plans, high pauses to choose auto-plan (recommended) or interactive planning.
3. **PLAN → APPROVE** — Dispatch harness-planner, check approval signals, auto-approve or pause.
4. **EXECUTE** — Dispatch harness-task-executor with plan path, handle checkpoints and retries (max 3).
5. **VERIFY** — Dispatch harness-verifier, confirm code correctness and wiring. <!-- not-a-pause: the verifier checks correctness, not a human -->
6. **INTEGRATE** — Resolve integration tier, dispatch harness-integration, verify system wiring, knowledge materialization, and documentation per tier.
7. **REVIEW** — Select the review tier, dispatch one reviewer per record (`full`) or one reviewer (`light`), write the receipt, run the effective `after:REVIEW` hooks (`resolveReviewHooksWithCanary`: project `skillHooks` plus canary's INSTALLED deterministic detectors when canary is present — forward-wired, not-installed ones skip), plus craft's ADVISORY domains (`resolveReviewHooksWithCraft`: diff-scoped, budget-capped, non-blocking, reported in a denominator), gate the receipt, settle proposed dismissals (a `judgment` decision, never this session's alone: the human's, or taken after a self-audit that ran and agreed), record attribution after a passing gate, fix blocking findings (a fix is followed by a new review round), record every override and dismissal as a typed decision with its round. A failed mechanical phase is a red check that returns to EXECUTE, never a gate override.
8. **PHASE_COMPLETE** — Summarize (including integration report), sync roadmap, loop to ASSESS for next phase; after the last phase, write and commit the session's learnings, then proceed to FINAL_REVIEW (the roadmap row is marked done by the merge, never by autopilot).

   _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

9. **FINAL_REVIEW → OUTCOME_EVAL → DONE** — Cold, full final review over the diff from the merge base with a gated receipt, then the blocking spec-satisfaction gate (halt on a high-confidence NOT_SATISFIED; any commit after the final review returns to it), offer PR creation with the provenance stamp in the body, write final handoff. Each fix commit carries its own learnings; DONE commits nothing and leaves the tree clean.

### Context-Budget Trip Wire

Autopilot keeps context fresh **between** phases — every state dispatches a distinct cold subagent — but a single long-running turn (one `harness-task-executor` grinding through a large phase, or a fleet lane building an item end-to-end) can accrue context creep **within its own turn** and silently degrade into the "dumb zone". A **token-anchored, window-keyed trip wire** watches that intra-turn budget. Use `evaluateContextBudget(usedTokens, window)` from `@harness-engineering/core` as the classifier — it returns `ok | warn | trip`.

- **Two-stage policy.** `warn` ⇒ tell the running agent to **converge** the current unit of work and **flush state to disk** (`state.json` / `handoff.json`). `trip` ⇒ **checkpoint-and-restart**: stop the turn and re-dispatch into a **cold subagent** seeded with the **distilled** state file (summarized, not raw-truncated — a raw tail loses the middle, per _Lost in the Middle_). This mirrors autopilot's between-phase cold dispatch; the trip is the intra-turn complement.
- **Window-keyed anchors** (absolute resident tokens, not a flat percentage — 40% of 1M ≈ 400K is deep in the dumb zone):

  | Window class                   | Soft-warn (converge + flush) | Hard trip (checkpoint-and-restart) |
  | ------------------------------ | ---------------------------- | ---------------------------------- |
  | `1m` (≥ 900K, `[1m]` variants) | **250K**                     | **350K**                           |
  | `200k` (≥ 150K, Sonnet/Opus)   | **80K**                      | **100K**                           |
  | `local` (≤ 128K, Qwen / local) | **~30%** (`round(0.30×win)`) | **~37.5%** (`round(0.375×win)`)    |

- **Measurement rules.** Classify on **TOTAL RESIDENT tokens** = input + output + tool results (tool output — file reads, CI logs, diffs — is the dominant, fastest-growing contributor). Prefer the model's **real cumulative usage counter** over tokenizer estimation; fall back to a `chars/4` estimate only when usage is not surfaced. Utilization percentages are display-only — the trip fires on the absolute token count.
- **Wiring onto recovery machinery.** A `trip` maps onto the existing EXECUTE retry path: write the recovery commit (`[autopilot][recovery]` prefix) capturing the distilled state, then cold re-dispatch the phase's subagent against that checkpoint rather than pushing the exhausted turn further.

---

## Harness Integration

- **State:** `{sessionDir}/autopilot-state.json` (orchestration) + `{sessionDir}/state.json` (task-level, written by harness-execution).
- **Handoff:** `{sessionDir}/handoff.json` — written by each delegated skill, read by next. Autopilot writes final handoff at DONE.
- **Checkpoint commits:** `commitAtCheckpoint()` after passing checkpoints. Recovery commits use `[autopilot][recovery]` prefix.
- **Scratchpad:** cleared at PHASE_COMPLETE via `clearScratchpad()`. Skipped at `rigorLevel: "fast"`.

---

## Gates

- **No reimplementing delegated skills.** Writing planning/execution/verification/review/integration logic → STOP. Delegate via `subagent_type`. Preparing review context, dispatching reviewers and collecting their findings files at REVIEW and FINAL_REVIEW is orchestration; writing a review finding in this session is not. <!-- not-a-pause: self-correction against reimplementing skills -->
- **No executing without plan approval.** Every plan passes APPROVE_PLAN. No exceptions.
- **No skipping VERIFY, INTEGRATE, REVIEW, or OUTCOME_EVAL.** Human can override findings; steps cannot be skipped. INTEGRATE may be skipped only via explicit "skip" choice with decision recorded in `decisions[]`.
- **Ship authority for OUTCOME_EVAL is derived in TypeScript, never read from the LLM.** Read `authority` off the verdict; do not recompute or override it. A high-confidence `NOT_SATISFIED` (`authority: "blocking"`) HALTS before DONE — shipping over it requires an explicit `override` recorded in `decisions[]`. Every other verdict is advisory.
- **No infinite retries.** EXECUTE budget: 3 attempts. FINAL_REVIEW and OUTCOME_EVAL share one budget of 3 fix attempts. If exhausted, stop and surface.
- **No modifying state files manually.** If corrupted, start fresh.

## Escalation

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **Spec missing Implementation Order:** Cannot identify phases. Ask user to add phase annotations or provide roadmap.
- **Delegated skill fails to produce output:** Check `{sessionDir}/handoff.json`. Report and ask: retry or stop.
- **User wants to reorder phases mid-run:** Mark the dropped phases `skipped` in `phases[]`, record a `skipped` decision with `"reason": "dropped"` and `"decidedBy": "human"` for each (Review records, Decision records), and adjust `currentPhase`. Do not move or delete an entry (a phase's position is its number in review directories and decision records), and do not re-run completed phases.
- **Context limits approaching:** Persist state immediately. "State saved. Re-invoke `/harness:autopilot` to continue."
- **2 consecutive phase failures:** Suggest reviewing spec for systemic issues.

## Rationalizations to Reject

| Rationalization                                                         | Reality                                                                                                                                                             |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Low complexity means I can skip APPROVE_PLAN"                          | Low complexity means auto-approval only when no signals fire. Signals override complexity.                                                                          |
| "I can inline planning logic instead of dispatching to harness-planner" | Iron Law. Autopilot delegates, never reimplements. No exceptions.                                                                                                   |
| "Retry budget exhausted but one more approach might work"               | 3-attempt budget prevents compounding failure. Exceeding it without human input is unrecoverable.                                                                   |
| "Keeping research in conversation is faster than scratchpad"            | Scratchpad gated by rigor level. At standard/thorough, >500 words must go to scratchpad.                                                                            |
| "Plan auto-approved, so I can skip recording the decision"              | Every approval—auto or manual—is recorded in `decisions[]`. That array is the audit trail.                                                                          |
| "`Closes roadmap #123` reads fine, GitHub will figure out the issue"    | An intervening word breaks GitHub's closing-keyword parser: `closingIssuesReferences` stays empty and auto-done leaves the row `planned`. Use a bare `Closes #123`. |

## Success Criteria

- All phases in the spec are executed in order with plan → execute → verify → integrate → review per phase
- Every plan approval is recorded in `decisions[]` (auto or manual)
- Retry budget (3 attempts) is enforced — exhausted retries surface to user, never silently continue
- FINAL_REVIEW is a cold, `full` review of the diff from the merge base; its receipt passes `harness check-review-receipt`
- No commit follows the final review's head unreviewed: a fix after FINAL_REVIEW or OUTCOME_EVAL returns to FINAL_REVIEW, or the stamp says `+N commits not reviewed`
- Every review override and every dismissed blocking finding is a typed decision record in `decisions[]` carrying its `round` and `decidedBy`; a dismissal was answered by the human, or in trusted mode taken after a self-audit that ran and agreed (`audited`), before it was recorded; and a final review ends `passed` only when nothing of it was set aside in any round: `passed-with-dismissals` with a dismissal, `overridden` with a gate or findings override
- A phase is named by its 0-based position in `phases[]` everywhere: `index`, `currentPhase`, `reviews/phase-N/` and a decision's `phase`
- OUTCOME_EVAL runs at the ship boundary on the full `startingCommit..HEAD` change; a high-confidence `NOT_SATISFIED` halts before DONE and its verdict persists as an `execution_outcome` node
- State is persisted to `autopilot-state.json` after every state transition — re-invocation resumes correctly
- `harness validate` passes after every phase

## Examples

**Invocation:** `/harness:autopilot docs/changes/security-scanner/proposal.md`

Phases are numbered from 0 throughout, as in `phases[]`, the review directories and the decision records.

**INIT:** 3 phases found: Phase 0: Core Scanner (low), Phase 1: Rule Engine (high), Phase 2: CLI Integration (low).

**Phase 0 — ASSESS → PLAN:** harness-planner dispatched. Returns plan: `docs/changes/security-scanner/plans/2026-03-19-core-scanner-plan.md` (8 tasks).

**Phase 0 — APPROVE_PLAN (auto):** All signals false. "Auto-approved Phase 0: Core Scanner | auto | low | no concerns | 8 tasks."

**Phase 0 — EXECUTE:** harness-task-executor dispatched with plan path + session. 8 tasks complete. 2 checkpoint commits.

**Phase 0 — VERIFY:** harness-verifier dispatched. Pass. **REVIEW:** tier `light` (no rule held), 1/1 reviewers, receipt in `reviews/phase-0/`, receipt gate passed. 0 blocking, 2 notes.

**Phase 0 — PHASE_COMPLETE:** "Phase 0 complete. Next: 1: Rule Engine (high). Continue? → yes"

**Phase 1 — ASSESS:** High complexity. "Run `/harness:planning` interactively, then re-invoke." [User plans interactively. Re-invokes.]

**INIT (resume):** "Resuming from PLAN, phase 1: Rule Engine. Found plan: docs/changes/security-scanner/plans/2026-03-19-rule-engine-plan.md"

**Phase 1 — APPROVE_PLAN (paused):** Complexity: high triggered. "Approve? → yes" **EXECUTE → VERIFY → REVIEW → PHASE_COMPLETE.** 14 tasks, 1 retry. REVIEW: tier `full`, 5/5 reviewers, receipt in `reviews/phase-1/`; VALIDATE proposed one blocking finding for dismissal, the human agreed, and it is recorded as a `dismissed` decision with `"phase": 1` and `"round": 1`.

**Phase 2:** auto-plans and executes. **FINAL_REVIEW:** cold, tier `full`, 5/5 reviewers over the merge-base diff, receipt in `reviews/final-all/`, receipt gate passed. 0 blocking, 1 warning. `finalReview.status: "passed"`.

**DONE:** 3 phases, 30 tasks, 1 retry. "Create PR? → yes" <!-- not-a-pause: worked example output, not a step -->

**Retry exhaustion (during any phase):**

```
Task 4 fails → Retry 1/3: obvious fix applied, still fails
             → Retry 2/3: expanded context (related files + learnings), still fails
             → Retry 3/3: full context gather (test output + imports + plan), still fails
Budget exhausted. Recorded in .harness/failures.md.
Fix manually and continue / revise plan / stop?
```
