# @harness-engineering/intelligence

## 0.16.0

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

- Updated dependencies [ce9689a]
- Updated dependencies [387bea9]
- Updated dependencies [81f4bd9]
- Updated dependencies [81f4bd9]
  - @harness-engineering/types@0.39.0
  - @harness-engineering/graph@0.16.3

## 0.15.2

### Patch Changes

- Updated dependencies [b7120a9]
- Updated dependencies [de6b3f5]
- Updated dependencies [b66cfac]
- Updated dependencies [51e11b0]
- Updated dependencies [56c00de]
- Updated dependencies [4cec47e]
- Updated dependencies [7ed25ea]
- Updated dependencies [9474f1d]
- Updated dependencies [edcc751]
- Updated dependencies [bbc192c]
- Updated dependencies [cb62501]
  - @harness-engineering/graph@0.16.2
  - @harness-engineering/types@0.38.0

## 0.15.1

### Patch Changes

- bfbb818: fix(triage): a fail-safe retrospective block is no longer counted as a graded mispredict. When the post-diff retrospective blocks because nothing could be judged (a missing or garbled prediction, or an unclassifiable actual), the `triage_outcome` event is still recorded for forensics but now carries `graded: false`, and the precedent base rate and the autonomy-ratchet sample skip it. The block still escalates exactly as before. Outcomes recorded before this change have no flag and aggregate exactly as they did.
- Updated dependencies [723e1b8]
- Updated dependencies [5c29f94]
- Updated dependencies [e0ac108]
- Updated dependencies [4d2a1aa]
- Updated dependencies [58e51ec]
- Updated dependencies [dbd11fb]
- Updated dependencies [3c24996]
- Updated dependencies [6ceae58]
- Updated dependencies [9be57d2]
  - @harness-engineering/graph@0.16.1
  - @harness-engineering/types@0.37.0

## 0.15.0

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

