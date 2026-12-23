# Code Craft

> LLM-judgment critique of code quality / readability for TypeScript, JavaScript, Python, Go, Rust and Java source — the ceiling counterpart to the rule-based code floor (`harness-cleanup-dead-code` for dead code / drift, `harness-enforce-architecture` for layer boundaries + import direction, and complexity thresholds). The floor keeps code from being broken or forbidden; code-craft asks whether it is any good — does it reveal intent, is the control flow honest, does each abstraction earn its keep, would a senior nod or wince. Per-unit critique of functions, methods, and classes. The structural twin of `harness-security-craft` (both critique authored source per unit; they differ only in which AST constructs earn a critique). Emits 3-axis findings (tier × impact × confidence per ADR 0019).

## When to Use

- During PR review on a substantively-changed or newly-authored function / method / class
- After a feature ships, to audit whether the code reads the way the domain reads
- When onboarding a new contributor (critique the readability of code they introduced)
- Periodically (per-sprint or per-release) to catch craft drift the linters can't see
- For the ceiling questions a complexity threshold can't ask (is this abstraction earned, is the control flow honest, is there an obvious-in-retrospect simplification)
- NOT for dead code / drift / orphaned exports (use `harness-cleanup-dead-code` — the floor)
- NOT for layer boundaries, circular deps, or import direction (use `harness-enforce-architecture`)
- NOT for identifier-naming quality (use `harness-naming-craft` — code-craft delegates naming to it and fires CODE-R006 only when a signature's SHAPE misrepresents behavior)
- NOT for security posture (use `harness-security-craft`)
- NOT for test quality (use `harness-test-craft` — test files are excluded here)
- NOT for prose-in-code — error messages, log lines, comments (use `harness-copy-craft`)
- NOT for autofix / refactoring (this is judgment-only; a future `align-code` sibling may add safe rewrites once signal warrants it)

## Capability Roles

<!-- Capability seam: this skill participates in a real extension point whose three roles are named and concrete. A seam with only one role filled is accidental single-implementation lock-in. See harness-skill-authoring Phase 1C. -->

- **Defines (Service Definition):** the shared craft critique contract (`packages/cli/src/shared/craft/`) — `LlmProvider` + finding/axes schema + run store — shared across all `*-craft` skills. This skill implements, and does not own, that contract.
- **Provides (Provider):** **this skill** — a code readability/quality critique implemented over the shared contract (`packages/cli/src/code-craft/`).
- **Consumes (Consumer):** `craft-fleet` (the craft-pipeline elevation sweep) and the `harness` natural-language router, which invoke every `*-craft` provider uniformly through the shared critique/finding shape

## Process

### Phase 1: DISCOVER — Find source files

1. Walk `packages/*/src/` recursively.
2. Include `*.{ts,tsx,js,jsx,mjs,cjs}`; exclude test files (`*.test.*`, `*.spec.*`, `tests/`, `__tests__/`).
3. Exclude generated / build / coverage dirs (`node_modules`, `dist`, `build`, `coverage`, `.next`, `.turbo`, `__snapshots__`).
4. Honor `--packages` for explicit package scoping; `--files` overrides discovery.

### Phase 2: UNITS — AST-driven extraction of the units a senior reviews

For each source file, the TS Compiler API walks the AST once and emits the substantive **code units** — the natural units a reviewer reasons about:

| Unit kind  | What it matches                                                                              |
| ---------- | -------------------------------------------------------------------------------------------- |
| `function` | Function declarations and named function/arrow expressions bound to a variable               |
| `method`   | Class methods and function-valued object properties                                          |
| `class`    | Class declarations / expressions that declare at least one method or a non-empty constructor |

A function/method is **substantive** (and earns a critique) when its body has at least 3 statements OR contains any control-flow construct (`if` / `for` / `while` / `switch` / `try` / ternary). Getters, one-line pass-throughs, and pure type-declaration files fall below the bar and their files are **skipped entirely** — the FP/cost-management analogue of security-craft's zero-signal skip. `filesSkippedNoUnit` records how aggressively the filter trimmed the corpus.

AST awareness (not regex) means a `function` keyword inside a comment or string never fires, and an anonymous arrow inherits a best-effort name from its binding site (`const compute = () => …`).

### Phase 3: CRITIQUE — Per (unit, rubric) loop, kind-filtered

7 seed rubrics, each declaring `appliesToKinds` so per-unit pre-filtering minimizes LLM cost:

| Rubric      | Title                                           | Applies to kinds        |
| ----------- | ----------------------------------------------- | ----------------------- |
| `CODE-R001` | Reveals intent — reads in the domain's language | function, method, class |
| `CODE-R002` | Control flow is honest                          | function, method        |
| `CODE-R003` | Tells one story at one altitude                 | function, method        |
| `CODE-R004` | Abstraction earns its keep                      | function, method, class |
| `CODE-R005` | As simple as it could be                        | function, method, class |
| `CODE-R006` | Signature keeps its promise                     | function, method        |
| `CODE-R007` | A senior would nod, not wince                   | function, method, class |

For each (unit, rubric) pair where the rubric applies:

1. Build a prompt with the rubric description + the unit's **own source span** (capped at 2500 chars — cost scales with the unit under review, not the whole file).
2. A **conservative-confidence system prompt** biases the LLM toward `medium`; `high` requires a specific, quotable construct and a concrete revision. The prompt also tells the model not to restate what another rubric already caught.
3. The LLM returns fenced JSON: `null` (rubric doesn't apply / the unit already clears the bar) OR `{ tier, impact, confidence, message }`.
4. On non-null: emit a `CodeFinding` with `cite.rubricId` populated for ADR 0020 traceability.

A small curated exemplar set anchors the catalog — **Anthropic SDK (TypeScript), TanStack Query, ky, SWR, date-fns** — each a real, publicly visible codebase named for the one craft dimension it best exemplifies (TanStack Query for a deep module, ky for single-responsibility functions, SWR for honest control flow, date-fns for intention-revealing simplicity). The exemplars ground the rubric sources today and seed a future BENCHMARK phase, the direct analogue of docs-craft's and design-craft's exemplar corpus. No exemplar source is reproduced.

### Phase 4: REPORT — Aggregate + cost telemetry

Emit `CodeCraftOutput`:

```ts
{
  findings: CodeFinding[];
  summary: {
    phaseRun: ['critique'];
    mode: 'fast';
    durationMs: number;
    llmCalls: { provider, model, count, costUsd };
    catalog: { rubricsApplied: string[]; exemplarsAvailable: number };
    counts: { filesScanned, filesSkippedNoUnit, unitsDetected };
    // Set when the run examined nothing: report it as abstained, never as clean.
    abstention?: { reason: 'no-candidate-files' | 'no-analyzable-files'; message: string };
    // Candidates that could not be read or parsed, with the reason (#2765). They
    // were not critiqued, so the run is not a clean result for them.
    unanalyzable?: Array<{ file: string; reason: string }>;
    runId: string;
  }
}
```

## Harness Integration

- **`harness code-craft`** — CLI entry. `--files <glob>` / `--packages <names...>` / `--max-files <n>` / `--max-units-per-file <n>` / `--json` / `--verbose`. Exits non-zero when any `foundational`-tier finding is present.
- **`mcp__harness__code_craft`** — MCP tool. Two modes (see "In-session flow" below).
- **`mcp__harness__code_craft_finalize`** — MCP tool that completes the in-session flow.
- **Cross-cutting API:** `critiqueCodeInFile(file, opts)` exported from `packages/cli/src/code-craft/index.ts`. Returns `[]` for files with no substantive unit (consistent with the orchestrator's skip strategy).
- **Naming reuse (not duplication):** identifier-level naming critique is `harness-naming-craft`'s territory. code-craft re-exports its single-file entry (`critiqueNamesInFile`) so a consumer that wants both structural and naming critique imports one module; CODE-R006 fires only on signature-shape dishonesty.
- **Shared craft infrastructure:** `LlmProvider`, `MockLlmProvider`, `derivePriority`, and the 3-axis types all live in `packages/cli/src/shared/craft/`.
- **LLM provider:** configured in `harness.config.json` under `craft.llm` (`{ "backend": "<name>" }` for one of `agent.backends`, or `{ "mode": "in-session" | "mock" }`). Default when nothing is set: `in-session` (host chat answers prompts via the two-step MCP flow). `HARNESS_CRAFT_LLM` overrides the file (`in-session`, `mock`, or a backend name).

## Invoked as a review hook

`code-craft` auto-activates as an **advisory** review hook whenever a diff touches the surface it
owns — `harness-autopilot` at `after:REVIEW` / `after:FINAL_REVIEW`, and `harness-code-review` at
`after:mechanical`. The domain table is `CRAFT_REVIEW_DOMAINS` and the per-host events are
`CRAFT_REVIEW_EVENTS_BY_HOST`, both in `packages/core/src/hooks/craft-review-hooks.ts`. The host
forwards the subset of the diff this domain owns:

- **`files`** — this domain's owned subset of the changed files, as **ABSOLUTE** paths. The host
  reads it from `plan.files["code-craft"]`, which holds repo-relative POSIX paths, and resolves each
  entry against the project root before calling `mcp__harness__code_craft`. Absolute is the
  recommended form, not a correctness requirement for this domain: its collector resolves a
  relative entry against the tool's `path` (never the process CWD), so a repo-relative entry
  forwarded unresolved still reads the in-diff file (pinned by
  `packages/cli/tests/shared/craft/relative-files-scope.test.ts`). Only
  `mcp__harness__design_craft` still requires absolute paths.
- **`promptBudget`** — accepted; raises the prompt ceiling for the forwarded scope when the diff subset is large.

Findings from a hook-triggered run are advisory: reported, never blocking, never counted toward
review severity, and never entered into a host's mechanical exclusion set. A hook-triggered run
that fails is a missing opinion, not a broken gate.

## In-session flow (default)

When `HARNESS_CRAFT_LLM` is unset (or set to `in-session`), the MCP tool does **not** call any LLM. It walks the project, builds one prompt per (unit, rubric) pair, and returns them for the calling agent to answer with its own model. This is a two-step protocol — skipping step 3 leaves you with prompts, never findings.

**Step 1 — `mcp__harness__code_craft({ path, ... })`** returns `{ "status": "collected", "runId": "<uuid>", "pendingPrompts": [{ "promptId", "systemPrompt", "userPrompt" }, ...], "projection": { "promptCount": N, "budget": 100 } }`. If `projection.promptCount > budget`, `status` is `"budget-exceeded"` and `pendingPrompts` is empty — re-invoke with smaller `maxFiles` / `maxUnitsPerFile`, or pass `promptBudget` to raise the ceiling.

**Step 2** — for each pending prompt, generate the fenced-JSON response as if you were a senior engineer applying the rubric to the unit: a fenced `null` block if the rubric does not apply or the unit already clears the bar, otherwise a fenced block of `{ "tier": "foundational|polish|aspirational", "impact": "small|medium|large", "confidence": "high|medium|low", "message": "<critique naming the specific construct and a concrete suggested revision>" }`.

**Step 3 — `mcp__harness__code_craft_finalize({ path, runId, responses: [{ promptId, raw }, ...] })`** parses the responses through the same validation the inline path uses and returns the standard `CodeCraftOutput`.

If you want inline behavior (the skill calls an LLM directly), pass `mode: 'inline'` to step 1 and set `HARNESS_CRAFT_LLM` to a non-`in-session` provider. Running the CLI (`harness code-craft`) under the default in-session provider fails loudly with this guidance rather than returning an empty result.

## Success Criteria

See `docs/changes/code-craft/proposal.md` for the full success criteria. Highlights:

- 7 seed rubrics ship at `catalog/rubrics/<id>.ts` (file-per-rubric, matching the craft family)
- AST extractor emits units for all 3 kinds; comment / string contents don't fire (AST-aware, not regex)
- Files with zero substantive units are skipped (`filesSkippedNoUnit` tracked)
- Per-rubric `appliesToKinds` pre-filter avoids irrelevant LLM calls
- 3-axis output preserved (tier × impact × confidence, never collapsed); confidence defaults to medium
- `cite.rubricId` populated on every finding (ADR 0020)
- Identifier-level naming is delegated to naming-craft, not re-authored
- A curated exemplar set anchors the catalog and grows without a schema change
- Cross-cutting `critiqueCodeInFile` works on a single file without a project walk

## Rationalizations to Reject

These are common rationalizations that sound reasonable but lead to incorrect results. When you catch yourself thinking any of these, stop and follow the documented process instead.

| Rationalization                                                                            | Why It Is Wrong                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "The complexity score is under threshold, so this function is fine."                       | Thresholds are the floor. code-craft asks the ceiling questions a metric cannot — is the abstraction earned (CODE-R004), is the happy path buried (CODE-R002), would a senior wince (CODE-R007). A cyclomatic-clean function can still tell three stories at three altitudes. |
| "This identifier reads poorly, so I will flag it under CODE-R006."                         | Identifier-naming quality is naming-craft's territory. CODE-R006 fires ONLY when a signature's SHAPE misrepresents behavior — a boolean that lies about what it does, a return type that hides a throw. Critiquing the name itself here double-critiques what a sibling owns. |
| "This unit is intentionally dense (a hot loop, a parser), so I will drop the finding."     | The confidence axis exists precisely for this. Emit the finding at low confidence and let the consumer dismiss it — silently dropping it collapses the honest 3-axis output and hides a judgment call the reviewer is entitled to see.                                        |
| "I can see the guard-clause inversion, so I will just refactor it."                        | code-craft is judgment-only. It emits a finding naming the construct plus a concrete suggested revision; it never edits source. A future `align-code` sibling owns the FIX side — applying it here violates the no-autofix gate.                                              |
| "This file is all one-line pass-throughs, but I should critique it anyway to be thorough." | Sub-substantive units (fewer than 3 statements and no control flow) fall below the bar and their files are skipped by design. Critiquing them burns LLM cost and manufactures the noise the `filesSkippedNoUnit` filter exists to prevent.                                    |

## Examples

### Example: A function that buries the happy path

**Input:** `packages/api/src/resolve.ts`:

```ts
export function resolve(order) {
  if (order) {
    if (order.items.length > 0) {
      const total = order.items.reduce((a, i) => a + i.price, 0);
      return { total, ok: true };
    } else {
      return { total: 0, ok: false };
    }
  } else {
    return { total: 0, ok: false };
  }
}
```

**Output (mock LLM):**

```
packages/api/src/resolve.ts
  CODE-R002 [polish/medium/high] function resolve:1
    The happy path (summing a valid order) is buried two `if` levels deep while
    two branches return the same failure. Invert with guard clauses: return the
    empty result early for the null and empty-items cases, then let the main
    logic read straight down at the top level.
```

### Example: A shallow wrapper that hides nothing

**Input:** a class whose single method forwards every argument to a collaborator with no added behavior.

**Output:**

```
  CODE-R004 [polish/small/medium] class UserServiceProxy:1
    The proxy's interface is as complex as the thing it wraps — every method
    forwards its arguments unchanged and adds nothing. This indirection
    relocates cognitive load rather than reducing it. Delete the wrapper and
    call the collaborator directly, or give the abstraction a real job.
```

### Example: A clean unit — no findings

**Input:** A small, intention-revealing function whose happy path reads top to bottom, edge cases handled with early guards, one level of abstraction throughout.

**Output:**

```
No code-craft findings.

Summary: 0 findings across 1 files (12 skipped, 1 units, 7 rubrics, 5 exemplars, 7 LLM calls, $0.0000, 6ms)
```

The 12 files were scanned for units but skipped because none had a substantive function, method, or class — the FP-management filter at work.

## Gates

- **No autofix.** A future `align-code` sibling may add safe-to-apply refactors (guard-clause inversion, Extract Function) once signal warrants it. code-craft is judgment-only.
- **No floor duplication.** Dead code, drift, layer boundaries, import direction, and complexity thresholds are the floor's job; code-craft never reports them.
- **No naming duplication.** Identifier-quality is naming-craft's; code-craft delegates and fires CODE-R006 only on signature-shape dishonesty.
- **No test-file critique.** Test quality is test-craft's; test files are excluded from discovery.
- **No cross-file analysis.** Each unit is critiqued in isolation; whole-module cohesion and call-graph smells need a graph layer — a later minor version.
- **No POLISH / BENCHMARK phases in v1.** The catalog carries exemplars so a future BENCHMARK phase (score against the exemplar tier) lands without a schema change — but v1 is CRITIQUE-only, the same first-version posture as the rest of the craft family.
- **No graph persistence.** v1 returns findings; it does not write craft edges to the graph.

## Escalation

- **When LLM cost is too high:** drop `--max-files` (default 100) or `--max-units-per-file` (default 20), or scope with `--packages <name>` / `--files`. Per-file cost = (substantive units × applicable rubrics × per-call); a function fires all 7 rubrics, a class fires 4.
- **When a rubric produces a high false-positive rate:** filter findings by `cite.rubricId` in your consumer, or scope away with `--files`. Per-rubric disable is a later minor version.
- **When an intentionally-dense unit (a hot loop, a parser) gets flagged:** low-confidence findings are de-emphasized per ADR 0019; the confidence bias is deliberate. Dismiss it in your consumer.
- **When a finding restates a naming issue:** that belongs to naming-craft; code-craft's CODE-R006 is scoped to signature shape, not identifier quality.
- **When no LLM provider is configured:** code-craft is LLM-judgment-based. Configure a craft backend under `craft.llm.*`; do not expect rule-based output.

## Status

**v1 — CRITIQUE phase.** See:

- Spec: `docs/changes/code-craft/proposal.md`
- Roadmap entry: part of the `craft-pipeline` initiative
- Sibling craft skills: `harness-security-craft` (the structural twin), `naming-craft`, `spec-craft`, `copy-craft`, `test-craft`, `knowledge-craft`, `docs-craft`, `harness-design-craft`
- Rule-based floor: `harness-cleanup-dead-code`, `harness-enforce-architecture`
- Shared infrastructure: `packages/cli/src/shared/craft/`
- Future: `align-code` (FIX side), a BENCHMARK phase scoring against the exemplar corpus, cross-file cohesion critique, and per-rubric disable config
