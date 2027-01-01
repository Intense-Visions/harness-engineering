# Harness Code Review

> Multi-phase code review pipeline — mechanical checks, graph-scoped context, parallel review agents, cross-agent deduplication, and structured output with technical rigor over social performance.

## When to Use

- When performing a code review (manual invocation or triggered by `on_pr` / `on_review`)
- When requesting a review of completed work (see Role A at the end of this document)
- When responding to review feedback (see Role C at the end of this document)
- NOT for in-progress work (complete the feature first)
- NOT for rubber-stamping (if you cannot find issues, look harder or state confidence level)
- NOT for style-only feedback (leave that to linters and mechanical checks)

## Argument Resolution

When invoked by autopilot (or with explicit arguments), resolve paths before starting:

1. **Session slug:** If `session-slug` argument provided, set `{sessionDir} = .harness/sessions/<session-slug>/`. Pass to `gather_context({ session: "<session-slug>" })`. All handoff writes go to `{sessionDir}/handoff.json`.
2. **Commit range:** If `commit-range` argument provided (e.g., `abc123..HEAD`), use as diff scope in Phase 2 MECHANICAL and Phase 7 OUTPUT. Otherwise, auto-detect from git environment. A standalone review reviews the checked-out HEAD: when the range's end is not HEAD (a PR by number, or a range such as `abc123..def456`), check that end out first, in a worktree of its own (`git worktree add <dir> <end>`), and run the review there. When the range's start is not an ancestor of its end (`git merge-base --is-ancestor <start> <end>` exits 1, as for `origin/main..HEAD` after main moved past the fork point), the base is not the range's start: it is the merge base with the default branch that `harness review-tier --moment standalone` prints on its `Review base:` line. The worktree checked out at the range's end has a detached HEAD, so no PR can be found from its branch: for a PR by number, pass `--pr <number>` to `harness review-attribution record` (Record attribution).
3. **Review directory and moment:** If your brief names a `review-dir` (for example `{sessionDir}/reviews/phase-{N}/`, where `{N}` is the phase's 0-based position, so `phase-0` for the first phase), you are a dispatched reviewer. That is the one test for dispatched mode. The brief also names the `moment`, the reviewed `base` and `head` (the `base` and `head` arguments, each a 40-character sha, written as `base` and `head` in your findings file) and your reviewer id. Write only your findings file there. Write no `receipt.json`, do not run the receipt gate and do not run `harness review-attribution record`; the dispatching session does all three. Otherwise this run owns the review: it writes its own receipt, gates it and records attribution (see Review Receipt).

When no arguments are provided (standalone invocation), session slug is unknown — omit from `gather_context`, fall back to global `.harness/` paths. Diff scope auto-detected.

---

## Process

### Pause points

Every point below where this skill stops for the human carries a marker line, `_Pause point (<class>): resolve per the Pause Protocol._` followed by a `<!-- pause: <class> -->` comment. Resolve each one with the Pause Protocol: `agents/skills/templates/pause-protocol.md` (also shipped in the harness CLI package at `dist/agents/skills/templates/pause-protocol.md`).

- Re-read autonomy at every pause point: `gather_context({ path, session, include: ["autonomy"] })`.
- `irreversible` and `gate` pauses stop at every autonomy level.
- A `ceremony` or `judgment` pause auto-resolves only when autonomy is `trusted`, the pause states a recommendation, a `judgment` fork passed the self-audit, and `record_auto_decision` returned `recorded: true`. In every other case, pause exactly as written below.
- If you cannot read the protocol or resolve autonomy, pause.

### Iron Law

**Review identifies issues. Review never fixes them.**

A reviewer who applies fixes is no longer reviewing — they are editing with reviewer authority and no review. Suggest the fix in the finding. Do not apply it. If you catch yourself writing production code during review, STOP. You have crossed the boundary. <!-- not-a-pause: self-correction, not a human ask -->

The review runs as a 7-phase pipeline. Each phase has a clear input, output, and exit condition.

```
Phase 1: GATE --> Phase 2: MECHANICAL --> Phase 3: CONTEXT --> Phase 3.5: CALIBRATE
                                                                                 |
                                                                                 v
Phase 7: OUTPUT <-- Phase 6: DEDUP+MERGE <-- Phase 5: VALIDATE <-- Phase 4: FAN-OUT
```

| Phase          | Tier  | Purpose                                                                          | Exit Condition                                    |
| -------------- | ----- | -------------------------------------------------------------------------------- | ------------------------------------------------- |
| 1. GATE        | fast  | Skip ineligible PRs (CI only)                                                    | PR eligible, or exit with reason                  |
| 2. MECHANICAL  | none  | Lint, typecheck, test, sec scan                                                  | All pass -> continue; any fail -> report and stop |
| 3. CONTEXT     | fast  | Scope context per review domain                                                  | Context bundles assembled for each subagent       |
| 3.5. CALIBRATE | none  | Pick depth tier + activate conditional subagents                                 | DepthCalibration recorded in PipelineContext      |
| 4. FAN-OUT     | mixed | Reviewers the review tier calls for (`full`: 4 base + N conditional; `light`: 1) | Every required reviewer returns ReviewFinding[]   |
| 5. VALIDATE    | none  | Exclude mechanical dupes, verify                                                 | Unvalidated findings discarded                    |
| 6. DEDUP+MERGE | none  | Group, merge, assign severity                                                    | Deduplicated finding list with merged evidence    |
| 7. OUTPUT      | none  | Text output or GitHub comments                                                   | Review delivered, exit code set                   |

### Finding Schema

```typescript
interface ReviewFinding {
  id: string; // unique, for dedup
  file: string; // file path
  lineRange: [number, number]; // start, end
  domain: 'compliance' | 'bug' | 'security' | 'architecture';
  severity: 'critical' | 'important' | 'suggestion';
  title: string; // one-line summary
  rationale: string; // why this is an issue
  suggestion?: string; // fix, if available
  evidence: string[]; // supporting context from agent
  validatedBy: 'mechanical' | 'graph' | 'heuristic';
  // Additive — populated by the new conditional subagents only:
  subagent?:
    | 'compliance'
    | 'bug'
    | 'security'
    | 'architecture'
    | 'learnings'
    | 'adversarial'
    | 'typescript-strict'
    | 'frontend-races';
  confidence?: 'high' | 'medium' | 'low' | 25 | 50 | 75 | 100;
  // Attribution: required on every critical or important finding of a review that emits a receipt:
  findingClass?: 'stale-claim' | 'edge-case' | 'weak-test' | 'collateral' | 'design' | 'other';
  escapedFrom?: 'spec' | 'plan' | 'execution' | 'verification' | 'none';
  // Required on every critical or important finding of the security reviewer (unit 5b):
  exploit?: { attacker: SecurityAttacker; steps: string; observed: string; reproduction?: string };
}
```

`subagent` and `confidence` are additive — existing 4 agents leave them
undefined. Numeric `confidence` values follow the anchored rubric at
[references/confidence-rubric.md](references/confidence-rubric.md).

`findingClass` and `escapedFrom` are set on every `critical` or `important` finding, by every
reviewer, following [references/attribution-rubric.md](references/attribution-rubric.md).
`escapedFrom` names the earliest pipeline stage that should have caught the finding. A findings
file that holds a `critical` or `important` finding without both labels is invalid and fails
the receipt gate.

`exploit` proves a `critical` or `important` finding of the `security` reviewer: the attacker
(`SecurityAttacker`, one of the seven names in Threat model and exploit proof), the steps or the
probe that was run, what was observed, and optionally a path or command that reproduces it. A
`security` finding at either severity without it fails the receipt gate
(`SECURITY_FINDING_UNPROVEN`); an `exploit` with an unknown attacker or a blank `steps` or
`observed` makes the findings file invalid.

### Flags

| Flag              | Effect                                                                               |
| ----------------- | ------------------------------------------------------------------------------------ |
| `--comment`       | Post inline comments to GitHub PR via `gh` CLI or GitHub MCP                         |
| `--deep`          | Pass `--deep` to `harness-security-review` for threat modeling                       |
| `--no-mechanical` | Skip mechanical checks (useful if already run in CI)                                 |
| `--ci`            | Enable eligibility gate, non-interactive output                                      |
| `--fast`          | Skip learnings, fast-tier agents for all fan-out slots                               |
| `--thorough`      | Always load learnings, full roster + meta-judge, learnings in output                 |
| `--depth`         | Override Phase 3.5 calibration: `quick`/`standard`/`deep`. `deep` activates all subs |

### Rigor Levels

Set via `--fast` or `--thorough` flags (or passed by autopilot). Default is `standard`.

| Phase      | `fast`                                        | `standard` (default)                                       | `thorough`                                                                                                                                                                                     |
| ---------- | --------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3. CONTEXT | Skip learnings entirely                       | Load learnings if file exists; score via filterByRelevance | Always load learnings; warn if missing                                                                                                                                                         |
| 4. FAN-OUT | All agents at fast tier. Reduced focus areas. | Default tier assignments                                   | Full roster + meta-judge confirms findings cited by multiple agents, flags contradictions, and surfaces cross-cutting concerns <!-- not-a-pause: describes the meta-judge, not a human ask --> |
| 7. OUTPUT  | Standard format                               | Standard format                                            | Include "Learnings Applied" section with relevance scores                                                                                                                                      |

### Model Tiers

Tiers are abstract labels resolved at runtime from project config. If no config exists, all phases use the current model.

| Tier       | Default      | Used By                              |
| ---------- | ------------ | ------------------------------------ |
| `fast`     | haiku-class  | GATE, CONTEXT                        |
| `standard` | sonnet-class | Compliance agent, Architecture agent |
| `strong`   | opus-class   | Bug Detection agent, Security agent  |

### Review Learnings Calibration

Before starting the pipeline, check for a project-specific calibration file. Behavior by rigor:

- **`fast`:** Skip entirely. Do not read or score learnings.
- **`standard`:** Read if file exists, score and filter. If missing, use default focus areas.
- **`thorough`:** Always read. If `.harness/review-learnings.md` missing, log warning.

If `.harness/review-learnings.md` exists (and rigor is not `fast`):

1. **Useful Findings section** — prioritize these categories (historically caught real issues).
2. **Noise / False Positives section** — de-prioritize or skip (wastes author time).
3. **Calibration Notes section** — apply as project-specific overrides.

#### Learnings Relevance Scoring

When learnings are loaded (standard or thorough), score against diff context before applying:

1. **Build diff context string.** Concatenate changed file paths + diff summary.
2. **Score each learning** via `filterByRelevance(learnings, diffContext, 0.7, 1000)` from `packages/core/src/state/learnings-relevance.ts`. Only learnings >= 0.7 retained, sorted by score, truncated to 1000-token budget.
3. **Apply filtered learnings:** boost priority for passing Useful Findings, suppress passing Noise entries, apply passing Calibration Notes as overrides.
4. **If none pass 0.7 threshold,** use default focus areas. No fallback to unscored inclusion.

After review, consider suggesting `.harness/review-learnings.md` creation if you notice patterns that would benefit from calibration.

## Pipeline Phases

### Pre-Pipeline: Self-Review Baseline

Generate a self-review checklist via `create_self_review` to establish baseline expectations before deeper analysis. This checklist feeds into Phase 4 subagents as an additional input.

### Phase 1: GATE

**Tier:** fast | **Mode:** CI only (`--ci`). Skip when invoked manually.

Checks whether the PR should be reviewed at all, preventing wasted compute in CI.

**Checks:**

1. **PR state:** Closed or merged? -> Skip: "PR is closed."
2. **Draft status:** Draft? -> Skip: "PR is draft."
3. **Trivial change:** All changed files `.md`? -> Skip: "Documentation-only change."
4. **Already reviewed:** Same commit range reviewed before? -> Skip: "Already reviewed at {sha}."

```bash
gh pr view --json state,isDraft,files
gh pr diff --name-only | grep -v '\.md$' | wc -l  # 0 means docs-only
```

**Exit:** If any check triggers skip, output reason and exit 0. Otherwise continue to Phase 2.

---

### Phase 2: MECHANICAL

**Tier:** none (no LLM) | **Mode:** Skipped with `--no-mechanical`.

Run mechanical checks to establish an exclusion boundary. Issues caught here are excluded from AI review (Phase 4).

**Checks:**

1. **Harness validation:** `assess_project({ path, checks: ["validate", "deps", "docs"], mode: "detailed" })` — runs checks in parallel.
2. **Diff analysis:** Run `analyze_diff` to get a structured breakdown of changes by file, category, and risk level.
3. **Security scan:** `run_security_scan` on changed files with `record: false`. Record findings with rule ID, file, line. A review changes no tracked file: without `record: false` the tool appends the scan to the tracked `.harness/security/timeline.json`, and the dirty tree then fails the receipt gate (`WORKTREE_DIRTY`).
4. **Type checking:** Run `tsc --noEmit`. Record errors.
5. **Linting:** Run linter. Record violations.
6. **Tests:** Run test suite. Record failures.

**Output:** Set of mechanical findings (file, line, tool, message) forming the exclusion list for Phase 5.

#### Evidence Gate (session-aware)

When `sessionSlug` is available, load evidence entries from session state and cross-reference with findings:

1. Load: `readSessionSection(projectRoot, sessionSlug, 'evidence')`
2. Check if evidence entries reference the same file:line as each finding
3. Unmatched findings tagged `[UNVERIFIED]`
4. Append coverage report: evidence entries count, findings with evidence, coverage %

When no session is available, skip silently. Evidence checking enhances but does not gate reviews.

**Exit:** If harness validate, typecheck, or tests fail, report in Strengths/Issues/Assessment format and stop. Lint warnings and security findings do not stop the pipeline -- recorded for exclusion only. A review that ends here dispatched no reviewer and writes no receipt, so there is nothing to gate and nothing to record: the red check is the result. In dispatched mode, write no findings file and return a report whose first line is `MECHANICAL FAILED`, followed by each failing check with its output. The session that dispatched you treats that as a red check to fix, not as a reviewer that did not run and not as a failed receipt gate (harness-autopilot, REVIEW step 3).

#### Lifecycle skill hooks — `after:mechanical`

This skill is a hook-supporting consumer of the cross-skill `skillHooks` framework (defined in `@harness-engineering/core`, `resolveSkillHooks`; see harness-autopilot's "Lifecycle skill hooks" section for the full contract). Its declared hookable event is **`after:mechanical`**: additional project-declared checks that run once the mechanical exclusion boundary is established, before the AI fan-out.

Resolve `resolveSkillHooks(config, "harness-code-review", "after:mechanical")` from `skillHooks` in `harness.config.json` (default none ⇒ no-op, no regression). Run each hook in order by kind: a `command` hook runs via the command-runner with the hook env/stdin context (cannot-spawn ⇒ hard halt; ran-and-non-zero ⇒ a finding); a `prompt` hook appends its text to the review context; a `skill` hook runs as an extra reviewer with the same mechanical context. An unresolvable hooked skill is a hard halt (recorded, never a silent skip), matching the framework's false-green protection. Hook findings merge into the same exclusion/aggregation as the built-in mechanical checks. Additional lifecycle events (`before:run` / `after:run`, `on:failure`) follow the same grammar when this skill opts in at those points.

**Craft domains auto-wire at `after:mechanical` (default, zero-config, forward-wired, ADVISORY).**
Alongside the project's configured hooks, resolve craft's advisory domains:
`resolveReviewHooksWithCraft(config, "harness-code-review", "after:mechanical", { changedFiles, availableSkills })`
(from `@harness-engineering/core`), with
`planCraftReviewDomains("harness-code-review", "after:mechanical", changedFiles, availableSkills)`
for the `{ wired, skipped, expected, files }` split. The full contract lives in harness-autopilot's
"Craft domains auto-wire" subsection; what is specific to THIS host is below.

- **TIMING ASYMMETRY — craft runs PRE-review here and POST-review under autopilot.**
  `after:mechanical` fires once the mechanical exclusion boundary is set and **before** the
  Phase 4 AI fan-out, whereas autopilot's `after:REVIEW` / `after:FINAL_REVIEW` fire **after** its
  reviewer has run. The two hosts are therefore NOT interchangeable. It is deliberate — the
  reviewers of Phase 4 can see craft's findings, which is an improvement — and it is recorded
  once more at `CRAFT_REVIEW_EVENTS_BY_HOST` (`packages/core/src/hooks/craft-review-hooks.ts`), so
  prose and vocabulary cannot drift apart unnoticed.
- **A not-installed craft domain is SKIPPED, never a hard halt — an EXCEPTION to the paragraph
  above.** That paragraph's "An unresolvable hooked skill is a hard halt" governs USER-DECLARED
  `skillHooks` entries. Craft domains arrive as harness-OPTIMISTIC forward-wired defaults, so
  `resolveReviewHooksWithCraft` filters an uninstalled domain out and it is recorded in the
  denominator. Do NOT halt the review because a craft skill nobody asked for is absent. The
  distinction is intent, exactly as for the canary detectors:
  harness-optimistically-defaulted-but-not-installed = skip;
  user-declared-but-unresolvable = hard halt.
- **Craft findings are ADVISORY and MUST NOT enter the mechanical exclusion set.** Report them in
  their own section. They must never be merged into the Phase 2 exclusion list that Phase 5
  (VALIDATE) subtracts from the AI findings — a craft taste judgment at `file:line` discarding a
  reviewer's real finding at the same `file:line` is a false green manufactured by this very
  wiring. They also do not contribute to the `error`/`warn` severity counts and never change the
  Assessment.
- **DIFF-SCOPED — forward `plan.files[skill]` as the craft skill's `files`, resolved to ABSOLUTE
  paths**, together with a `promptBudget` where that domain's MCP tool accepts one (see each craft
  skill's "Invoked as a review hook" section; `mcp__harness__design_craft` does not — it accepts
  neither `promptBudget` nor `maxFiles`, so bound it with `phases` / `mode` instead or it runs all
  three phases over 13 rubrics with no ceiling). `plan.files` holds repo-relative POSIX paths, and
  forwarding them unresolved behaves differently by domain: the nine collector-based domains
  resolve a relative entry against the tool's `path` (never the process CWD), so they still read
  the in-diff file (`packages/cli/tests/shared/craft/relative-files-scope.test.ts`), while
  `mcp__harness__design_craft` has no collector, resolves a relative entry against the process
  CWD, and THROWS `ENOENT` out of `runCritique`, which has no try/catch
  (`packages/cli/tests/design-craft/phases/files-path-form.test.ts`). Resolving every entry to an
  absolute path first is correct for all ten domains and required for design_craft.
  Never call `rule.owns()` yourself. When the
  changed-file set is unknown, nothing activates and every domain is reported `no-diff-context`;
  do not fall back to a repository walk.
- **One event, so no `alreadyRanFor`.** This host resolves craft once per run; the
  once-per-phase-per-diff de-duplication exists for autopilot's TWO review moments and has no
  counterpart here.
- **Only a run that owns its review resolves craft here.** In dispatched mode (your brief names a
  `review-dir`), and when harness-autopilot runs this Phase 2 in its own session for a `full`
  review, do NOT resolve craft at `after:mechanical`. harness-autopilot is the host of that
  review: it resolves the craft domains once, at its own `after:REVIEW` or `after:FINAL_REVIEW`,
  and writes their output to `hook-<name>.json` in the review directory. Resolving them here as
  well would critique the same diff twice. The project's configured `skillHooks` for
  `after:mechanical` (the paragraph above) still run in both cases, run by the session that
  orchestrates the review: a dispatched reviewer cannot dispatch, so in dispatched mode you run
  none of them. Only the craft auto-wiring moves to the host, and the canary auto-wiring with it.
- **Report the denominator, including skips** — "craft domains: 2/3 activated, 1 skipped:
  unsupported-language" — in the same report as the hook denominator. A surprising `0/M` renders
  as `0/M`, never as silence.

**Canary detectors auto-wire at `after:mechanical` (default, zero-config, forward-wired, ADVISORY).**
Canary's deterministic test detectors, the ones autopilot runs at its review moments, run here too.
Resolve them with
`resolveReviewHooksWithCanary(config, "harness-code-review", "after:mechanical", { canaryPresent: true, availableSkills, changedFiles })`
(from `@harness-engineering/core`), with
`planCanaryReviewDetectors(true, "after:mechanical", availableSkills, changedFiles)` for the
`{ wired, skipped, skipReason, expected }` split. Core holds the detector list, the name matching
and the dedup against `skillHooks`; do not restate them here. This resolver and craft's each return
the configured hooks as well: run those once.

- **The skill catalog decides presence.** Build `availableSkills` from the skills you can dispatch,
  names as listed (`canary:<name>` is fine), and always pass `canaryPresent: true`. Do not call
  `canary_probe` for this: it checks the canary CLI on PATH, which is a separate install from the
  plugin that ships the detectors.
- **ADVISORY.** Give the detectors' findings to the Phase 4 reviewers as context and report them in
  their own section. As with craft, they never enter the mechanical exclusion set, never count
  toward severity and never change the Assessment. A reviewer that agrees with one raises it as
  its own finding. Write each detector's result to `hook-<name>.json` in the review directory.
- **A detector that does not run is recorded, never a halt.** Not installed, failed or abstained:
  name it in the denominator and carry on. A detector the project declares in `skillHooks` is a
  configured hook and keeps the hard-halt rule above.
- **A review changes no tracked file.** Run each detector read-only over the reviewed diff.
  `canary-katana` appends to its ledger by default, so pass `--no-write`; a tracked ledger would
  otherwise fail the receipt gate (`WORKTREE_DIRTY`).
- **Only a run that owns its review resolves the detectors here**, as for craft. With a
  `review-dir` in your brief, or when harness-autopilot runs this Phase 2 in its own session, do
  not: autopilot runs them at `after:REVIEW` or `after:FINAL_REVIEW`, and they would run twice.
- **Report the denominator** in one line, naming what was skipped and why: "canary detectors: 4/4
  ran", or "canary detectors: 0/4 ran, 4 skipped: no-test-files". Count a detector as run only when
  it returned a result.

---

### Phase 3: CONTEXT

**Tier:** fast | **Purpose:** Assemble scoped context bundles per review domain. Each subagent receives only domain-relevant context.

#### Change-Type Detection

Determine change type to shape review focus:

1. **Commit prefix:** `feat:` -> feature, `fix:` -> bugfix, `refactor:` -> refactor, `docs:` -> docs
2. **Diff heuristic:** New files + tests -> feature; small changes + test -> bugfix; renames/moves -> refactor; only `.md` -> docs
3. **Default:** If ambiguous, treat as feature (most thorough review).

#### Context Scoping

| Domain            | With Graph                                                | Without Graph (Fallback)                                  |
| ----------------- | --------------------------------------------------------- | --------------------------------------------------------- |
| **Compliance**    | Convention files + changed files                          | Same (no graph needed)                                    |
| **Bug Detection** | Changed files + dependencies via `query_graph`            | Changed files + imported files (`grep import`)            |
| **Security**      | Security paths + data flow via `query_graph`              | Changed files + files with auth/crypto/SQL/shell patterns |
| **Architecture**  | Layer boundaries + imports via `query_graph`/`get_impact` | Changed files + `harness check-deps` output               |

Run `compute_blast_radius` on changed files to identify downstream modules that may be affected and should be included in context bundles.

#### 1:1 Context Ratio Rule

- **Small diffs (<20 lines):** 3:1 context-to-diff ratio.
- **Medium diffs (20-200 lines):** 1:1 ratio. Full files + immediate dependencies.
- **Large diffs (>200 lines):** 1:1 floor. Prioritize ruthlessly. Flag as review concern.

#### Context Gathering Priority

1. Files directly imported/referenced by changed files
2. Corresponding test files (note if missing)
3. Spec/design docs mentioning changed components
4. Type definitions consumed or produced by changed code
5. Recent commits touching the same files

#### Graph-Enhanced Context

When `.harness/graph/` exists, use `gather_context` for efficient assembly:

```json
gather_context({
  path: "<project-root>",
  intent: "Code review of <change description>",
  skill: "harness-code-review",
  session: "<session-slug-if-provided>",
  tokenBudget: 8000,
  include: ["graph", "learnings", "validation"]
})
```

Replaces manual `query_graph` + `get_impact` + `find_context_for` calls. Falls back gracefully when no graph exists. Supplement with targeted `query_graph` calls for domain-specific scoping.

#### Context Assembly Commands

```bash
git diff --stat HEAD~1                    # measure diff size
git diff HEAD~1 -- <file>                 # per-file diff
grep -n "import\|require\|from " <file>   # find imports
find . -name "*<module>*test*" -o -name "*<module>*spec*"
grep -rl "<component>" docs/changes/ docs/design-docs/ docs/plans/   # docs/changes/*/plans/ covered by docs/changes/; docs/plans/ kept for legacy
grep -rn "interface\|type\|schema" <changed-file> | head -20
```

#### Commit History Context

```bash
git log --oneline -5 -- <affected-file>
```

Use to determine: **Hotspot?** (3+ changes in last 5 commits) **Recently refactored?** **Multiple authors?** **Last change was bugfix?** (yellow flag)

**Exit:** Context bundles assembled for each domain the review's reviewers cover: all four in a `full` review, compliance and bug detection in a `light` one. Continue to Phase 3.5.

---

### Phase 3.5: CALIBRATE DEPTH

**Tier:** none (mechanical) | **Purpose:** Pick a depth tier (Quick/Standard/Deep) from diff size + risk-keyword detection and decide which conditional subagents activate in Phase 4. In a `full` review the four base reviewers (`compliance`, `bug`, `security`, `architecture`) run whatever this phase decides; the calibration gates only the conditional reviewers. A `light` review runs one reviewer, `compliance-bug`, and no conditional reviewer.

**Inputs:** `DiffInfo`, commit message, optional `--depth quick|standard|deep` override.

**Steps:**

1. **Count changed lines.** Sum `+`/`-` lines per file, excluding test files (`*.test.{ts,tsx,js,jsx}`, `__tests__/**`, `*.spec.{ts,tsx,js,jsx}`), generated files (`*.generated.{ts,tsx,js,jsx}`), lockfiles (`pnpm-lock.yaml`, `package-lock.json`, `yarn.lock`), and `dist/` / `build/` directories.
2. **Detect risk keywords.** Match the canonical keyword list from [references/risk-keywords.md](references/risk-keywords.md) against the diff content, file paths, and commit message (case-insensitive, whole-word for single-word keywords, substring for multi-word keywords like `external API`).
3. **Compute tier.**
   - **Quick:** `< 50` lines AND `0` keywords
   - **Standard:** `50–199` lines OR exactly `1` keyword
   - **Deep:** `≥ 200` lines OR `≥ 2` keywords
4. **Compute activation set** (`adversarial`, `typescript-strict`, `frontend-races`):
   - `adversarial` — active at Standard or Deep
   - `typescript-strict` — active when the diff contains a non-test `.ts` or `.tsx` (excluding `*.d.ts`)
   - `frontend-races` — active when `typescript-strict` is active AND the diff contains one of `.tsx`, `useEffect`, `useState`, `setTimeout`, `setInterval`, `addEventListener`, `data-controller=`
5. **Override (`--depth deep`)** — forces Deep tier and activates all three conditional subagents.

**Output:** `DepthCalibration { depth, changedLines, riskSignals, activations, overridden }` recorded in `PipelineContext`. Phase 7 displays the calibration result at the top of the review.

**Exit:** Calibration complete. Continue to Phase 4.

---

### Phase 4: FAN-OUT

**Tier:** mixed | **Purpose:** Run the reviewers the review tier calls for, each in its own dispatch with domain-scoped context. Each produces `ReviewFinding[]` and writes its own findings file.

#### Review tier and dispatch

| Tier    | Reviewers                                                                                           | Dispatch                                                                                                          |
| ------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `light` | One reviewer, `compliance-bug`, covering compliance and bug detection, after the mechanical checks  | One dispatch, or this session itself                                                                              |
| `full`  | `compliance`, `bug`, `security`, `architecture`, plus each conditional reviewer Phase 3.5 activates | One dispatch per reviewer, issued by the session running this skill, or the coded pipeline under `review.backend` |

- **Run `harness review-tier` and use its output.** It prints the tier, the reasons for it and the resolved backend (`--json` for JSON): `harness review-tier --moment standalone` for a direct run, and `--base <sha> --head <sha> --complexity <low|medium|high> --rigor <fast|standard|thorough>` for a phase. Add `--pipeline-runner` when the `run_code_review` tool is callable in this session. The command runs git from the repository top level, so it prints the same answer from any directory of the repository; `review.backend` is read from the `harness.config.json` at that top level too. A diff too large for git's output buffer gives `full` with the reason `diff-too-large`, never `light`. It exits 1 when it cannot compute a tier. For a final review it also prints the base the receipt gate will demand, from the gate's own resolver: `Review base: <sha> (merge-base; …)`, `Review base: <sha> (starting-commit; …)` (with `--session`, when no default branch resolves) or `Review base: unresolved (<why>)` (`base`, `baseSource`, `head`, or `baseUnresolved`, in JSON); it takes its base from that line as harness-autopilot FINAL_REVIEW step 2 says. With a base it also prints `Review head: <sha>`, the commit the base was computed at; a final range that changes no files exits 1 (`the final range <base>..<head> is empty (it changes no files)`), which harness-autopilot FINAL_REVIEW step 2 records as a final review skipped as empty. A standalone review takes its `diff.base` from the range it reviews, resolved as Argument Resolution says (its end checked out, a start that is not an ancestor of the end replaced by the merge base): a `commit-range` argument names that range, and its first commit is the base. Without one the command prints the advised base, the merge base with the default branch, and when none resolves it prints `Review base: unresolved (no default-branch merge base: name the range to review explicitly …)`: then pass the range as a `commit-range` argument. The gate checks a standalone base only for ancestry. `--session` applies to `--moment final` only and is an error with any other moment, as `--base` is with any moment but `phase`. `--target <ref>` names the remote-tracking branch the reviewed branch merges into when that is not the default branch (a stacked PR's base, such as `origin/feat/parent`): the base is then the merge base with that ref. Only a ref under `refs/remotes/` is accepted; a sha, a HEAD-relative name, a local branch or a tag gives `Review base: unresolved`. The command prints the full ref (`target` in JSON), and a final receipt records it as `diff.target`, which the gate reads. A standalone review of a stacked PR records it as `diff.target` too: the gate does not check it there, and attribution reads merges of that branch after the stamp's final row as merges of the base. The rules in this section describe what the command computes and are the fallback when the CLI is unavailable. A session that cannot dispatch runs `light` whatever the command printed (A session that cannot fan out, below).
- **A standalone run that can dispatch subagents is `full`.** The final review is always `full`. A phase is `full` when its diff, a changed path or any commit message of its range matches a risk keyword ([references/risk-keywords.md](references/risk-keywords.md)), the diff touches a package entry point, the phase's complexity is `high` or the rigor is `thorough`; otherwise it is `light`. The diff's content is read as text whatever git attributes say: a file marked `-diff` or `binary` in a `.gitattributes` file or in `.git/info/attributes` is still matched. Of a commit message's trailers, only identity trailers are left out of the match. This is the one statement of the rule in the skills; the code that applies it is `IDENTITY_TRAILER` in `packages/core/src/review/tier-selector.ts`, and `harness review-tier` is what decides: among the lines git itself identifies as trailers (`git log --format='%(trailers:only)'`), a trailer is an identity trailer when its key ends in `-by` (any such key), or is `Cc`, `Change-Id` or `Claude-Session`, compared without regard to case. A trailer of the message is matched to git's by its key and value as git parses them, not by its line text, so a trailer whose spacing git normalises (`Signed-off-by :  A` prints as `Signed-off-by: A`) is still left out. Every other trailer is matched like the rest of the message, so `Claude-Session:` never forces `full` and a closing `Security: the token check now runs before the cache lookup` line does.
- **Dispatched mode (D7).** You are in dispatched mode when, and only when, your brief names a `review-dir`. Decide it once, at skill start, by that test alone. A dispatched reviewer writes only its own findings file, validates it (Reviewer findings files, self-check), writes no receipt, runs no gate, records no attribution and skips Review Acceptance; the session that dispatched it does the rest. The reviewer id in the brief says which of two dispatched reviewers you are:
  - **The dispatched `light` reviewer** (the brief says tier `light`, reviewer id `compliance-bug`): you are the whole review. Run Phase 2 (MECHANICAL) and Phase 3 (CONTEXT) yourself, do the compliance and bug-detection passes yourself, and write one findings file, `compliance-bug.json`. If Phase 2 fails, write no findings file and return the `MECHANICAL FAILED` report Phase 2 describes.
  - **A per-domain reviewer of a `full` review** (the brief names one of `compliance`, `bug`, `security`, `architecture`, `adversarial`, `typescript-strict`, `frontend-races`): you are one reviewer of several. Run no mechanical check, no context phase and no calibration: the session that dispatched you ran Phases 2, 3 and 3.5 and gave you the context bundle. Review your own domain only (its section of this phase) and write `<reviewerId>.json`.
- **A session that cannot fan out.** A run whose brief names no `review-dir` owns its review. When its tool list has no subagent-spawning tool it cannot dispatch reviewers, so it runs a single-context `light` review: Phase 2 and Phase 3, the compliance and bug-detection passes, one findings file as `compliance-bug`, and then its own receipt (`tier: "light"`, that single reviewer), gate and attribution. A review it runs again after a fix is in a context that has seen the earlier findings, so that receipt records `coldContext: false` and `priorFindingsSupplied: true`. The receipt records what `harness review-tier` printed (`computedTier`, `tierReasons`); when that was `full` it also records `demotion: "no-subagent-tool"` and says in its output that the review ran below its computed tier. A `light` receipt whose `computedTier` is `full` and that carries no demotion fails `TIER_DEMOTED`. This is not dispatched mode: Review Acceptance still applies to a standalone run. `compliance-bug` is the only reviewer a `light` receipt may require; the gate enforces the id (`LIGHT_TIER_ROSTER`). Never record `full` for a review whose reviewers did not each run in their own dispatch.
- **Who writes the receipt** follows one rule, the same rule harness-autopilot states: a run given a `review-dir` writes only its findings file, and the session that dispatched it writes the receipt, gates it and records attribution; a run given none owns its review and does all of it.
- **Backend.** `review.backend` in the repository top's `harness.config.json` (or the file the global `-c` option names) is `"agent"` (the default) or `"pipeline"`; any other value is an error (exit 1). `harness review-tier` reads it and prints the backend to use, marked `DEGRADED` when the pipeline is configured and no runner resolved. A `light` review always resolves to the agent backend, whatever the key says: the rule is in core (`resolveReviewBackend`), so every caller gets the same answer. With `"pipeline"`, a `full` review calls the `run_code_review` tool, reads every page of its findings (`offset` / `limit`; `findingCount` is the total) and writes one findings file per reviewer from them, grouped by `domain` (and by `subagent` for conditional reviewers). Findings whose `domain` is `learnings` (`PIPELINE_DOMAINS_OUTSIDE_RECEIPT`), and any domain or subagent that is not a receipt reviewer id, are no reviewer's: write no findings file for them and leave them outside the receipt and its counts, as hook findings are; report them in the review output apart from the reviewers' findings. Every required reviewer gets a file, with `"findings": []` when its domain returned nothing: a required reviewer without one is `ran: false`, and the gate fails. The tool sets neither attribution label and reports no per-reviewer file list, so this session sets `findingClass` and `escapedFrom` on each `critical` or `important` finding from the rubric and lists the files of the diff it passed to the tool as `examinedFiles`. The tool builds no exploit either: a `critical` or `important` `security` finding the tool returned carries no exploit, so write it as a `suggestion` (its title prefixed `Unproven:`), unless this session proves it as Threat model and exploit proof says and records the `exploit`. If the tool reports `stoppedByMechanical`, the mechanical checks failed: follow the Phase 2 exit rule (no reviewer ran, no receipt is written). If it reports `skipped`, no reviewer ran: record each as `ran: false`. If that tool is not callable in this session, run the agent backend and record `backend: "agent"` in the receipt.
- **Every reviewer brief** names the reviewer id, the review directory (`review-dir`), the moment, the reviewed base and head as resolved 40-character shas, the diff range, the reviewer's context bundle, the attribution rubric ([references/attribution-rubric.md](references/attribution-rubric.md)) and the path of the findings file to write. It tells the reviewer to write only that file, to set `base` and `head` in it to the reviewed base and head, to list in `examinedFiles` only files that `git diff --name-only --no-renames -z <base>..<head>` prints (the `-z` form gives each path as it is, without the quoting git applies to a non-ASCII name, which is the form the gate compares), to start every finding id with its reviewer id (ids are unique across a review), and to run `harness check-review-receipt --findings <file> --base <base> --head <head>` on the file before returning, correcting the file only for a code about its content and otherwise stopping to report the code (Reviewer findings files, self-check). A reviewer dispatched for one domain reviews that domain only; the session that dispatched it ran MECHANICAL, CONTEXT and CALIBRATE DEPTH and writes the receipt. The `security` and `adversarial` briefs also carry the threat model and the exploit rules (Threat model and exploit proof, below).

**Rigor overrides:**

- **`fast`:** All agents at fast tier (haiku-class), reduced reasoning depth.
- **`standard`:** Default tiers per agent.
- **`thorough`:** Default tiers + meta-judge pass (strong tier) cross-validating findings, flagging contradictions, surfacing cross-cutting concerns.

#### Compliance Agent (standard tier)

Reviews adherence to project conventions, standards, and documentation.

**Input:** Compliance context bundle (convention files + changed files + change type)

**Focus by change type:**

_Feature:_

- [ ] **Spec alignment:** Implementation matches spec? All specified behaviors present?
- [ ] **API surface:** New interfaces minimal and well-named? Could exports be kept internal?
- [ ] **Backward compatibility:** Breaks existing callers? Migration path documented?

_Bugfix:_

- [ ] **Root cause identified:** Addresses root cause, not symptom?
- [ ] **Original issue referenced:** Commit/PR references bug report?
- [ ] **No collateral changes:** Only necessary changes?

_Refactor:_

- [ ] **Behavioral equivalence:** Existing tests pass without modification?
- [ ] **No functionality changes:** No new behavior introduced?

_Docs:_

- [ ] **Accuracy:** Documented behaviors match code?
- [ ] **Completeness:** All public interfaces documented?
- [ ] **Consistency:** Follows existing style and terminology?
- [ ] **Links valid:** All internal links resolve?

**Output:** `ReviewFinding[]` with `domain: 'compliance'`

---

#### Bug Detection Agent (strong tier)

Reviews for logic errors, edge cases, and correctness issues.

**Input:** Bug detection context bundle (changed files + dependencies)

**Focus areas:**

- [ ] **Edge cases:** Boundary conditions (empty, max, null, concurrent)
- [ ] **Error handling:** Appropriate level, helpful messages, no silent swallowing
- [ ] **Logic errors:** Off-by-one, incorrect boolean logic, missing early returns
- [ ] **Race conditions:** Concurrent shared state access, missing locks/atomics
- [ ] **Resource leaks:** Unclosed handles, missing cleanup in error paths
- [ ] **Type safety:** Mismatches, unsafe casts, missing null checks
- [ ] **Test coverage:** Happy path, error paths, edge cases. Meaningful, not just present.
- [ ] **Regression tests:** For bugfixes -- test that would have caught the bug

**Output:** `ReviewFinding[]` with `domain: 'bug'`

---

#### Security Agent (strong tier) -- via harness-security-review

Invokes `harness-security-review` in changed-files mode as the security fan-out slot.

**Input:** Security context bundle (security-relevant paths + data flows)

**Invocation:** Pipeline invokes `harness-security-review` with scope `changed-files`:

- Skips Phase 1 (SCAN) -- reads mechanical findings from PipelineContext
- Runs Phase 2 (REVIEW) -- OWASP baseline + stack-adaptive on changed files
- Skips Phase 3 (THREAT-MODEL) unless `--deep` was passed
- Returns `ReviewFinding[]` with security fields (`cweId`, `owaspCategory`, `confidence`, `remediation`, `references`)

**Focus areas:**

1. **Semantic security review** (beyond mechanical scanners):
   - Input flowing through multiple functions to dangerous sinks (SQL, shell, HTML)
   - Missing authorization on new/modified endpoints
   - Sensitive data in logs, errors, or API responses
   - Authentication bypass paths
   - Insecure defaults in new config

2. **Stack-adaptive:** Node.js (prototype pollution, ReDoS, path traversal), React (XSS, dangerouslySetInnerHTML), Go (race conditions, integer overflow, unsafe pointer), Python (pickle, SSTI, command injection)

3. **Security posture alignment:** Check `get_security_trends` to see if the changes align with or diverge from the project's security posture trajectory.

4. **CWE/OWASP references:** All findings include `cweId`, `owaspCategory`, `remediation`.

Confirmed vulnerabilities are always `severity: 'critical'`, and a vulnerability is confirmed only by an exploit (Threat model and exploit proof, below). <!-- not-a-pause: classification rule, not a human ask -->

**Dedup with mechanical scan:** Phase 5 uses the exclusion set from Phase 2 to discard overlapping findings.

**Output:** `ReviewFinding[]` with `domain: 'security'`

---

#### Threat model and exploit proof

The `security` reviewer is an exploit-builder, not a pattern-matcher: what makes a security finding worth blocking on is a working attack against the change, and what keeps the reviewer quiet about attacks that do not matter is the project's threat model.

**Threat model.** Before dispatching the `security` reviewer and, when Phase 3.5 activates it, the `adversarial` reviewer, read `THREAT_MODEL.md` at the repository top level. When it exists, paste its text into the `security` and the `adversarial` briefs under the line `Threat model:`. When it does not, write `Threat model: none (no THREAT_MODEL.md at the repository top level)` and go on: its absence never blocks a review, and the reviewer then judges each attacker on its own. An attack outside the stated threat model is recorded as a `suggestion` whose title begins `Documented limit:`, never as a blocking finding: it documents a limit the project has chosen, and the human reads it as such.

**Attacker.** Every `security` finding names its attacker, one of `outside-contributor` (can submit pull requests and issues, no write access), `third-party-repository` (content of a repository the tool reads but does not own: a cloned dependency, a fork, a PR body), `compromised-dependency` (a package, action or tool the project installs and runs), `other-tenant` (another user of a shared service or machine), `local-user` (another account on the same machine), `malicious-session` (an agent session acting against the project with the user's own rights) and `honest-mistake` (no attacker: a well-meant slip or shortcut). It goes in `exploit.attacker` when the finding has an exploit, and otherwise as `Attacker: <name>` in the finding's `rationale`. The severity is checked against it: an attack that needs more than the named attacker has is not that attacker's.

**No exploit, no blocking finding.** A `critical` or `important` `security` finding carries `exploit: { attacker, steps, observed, reproduction? }`. Build it as a probe (a script, a crafted input) or a throwaway repository under the session's scratch directory, run it against the built artifact (the built CLI, the built package, the server the change ships), and record what you did as `steps` and what it printed as `observed`: `observed` is the output it actually printed, not what you expect it would print. `reproduction` is the probe's path or a one-line command. Never send anything to an external service and never touch the real repository: no push, no PR, no issue, no write outside the scratch directory, no network request to a host you do not run. Without an exploit the finding is a `suggestion` at most: the self-check (`harness check-review-receipt --findings`) and the receipt gate fail `SECURITY_FINDING_UNPROVEN` on a blocking `security` finding without one, so prove it or downgrade it before returning. An exploit you could not run (the artifact does not build, the attack needs a service you must not call) is not an exploit: downgrade, and say why in the `rationale`. A downgraded finding is a `suggestion` whose title begins `Unproven:`, so `harness review-attribution report` can count what the measure leaves out.

**Probe isolation.** A probe is built to trigger the change's code, and for a PR from an `outside-contributor` that code is the attacker's: it runs with whatever the probe's process holds. So run every probe, and every command that runs the change's code for it, in a scrubbed environment: create a fresh `$SCRATCH` under the session's scratch directory and `$SCRATCH/tmp` in it, then run `env -i PATH="$PATH" HOME="$SCRATCH" TMPDIR="$SCRATCH/tmp" GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 <command>`. Pass no other variable: no `GITHUB_TOKEN`, `GH_TOKEN`, `NPM_TOKEN`, cloud or model API key and no `SSH_AUTH_SOCK`, and keep `HOME` free of `gh` auth, `.npmrc`, `.gitconfig` and SSH keys. Run it offline where the platform allows, with `env -i` outermost and the sandbox inside it: on Linux `env -i … unshare -rn <command>`; on macOS `env -i … sandbox-exec -p '(version 1)(allow default)(deny network*)' <command>`. When the platform does not allow it, say in `steps` that the probe ran with the network up. An attack that needs a credential or the network to show itself is not run: downgrade it. The scrub removes environment-carried credentials only: files and the keychain stay readable by the user's uid (attacker code can still read `~/.ssh` or `~/.config/gh/hosts.yml` by absolute path, or call `git credential-osxkeychain get`), and writes outside the scratch directory (`~/.zshrc`, `~/Library/LaunchAgents`) are not prevented. Where you can, narrow that too: on macOS add `(deny file-read* (subpath "<real HOME>"))` and `(deny file-write* (require-not (subpath "<$SCRATCH>")))` to the profile (allowing back what the probe's own toolchain must read); on Linux run the probe under `bwrap` with only the scratch directory and the toolchain bound, or as a separate uid. Even then it is a best-effort sandbox, not a guarantee. This isolation is instructed, not enforced: nothing checks how a probe ran (ADR 0141).

**Adversarial.** The `adversarial` reviewer's abuse-case findings should carry the same `exploit`; the gate does not check them, and the human weighs a blocking abuse case without one as unproven.

```json
{
  "schemaVersion": 1,
  "reviewerId": "security",
  "base": "0000000000000000000000000000000000000001",
  "head": "0000000000000000000000000000000000000002",
  "examinedFiles": ["packages/cli/src/commands/pre-merge-brief.ts"],
  "findings": [
    {
      "id": "security-forged-stamp-verified",
      "file": "packages/cli/src/commands/pre-merge-brief.ts",
      "lineRange": [40, 52],
      "severity": "critical",
      "title": "a stamp an outside contributor writes into the PR body is shown as verified",
      "findingClass": "edge-case",
      "escapedFrom": "none",
      "exploit": {
        "attacker": "outside-contributor",
        "steps": "wrote a PR body holding a stamp row 'pass at <head>' into a throwaway repository, then ran the built harness pre-merge-brief against it",
        "observed": "the brief printed the row under 'verified', exit 0",
        "reproduction": "scratch/u5b/forged-stamp.sh"
      }
    }
  ]
}
```

---

#### Architecture Agent (standard tier)

Reviews architectural violations, dependency direction, and design pattern compliance.

**Input:** Architecture context bundle (layer boundaries + import graph)

**Focus areas:**

- [ ] **Layer compliance:** Imports flowing in correct direction?
- [ ] **Dependency direction:** Depends on abstractions, not concretions?
- [ ] **Single Responsibility:** Each module has one reason to change?
- [ ] **Open/Closed:** Behavior extensible without modifying existing code?
- [ ] **Pattern consistency:** Follows established patterns? New patterns justified?
- [ ] **Separation of concerns:** Business logic separated from infrastructure?
- [ ] **DRY violations:** Duplicated logic to extract -- but NOT intentional duplication that will diverge.
- [ ] **Performance preserved:** Could restructuring introduce regressions?

**Output:** `ReviewFinding[]` with `domain: 'architecture'`

---

#### Conditional Subagents (depth-gated, activated by Phase 3.5)

The dispatcher reads `PipelineContext.depthCalibration.activations` and runs only those listed. Each conditional subagent emits findings under existing domain values (`bug` or `architecture`) and populates `subagent` + `confidence` per the [confidence rubric](references/confidence-rubric.md).

##### Adversarial (strong tier) — activates at Standard or Deep

Constructs failure scenarios that fall _between_ the base 4 agents.

**Hunt categories:**

- **Assumption violation** — invariants the diff depends on but does not enforce (e.g., `JSON.parse` on untrusted input)
- **Composition failures** — two patterns correct alone that misbehave together (floating Promise chains, optional-chain calls)
- **Abuse cases** — adversarial input shapes the diff does not anticipate (unbounded `fetch`, accidentally enumerable surfaces)
- **Cascade chains (Deep only)** — single failures propagating through downstream callers (`new Promise` without `reject`)

**Output:** `ReviewFinding[]` with `domain: 'bug'`, `subagent: 'adversarial'`, `confidence: 50|75|100`.

##### TypeScript-strict (standard tier) — activates when a non-test `.ts`/`.tsx` is in the diff

**Hunt categories:**

- **Type holes that disable the checker** — explicit `any`, `// @ts-ignore`, `as unknown as T`, non-null assertions in non-`process.env` contexts
- **Refactor regression risk** — removed guards whose call sites have no test coverage
- **Existing-file complexity** — production TS files growing past 400 lines (Single Responsibility flag)
- **Five-second rule** — `handle*` / `process*` / `do*` style names that fail to predict behavior at the call site

**Output:** `ReviewFinding[]` with `domain: 'bug'` (type holes / regression) or `domain: 'architecture'` (complexity), `subagent: 'typescript-strict'`, `confidence: 50|75|100`.

##### Frontend-races (standard tier) — activates when TypeScript-strict is active AND an async-UI signal is present

**Hunt categories:**

- **Lifecycle cleanup gaps** — `setInterval` / `setTimeout` / `addEventListener` without matching cleanup in the same module
- **Hook timing mistakes** — `useEffect` immediately calling `setState` for a render-time-derivable value
- **Concurrent interactions** — overlapping clicks/requests, impossible-state booleans
- **Stale work** — `await fetch` followed by `setState` with no `AbortController` / `AbortSignal.timeout`

**Output:** `ReviewFinding[]` with `domain: 'bug'`, `subagent: 'frontend-races'`, `confidence: 50|75|100`.

**Exit:** Every reviewer the tier calls for returned findings: in a `full` review the four base reviewers plus the active conditional subagents, in a `light` review the one `compliance-bug` reviewer. Continue to Phase 5.

---

### Phase 5: VALIDATE

**Tier:** none (mechanical) | **Purpose:** Remove false positives via cross-referencing.

**Steps:**

1. **Mechanical exclusion:** Discard AI findings where same file + line range already flagged by Phase 2.
2. **Graph reachability (if available):** Verify claimed dependency paths via `query_graph`. Discard findings with invalid reachability claims.
3. **Stale constraint check:** Run `detect_stale_constraints` to check if architectural constraints are still valid after the reviewed changes. Findings referencing invalidated constraints are downgraded.
4. **Import-chain heuristic (fallback):** Follow imports 2 levels deep. If claimed impact unreachable within 2 hops, downgrade to `suggestion`.

**Exit:** Validated finding set. Continue to Phase 6.

---

### Phase 6: DEDUP + MERGE

**Tier:** none (mechanical) | **Purpose:** Eliminate redundant findings across agents.

**Steps:**

1. **Group by location:** Group by `file` + overlapping `lineRange` (intersecting or within 3 lines).
2. **Merge overlapping findings:** Keep highest severity, combine evidence arrays, preserve strongest rationale, merge domain tags, generate merged ID.
3. **Assign final severity:**
   - **Critical** — Must fix. Bugs, security vulns, failing harness checks, boundary violations.
   - **Important** — Should fix. Missing error handling, missing critical-path tests, unclear naming.
   - **Suggestion** — Consider. Style, minor optimizations, alternatives. Does not block merge.

**Exit:** Deduplicated, severity-assigned list. Continue to Phase 7.

---

### Phase 7: OUTPUT

**Tier:** none | **Purpose:** Deliver review in requested format.

#### Text Output (default)

```
**[STRENGTH]** Clean separation between route handler and service logic
**[CRITICAL]** api/routes/users.ts:12-15 -- Direct import from db/queries.ts bypasses service layer
**[IMPORTANT]** services/user-service.ts:45 -- createUser does not handle duplicate email
**[SUGGESTION]** Consider extracting validation into a shared utility
```

**Strengths:** What is done well. Be specific -- "Clean separation between X and Y" not "Looks good".

**Issues:** Grouped by severity (Critical / Important / Suggestion). Each includes: location, problem, rationale, suggested fix.

**Assessment:** Approve (no critical/important), Request Changes (critical/important present), or Comment (observations only). <!-- not-a-pause: review verdict vocabulary, not a prompt -->

**Learnings Applied (thorough only):** List learnings with Jaccard scores and how they influenced review. Omitted in fast/standard.

**Exit code:** 0 for Approve/Comment, 1 for Request Changes. <!-- not-a-pause: review verdict vocabulary, not a prompt -->

#### Inline GitHub Comments (`--comment`)

- **Small fixes** (<10 lines): Committable suggestion block.
- **Large fixes** (>=10 lines or no concrete suggestion): Description + rationale comment.
- **Summary:** Top-level PR review comment with Strengths/Issues/Assessment.

```bash
gh pr review <pr> --approve|--request-changes|--comment --body "<summary>"
gh api repos/{owner}/{repo}/pulls/{pr}/comments \
  --field body="<rationale>\n\`\`\`suggestion\n<fix>\n\`\`\`" \
  --field path="<file>" --field line=<line>
```

### Review Receipt

Every review writes a receipt, so a later reader can see which reviewers ran, over which diff. A receipt is bound to one commit and reviewers read the working tree, so commit or discard every change to a tracked file before the review starts (`git status --porcelain --untracked-files=no` prints nothing); the gate fails `WORKTREE_DIRTY` otherwise. The run that owns the review writes it: a standalone run, or the session that dispatched the reviewers. A dispatched reviewer (its brief names a `review-dir`) writes its findings file, as the next two paragraphs describe, and nothing else in this section is its job.

**Where.** With a session: `{sessionDir}/reviews/<moment>-<phase>/` (`phase-{N}` for a phase review, `final-all` for the final review). `{N}` is the phase's 0-based position in the session's `phases[]` list, the same number a review decision record carries as `phase`: the first phase's review is in `phase-0`. Standalone: `.harness/reviews/<branch>-<head sha>/`, the branch part made in this order: replace each run of characters outside `[A-Za-z0-9._-]` in the branch name by `-`; cut it so the whole name is at most 200 characters; then remove any leading or trailing `-` or `.`; if nothing is left (a branch with no ASCII letter or digit) or HEAD is detached with no branch name to use (the PR's head branch, for a PR by number), use `branch`. Every name this rule produces is a review label. A directory under `.harness/reviews/` whose name is no label (no `-<40-hex head>` at its end, a character outside the set, a leading `-` or `.`, over 200 characters) is recorded by `harness review-attribution record` as not measured, under the label `unlabelled-<head>`, and the command exits 1. Only this skill defines the standalone name; the gate reads any directory directly under `.harness/reviews/` as a standalone review, except one inside a session (`sessions/<slug>/reviews/<label>`), which it reads by the session rule first. The older shapes (`{sessionDir}/phase-{N}-review.json` and `phase-{N}-review-round-{M}.json`) are no longer written, and nothing in this skill or in code reads them; harness-autopilot reads them in one FINAL_REVIEW step when it resumes an older session.

**Reviewer findings files.** Each reviewer writes `<reviewerId>.json` in that directory:

```json
{
  "schemaVersion": 1,
  "reviewerId": "bug",
  "base": "0000000000000000000000000000000000000001",
  "head": "0000000000000000000000000000000000000002",
  "examinedFiles": ["packages/core/src/receipts/review-gate.ts"],
  "findings": []
}
```

`head` is the commit the reviewer read, as a resolved 40-character lowercase sha. It is required, and it must equal the receipt's `diff.head`: a file without it is invalid, and a file left from an earlier round fails the gate (`FINDINGS_HEAD_MISMATCH`). `base` is the base of the range the reviewer was given, a resolved 40-character sha that must equal the receipt's `diff.base`: a file without it is invalid, and a file written for another range fails the gate (`FINDINGS_BASE_MISMATCH`). `examinedFiles` lists the files of the diff the reviewer read, project-relative; a renamed file may be listed under its old or its new path. Context files outside the diff are not listed, and a reviewer that read nothing has not reviewed. `findings` holds `ReviewFinding` objects; every finding id is unique across the whole review, so start each id with the reviewer id. The gate reads a findings file, and a receipt, only when it is a regular file of at most 5 MB inside the review directory.

**Self-check (every reviewer, before returning).** Validate the findings file you wrote with the gate's own reader and parser, so a slip in it is yours to correct and not a failed gate for a human to untangle. One command, with the path of your file and the reviewed range:

```bash
harness check-review-receipt --findings <review directory>/<reviewerId>.json --base <base sha> --head <head sha>
```

It reads the file as the gate does (a regular file of at most 5 MB) and parses it with the gate's parser. A flag the mode does not read is an error, never ignored: `--moment` with `--findings` exits 1, and so do `--base` or `--head` with a receipt path. With `--base` and `--head` (both, or neither: one alone exits 1) it also resolves both commits (one that does not resolve is a single `DIFF_UNRESOLVED` failure that says so) and checks that the file's `base` is `--base` and its `head` is `--head`, that your working tree is at `--head` (you read its files), and that every examined file is in `git diff --name-only --no-renames -z <base>..<head>`. It prints `findings file check: PASS: <path>` (exit 0), or `findings file check: FAIL: <path>` and one `- [CODE] message` line per failure (exit 1); `--json` prints `{ pass, findingsPath, failures }`. Correct the file and run it again only for a code about the file's content (`FINDINGS_FILE_MISSING`, `FINDINGS_FILE_INVALID`, `UNKNOWN_REVIEWER`, `EXAMINED_FILES_EMPTY`, `DUPLICATE_FINDING_ID`, `SECURITY_FINDING_UNPROVEN`, `FINDINGS_HEAD_MISMATCH`, `FINDINGS_BASE_MISMATCH`, `EXAMINED_OUTSIDE_DIFF`), until it passes. For `HEAD_MISMATCH`, `WORKTREE_DIRTY`, `EMPTY_DIFF`, `DIFF_UNRESOLVED` or any other code that is not about the file's content, do not edit the file: stop and report the code to the session that dispatched you, which owns the range and the tree. State the result in your report. The codes it can print are the gate's: `FINDINGS_FILE_MISSING` (not a readable regular file), `FINDINGS_FILE_INVALID` (not JSON, or not a findings file: the schema message follows), `UNKNOWN_REVIEWER` (a `reviewerId` that is not a known reviewer, which the gate would reject), `EXAMINED_FILES_EMPTY`, `DUPLICATE_FINDING_ID` (an id repeated within this file; ids repeated across reviewers' files are the gate's to find), `SECURITY_FINDING_UNPROVEN` (a `security` file with a blocking finding that carries no `exploit`: prove it or downgrade it), and with the range `DIFF_UNRESOLVED`, `EMPTY_DIFF`, `FINDINGS_HEAD_MISMATCH`, `FINDINGS_BASE_MISMATCH`, `HEAD_MISMATCH` (your working tree is not at `--head`), `EXAMINED_OUTSIDE_DIFF` and `WORKTREE_DIRTY` (tracked files differ from HEAD). It needs only the `harness` CLI, so it works from the repository root and with a released CLI. If the command is not found, say so in your report: never report the check as passed when it did not run. List in `examinedFiles` only files that `git diff --name-only --no-renames -z <base>..<head>` prints: with `-z` git prints each path as it is, NUL-separated, where without it a path with a non-ASCII character is quoted and escaped and then fails `EXAMINED_OUTSIDE_DIFF`.

**`receipt.json`.**

```json
{
  "schemaVersion": 1,
  "moment": "standalone",
  "tier": "full",
  "computedTier": "full",
  "tierReasons": ["moment:standalone"],
  "backend": "agent",
  "diff": {
    "base": "0000000000000000000000000000000000000001",
    "head": "0000000000000000000000000000000000000002"
  },
  "coldContext": true,
  "priorFindingsSupplied": false,
  "reviewers": [
    {
      "id": "compliance",
      "required": true,
      "ran": true,
      "modelTier": "standard",
      "findingsPath": "compliance.json"
    },
    {
      "id": "bug",
      "required": true,
      "ran": true,
      "modelTier": "strong",
      "findingsPath": "bug.json"
    },
    {
      "id": "security",
      "required": true,
      "ran": true,
      "modelTier": "strong",
      "findingsPath": "security.json"
    },
    {
      "id": "architecture",
      "required": true,
      "ran": true,
      "modelTier": "standard",
      "findingsPath": "architecture.json"
    },
    {
      "id": "frontend-races",
      "required": false,
      "ran": false,
      "skippedReason": "no async-UI signal in the diff"
    }
  ],
  "blocking": 0,
  "advisory": 0
}
```

- `diff.base` and `diff.head` are resolved 40-character SHAs (`git rev-parse`), and the base is an ancestor of the head. A `phase` receipt's base is the one harness-autopilot REVIEW step 1 prescribes, and the gate recomputes it from the session's earlier receipts and `startingCommit` (`PHASE_BASE_MISMATCH`, `PHASE_BASE_UNKNOWN`). A `standalone` receipt's base is only checked to be an ancestor of the head. A `final` receipt's base must be the merge base with the default branch, or with the branch its `diff.target` names (a stacked branch's parent, recorded as the full `refs/remotes/` ref `harness review-tier --target` prints; any other form makes the receipt invalid): take it, and `baseSource`, from `harness review-tier --moment final --session <slug>`, which uses the gate's resolver (harness-autopilot, FINAL_REVIEW step 2). Add `"baseSource": "starting-commit"` to `diff` only when that command printed it: no default-branch merge base resolves and the base is the session's starting commit. The gate accepts the field only in that case, and checks it: when a merge base resolves, the base must be that commit whatever `baseSource` says, and a receipt that declares `starting-commit` fails `FINAL_BASE_NOT_MERGE_BASE`; when none resolves, the base must be the `startingCommit` of the session's `autopilot-state.json`, and a receipt outside a session review directory, or a session that records no full `startingCommit`, fails `STARTING_COMMIT_UNKNOWN`.
- `moment` is `standalone` for a direct `/harness:code-review` run. Autopilot uses `phase` and `final`. The gate checks it against where the receipt is, and the directory decides: a directory directly under `.harness/reviews/` is a standalone review, a directory named `final-all` is the final review, and one named `phase-N` is a phase review. `--moment <phase|final|standalone>` (the tool's `moment` argument) is read only for a receipt in a directory that states none of these, such as a copy made elsewhere. For a directory that does state a moment the flag changes nothing when it agrees and fails the gate when it disagrees (`MOMENT_MISMATCH`: `the receipt directory is the final review, but --moment says phase; the directory decides`), whatever the receipt itself says.
- `required` is true for every reviewer the tier and the Phase 3.5 activation set call for. `ran` is true only when that reviewer's findings file exists. `findingsPath` is relative to the receipt's directory. A `light` receipt requires exactly one reviewer, `compliance-bug`, and lists no other reviewer, required or not.
- `coldContext` is true when no reviewer brief carried findings from an earlier review; `priorFindingsSupplied` is true when one did.
- `computedTier` and `tierReasons` are the tier and reasons `harness review-tier` printed for this review. `demotion` is set only when `tier` is `light` and `computedTier` is `full` (a standalone or final receipt may leave `computedTier` out: it is always computed `full`), and its one value is `no-subagent-tool` (the session could not dispatch); a demotion on any other receipt makes it invalid.
- `blocking` and `advisory` are counted from the reviewer findings files as written, one per finding: every `critical` or `important` finding is blocking and every `suggestion` is advisory. Nothing is merged by file or line, so two findings at one location are two findings. The gate recounts both and fails on a mismatch (`COUNTS_MISMATCH`, which prints the counts it found). A finding Phase 5 discarded or downgraded stays in its reviewer's file and in these counts; the validated, merged list is what Phase 7 reports.
- `round` and `priorRounds` are set only when the review ran again after a fix commit: `"round": 2` and `"priorRounds": [{ "round": 1, "head": "<the sha round 1 reviewed>", "blocking": 3 }]`. Every required reviewer runs again at the new head and writes a new file; none is reused. Before the new round, the ended round's files are archived with `harness check-review-receipt --archive-round <review directory>`, which moves them into `round-R/` and prints `the next review is round R+1`. Archive only after a round wrote a receipt: the command refuses a directory with no `receipt.json` (a round that wrote none is not a round), a path that is not a review directory, archives not numbered `round-1` to `round-(R-1)`, and a HEAD that is still the head the ended round reviewed (a fix round needs a fix commit), and a `receipt.json` that is unreadable or not a regular file, and one naming a findings file that is not a regular file directly in the directory, and on an error it moves nothing. An interrupted archive leaves `.round-R.partial`: the gate fails `ROUND_ARCHIVE_INTERRUPTED` until the next `--archive-round` finishes or undoes it. Run `--archive-round` whenever a `.round-*.partial` is in the review directory, before anything else, whether or not a `receipt.json` is there: a staging directory holding `receipt.json` and every findings file it names is archived as that round even if files were written into the review directory since (a receipt among them is rewritten with the next round). A review run again at the same head (after a crash, to rewrite counts, or as a re-run after a failed gate) stays in its round and overwrites its files. The round is 1 + the `round-R/` archives beside the receipt, and the gate checks it: archives numbered out of sequence or a `round` that is not that number fail `ROUND_MISMATCH`, `priorRounds` must list exactly the archived rounds with the `diff.head` of each archive's own receipt and the blocking findings each archive's own findings files hold, each file once, or that archive receipt's `blocking` when one cannot be read (`PRIOR_ROUNDS_MISMATCH`), and a round at the head the round before it reviewed fails `ROUND_SAME_HEAD`. A standalone review is named for its head, so a review after a fix commit is a new directory there and needs no archive. The provenance stamp prints the earlier totals. harness-autopilot, "Review records", has the procedure.
- Every reviewer `id` is a known reviewer: `compliance`, `bug`, `security`, `architecture`, `adversarial`, `typescript-strict`, `frontend-races` or `compliance-bug`. Any other id fails `UNKNOWN_REVIEWER`, listed or required or not.
- Files written by review hooks (`hook-<name>.json`) are not reviewer findings files: they are never listed in `reviewers` and never counted in `blocking` or `advisory`.

**Gate.** Run `harness check-review-receipt <review directory>` (exit 0 is a pass, exit 1 a failure; `--json` prints the result as JSON; a `--moment` value outside `phase`, `final` and `standalone` is refused by the argument parser, exit 1, before the gate runs), or call the `check_review_receipt` tool with `path` (the project root) and `receipt` (the review directory, which must be inside `path`). The gate recomputes HEAD, the diff's file set, the base's ancestry and, for a final review, the merge base, and it reads each findings file itself; it treats the receipt's own fields as claims. It needs no model credential. It prints a code for each failure. These are all of them:

| Code                         | The gate fails when                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RECEIPT_MISSING`            | there is no receipt at the path                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `RECEIPT_INVALID`            | the receipt cannot be read (an errno code, `not a regular file`, `too large` for a file over 5 MB), is not JSON, or does not match the receipt schema                                                                                                                                                                                                                                                                                                            |
| `RECEIPT_OUTSIDE_REPO`       | the receipt is in another git repository than the one the gate runs in (another worktree, or a repository inside the review directory); run the gate from the worktree that holds the receipt                                                                                                                                                                                                                                                                    |
| `GATE_ERROR`                 | (the tool only) an argument is missing, `moment` is not one of the three values, `receipt` leads outside `path` (real paths are compared, so a symlink out of the project counts), or the tool threw                                                                                                                                                                                                                                                             |
| `MOMENT_MISMATCH`            | the receipt's `moment` is not the moment its directory states, or `--moment` contradicts the directory; for a directory that states none, the receipt's `moment` is not what `--moment` states                                                                                                                                                                                                                                                                   |
| `MOMENT_UNKNOWN`             | the directory states no moment and no `--moment` was given                                                                                                                                                                                                                                                                                                                                                                                                       |
| `HEAD_MISMATCH`              | `diff.head` is not the current HEAD. A commit made after the review makes the receipt stale: review the new head                                                                                                                                                                                                                                                                                                                                                 |
| `WORKTREE_DIRTY`             | tracked files differ from HEAD (`git status --porcelain=v1 -z --untracked-files=no` prints something), or git cannot tell; untracked files do not count                                                                                                                                                                                                                                                                                                          |
| `REQUIRED_REVIEWER_NOT_RUN`  | a reviewer with `required: true` has `ran: false`                                                                                                                                                                                                                                                                                                                                                                                                                |
| `CORE_REVIEWER_MISSING`      | a `full` receipt lacks `compliance`, `bug`, `security` or `architecture` as a required reviewer                                                                                                                                                                                                                                                                                                                                                                  |
| `LIGHT_TIER_ROSTER`          | a `light` receipt requires anything other than the single reviewer `compliance-bug`, or lists another reviewer at all                                                                                                                                                                                                                                                                                                                                            |
| `TIER_DEMOTED`               | `tier` is `light`, `computedTier` is `full`, and the receipt carries no `demotion`; or the review is standalone (always computed `full`, whatever `computedTier` says or whether it is there), `tier` is `light` and there is no `demotion`                                                                                                                                                                                                                      |
| `DUPLICATE_REVIEWER`         | a reviewer id is listed twice                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `UNKNOWN_REVIEWER`           | a reviewer id is not a known reviewer (the core four, the three conditional reviewers or `compliance-bug`), whether or not it is required or ran                                                                                                                                                                                                                                                                                                                 |
| `FINAL_NOT_FULL`             | `moment` is `final` and `tier` is not `full`                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `FINAL_NOT_COLD`             | `moment` is `final` and `coldContext` is false                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `FINAL_PRIOR_FINDINGS`       | `moment` is `final` and `priorFindingsSupplied` is true                                                                                                                                                                                                                                                                                                                                                                                                          |
| `FINAL_BASE_NOT_MERGE_BASE`  | `moment` is `final` and `diff.base` is not the merge base with the default branch (with the `diff.target` branch when the receipt names one), whatever `diff.baseSource` says; or a default branch resolves and `diff.baseSource` is `starting-commit`; or no default branch resolves and `diff.baseSource` is not `starting-commit`; or no default branch resolves, `diff.baseSource` is `starting-commit` and `diff.base` is not the session's starting commit |
| `TARGET_UNRESOLVED`          | `moment` is `final` and the receipt's `diff.target`, a full ref under `refs/remotes/` (any other form makes the receipt invalid), does not resolve to a branch that has a merge base with the head; it never falls back to the starting commit                                                                                                                                                                                                                   |
| `TARGET_OWN_BRANCH`          | `moment` is `final` and the receipt's `diff.target` is the branch under review itself, exactly `refs/remotes/<remote>/<its name>` for a configured remote, whose merge base is the branch's own last pushed commit (its upstream is not consulted)                                                                                                                                                                                                               |
| `STARTING_COMMIT_UNKNOWN`    | `moment` is `final`, no default branch resolves, `diff.baseSource` is `starting-commit`, and the session's starting commit is unknown (the receipt is not in a session review directory, or its `autopilot-state.json` holds no full `startingCommit`)                                                                                                                                                                                                           |
| `PHASE_BASE_MISMATCH`        | `moment` is `phase` and `diff.base` is not the `diff.head` of the nearest earlier usable `phase-M` receipt of the session (one that cannot be read or is not a valid phase receipt, or whose `diff.head` is not an ancestor of the head, is passed over), or, when there is none, the session's `startingCommit` (harness-autopilot REVIEW step 1)                                                                                                               |
| `PHASE_BASE_UNKNOWN`         | `moment` is `phase` and no base can be named: no usable earlier receipt and no full `startingCommit`, a `startingCommit` that is not an ancestor of the head (after a rebase, record the new one), or a receipt outside a session review directory                                                                                                                                                                                                               |
| `ROUND_MISMATCH`             | the `round-R/` archives beside the receipt are not numbered `round-1` to `round-n`, or `round` (absent: 1) is not 1 + the number of those archives                                                                                                                                                                                                                                                                                                               |
| `PRIOR_ROUNDS_MISMATCH`      | `priorRounds` does not list exactly the archived rounds, each with the `diff.head` of that archive's own receipt and the blocking findings that archive's own findings files hold (each file once; that receipt's `blocking` when one cannot be read), or an archive has no readable receipt                                                                                                                                                                     |
| `ROUND_SAME_HEAD`            | `round` is 2 or more and `diff.head` is the head the round before it reviewed (the `diff.head` of the last archive's receipt): a fix round needs a fix commit                                                                                                                                                                                                                                                                                                    |
| `ROUND_ARCHIVE_INTERRUPTED`  | a `.round-R.partial` staging directory is in the review directory: an archive was interrupted; `--archive-round` finishes or undoes it                                                                                                                                                                                                                                                                                                                           |
| `DIFF_BASE_NOT_ANCESTOR`     | `diff.base` is not an ancestor of `diff.head`                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `DIFF_UNRESOLVED`            | git cannot compute the file set of `<base>..<head>`                                                                                                                                                                                                                                                                                                                                                                                                              |
| `EMPTY_DIFF`                 | `<base>..<head>` changes no files                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `FINDINGS_FILE_MISSING`      | a reviewer marked `ran: true` names no findings file, or the path is not a regular file of at most 5 MB inside the receipt directory (absent, a directory, a FIFO or device, too large, or a symlink that leads out of it)                                                                                                                                                                                                                                       |
| `FINDINGS_PATH_INVALID`      | a `findingsPath` is not a relative path that stays inside the receipt directory (absolute, drive-qualified, or holding a `..` segment)                                                                                                                                                                                                                                                                                                                           |
| `FINDINGS_FILE_SHARED`       | two reviewers name the same findings file                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `FINDINGS_FILE_INVALID`      | a findings file is not JSON or does not match its schema (no `base` or `head`, a blocking finding without `findingClass` and `escapedFrom`, or an `exploit` whose `attacker` is not one of the seven or whose `steps` or `observed` is blank)                                                                                                                                                                                                                    |
| `FINDINGS_REVIEWER_MISMATCH` | a findings file's `reviewerId` is not the reviewer that names it                                                                                                                                                                                                                                                                                                                                                                                                 |
| `FINDINGS_HEAD_MISMATCH`     | a findings file's `head` is not the receipt's `diff.head`                                                                                                                                                                                                                                                                                                                                                                                                        |
| `FINDINGS_BASE_MISMATCH`     | a findings file's `base` is not the receipt's `diff.base`: it was written for another range                                                                                                                                                                                                                                                                                                                                                                      |
| `EXAMINED_FILES_EMPTY`       | a findings file has an empty `examinedFiles`                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `EXAMINED_OUTSIDE_DIFF`      | a findings file lists a file outside the diff                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `DUPLICATE_FINDING_ID`       | a finding id is used more than once across the review's findings files                                                                                                                                                                                                                                                                                                                                                                                           |
| `SECURITY_FINDING_UNPROVEN`  | a `critical` or `important` finding in the `security` reviewer's findings file carries no `exploit` (attacker, steps, observed): no exploit, no blocking finding (Threat model and exploit proof); the reviewer proves it or downgrades it to `suggestion`                                                                                                                                                                                                       |
| `COUNTS_MISMATCH`            | `blocking` or `advisory` differs from what the findings files hold                                                                                                                                                                                                                                                                                                                                                                                               |

The gate does not check that reviewers ran in separate contexts, which conditional reviewers should have been required (only that every id is a known one), whether a phase was entitled to `light`, or whether `coldContext`, `priorFindingsSupplied`, `examinedFiles`, `backend`, `computedTier` and `tierReasons` are true; those stay claims. It checks `round` and `priorRounds` only against the `round-R/` archives, which this session wrote. A recorded `computedTier` of `full` is checked against `tier`. The merge base of a final review comes from the clone's local remote-tracking refs, which the session itself can rewrite, so the final base is only as trustworthy as those refs.

Decide on the tool result's `pass` field alone: `pass: true` is the only passing result. The tool's text may begin with a `<!-- packed ... -->` comment line. `failures` has three shapes: it is absent on a pass, a single object when there is exactly one failure, and a list when there are two or more. Never test `failures` to decide; read it in whichever shape it arrives when reporting.

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->
If the gate fails, the review is not complete. Stop here: report each failure with its code and the reviewer it names, and ask "re-run / stop." Until the human answers, change nothing: do not dispatch a reviewer, rewrite the receipt or run the gate again. `re-run`: act on every failure as the Retry table of harness-autopilot (Review records, Retry) says: re-run all, re-run named, rewrite the receipt from the files, or stop for the human. For a standalone review, `HEAD_MISMATCH`, `DIFF_BASE_NOT_ANCESTOR`, `DIFF_UNRESOLVED` and `EMPTY_DIFF` are not re-run: the range was resolved wrongly or is empty. Stop and report the code; a later run resolves the range again as Argument Resolution says. Resolving a range again after it was resolved wrongly is not narrowing it to pass. `stop`: report the review as not complete. No repair may change `tier`, `moment`, a reviewer's `required`, `coldContext`, `priorFindingsSupplied` or the diff range to make a failing receipt pass; those fields say what was done. Never present a review as done on a failing or missing receipt.

**Record attribution.** One rule: run `harness review-attribution record --receipt <review directory>` after a passing gate. For a standalone review, also run it once after a failing gate that the human answered with `stop`, so the run is logged as not measured. Never run it for a phase or final review whose gate failed or was overridden. Under harness-autopilot it runs after the review's dismissals are settled (its REVIEW step 7, FINAL_REVIEW step 4). For a standalone review, first fetch the default branch from the clone's own remote (`git fetch origin <default branch>`, a read of the user's remote that changes no file in the tree): the stamp state reads the clone's remote-tracking refs, and a ref that is behind the base commits the PR merged in records a stamped PR as `stamp-stale`. A review recorded `stamp-stale` that way is upgraded by recording it again after the fetch.

- **After a passing gate** it appends one `review` record for the run and one `finding` record for each blocking finding (with its file, start line, `findingClass` and `escapedFrom`), in one write. For a review in an autopilot session directory, the blocking findings that the session's `dismissed` decisions of that review and round name (the round the gate counts: 1 + the `round-R/` archives), recorded before `record` runs, get no `finding` record; the `review` record carries their number as `dismissed`. Decisions that cannot be read leave nothing out. A standalone review has no session, so nothing is left out.
- **After a failing gate** it exits 1, prints the failed codes and appends no `review` and no `finding` record: a review that failed its gate is not a measurement. For a standalone review it appends one `not-measured` record carrying the failure codes, so `harness review-attribution report` can count the reviews its per-PR measure is missing (`standalone reviews not measured: N`), and its message contains `the review was recorded as not measured: ` followed by each failure as `[CODE] message`. For a phase or final review nothing is appended. If the append itself fails, the message says nothing was recorded; it never claims a record that was not written.
- The command runs the gate itself, so the order above cannot be got wrong by skipping the gate.
- **Which review it is** comes from the receipt directory, never from the caller. The moment is the one the directory states (a directory under `.harness/reviews/` is a standalone review whatever the receipt says); `--moment` is read only for a directory that states none, and contradicting the directory fails `MOMENT_MISMATCH`. The label is always the directory's own name, valid for that moment: `phase-N`, `final-all`, or for a standalone review the `<branch>-<head sha>` name this section gives (at most 200 characters; it may start with `_`). A standalone directory name that is not a valid label is recorded as one `not-measured` record under `unlabelled-<head>`, never nothing (exit 1); for a phase or final review an invalid name records nothing (exit 1). `--review` can only repeat the label: a value other than the directory's name exits 1 and records nothing (`--review "…" is not the receipt directory's label "…"; the label is always the directory name. Nothing was recorded`). Pass no `--review`.
- A path that does not exist and does not end in `.json` is read as a review directory, so a missing standalone review is recorded the same way (one `not-measured` record, `RECEIPT_MISSING`) whether `--receipt` names its directory or its `receipt.json`.
- **`--pr <number>`** names the PR a standalone review read (digits only, no leading zero, a safe integer; anything else exits 1 and records nothing), and `gh` is asked for that PR. Pass it for a review of a PR by number, which runs in a worktree on a detached HEAD. Without it the PR is the checked-out branch's; on a detached HEAD there is no branch, so the stamp state is `unknown` (never `unstamped`) and `gh` is not asked. On a detached HEAD the record's `branch` is `(detached:<head sha>)`, never `HEAD`. A branch name the log cannot hold as it is (over 255 characters, whitespace or a format character) is recorded with each such run replaced by `-` and, when longer than 255 characters, cut to 246 and ended with `-` and eight hex digits of a hash of the whole name (255 in all), so two long names never share one; it is never refused.
- A failed append on the passing path (an I/O error, or a log place the command refuses: see Where the log is) is a warning, exits 0 and never fails the review.

**Runs.** Every call appends a new run: all its records carry one `run` number, greater than any in the log. Nothing is skipped as already present, and no run replaces another. The measured runs of one review at one head (one head, moment and label) are merged as a union: for each location (file, start line and `findingClass`) the review counts as many blocking findings as the run that raised most there. A later run never lowers the count, a finding raised again is not counted twice, and two findings one run raised at one location both count. A finding an earlier run logged at a place a later run's dismissal set aside (the `review` record lists the places it set aside: file, start line and `findingClass`) is counted as dismissed, never also as blocking. A dismissal is matched by place, like the union, never by finding id: ids are one run's own, so a later run's `f1` at another place sets nothing aside. The command says when it merged (`merged with N other measured run(s) of this review at this head (their blocking findings are counted once each, as a union)`); the count it prints is the run's own. A `not-measured` run lowers or replaces nothing: a review counts as not measured only while none of its runs at that head was measured. A run whose records were not all written (a `review` record claiming more findings than were logged, or `finding` records with no `review` record) is incomplete and never counted.

**Where the log is.** `.harness/metrics/review-attribution.jsonl` in the main worktree of the repository: every linked worktree and every subdirectory of one clone writes the same file. Outside a git repository, and in a worktree of a bare repository (which has no main worktree), the command fails with exit 1 and writes nothing. The log is ignored by git, so it stays on this machine. It is used only as a regular file of at most 8 MB that git does not track, reached through no symbolic link: when `.harness`, `.harness/metrics` or the log is a symbolic link, when either directory is not a directory, when the log is not a regular file (a FIFO, a device, a directory) or is larger, or when git tracks it (a committed log is a file the repository holds, not this machine's measurement), `record` warns and appends nothing (exit 0 after a passing gate) and `report` exits 1 saying why. A repository can commit any of those, and the log is never written outside it nor read from a file that never ends. Reading stops after 1,000 unreadable lines: `report` says it stopped and that the rest is not counted, and `record` appends nothing (the run ids of the unread rest cannot be checked). A run whose next run id would not be a safe integer is refused the same way.

For a standalone review the command reads the PR through `gh` (its number, body and head sha) and reads the provenance stamp in the body with the reader `harness pre-merge-brief` uses (harness-autopilot, Review records, says what it accepts; a stamp it cannot place is `ambiguous`, two visible stamps are `conflicting`, and neither is read). The run is recorded with one of five stamp states, decided in core (`attributionStampState`):

- `stamped`: the stamp describes the commit this review read, and that commit is the PR head. The stamp has exactly one `final-all` row; that row's Gate cell is `pass at …` or carries `(overridden)` and says no commit was left unreviewed; its Diff cell's head is the PR head, or every commit between it and the PR head is a clean merge of the base branch in (GitHub's "Update branch", or a `git merge` of the base that needed no conflict resolution: a first-parent chain of at most 200 two-parent merge commits whose second parents are all in the clone's default-branch remote-tracking ref, or in the remote-tracking branch the receipt's `diff.target` names for a stacked PR, which git in this clone must be able to show, and whose trees are each exactly the automatic merge of their parents, `git merge-tree --write-tree`, run with repository attributes neutralised and the rename settings pinned as GitHub merges, so a clone's `merge=` drivers or `merge.renames` cannot change the answer); and the review's head is the PR head. A merge that resolved a conflict by hand or carries a change of the PR's own is `stamp-stale`, and so is a longer chain, and any merge when this git has no `merge-tree --write-tree` or `--attr-source`. Its blocking findings are what the pipeline's own reviews let through, which is the measure `harness review-attribution report` prints per PR.
- `stamp-stale`: the one passing or overridden `final-all` row does not describe the reviewed commit: it reviewed another commit than the PR head with a commit of the PR's own (or one git cannot place) after it, its Gate cell says `+N commits not reviewed` or `+? commits not reviewed`, or this review read another commit than the PR head.
- `stamp-incomplete`: a stamp was read and it has no `final-all` row, more than one, or one whose gate neither passed nor was overridden (a `FAIL`, `MISSING`, or a `receipt …` cell). A stamp that says no pipeline review was recorded has no `final-all` row.
- `unstamped`: `gh` answered, and the branch has no PR or the PR body has no stamp.
- `unknown`: HEAD is detached and no `--pr` was given, the PR could not be read (`gh` is absent, not authenticated, or failed), `gh` gave no full 40-character head sha to compare, or the body's stamp was not read (`ambiguous`, `conflicting` or `too-large`). This is not `unstamped`.

The stamp state of a review at a head is the best one any run read, ranked `unknown`, `unstamped`, `stamp-incomplete`, `stamp-stale`, `stamped`, and it only ever upgrades. So a review recorded before its PR existed, or before the PR could be read, is corrected by running `record` again at the same head once the stamped PR is there; a later run that cannot read the PR never turns a `stamped` review back. A phase or final review is recorded as `not-applicable` and `gh` is not called. The stamp in a PR body is text its author wrote: nothing authenticates it, so `stamped` means "the body says so".

**What the report counts.** `harness review-attribution report` prints the per-PR measure for **`full`** standalone reviews of `stamped` PRs only, per reviewed head: two full reviews of one PR head under two labels (two branch names) are counted as one union, by location, like two runs of one review, and the report lists them as `merged reviews`; reviews of two heads of one PR are summed. A `light` standalone review (a session that could not fan out) is listed apart, as `light standalone reviews of stamped PRs: N (not in the per-PR measure)` with one `pr:<n>: light review; not a full measurement` line each: one reviewer reading part of a diff is not the cold review the measure is about, so its zero is not a zero leak. After the per-PR block the report lists what the measure leaves out or merged, each only when its count is above zero: `standalone reviews recorded as unstamped`, `standalone reviews of PRs with a stale stamp`, `standalone reviews of PRs with an incomplete stamp`, `standalone reviews with unknown stamp state`, `standalone reviews not measured`, `merged runs`, `merged reviews`, `later runs not measured`, `earlier runs not measured`, `incomplete runs` and `dismissed`.

**Known over-counts.** A standalone review has no dismissal record: `decisions[]` lives in an autopilot session's state, which a standalone run does not have. A blocking finding that this run's own Phase 5 (VALIDATE) discarded or downgraded stays in its reviewer's file, is counted by the receipt and is logged against the PR like any other. The per-PR count therefore errs high on this account. Read a non-zero count together with the review's report, which lists only the validated findings. It errs low for security: a `security` finding the reviewer could not prove with an exploit is an `Unproven:` suggestion, which neither blocks nor is counted; `record` logs how many, and `report` prints them as `unproven security findings: N`. A finding still open at two reviewed heads of one PR is counted once per head. And a finding that persists across fix rounds is counted once per round in the stage and class ranking, because each round reviews another head.

### Review Acceptance

**Dispatched mode skips this section.** A dispatched reviewer returns its findings and the path of its findings file to the session that dispatched it; that session owns acceptance.

_Pause point (ceremony): resolve per the Pause Protocol._ <!-- pause: ceremony -->
Ask for acceptance directly in your reply. Do NOT route this through `emit_interaction`, `AskUserQuestion`, or any tool. `emit_interaction` records the prompt but does not display it to the human (the client collapses the call to "Called harness" and the rendered text only returns to the model); `AskUserQuestion` is Claude-Code-only and caps headers at 12 chars / 4 options. Plain text in your own message is the only channel that reliably reaches the human across every tool (Claude Code, Cursor, Codex, Gemini CLI). Present it as:

```markdown
Review complete: <Assessment>. Accept review?

Context: <N critical, N important, N suggestion findings>
Impact: Accepting finalizes findings. Approve = ready for merge. Request-changes = fixes needed.
Risk: <low if approve, high if critical>

Proceed? (yes/no)
```

#### Handoff and Transition

Write handoff to the session-scoped path when session slug is known, otherwise fall back to global:

- Session-scoped (preferred): `.harness/sessions/<session-slug>/handoff.json`
- Global (fallback, **deprecated**): `.harness/handoff.json`

> **[DEPRECATED]** Writing to `.harness/handoff.json` is deprecated. In autopilot sessions, always write to `.harness/sessions/<slug>/handoff.json`.

```json
{
  "fromSkill": "harness-code-review",
  "phase": "OUTPUT",
  "summary": "<assessment summary>",
  "assessment": "approve | request-changes | comment",
  "findingCount": { "critical": 0, "important": 0, "suggestion": 0 },
  "artifacts": ["<reviewed files>"]
}
```

**Write session summary (if session known):**

```json
writeSessionSummary(projectPath, sessionSlug, {
  session: "<session-slug>",
  lastActive: "<ISO timestamp>",
  skill: "harness-code-review",
  spec: "<spec path if known>",
  status: "Review complete. Assessment: <type>. <N> findings.",
  keyContext: "<1-2 sentences: review outcome, key findings>",
  nextStep: "<Address findings / Ready to merge / Observations delivered>"
})
```

**If "approve":** Emit transition:

_Pause point (irreversible): resolve per the Pause Protocol._ <!-- pause: irreversible -->

```json
{
  "type": "transition",
  "transition": {
    "completedPhase": "review",
    "suggestedNext": "merge",
    "reason": "Review approved with no blocking issues",
    "artifacts": ["<reviewed files>"],
    "requiresConfirmation": true,
    "summary": "Review approved. <N> suggestions. Ready for PR/merge.",
    "qualityGate": {
      "checks": [
        { "name": "mechanical-checks", "passed": true },
        { "name": "no-critical-findings", "passed": true },
        { "name": "no-important-findings", "passed": true },
        { "name": "harness-validate", "passed": true }
      ],
      "allPassed": true
    }
  }
}
```

_Pause point (irreversible): resolve per the Pause Protocol._ <!-- pause: irreversible -->
If user confirms: proceed to create PR or merge. If user declines: stop.

**If "request-changes":** Do NOT emit transition. Surface critical/important findings for resolution. Re-run after fixes.

**If "comment":** Do NOT emit transition. Observations delivered, no further action implied.

---

## Role A: Requesting a Review

_Not part of the pipeline. Documents the process for requesting reviews._

1. **Prepare context:** Commit range, description (WHAT and WHY), plan reference, test evidence, harness check results.
2. **Dispatch:** Identify reviewer, provide context, state what feedback you want.
3. **Wait.** Do not modify code under review. <!-- not-a-pause: outside the pipeline; waits on an external reviewer -->

---

## Role C: Responding to Review Feedback

_Not part of the pipeline. Documents the process for responding to feedback._

1. **Read all feedback first.** Understand full picture before responding.
2. **Verify before implementing:** Understand it? Is it correct? Is it actionable?
3. **Technical rigor over social performance:**
   - Do NOT agree just to be agreeable. Push back with evidence if wrong.
   - Do NOT implement every suggestion. Apply YAGNI.
   - Do NOT make changes you do not understand. Ask.
   - DO acknowledge correct feedback.
   - DO push back when feedback contradicts approved plan/spec.
4. **Implement fixes:** Change, test, run `harness validate` and `harness check-deps`, commit referencing feedback.
5. **Re-request review** with change summary, addressed vs. pushed-back items, fresh harness results.

---

## Evidence Requirements

Every `ReviewFinding.evidence` array MUST include citations using one of:

1. **File reference:** `file:line` format (e.g., `src/api/routes/users.ts:12-15` -- "bypasses service layer")
2. **Diff evidence:** Before/after code with file path and line numbers
3. **Dependency chain:** Import path showing violation (e.g., `routes/users.ts:3 imports db/queries.ts`)
4. **Test evidence:** Test command and output for test-related findings
5. **Convention reference:** Specific convention file and rule (e.g., `AGENTS.md:45`)
6. **Session evidence:** Write to `evidence` session section via `manage_state`

**When to cite:** Phase 4 (each subagent populates evidence), Phase 5 (evidence verifies reachability), Phase 7 (every issue backed by evidence).

**Uncited claims:** Findings without evidence discarded in Phase 5. Observations without file:line references prefixed `[UNVERIFIED]` and downgraded to `suggestion`.

## Rubric Compression

Review rubrics passed to subagents in Phase 4 MUST use compressed single-line format to minimize token consumption. Each rubric entry is one line with pipe-delimited fields:

```
domain|check-name|severity|one-sentence-criterion
```

**Example (Compliance Agent rubric):**

```
compliance|spec-alignment|critical|Implementation matches all behaviors specified in the approved spec
compliance|api-surface|important|New exports are minimal and well-named; internal symbols stay unexported
compliance|backward-compat|critical|No breaking changes to existing callers without documented migration path
compliance|naming|suggestion|Names follow project conventions (check AGENTS.md or .eslintrc)
```

**Why:** Verbose rubric prose inflates context by 2-5x without improving review accuracy. Dense single-line rubrics give the agent the same signal in fewer tokens, leaving more budget for actual code analysis.

**Rules:**

- Maximum 80 characters per criterion text
- Domain must match the subagent's scope (compliance, bug, security, architecture)
- Severity must be one of: critical, important, suggestion
- Rubric entries are guidance, not exhaustive — agents may surface findings outside the rubric

## Harness Integration

- **`assess_project`** — Phase 2: run validate/deps/docs in parallel. Failures are Critical and stop pipeline.
- **`analyze_diff`** — Phase 2: structured breakdown of changes by file, category, and risk level.
- **`create_self_review`** — Pre-pipeline: generate a self-review checklist as baseline expectations.
- **`compute_blast_radius`** — Phase 3/5: run on changed files to identify downstream modules that may be affected by the changes.
- **`detect_stale_constraints`** — Phase 5: check if architectural constraints are still valid after the reviewed changes.
- **`get_security_trends`** — Phase 4 (Security Agent): check if changes align with or diverge from the project's security posture trajectory.
- **`gather_context`** — Phase 3: parallel context assembly. Session parameter scopes to session directory.
- **`harness cleanup`** — Optional Phase 2 check for entropy in changed files.
- **Graph queries** — Phase 3 (dependency context) and Phase 5 (reachability verification). Graceful fallback.
- **`emit_interaction`** — Post-review: suggest merge transition on APPROVE. Confirmed transition. <!-- not-a-pause: channel note listing where asks happen -->
- **Rigor levels** — `--fast`/`--thorough` control learnings, agent tiers, output. See Rigor Levels table.
- **`filterByRelevance`** — Phase 3 learnings scoring. Threshold 0.7, budget 1000 tokens.
- **Session directory** — `.harness/sessions/<slug>/` contains `handoff.json`, `state.json`, `artifacts.json` (spec/plan paths, reviewed file list). Write handoff to session scope when slug is known. Global `.harness/handoff.json` is deprecated for session-aware invocations.
- **`harness check-review-receipt`** / **`check_review_receipt`** — after Phase 7: gate the review receipt. Fails on a missing receipt, a moment that is not the one the review directory states (the directory decides; `--moment` is only for a directory that states none), a required reviewer that did not run, an unknown reviewer id, a `round` or `priorRounds` that does not match the `round-R/` archives, a findings file that is absent, invalid, outside the diff or written at another head, counts that differ from the findings files, a base that is not an ancestor of the head (or, for a final review, not the base `harness review-tier` prints), and a stale head. The full list of codes is under Review Receipt. Two more modes: `--archive-round <review directory>` archives an ended round before a fix round, and `--findings <file> --base <sha> --head <sha>` is a reviewer's self-check of its own findings file.
- **`harness review-attribution record`** — after a passing gate, and for a standalone review once more after a failing gate the human answered with `stop`: append the run to the attribution log in the repository's main worktree. The label is the receipt directory's name. Each call is a new run, and the measured runs of a review at a head are merged as a union. Findings a session already dismissed are left out. It refuses a receipt that fails the gate (exit 1, no finding appended); for a standalone review it then appends one `not-measured` record. A standalone run is recorded as `stamped`, `stamp-stale`, `stamp-incomplete`, `unstamped` or `unknown`. `harness review-attribution report` prints the counts by stage and class, and the per-PR measure over `full` standalone reviews of PRs whose stamp covers the reviewed PR head.
- **`harness review-tier`** — before Phase 4: computes the review tier, its reasons and the backend from the diff, every commit message of the range (identity trailers excluded, as Review tier and dispatch states; every other trailer matched), the package entry points, complexity and rigor, for a final review the base the receipt gate will demand, and for a standalone review the advised base, the default-branch merge base, which the gate checks only for ancestry. Use its output; never choose a tier or a final base by hand while the CLI is available.
- **`review.backend`** — the repository top's `harness.config.json`: `"agent"` (default) or `"pipeline"` for the `full` tier. See Review tier and dispatch.

## Uncertainty Surfacing

When a review subagent encounters ambiguity during analysis, classify it immediately:

- **Blocking:** Cannot determine severity without more context (e.g., unclear whether a pattern is intentional or accidental). Surface as a finding with severity `suggestion` and rationale explaining the ambiguity. Do not guess.
- **Assumption:** Can classify if assumption is stated (e.g., "assuming this endpoint is internal-only, the missing auth check is acceptable"). State the assumption in the finding. If wrong, the finding severity changes.
- **Deferrable:** Ambiguity does not affect the review (e.g., whether a naming choice will cause confusion in the future). Omit from findings — it is noise.

Do not suppress ambiguous findings. An ambiguous finding surfaced as a question is more valuable than a confident finding built on a wrong assumption.

## Success Criteria

- Pipeline runs all 7 phases in order (skipping GATE without `--ci`)
- Mechanical failures in Phase 2 stop pipeline before AI review
- Each Phase 4 subagent receives only domain-scoped context
- All findings use ReviewFinding schema
- Mechanical findings excluded from Phase 4 output in Phase 5
- Cross-agent duplicates merged in Phase 6
- Text output uses Strengths/Issues/Assessment with Critical/Important/Suggestion
- `--comment` posts inline GitHub comments with committable suggestions
- `--deep` adds threat modeling to Security agent
- No code merges with Critical issues or failing harness checks
- Role C feedback verified before implementation; pushback is evidence-based
- `fast`: learnings skipped, all agents at fast tier
- `thorough`: learnings always loaded/scored, meta-judge validates, "Learnings Applied" in output
- `standard`: learnings included if file exists, scored at 0.7 threshold
- Zero learnings below threshold means zero included (no unscored fallback)

## Examples

### Example: Pipeline Review of a New API Endpoint

**Phase 1 (GATE):** Skipped -- manual invocation.

**Phase 2 (MECHANICAL):** `harness validate` passes. `harness check-deps` passes. Security scan clean. `tsc --noEmit` passes. Lint passes.

**Phase 3 (CONTEXT):** Change type: `feature` (prefix `feat:`). Bundles:

- Compliance: `CLAUDE.md` + changed files
- Bug detection: `api/routes/users.ts`, `services/user-service.ts`, `db/queries.ts`
- Security: `api/routes/users.ts` (endpoint), `services/user-service.ts` (data flow)
- Architecture: import graph showing `routes -> services -> db` layers

**Phase 4 (FAN-OUT):** This example shows a `full` review (the session can dispatch subagents), so the four base reviewers each run in their own dispatch, in parallel. A `light` review would show one `compliance-bug` reviewer here instead.

- Compliance: 0 findings (spec alignment confirmed)
- Bug detection: 1 finding (missing duplicate email handling in createUser)
- Security: 0 findings
- Architecture: 1 finding (routes/users.ts imports directly from db/queries.ts)

**Phase 5 (VALIDATE):** No mechanical exclusions. Architecture finding validated by `check-deps` showing layer violation.

**Phase 6 (DEDUP+MERGE):** No overlaps -- 2 distinct findings in different files.

**Phase 7 (OUTPUT):**

**Strengths:**

- Clean separation between route handler and service logic
- Input validation using Zod schemas with clear error messages
- Comprehensive test coverage including error paths

**Issues:**

**Critical:**

- `api/routes/users.ts:12-15` -- Direct import from `db/queries.ts` bypasses service layer. Must route through `services/user-service.ts`. (domain: architecture, validatedBy: heuristic)

**Important:**

- `services/user-service.ts:45` -- `createUser` does not handle duplicate email. Database throws constraint violation surfacing as 500. Should catch and return 409. (domain: bug, validatedBy: heuristic)

**Suggestion:** (none)

**Assessment:** Request Changes -- one critical layer violation and one important missing error handler.

## Gates

- **Never skip mechanical checks without `--no-mechanical`.** If not run in CI or locally, they must run in Phase 2 before AI review.
- **Never merge with failing harness checks.** `harness validate` and `harness check-deps` must pass. Always Critical.
- **Never implement feedback without verification.** Verify correctness before changing code. Do not blindly comply.
- **Never agree performatively.** "Sure, I'll change that" without understanding is forbidden.
- **Never skip the YAGNI check.** Every suggestion must serve a current, concrete need. Speculative improvements rejected.
- **Never apply fixes during review.** Review output is findings, not code changes. Suggest fixes in finding text; never edit production code. Iron Law violation.

## Red Flags

### Universal

- **"I believe the codebase does X"** -- Stop. Read code, cite file:line. Belief is not evidence.
- **"Let me recommend [pattern]"** without checking existing patterns -- Stop. Search codebase first.
- **"While we're here, we should also..."** -- Stop. Flag the idea but do not expand scope.

### Domain-Specific

- **"The change looks reasonable, approving"** -- Stop. Read every changed file. Approval without full review is rubber-stamping.
- **"Let me fix this issue I found"** -- Stop. Review identifies; it does not fix. Suggest the fix.
- **"This is a minor style issue"** -- Stop. Style or readability/maintainability? Classify accurately.
- **"The author probably meant to..."** -- Stop. Do not infer intent. Flag ambiguity as a question.
- **Comment replacing code** -- If a diff removes functional code and adds a comment (e.g., `// removed`, `// TODO: re-add`, `// no longer needed`), flag as Critical. Comments are not fixes. The code was either needed (removal is a bug) or not (remove silently). A comment replacing code is technical debt disguised as a change.

## Rationalizations to Reject

### Universal

These reasoning patterns sound plausible but lead to bad outcomes. Reject them.

- **"It's probably fine"** — "Probably" is not evidence. Verify before asserting.
- **"This is best practice"** — Best practice in what context? Cite the source and
  confirm it applies to this codebase.
- **"We can fix it later"** — If it is worth flagging, it is worth documenting now
  with a concrete follow-up plan.

### Domain-Specific

| Rationalization                                                 | Reality                                                                                                                                                |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "The tests pass, so the logic must be correct"                  | Tests can be incomplete. Review the logic independently of test results.                                                                               |
| "This is how it was done elsewhere in the codebase"             | Existing patterns can be wrong. Evaluate the pattern on its merits, not just its precedent.                                                            |
| "It's just a refactor, low risk"                                | Refactors change behavior surfaces. Review them with the same rigor as feature changes.                                                                |
| "The fix is trivial, I'll just apply it inline"                 | Trivial fixes still skip review when applied by the reviewer. Suggest the fix; let the author apply and re-review. Iron Law.                           |
| "The diff is small so I can approve without reading every file" | Small diffs can contain critical bugs. Read every changed file completely — size does not correlate with risk. A one-line auth bypass is a small diff. |
| "The author is experienced, so I can be less thorough"          | Review rigor is based on the code, not the author. Experienced authors make mistakes too. Apply the same checklist regardless of who wrote it.         |

## Escalation

_Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **When reviewers disagree:** Escalate to the human or tech lead.

  _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **When review feedback changes the plan:** Pause review. Plan must be updated first.

  _Pause point (judgment): resolve per the Pause Protocol._ <!-- pause: judgment -->

- **When you cannot reproduce a reported issue:** Ask reviewer for exact reproduction steps.

  _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **When review takes more than 2 rounds:** Something is fundamentally misaligned. Stop and discuss synchronously.

  _Pause point (gate): resolve per the Pause Protocol._ <!-- pause: gate -->

- **When harness checks fail and you believe the check is wrong:** Do not override or skip. File an issue against harness config.

- **When pipeline produces a false positive after validation:** Add pattern to `.harness/review-learnings.md` Noise / False Positives section.