- ed24d7d: Guard every child-process stdin that is written to with an `'error'` listener. A child that exits before draining its stdin (crash, early exit, kill) made the pending write fail with `EPIPE`; with no listener that error was unhandled and crashed the host process — and intermittently failed `@harness-engineering/core#test:coverage` with every test passing (#2298). Closed-pipe errors (`EPIPE`, `ECONNRESET`, `EOF`, `ERR_STREAM_DESTROYED`) are now ignored because the child's exit status already decides the outcome; any other stdin error still fails the call (core CI review runner, intelligence CLI analysis providers, orchestrator ssh/serverless backends). The fire-and-forget telemetry flush ignores all stdin errors.
- 6423d8d: fix(intelligence): parse CLI analysis-provider output on `close`, not `exit`. Under load, Node can emit `exit` before the child's stdout has drained. The Claude CLI and generic CLI providers then parsed an empty buffer ("Unexpected end of JSON input") and lost a valid reply, so comprehension fell back to static-only (#2231).
- Updated dependencies [ed36a56]
- Updated dependencies [4038425]
- Updated dependencies [f298c0b]
- Updated dependencies [b5b0395]
- Updated dependencies [a6f5f19]
  - @harness-engineering/graph@0.16.0
  - @harness-engineering/types@0.36.0

## 0.14.0

### Minor Changes

- bcfbe81: The agent-exit quality verdicts are now DISCRIMINATED, so an operator can tell why a unit escalated. Both feeders (the 4c single-agent security/acceptance-eval feeder and the post-diff routing retrospective) previously returned `'quality-fail' | undefined`, collapsing four situations into two values: a judged defect looked identical to a fail-safe block taken because the triage store could not be read, and "the scan found nothing" looked identical to "there was nothing to scan". Each exit now yields a `QualityVerdict` — `defect`/`clean` with the judging `source` (`security`, `acceptance-eval`, `retrospective`), `unjudged` with a `reason` (`router-off`, `empty-diff`, `triage-off`, `no-external-id`, `no-record`, `eval-declined`, `store-unreadable`, `internal-error`), or `fail-safe` with a `reason` (`store-unreadable`, `prediction-unparseable`, `actual-unclassifiable`, `internal-error`) — and every normal exit emits one structured `amr:quality-verdict` log line carrying both verdicts.

  Escalation behaviour is unchanged: `toOutcomeClass` collapses each verdict back to exactly the class the feeder returned before (defect and fail-safe escalate; clean and unjudged are neutral), pinned table-driven over every variant, and the exit seam still composes the collapsed values with `??`. The existing prose `amr:quality-fail — …` lines are untouched.

  The same conflation existed one layer down, in the comparator the retrospective feeds: `compareToPrediction` returned the same `action: 'block-escalate'` for a JUDGED overrun and for an input it could not compare at all (a missing/garbled prediction or post-diff verdict), so the feeder labelled every comparator block `defect/retrospective`. `RetrospectiveComparison` now additionally carries a `reason` (`matched`, `level-overrun`, `blast-overrun`, `unjudgeable-prediction`, `unjudgeable-actual`) and the feeder maps the two unjudgeable reasons to a `fail-safe` verdict via `retrospectiveFailSafeReason`. `matched`, `exceededBy` and `action` are unchanged, so the recorded triage outcome and the escalation class are both identical; only the operator-facing label differs. Both unjudgeable reasons are, today, unreachable through the orchestrator — the event log's strict level enum drops a garbled stored prediction and the classifier's tie-break schema constrains the fresh verdict — so this is defence-in-depth for the exported comparator rather than a live-path fix.

### Patch Changes

- Updated dependencies [22b5f40]
- Updated dependencies [f8dae74]
- Updated dependencies [3cdc0ba]
  - @harness-engineering/types@0.35.0
  - @harness-engineering/graph@0.15.3

## 0.13.3

### Patch Changes

- Updated dependencies [e7340f5]
- Updated dependencies [7eb21eb]
  - @harness-engineering/types@0.34.0
  - @harness-engineering/graph@0.15.2

## 0.13.2

### Patch Changes

- Updated dependencies [3c3ab0e]
  - @harness-engineering/types@0.33.0
  - @harness-engineering/graph@0.15.1

## 0.13.1

### Patch Changes

- Updated dependencies [37ee1e6]
- Updated dependencies [7c4e332]
- Updated dependencies [67332aa]
- Updated dependencies [6dd0ae4]
  - @harness-engineering/types@0.32.0
  - @harness-engineering/graph@0.15.0

## 0.13.0

### Minor Changes

- 07a57a1: feat(comprehension): provider-neutral bare subscription-CLI analysis backstop
  (codex/gemini) via a `GenericCliAnalysisProvider` (#1710, ADR 0109 slice 3 follow-up).

  The comprehension semantic backstop could reach a non-Claude agent only through an
  OpenAI-compatible `/v1` gateway (`comprehension.analysisBaseUrl`). A **bare
  subscription CLI** — codex-CLI / gemini-CLI with no API key and no `/v1` endpoint —
  was unreachable: `ClaudeCliAnalysisProvider`'s flags (`--print --output-format json
--json-schema`) are Claude-specific.

  New `GenericCliAnalysisProvider` (intelligence) takes a pluggable **arg template**
  (how the prompt/schema/model are passed) and **output parser** (how the vendor's
  stdout maps to the analysis result), so one extensible implementation covers every
  vendor CLI instead of N bespoke adapters. Built-in `codex`/`gemini` dialects and a
  `custom` placeholder template (`{{prompt}}`/`{{schema}}`/`{{model}}`, arg or stdin)
  are exposed via `createCliAnalysisProvider`. It reuses the same mechanical
  "schema-check → one corrective retry" recovery as the Claude CLI provider and salvages
  embedded JSON from prose (bare CLIs have no `--json-schema` flag).

  Resolver + detection: a config-declared `comprehension.analysisCli` block is detected
  on PATH and inserted in precedence **before** the Claude CLI (Anthropic key → `/v1`
  endpoint → generic subscription CLI → Claude CLI → static-only). Provider-neutral: a
  generic-CLI provider is never handed a Claude model id.

  Verification limit: the real codex/gemini CLIs are not available in CI, so this ships
  **unit-tested with mocked CLI I/O only**; live end-to-end integration against a real
  vendor CLI is deferred to a maintainer with those CLIs installed.

## 0.12.1

### Patch Changes

- ab1c981: ClaudeCliAnalysisProvider now recovers from chatty structured-output replies: it
  salvages an embedded JSON object from a prose `result`, and on a schema mismatch
  re-prompts the model once with its own rejected output demanding only JSON. This
  fixes a ~20% semantic-generation miss observed on the `claude`-CLI subscription
  path and benefits every AnalysisProvider consumer (acceptance_eval, outcome_eval,
  comprehension).
- Updated dependencies [6ba006f]
- Updated dependencies [d64e63b]
- Updated dependencies [4eb2da5]
- Updated dependencies [127531a]
- Updated dependencies [bcd6047]
- Updated dependencies [1c2fafb]
- Updated dependencies [eafbd15]
- Updated dependencies [b23c933]
- Updated dependencies [32a104c]
- Updated dependencies [97c3b03]
- Updated dependencies [3646500]
  - @harness-engineering/types@0.31.0
  - @harness-engineering/graph@0.14.0

## 0.12.0

### Minor Changes

- 936c76b: Give design-craft BENCHMARK a real vision channel so the award bar is reachable.

  BENCHMARK previously scored source **code** (`callText`), and `callVision` threw on
  every provider with no image support in `@harness-engineering/intelligence` — so
  `innovation` / `philosophicalCoherence` / surface could never be honestly judged and the
  award verdict was structurally never `cleared`.
  - `@harness-engineering/intelligence`: `AnalysisRequest.images` + Anthropic image content
    blocks; `claude-cli` image support via the `--input-format stream-json` transport.
  - `@harness-engineering/cli`: real `AnalysisProviderAdapter.callVision` gated by a
    `supportsVision` capability flag (a non-vision backend throws instead of silently
    scoring a blank page); `runVisionBenchmark` scores the rendered screenshot; the
    `design_craft` tool routes deep-mode benchmark to it and requires a capture per
    page-scoped target.

  Validated end-to-end against the real local `claude` CLI: the model reads images,
  discriminates a strong page from a flat one, and a full-page strong capture clears all
  five dimensions.

### Patch Changes

- Updated dependencies [0dda585]
  - @harness-engineering/graph@0.13.2

## 0.11.4

### Patch Changes

- Updated dependencies [4cbb45b]
- Updated dependencies [9168a32]
- Updated dependencies [523016b]
- Updated dependencies [6f88aff]
  - @harness-engineering/types@0.30.0
  - @harness-engineering/graph@0.13.1

## 0.11.3

### Patch Changes

- Updated dependencies [369839e]
- Updated dependencies [797a42b]
- Updated dependencies [06b5a72]
- Updated dependencies [48cf10e]
- Updated dependencies [56f68f3]
- Updated dependencies [def9dc6]
- Updated dependencies [8559d5e]
- Updated dependencies [c32632c]
- Updated dependencies [bbd1d37]
- Updated dependencies [23de83f]
  - @harness-engineering/graph@0.13.0
  - @harness-engineering/types@0.29.0

## 0.11.2

### Patch Changes

- Updated dependencies [a05b6de]
  - @harness-engineering/graph@0.12.2

## 0.11.1

### Patch Changes

- Updated dependencies [5d6436c]
  - @harness-engineering/types@0.28.0
  - @harness-engineering/graph@0.12.1

## 0.11.0

### Minor Changes

- 21df39b: Add failure-reason categorization to `.harness/metrics/adoption.jsonl`.

  Adoption records previously captured `outcome: completed | failed | abandoned` —
  the _what_ of a skill run without the _why_. A new optional `failureCategory`
  field records the reason a run did not complete, drawn from a small closed
  taxonomy (`FailureCategory`): `prerequisite-missing`, `gate-rejected`,
  `user-cancelled`, `timeout`, `dependency-failure`, `agent-error`, and
  `inconclusive`.

  The category is derived by the adoption-tracker hook at the failure/gate points
  already present in the skill-event stream: an `error` event's `failureType` is
  mapped through a keyword table (defaulting to `agent-error`), and a failed
  `gate_result` yields `gate-rejected`. It is only emitted when a reason is
  determinable — completed runs and reason-less abandonments carry no category, so
  the field is never guessed.

  The field is optional and additive: records written before it existed still
  parse, and the reader drops any unrecognized value. Downstream consumers now use
  it — the skill-effectiveness scorer (`detectFailingSkills`) reports a
  per-skill `failureCategories` breakdown, and the catalog retrospective adds a
  per-skill breakdown, a catalog-wide `failureCategoryTotals`, and a rendered
  "Failure categories" section — so failing skills can be grouped by _why_ they
  fail, not just how often.

- b83b45b: Add `CanaryAdapter.readRunHistory` (new injectable `CanaryReader` file-read seam +
  permissive `canaryRunRecordSchema`/`canaryTestResultSchema`) and the thin
  `canary_run_history` MCP tool. Reads canary's documented NDJSON run-history store
  (`test-results/reports/history-v2.jsonl`) and degrades to `[]` — never throws — on a
  missing/unreadable store or malformed lines. Foundation for graph/outcome-eval ingest.
- 9852aaa: Wire canary into harness-verify and harness-tdd through the existing adapter seam.

  `CanaryAdapter` gains a total `listFrameworks()` method (execs `canary frameworks --json`,
  zod-parses the framework registry, returns `[]` on any degrade) and a pure
  `resolveTestCommand()` helper that fills the `{file}` placeholder and appends CI flags.
  A new MCP tool, `canary_discover_test_command`, matches candidate test files against the
  registry by longest file-extension suffix and returns the resolved per-file test command.

  `harness-verify` DETECT now consults registry truth for the test command before its
  `package.json`/`Makefile` heuristics, and `harness-tdd` RED offers canary-authored failing
  tests (detect-and-offer). Both degrade silently to today's behavior when canary is absent —
  the dependency stays optional and the adapter boundary is unchanged.

- 21a995b: Extend the effectiveness scorer to skill grain. A new Bayesian skill scorer
  (`computeSkillEffectiveness`, `detectFailingSkills`, `detectAbandonedSkills` in
  `@harness-engineering/intelligence`) applies the same Laplace-smoothed approach
  as the persona scorer to `.harness/metrics/adoption.jsonl` records, identifying
  failing skills and skills abandoned mid-workflow ranked sample-aware so
  low-volume skills don't dominate.

  The `harness adoption retrospective` command (the catalog-retrospective skill's
  entry point) now consumes these scores: it renders a Bayesian skill-effectiveness
  section in the Markdown report and exposes the same data under the
  `skillEffectiveness` key in `--json` output. This closes the loop between
  adoption telemetry and catalog improvement decisions.

- 5c7332f: Add the skill-regression evaluator — a golden-fixture framework that detects
  when a skill's output quality regresses.

  A golden fixture pins one skill: a canonical input, a weighted quality rubric,
  a golden reference output, and a recorded baseline score. The
  `SkillRegressionEvaluator` scores candidate outputs semantically against the
  rubric (an LLM rules each criterion met / not-met; TypeScript computes the
  weighted score@k) and compares the aggregate to the baseline. A drop past the
  fixture's tolerance is a regression.

  The new `harness skill-regression` command runs the gate over a fixtures
  directory, blocking (exit 1) only on a high-confidence regression; every other
  verdict is advisory. Ship authority is derived in TypeScript from
  (verdict, confidence) and is never read from the model. The whole path is
  degrade-safe: a missing provider, missing fixtures, or a malformed judge
  payload resolves to an advisory verdict and exits 0. `--update-baseline`
  re-scores the golden reference output and rewrites the fixture baseline in
  byte-stable JSON. Ships with example fixtures for `harness-spec-craft` and
  `harness-copy-craft`.

- c6ee2dc: Add `uat-signoff` — a human-judged user-acceptance sign-off skill and its
  `uat_signoff` MCP tool. This closes the acceptance/outcome edge of the change
  lifecycle: it is the terminal, human-authority stage under
  `docs/changes/<slug>/`, the same slug used by the spec, plan, code review, and
  `outcome-eval`. Where `acceptance-eval` and `outcome-eval` are
  spec-vs-implementation, LLM-judged, TS-authority-derived, and
  merge/ship-blocking, `uat-signoff` is intent(Success-Criteria)-vs-shipped-reality,
  HUMAN-judged, and advisory. The human is the authority: the skill runs no LLM
  verdict and derives no ship authority — it records the decision a person already
  made.

  The skill is a plain-text guided interview (slug-scoped, no code surface). It
  reads the change's `docs/changes/<slug>/proposal.md` `## Success Criteria` (with
  `plans/` and prior review/outcome-eval records as supporting context), walks the
  human through each acceptance item one at a time (capturing ACCEPT, REJECT, or
  CHANGES_REQUESTED with an optional note), captures one overall decision plus the
  signer, writes `docs/changes/<slug>/signoff.md`, and persists exactly one
  `execution_outcome`-shaped node via the `uat_signoff` MCP tool
  (`source: "uat-signoff"`, `result` derived from the overall decision; the
  per-item dispositions, signer, and closed criteria refs ride in additive
  metadata). Reusing the shared `execution_outcome` shape means the eval-fail-rate
  signal and effectiveness baselines consume the record for free — no new node
  type. The skill ships across all four platform trees (claude-code / cursor /
  codex / gemini-cli) and is wired into the catalog, slash commands, and plugin.

- a2e4cc6: Wire outcome-eval in as an automatic, blocking post-execution spec-satisfaction gate.
  - Add `harness outcome-eval-ci`: a headless, CI-runnable surface of the outcome-eval gate. It resolves the spec (explicit `--spec` or auto-discovered from the diff), the diff range, and optional captured test output; runs the `OutcomeEvaluator`; persists the `execution_outcome` node to `.harness/graph`; and turns the TypeScript-derived ship authority into an exit code — blocking (exit 1) only on a high-confidence `NOT_SATISFIED` under `--block-on blocking` (the default). Degrade-safe: no resolvable spec, no analysis provider, an empty diff, or a persistence failure yields an `INCONCLUSIVE`/advisory verdict and exit 0.
  - Enrich `OutcomeEvaluator` persistence: the `execution_outcome` node now carries the full verdict (`rationale`, `authority`, `unmetCriteria`) plus an optional `commit` sha, so a sha-keyed consumer (the pre-merge brief) can reconstruct and surface the verdict. `OutcomeEvalInput` gains an optional `commit` field; the `outcome_eval` MCP tool threads it through. All additive — a node written without a commit keeps the prior shape aside from the new verdict fields. `authority` on the node is the TS-derived value, never read from the LLM.

### Patch Changes

- Updated dependencies [21df39b]
- Updated dependencies [fc20e42]
- Updated dependencies [b83b45b]
- Updated dependencies [af8b56f]
- Updated dependencies [d6c160c]
- Updated dependencies [5c72805]
- Updated dependencies [7369e11]
- Updated dependencies [de52864]
- Updated dependencies [a766cda]
  - @harness-engineering/types@0.27.0
  - @harness-engineering/graph@0.12.0

## 0.10.2

### Patch Changes

- Updated dependencies [0f64b7d]
- Updated dependencies [21325cf]
- Updated dependencies [0921ca1]
  - @harness-engineering/types@0.26.0
  - @harness-engineering/graph@0.11.12

## 0.10.1

### Patch Changes

- Updated dependencies [bb4de5e]
  - @harness-engineering/types@0.25.0
  - @harness-engineering/graph@0.11.11

## 0.10.0

### Minor Changes

- fac4261: perf(triage): suppress reasoning traces on the report levers via Ollama-native think:false (~10× faster)

  Reasoning models (Qwen3 et al.) emit a `<think>` trace that Ollama's OpenAI-compatible `/v1`
  endpoint neither suppresses nor bounds — it ignores `/no_think`, `think:false`, and
  `chat_template_kwargs`. For the triage report's structured-extraction levers (complexity
  tie-break, open-decisions) that trace is pure latency with no quality gain — verified: the same
  `moderate/high` verdict and the same surfaced decisions with thinking on or off.
  - New per-request `AnalysisRequest.disableThinking` flag (advisory, best-effort).
  - When set, `OpenAICompatibleAnalysisProvider` takes Ollama's NATIVE `/api/chat` with
    `think:false` (schema enforced via native `format`, output bounded by `num_predict`). Any
    failure — a non-Ollama endpoint (vLLM / LM Studio have no `/api/chat`), network, or parse —
    falls back to the OpenAI-compatible path, which is always correct. The optimization can never
    break a working call.
  - The tie-break and open-decisions levers opt in; the brainstorm fork generator does NOT (its
    open-ended reasoning genuinely benefits from thinking).

  Measured on qwen3:32b: a single-item report dropped from ~2m03s to ~11.6s.

### Patch Changes

- 4bd325b: feat(analyses): consume guardian diff-coverage findings from `.harness/analyses/` (#914)

  Define a harness-owned, tolerant, advisory `GuardianAnalysis` contract
  (`schema: harness.guardian.diff-coverage`) plus a degrade-safe reader that lists
  `.harness/analyses/`, selects guardian records by discriminator, validates with
  zod, and skips unknown/malformed shapes without ever throwing. Wire it into three
  review consumers:
  - `outcome_eval` folds the guardian signal into the verdict rationale (never
    affects TS-derived authority).
  - `pre-merge-brief` surfaces a Guardian diff-coverage section and adds flagged
    records to "Worth your eyes".
  - `harness-code-review` (the 7-phase `runReviewPipeline`) surfaces the guardian
    summary as an advisory context file on every review bundle the agents receive.
    Read caller-side at the CLI layer (`run_code_review` MCP tool + `agent review`
    command) and passed in as plain data, so `@harness-engineering/core` never
    depends on `@harness-engineering/intelligence`.

  A missing/empty/malformed archive leaves every consumer byte-identical to today.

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

- fac4261: fix(triage): health-check the pool model pick + reject truncated native output

  Two silent-degradation fixes surfaced by an adversarial review of the local-model path:
  - **Pool pick now health-checks against the endpoint's `/v1/models`** (`triage-pool.ts`). Before,
    the CLI returned the top-ranked `pool.json` entry without verifying the endpoint serves it — so
    a model `ollama rm`'d out-of-band, or a pool copied onto a host whose `pi` endpoint is
    vLLM/LM-Studio (different model ids), got baked in as the model, every LLM lever 404'd, and the
    report silently fell back to the static path while _claiming_ a model ran. It now picks the
    highest-ranked candidate the endpoint actually serves and otherwise falls back to the config
    list — true parity with the live `LocalModelResolver` (rank, then intersect with the probe).
    Also guards a corrupt empty-string `ollamaName`.
  - **Native `think:false` path rejects truncated output** (`openai-compatible.ts`). It now throws
    on Ollama's `done_reason: 'length'` (mirroring the compat path's `finish_reason === 'length'`
    guard) so a `format`-constrained partial-but-parseable body isn't returned as complete — it
    falls back to the compat path instead. Added tests for the native fallback branches
    (truncation, schema-invalid body, missing content).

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

- Updated dependencies [1de3ce4]
- Updated dependencies [84bd986]
- Updated dependencies [77815a8]
- Updated dependencies [0c9a304]
- Updated dependencies [c4c1dd3]
- Updated dependencies [af503e4]
- Updated dependencies [fac4261]
- Updated dependencies [3e5f0ca]
- Updated dependencies [a0ef808]
- Updated dependencies [545e818]
- Updated dependencies [3b2b8ba]
- Updated dependencies [f460e42]
- Updated dependencies [e3bd99e]
- Updated dependencies [84bd986]
- Updated dependencies [f8c9dd9]
  - @harness-engineering/types@0.24.0
  - @harness-engineering/graph@0.11.10

## 0.9.0

### Minor Changes

- 723072d: perf(triage): suppress reasoning traces on the report levers via Ollama-native think:false (~10× faster)

  Reasoning models (Qwen3 et al.) emit a `<think>` trace that Ollama's OpenAI-compatible `/v1`
  endpoint neither suppresses nor bounds — it ignores `/no_think`, `think:false`, and
  `chat_template_kwargs`. For the triage report's structured-extraction levers (complexity
  tie-break, open-decisions) that trace is pure latency with no quality gain — verified: the same
  `moderate/high` verdict and the same surfaced decisions with thinking on or off.
  - New per-request `AnalysisRequest.disableThinking` flag (advisory, best-effort).
  - When set, `OpenAICompatibleAnalysisProvider` takes Ollama's NATIVE `/api/chat` with
    `think:false` (schema enforced via native `format`, output bounded by `num_predict`). Any
    failure — a non-Ollama endpoint (vLLM / LM Studio have no `/api/chat`), network, or parse —
    falls back to the OpenAI-compatible path, which is always correct. The optimization can never
    break a working call.
  - The tie-break and open-decisions levers opt in; the brainstorm fork generator does NOT (its
    open-ended reasoning genuinely benefits from thinking).

  Measured on qwen3:32b: a single-item report dropped from ~2m03s to ~11.6s.

### Patch Changes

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

- 723072d: fix(triage): health-check the pool model pick + reject truncated native output

  Two silent-degradation fixes surfaced by an adversarial review of the local-model path:
  - **Pool pick now health-checks against the endpoint's `/v1/models`** (`triage-pool.ts`). Before,
    the CLI returned the top-ranked `pool.json` entry without verifying the endpoint serves it — so
    a model `ollama rm`'d out-of-band, or a pool copied onto a host whose `pi` endpoint is
    vLLM/LM-Studio (different model ids), got baked in as the model, every LLM lever 404'd, and the
    report silently fell back to the static path while _claiming_ a model ran. It now picks the
    highest-ranked candidate the endpoint actually serves and otherwise falls back to the config
    list — true parity with the live `LocalModelResolver` (rank, then intersect with the probe).
    Also guards a corrupt empty-string `ollamaName`.
  - **Native `think:false` path rejects truncated output** (`openai-compatible.ts`). It now throws
    on Ollama's `done_reason: 'length'` (mirroring the compat path's `finish_reason === 'length'`
    guard) so a `format`-constrained partial-but-parseable body isn't returned as complete — it
    falls back to the compat path instead. Added tests for the native fallback branches
    (truncation, schema-invalid body, missing content).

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

- Updated dependencies [ef62251]
  - @harness-engineering/types@0.23.0
  - @harness-engineering/graph@0.11.9

## 0.8.0

### Minor Changes

- f5cbdec: fix(triage): wire the local SEL model into the plain report, add single-item targeting, and distinguish over-large scope

  Three dogfooding fixes to `harness roadmap triage` (still entirely default-off behind
  `roadmap.autoTriage.enabled`):
  - **Live provider in the plain report (efficiently).** The read-only report now resolves
    the SEL provider the same way `--brainstorm` does (local-first, free) and runs the
    semantic-read + open-decisions levers on the local model for a REAL verdict — so items
    are no longer perpetually held as "no provider (offline)". It stays cheap: the graph
    scope + static complexity levers run first for every item, and the LLM levers fire ONLY
    for still-plausible candidates (scope resolved+bounded AND static band trivial|simple).
    Obviously-complex / over-large / unresolved items are held via the cheap path with no
    model call. A new `--offline` flag forces the pure static path. When no provider
    resolves, behavior degrades gracefully to the previous offline path (never an error).
  - **Single-item / limited targeting.** New `--only <substring>` (case-insensitive title
    match) and `--limit <n>` flags, honored by BOTH the plain report and `--brainstorm`, so
    a single item can be triaged in isolation. `--brainstorm` additionally gates the actual
    brainstorm to plausible candidates so it no longer brainstorms items that would only halt.
  - **`scope-too-large` hold reason.** Items whose entities RESOLVE but whose blast radius
    exceeds `boundedScopeMax` were mislabeled `unresolved-scope` (which reads as "no entity
    resolved"). They now carry a distinct `scope-too-large` `HoldReason` / `EscalationCategory`;
    `unresolved-scope` is reserved for the truly-no-entity-resolved case.

## 0.7.0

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

- Updated dependencies [eb74585]
  - @harness-engineering/types@0.22.0
  - @harness-engineering/graph@0.11.8

## 0.6.0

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

### Patch Changes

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

- Updated dependencies [681e173]
- Updated dependencies [f004f04]
- Updated dependencies [ec649e6]
- Updated dependencies [abbaa89]
- Updated dependencies [ea36b3c]
- Updated dependencies [787e033]
- Updated dependencies [0c8e2ac]
  - @harness-engineering/types@0.21.0
  - @harness-engineering/graph@0.11.7

## 0.5.0

### Minor Changes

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

- Updated dependencies [db24d89]
- Updated dependencies [eb8435f]
- Updated dependencies [be3c714]
  - @harness-engineering/types@0.20.0
  - @harness-engineering/graph@0.11.6

## 0.4.3

### Patch Changes

- Updated dependencies [bae23ad]
  - @harness-engineering/types@0.19.0
  - @harness-engineering/graph@0.11.5

## 0.4.2

### Patch Changes

- Updated dependencies [965cfd3]
  - @harness-engineering/types@0.18.0
  - @harness-engineering/graph@0.11.4

## 0.4.1

### Patch Changes

- Updated dependencies [3d772e9]
  - @harness-engineering/types@0.17.0
  - @harness-engineering/graph@0.11.3

## 0.4.0

### Minor Changes

- d80871f: Add the harness-pm persona plus the acceptance-eval skill, MCP tool, and intelligence module — the upstream twin of outcome-eval that gates specs on measurable acceptance criteria. acceptance-eval resolves a spec's acceptance section, critiques observability/testability/completeness (advisory `criteriaFindings`), flags user-visible behaviors with no covering test (advisory `coverageFindings`), and emits a confidence-rated `AcceptanceVerdict` (`MEASURABLE | NOT_MEASURABLE | INCONCLUSIVE`). Merge authority is derived in TypeScript via `deriveAcceptanceAuthority` and never read from the LLM: a high-confidence `NOT_MEASURABLE` blocks; every other verdict is advisory. Exposed as the `mcp__harness__acceptance_eval` MCP tool and the `harness-pm` persona (triggered `on_pr` for `docs/changes/**`).

### Patch Changes

- Updated dependencies [4df8934]
- Updated dependencies [863df8f]
  - @harness-engineering/types@0.16.2
  - @harness-engineering/graph@0.11.2

## 0.3.1

### Patch Changes

- Updated dependencies [8e8e7c1]
  - @harness-engineering/types@0.16.1
  - @harness-engineering/graph@0.11.1

## 0.3.0

### Minor Changes

- 9bbf0a3: Add `createCanaryAdapter` — a total, gracefully-degrading boundary around the deterministic `canary` test CLI (`canary-test-cli`, declared as an optionalDependency). Exposes `probe()` (availability with a full degrade matrix: not-installed / binary-missing / exec-failed / bad-output), `recommendFramework(prompt)` (→ `canary recommend --json`), and `reviewTest(path, framework?)` (→ `canary review-test --json`), all zod-validated and never throwing on a missing or misbehaving CLI. The exec seam is injectable (`CanaryExec`) for testing. Phase 1 of the canary-test-integration spec; skill wiring and docs follow in later phases.
- f5ec94d: Add `harness:outcome-eval` — an LLM-judgment skill that produces a structured, confidence-rated verdict on whether an implementation satisfied its spec.
  - New `packages/intelligence/src/outcome-eval/` module: `OutcomeEvaluator` (mirrors `PeslSimulator`), a `.strict()` `verdictSchema`, a fence-aware spec-section resolver (Success Criteria → user-visible-behavior → Overview), a conservative-confidence prompt, and the false-positive-critical `deriveAuthority` mapping — authority is always derived in TypeScript and never read from the LLM. `evaluate()` is degrade-safe: provider/parse/missing-spec failures resolve to INCONCLUSIVE/advisory and never throw at the blocking gate.
  - Each `evaluate()` persists exactly one `execution_outcome` node via `ExecutionOutcomeConnector` (additive, backward-compatible `metadata` pass-through), consumable by the effectiveness scorer.
  - New `outcome_eval` MCP tool (`@harness-engineering/cli`) makes the skill genuinely invocable, constructing a real `AnalysisProvider` + `GraphStore` and returning the TS-derived verdict.
  - Wired into the orchestrator as step 6.5 (between Code Review and Ship): a high-confidence `NOT_SATISFIED` blocks ship; every other verdict is advisory. ADRs 0037 (tiered confidence→authority) and 0038 (execution_outcome provenance) document the decisions.

## 0.2.7

### Patch Changes

- Updated dependencies [99b5cbf]
- Updated dependencies [7c66168]
- Updated dependencies [5f9ed8c]
- Updated dependencies [318b878]
- Updated dependencies [aaefe1b]
  - @harness-engineering/graph@0.11.0
  - @harness-engineering/types@0.16.0

## 0.2.6

### Patch Changes

- Updated dependencies [d1c9bda]
- Updated dependencies [0eac8eb]
- Updated dependencies [dcca2ce]
  - @harness-engineering/graph@0.10.0
  - @harness-engineering/types@0.15.0

## 0.2.5

### Patch Changes

- Updated dependencies [4aa241f]
- Updated dependencies [c3653ff]
  - @harness-engineering/types@0.14.0

## 0.2.4

### Patch Changes

- Updated dependencies [3d6e340]
- Updated dependencies [2481e59]
- Updated dependencies [2602530]
  - @harness-engineering/types@0.13.0

## 0.2.3

### Patch Changes

- Updated dependencies [48e0b5b]
  - @harness-engineering/types@0.12.0

## 0.2.2

### Patch Changes

- Updated dependencies [bb7658b]
  - @harness-engineering/graph@0.9.0

## 0.2.1

### Patch Changes

- Updated dependencies
  - @harness-engineering/graph@0.8.0

## 0.2.0

### Minor Changes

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

## 0.1.5

### Patch Changes

- Updated dependencies [18412eb]
  - @harness-engineering/graph@0.7.1

## 0.1.4

### Patch Changes

- Updated dependencies [3bfe4e4]
  - @harness-engineering/graph@0.7.0

## 0.1.3

### Patch Changes

- Updated dependencies
  - @harness-engineering/graph@0.6.0

## 0.1.2

### Patch Changes

- f62d6ab: Resolve architecture complexity violations and release readiness audit fixes
- f62d6ab: Supply chain audit — fix HIGH vulnerability, bump dependencies, migrate openai to v6
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
  - @harness-engineering/graph@0.5.0
  - @harness-engineering/types@0.10.1

## 0.1.1

### Patch Changes

- Updated dependencies
- Updated dependencies
  - @harness-engineering/types@0.10.0
