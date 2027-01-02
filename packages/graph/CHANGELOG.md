# @harness-engineering/graph

## 0.16.3

### Patch Changes

- 387bea9: - `knowledge-pipeline --analyze-images` sends the image to the model. Before, every image failed before the model was called, and the error was not shown. Image errors now appear in the result.
  - The MCP injection guard no longer marks a session as tainted because of text the agent wrote in a tool input. Tool output is still scanned.
  - The `turnTimeoutMs` and `readTimeoutMs` agent settings are optional and deprecated. Nothing ever read them.
  - The local orchestrator template lists a realistic cost and context window for the Claude backend. The old cost was over 700 times too high.
- 81f4bd9: Correct outdated and conflicting instructions in 134 skills and the agent prompts, and replace a retired default model.
  - The Anthropic API routes default to Claude Sonnet 5.6; the previous default model has been retired.
  - The Anthropic analysis provider uses structured outputs, because current models reject a forced tool call.
  - Skills no longer name retired state files, deprecated commands, or flags the CLI rejects.

- Updated dependencies [ce9689a]
- Updated dependencies [387bea9]
- Updated dependencies [81f4bd9]
  - @harness-engineering/types@0.39.0

## 0.16.2

### Patch Changes

- b7120a9: Raise dependency floors past 15 active advisories (#2203): `minimatch` ^11.0.8, `glob` ^14.0.6, `react-router` ^7.18.5, `ws` ^8.23.0, plus a root `cross-spawn@7` override (>=7.1.1). Installs of these packages no longer resolve a vulnerable range. No API change.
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
  - @harness-engineering/types@0.38.0

## 0.16.1

### Patch Changes

- 723e1b8: `compute_blast_radius` now weights cascade edges by the target file's change frequency. `CascadeSimulator` always built `CompositeProbabilityStrategy` with empty change-frequency and coupling maps, so the documented 30% change-frequency signal never contributed. The default strategy now counts the commits `GitIngestor` records per file (shared with `GraphComplexityAdapter`) and max-normalizes them to 0..1. Graphs with no ingested git history keep the previous edge-type-only weights. Coupling stays unweighted pending a design decision (#2545).
- e0ac108: fix(graph): do not count a Python method's `self`/`cls` receiver in `parameterCount`

  `CodeIngestor` counted the implicit `self` (instance) or `cls` (classmethod) receiver
  as a declared parameter, so every Python method's `parameterCount` metadata was one
  too high (`def find(self, key)` reported 2). The receiver is now excluded for Python
  methods only; static methods and free functions are unchanged.

- 4d2a1aa: fix(graph): emit `imports` edges for `export … from` re-exports so barrels and re-export hubs no longer cut test reachability

  `CodeIngestor` only scanned `import … from` statements, so a module that purely re-exports (an `index.ts` barrel, or any plain-named hub such as `DiagramParser.ts`) was a dead end in the graph. Files reached only through one — e.g. `ingest/parsers/{mermaid,d2,plantuml}.ts`, covered by `DiagramParser.test.ts` — had no test reachable via `get_impact` / `query_graph` and were reported by test-advisor as coverage gaps (#2079). Re-exports (`export { X } from`, `export type { T } from`, `export * from`, `export * as ns from`) now produce an `imports` edge tagged `metadata.reexport: true`, and multiple statements reaching one target fold into a single edge (`static` wins over `type-only`).

- 58e51ec: Fix `GraphComplexityAdapter` change frequency so complexity hotspots measure real git churn (#2022). It previously counted inbound `references` edges (diagram/Slack/Figma doc links), while `GitIngestor` records commits as `triggered_by` edges from the file to the commit, so `hotspotScore` was structurally 0 on any repo with only git history. It now counts distinct commits touching the file, and the result carries an additive `changeFrequencyMeasured` flag that is `false` when no git history was ingested, so a 0 reads as "not measured" rather than "no churn". `ConflictPredictor` no longer labels a file "high-churn" when churn was not measured or is 0.
- dbd11fb: fix(graph): report knowledge files the business-knowledge ingestor cannot index, and count flat knowledge dirs in the gap report (#2236)

  `BusinessKnowledgeIngestor.ingest` no longer drops a knowledge file silently. A file with no frontmatter, a missing `type` or `domain`, or a `type` outside the business-knowledge set now produces an `IngestResult.errors` entry naming the file and the reason, which `harness knowledge-pipeline` prints as an ingestion warning. Files whose frontmatter declares neither `type` nor `domain` (for example ADRs, owned by the decision ingestor) are still skipped quietly.

  The gap report now assigns "documented" entries to domains the way the ingestor does: frontmatter `domain` first, falling back to the domain subdirectory. Flat files directly under the knowledge root are counted by their frontmatter `domain` instead of being ignored.

- 3c24996: fix(knowledge-pipeline): detect-only runs (no `--fix`) no longer write `.harness/knowledge/staged/pipeline-staged.jsonl` — staging is a REMEDIATE step and now only happens behind `--fix`, as the skill documents. The "first run — no prior graph state" drift label is now shown only when the pre-extraction baseline was actually empty, not whenever every finding happens to be new.
- Updated dependencies [5c29f94]
- Updated dependencies [6ceae58]
- Updated dependencies [9be57d2]
  - @harness-engineering/types@0.37.0

## 0.16.0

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

- ed36a56: Align declared `minimatch` (`^11.0.4`) and `glob` (`^14.0.3`) ranges with the versions the root `pnpm.overrides` already resolve, so the published manifests no longer advertise the vulnerable `minimatch@10` / `glob@13` ranges that Dependabot alerts on. Resolved versions are unchanged (minimatch 11.0.4, glob 14.0.3).
- f298c0b: Knowledge and solution ingest no longer drop a frontmatter list that spans several lines. A `tags: [...]` list wrapped by prettier, or a block-sequence (`- item`) list, now comes through intact instead of leaving `metadata.tags` undefined (or, for solution docs where `tags` is required, rejecting the doc). Single-line values parse as before. (#2369)
- b5b0395: Parameter counting no longer stops at the first `)`. The complexity detector captured
  parameters with `\(([^)]*)\)`, so a nested paren (`a = (x) => x`) cut the list short and
  a method or arrow function with one was not matched at all. It now scans from the opening
  `(` to its balancing `)`, and no longer mistakes `if (check(a)) {`-shaped statements for
  methods. Parameter lists that span several lines are still skipped by the detector;
  matching them is tracked separately because it changes which functions are measured.

  The graph `CodeIngestor` `parameterCount` metadata had the same capture problem plus the
  comma-split defect fixed in core by #2279: commas inside `[]`, `{}`, string literals and
  a trailing comma were counted as separators, the `>` of `=>` closed a bracket, and a Go
  method's receiver was counted instead of its parameters. It now uses the same depth-aware
  counter and reads parameter lists that span several lines.

- Updated dependencies [4038425]
- Updated dependencies [a6f5f19]
  - @harness-engineering/types@0.36.0

## 0.15.3

### Patch Changes

- Updated dependencies [22b5f40]
- Updated dependencies [f8dae74]
- Updated dependencies [3cdc0ba]
  - @harness-engineering/types@0.35.0

## 0.15.2

### Patch Changes

- Updated dependencies [e7340f5]
- Updated dependencies [7eb21eb]
  - @harness-engineering/types@0.34.0

## 0.15.1

### Patch Changes

- Updated dependencies [3c3ab0e]
  - @harness-engineering/types@0.33.0

## 0.15.0

### Minor Changes

- 7c4e332: Add a stability-ordered context layout pass to `Assembler.assembleContext`. Assembled context nodes are now reordered into strictly descending stability tiers (immutable knowledge / tool schemas → slow-moving conventions → session state → per-turn state) so the cacheable prompt prefix is maximal by construction. Relevance ranking still selects which nodes are included and the token budget is unchanged, so the layout pass is content-neutral (a permutation of the selected set). New exports: `StabilityTier`, `stabilityTierForNode`, `orderByStability`, `auditLayout` (volatile-first detector), `toLayoutSections`, and `CacheEfficiencyMeter` for measuring cached token fraction per workflow class. `AssembledContext` gains `workflowClass`, `stabilityOrdered`, and a per-tier `layout` view. Content-addressed baseline+delta encoding of recurring artifacts is deferred to a follow-up slice (Refs #1634).

### Patch Changes

- Updated dependencies [37ee1e6]
- Updated dependencies [67332aa]
- Updated dependencies [6dd0ae4]
  - @harness-engineering/types@0.32.0

## 0.14.0

### Minor Changes

- 127531a: Add Louvain community detection over the knowledge graph. A new pluggable `CommunityDetector` interface with a self-contained `LouvainDetector` implementation partitions the graph into communities by maximizing modularity (undirected, confidence-weighted), and `detectCommunities` labels each node with its community id via a new optional, back-compatible `GraphNode.community` field. The pass is wired into `graph scan` (after ingest/link, before save) so labels persist through the Serializer and the scan output reports the community count. Detection is deterministic given a seed/tie-break order. Leiden is deferred behind the same interface as a follow-up.
- bcd6047: Add an optional `provenance` enum (`EXTRACTED | INFERRED | AMBIGUOUS`) on `GraphEdge`, set at ingest time so downstream adapters can distinguish relationships read directly from source from resolver/heuristic-derived ones. `CodeIngestor` stamps AST-explicit `contains` edges and the `@req`-annotation `verified_by` edge as `EXTRACTED`, and resolver-derived `imports`/`calls` edges as `INFERRED`; `TopologicalLinker` stamps directory-grouped module `contains` edges as `INFERRED`. The field is optional and back-compatible — existing edges without provenance still validate and round-trip through the store and NDJSON serializer.

  The `get_relationships` MCP tool now consumes the field: it passes per-edge `provenance` through in detailed mode and adds a derived `provenanceBreakdown` (counts of `EXTRACTED`/`INFERRED`/`AMBIGUOUS`) to both summary and detailed responses, omitted gracefully for legacy graphs whose edges carry no provenance.

- 1c2fafb: feat(graph): deletion-based staleness flag on learning/execution_outcome nodes, surfaced in NLQ

  Ports the deletion slice of Graphify's reflection loop (ADR 0104). Graph nodes now
  carry an optional `StalenessInfo` marker (back-compat) that trips when a cited source
  file no longer exists, a new NLQ `staleness` intent lists stale learnings, and
  `flagStaleLearningNodes` (core) reuses `detectStaleLearnings` to stamp the marker
  during `harness graph scan`. Move/rename detection is deferred.

- b23c933: Add a `shortestPath(a, b)` query primitive to ContextQL. `GraphStore.shortestPath`
  performs an unweighted BFS between two arbitrary nodes and returns the ordered
  node/edge path (or `null` when unreachable); `ContextQL.shortestPath` exposes it
  as a query-primitive surface. The NLQ layer gains a `shortestPath` intent
  (source + target extraction, surfaced through `ask_graph`), and the CLI gains a
  `harness graph path <sourceNodeId> <targetNodeId>` verb with a `--direction`
  option. Traces to ADR 0104 (Option-A capability port).

### Patch Changes

- Updated dependencies [6ba006f]
- Updated dependencies [d64e63b]
- Updated dependencies [4eb2da5]
- Updated dependencies [eafbd15]
- Updated dependencies [32a104c]
- Updated dependencies [97c3b03]
- Updated dependencies [3646500]
  - @harness-engineering/types@0.31.0

## 0.13.2

### Patch Changes

- 0dda585: Fix `ingestSolutions` rejecting every solution doc whose frontmatter uses quoted scalars.

  `parseSolutionFrontmatter` is a hand-rolled key/value parser and never stripped
  surrounding quotes, so `last_updated: '2026-05-06'` reached
  `SolutionDocFrontmatterSchema` as `'2026-05-06'` with its quotes attached, failed
  the `ISO_DATE` regex, and the document was skipped as malformed. Same for
  `module`, `problem_type` and quoted `tags` items.

  Quoted scalars are valid YAML and are the form the shipped
  `docs/solutions/assets/resolution-template.md` prescribes, so a project that
  followed the template had **none** of its post-mortems ingested. The two readers
  of the same corpus disagreed: `harness validate` parses with `gray-matter`, which
  unquotes, so a quoted date passed validation and then failed ingest. Measured on
  a real project, the corpus went from 1 of 7 files readable to 6 of 7 (the
  remaining one is the template itself, whose `<YYYY-MM-DD>` placeholder is
  deliberately not a date).

  The bug was invisible because every fixture in `tests/fixtures/solutions/`
  happened to use bare scalars, while `SolutionDocFrontmatterSchema`'s own unit
  test passes a plain object and so never exercises parsing at all. A
  `quoted-scalars.md` fixture (both quote styles) plus two regression tests now
  cover it, and `tests/fixtures/solutions/**` is prettier-ignored so the double
  quotes — the actual test input — survive formatting.

  Not switched to `gray-matter`: a real YAML parser resolves a bare `2026-05-06`
  to a `Date`, which `z.string()` rejects, so that would fix the quoted form by
  breaking the bare one every existing doc uses. Unquoting is additive — both
  forms now parse.

## 0.13.1

### Patch Changes

- 9168a32: fix(knowledge): honor configured docsDir/adrDir and route decision ADRs into the graph
  - #1330: `KnowledgePipelineRunner` no longer hardcodes `docs/knowledge/decisions`,
    `docs/architecture`, and `docs/knowledge`. It now derives those directories from
    new `docsDir`/`adrDir` pipeline options (sourced by the CLI from
    `harness.config.json#docsDir` and `#operationalPolicy.adrDir`), so a project that
    keeps its ADRs at a configured non-default location is no longer silently invisible
    (it reported "0 decisions"). Defaults are preserved when config is unset.
  - #1351: `graph ingest --source knowledge` (and `--all`) now constructs
    `DecisionIngestor` so ADRs under `docs/knowledge/decisions/*.md` and
    architecture-advisor ADRs under `docs/architecture/` become `decision` graph nodes.
    Previously these files entered the graph via no ingestor on this command path, since
    `KnowledgeIngestor.ingestAll` explicitly excludes `docs/knowledge/**`.

- 523016b: Anchor TS/Java enum extractor regexes so prose/comments are no longer parsed as enum business terms (#1331).
- 6f88aff: fix(knowledge): abstain on empty baseline + confidence floor for `--fix`, and report honest extraction counts (#1335, #1340)

  The knowledge pipeline previously reported a healthy-looking `warn` on a
  first run where the graph held no prior `business_*` nodes: every fresh entry
  classified as `new`, the drift score approached 1.0, and the verdict read as
  `WARN` with `0 stale, 0 drifted, 0 contradicting` — indistinguishable from a
  clean incremental run. A zero-denominator baseline is now an explicit
  `abstain` verdict (distinct from `pass`/`warn`/`fail`) threaded from the
  pre-extraction baseline into `computeVerdict`, and the CLI renders an
  unambiguous `ABSTAIN` header with a one-line explanation. The result now
  carries a `baselineEmpty` flag (surfaced in `--json`). (#1335)

  `--fix` materialization into the consumer's tracked `docs/knowledge/` tree is
  now gated on a named confidence floor (`MATERIALIZATION_CONFIDENCE_FLOOR`,
  default `0.5`): low-confidence / comment-derived signals are still reported as
  gaps but no longer written to disk. Human-authored nodes carry no confidence
  and remain trusted, so the floor cannot suppress hand-written knowledge.
  (#1335)

  Extraction now reports the number of signals actually extracted this run
  (`signalsExtracted`) rather than `nodesAdded` (deduped new store insertions),
  which dropped to 0 on a re-scan even while the extractors wrote thousands of
  records — producing a "0 code signals" headline that contradicted a non-empty
  "extracted" gap total. (#1340)

- Updated dependencies [4cbb45b]
  - @harness-engineering/types@0.30.0

## 0.13.0

### Minor Changes

- 48cf10e: feat(graph): add `harness graph integrity` and the harness-graph-integrity skill

  `harness graph status` reports how big the graph is, never whether its contents
  can be trusted. Two defect classes live in that gap, and both currently read as
  green:
  - A connector that never authenticated still reports a fresh
    `last synced <timestamp>`, because the status reader narrows each connector's
    `lastResult` to a bare timestamp and discards `errors` and the counts (#1336).
  - The code extractors mint `business_term` nodes out of prose — the canonical
    instance being `enum or { function, const, if, if, if, return }` (#1331). Such
    a node cannot be cleared by re-ingesting; it is re-derived from unchanged
    source on every run.

  Adds `checkGraphIntegrity` to `@harness-engineering/graph` and a
  `harness graph integrity` subcommand that surfaces both, plus the
  `harness-graph-integrity` skill across all four platforms. Following #1146, the
  report carries its denominators and exits `ZERO_DENOMINATOR` when it inspected
  nothing, so an abstention can never be read as a pass.

  Additive only: no existing command, output, or exit code changes.

### Patch Changes

- 369839e: fix(graph): method-level @RequestMapping no longer overwrites Java basePath

  ApiPathExtractor now derives the file-wide Spring basePath only from a
  class/interface/enum-level `@RequestMapping`, classified by its target declaration
  rather than the brittle "this line lacks `class`" heuristic. A method-level
  `@RequestMapping` now contributes the method path (e.g. class `/api` + method `/foo`
  resolves to `/api/foo`) instead of overwriting basePath, and the class-level
  annotation is no longer emitted as a spurious endpoint.

- 797a42b: fix(graph): correct two silent edge-extraction defects in the diagram parsers

  Two independent correctness bugs in `packages/graph/src/ingest/parsers/` silently
  put missing or inverted relationships into the knowledge graph:
  - **Mermaid compact unlabeled edges were dropped.** `extractUnlabeledEdges`
    required whitespace after the arrow (`\s+`), so a valid compact edge like
    `A-->B` matched nothing while the spaced form `A --> B` and labeled edges in
    the same diagram survived. The arrow's trailing whitespace is now optional, so
    compact and spaced unlabeled edges extract identically.
  - **PlantUML left-pointing arrows recorded an inverted edge.** `parseRelationshipMatch`
    read endpoints by textual position and ignored arrow direction, so
    `ClassA <-- ClassB` (which means ClassB points to ClassA) was recorded as
    `ClassA -> ClassB`. The parser now captures the arrow token and emits the edge
    in the direction the arrow points; right-pointing arrows are unchanged.

  Both are covered by new reproducing tests in `DiagramParser.test.ts`.

- 06b5a72: fix(graph): EnumConstantExtractor no longer mis-reads `as const` / `Object.freeze` objects with nested values

  `collectObjectKeys` matched `^(\w+)\s*:` on every line and broke on the first
  line starting with `}`, with no brace-depth tracking. A const object whose value
  spanned multiple lines with a nested object or array — e.g.

  ```ts
  export const CONFIG = {
    server: {
      port: 3000,
    },
    debug: false,
  } as const;
  ```

  was recorded with members `["server", "port"]`: the nested key `port` leaked in
  as a false member and the nested closing brace ended collection early, dropping
  `debug`. The extractor now tracks nesting depth and collects only the object's
  top-level keys (`["server", "debug"]`). Covered by a new reproducing test.

- c32632c: fix(graph): isolate per-connector failures in `SyncManager.syncAll`

  A connector whose `ingest()` (or its per-connector metadata write) threw an
  uncaught exception previously rejected the entire `syncAll()` run, silently
  starving every connector registered after it and skipping the post-sync
  KnowledgeLinker pass. `syncAll` now wraps each connector in a try/catch,
  records the failure into the combined result's `errors` array, and continues
  with the remaining connectors. Public return contract is unchanged.

- bbd1d37: fix(graph): a hard-failed connector sync no longer stamps a fresh "last synced" timestamp (#1336)

  `SyncManager.sync()` wrote `lastSyncTimestamp: new Date().toISOString()` on every
  run, including runs where `connector.ingest()` returned errors and ingested
  nothing. `sync-metadata.json` is the one surface a human (and the
  `harness graph integrity` GI-C001 check) reads for freshness, so a failed sync
  read as freshly synced.

  Now only a run with no errors advances the timestamp. A hard failure still records
  its `lastResult` — so the errors stay visible — but preserves the previous
  successful timestamp, or an empty string if the connector has never succeeded.
  The failed run is no longer misrepresented as a successful one.

- Updated dependencies [56f68f3]
- Updated dependencies [def9dc6]
- Updated dependencies [8559d5e]
- Updated dependencies [23de83f]
  - @harness-engineering/types@0.29.0

## 0.12.2

### Patch Changes

- a05b6de: Skip plain-git worktree containers (`.git-worktrees/`, `.worktrees/`) during source-file walking.

  `DEFAULT_SKIP_DIRS` already skipped agent sandbox dirs (`.claude`, `.cursor`, `.codex`, …) because each can hold a full checkout of the repo, but it missed the equivalent produced by `git worktree add .git-worktrees/<branch>`. Since `findFiles` sets `dot: true` deliberately so first-party source under dot-directories stays visible, that list is the only thing keeping nested checkouts out — so every scanner re-walked each worktree as first-party source.

  The visible symptom was a phantom complexity regression: three worktrees contributed 9,818 extra `.ts` files on top of 3,302 real ones, producing `[complexity] REGRESSION: 1327 > 333` with findings attributed to paths under `.git-worktrees/<branch>/`, which blocked commits that touched no source at all.

## 0.12.1

### Patch Changes

- Updated dependencies [5d6436c]
  - @harness-engineering/types@0.28.0

## 0.12.0

### Minor Changes

- b83b45b: Add `CanaryResultsIngestor` — turns canary run history into `test_result` nodes
  (per run + per test) with `tested_by`/`failed_in` edges, reusing existing graph
  node/edge types (no schema bump). Wire `ingest_source({ source: 'test-results' })`
  to read records via the canary adapter (CLI layer) and drive the graph-only
  ingestor; a no-op when canary has produced no results. `CanaryResultsIngestor`
  imports no canary code, so `@harness-engineering/graph` stays free of canary
  coupling.

### Patch Changes

- af8b56f: Make the knowledge graph work inside git worktrees. `.harness/graph/` is
  gitignored, so `git worktree add` never copies it into a linked worktree and
  every graph read reported "No graph found". A new `resolveGraphDir` in
  `@harness-engineering/graph` lets reads borrow the main worktree's graph (located
  via git's `commondir` metadata) when the worktree has none, while writes stay
  worktree-local so a scan never clobbers the main graph and a worktree-local scan
  still takes precedence. All graph read paths (graph query/export/status,
  traceability, impact-preview, freshen, pre-merge-brief, signals, and the whole
  MCP graph surface via the shared loader) are routed through it.
- d6c160c: Fix two `harness knowledge-pipeline` correctness bugs where the command produced
  confident, unactionable verdicts (#1110, #1111).

  **Coverage abstains on a zero denominator (#1110).** `CoverageScorer` graded a
  domain `F` whenever it had no linkable code (`0/0`), so "no graph / no data" and
  "genuinely bad coverage" were indistinguishable — a fresh checkout with no graph
  scored worse than a real assessment. Domains with no linkable-code denominator
  are now reported as `measured: false` / grade `N/A` and excluded from the
  aggregate; an entirely empty graph yields `graphPresent: false` and an `N/A`
  overall grade. The `--coverage` output prints an explicit "no graph — run
  `harness graph scan`" escalation instead of a grade, and per-domain `0/0` lines
  render `N/A` rather than `F (0/100)`. A first-run drift score (all findings
  `new`) is now labelled so `1.00` is not misread as "everything drifted".

  **Test files and fixtures are excluded from extraction (#1111).** The code-signal
  extractors walked `tests/`, `fixtures/`, `expected/`, and snapshot trees, staging
  test titles and golden-file data as `business_rule`/`business_term` gaps — so the
  gap report's "undocumented" count was dominated by test artifacts. `ExtractionRunner`
  now applies a default exclude set (test files and fixture/golden/snapshot trees,
  mirroring the existing `security.exclude` / `entropy.excludePatterns` conventions),
  extendable via a new `knowledge.extractionExclude` config field. Staged entries
  now carry their source `path` so a finding is attributable without grepping the
  repo. First-party source is untouched.

- Updated dependencies [21df39b]
- Updated dependencies [fc20e42]
- Updated dependencies [5c72805]
- Updated dependencies [7369e11]
- Updated dependencies [de52864]
- Updated dependencies [a766cda]
  - @harness-engineering/types@0.27.0

## 0.11.12

### Patch Changes

- 21325cf: fix(graph): give the #940 extractor integration test a Windows-safe per-test timeout

  The `binds extractor governs/documents edges to materialized code-scanner file
nodes (#940)` case is the only test in this suite that runs the full
  `CodeIngestor.ingest` filesystem materialization on top of the extractor pass.
  That IO is markedly slower on the `windows-latest` runner and intermittently
  blew the suite's default 30s budget there (ubuntu and macOS finish the same
  test well inside it), turning `main` red on Windows alone (#992).

  The fix scopes a larger 120s budget to this one IO-heavy test rather than
  raising the global `testTimeout` — a genuine hang in any other test still
  surfaces at the default 30s deadline. The assertion the test makes
  (path-based `file:${relativePath}` node IDs, the thing #940 fixed) is left
  untouched, so Windows path handling stays covered rather than skipped.

- Updated dependencies [0f64b7d]
- Updated dependencies [0921ca1]
  - @harness-engineering/types@0.26.0

## 0.11.11

### Patch Changes

- Updated dependencies [bb4de5e]
  - @harness-engineering/types@0.25.0

## 0.11.10

### Patch Changes

- 0c9a304: fix(graph): test-description extractor emits path-based `file:` IDs so `governs` edges resolve (#940)

  The business-signal / test-description extractor ingest minted hash-based `file:<hash>`
  IDs for its edge targets and node `location.fileId`, while the code scanner materializes
  file nodes with path-based IDs (`file:<relativePath>`). The two schemes never matched, so
  every `governs`/`documents` edge from an `extracted:*` node dangled by construction (e.g.
  529 dangling edges in one repo). `ExtractionRunner` now emits the canonical
  `file:${record.filePath}` ID for both the node location and the edge target; because the
  runner already passes each extractor a repo-relative, POSIX-normalized path identical to
  `CodeIngestor`'s, these IDs are byte-identical and the edges bind to the real file nodes.

- af503e4: Ingest `.mjs`/`.cjs`/`.mts`/`.cts` source files. `CodeIngestor.SUPPORTED_EXTENSIONS` previously omitted ESM/CJS module extensions, so those files produced no graph `file` nodes and `@req` annotations inside them created no `verified_by` edges — silently under-reporting requirement test-verification for repos with `.mjs`/`.cjs` test suites. Fixes #949.
- e3bd99e: Fix `@req` scan ordering (follow-up to #949): `harness graph scan` ingested code (which extracts `@req` annotations) BEFORE `RequirementIngestor` created the requirement nodes, so on a single `scan` every annotation logged "references non-existent requirement" and no `verified_by` edge formed — it only worked via the two-step `scan` then `ingest --all` workaround. `CodeIngestor.ingest` now accepts a `{ skipRequirementAnnotations }` option and exposes `linkRequirementAnnotations()`; `runScan` defers annotation linking until after requirement nodes exist. Convention-based requirement linking (which needs file nodes) is unaffected.
- Updated dependencies [1de3ce4]
- Updated dependencies [84bd986]
- Updated dependencies [77815a8]
- Updated dependencies [c4c1dd3]
- Updated dependencies [fac4261]
- Updated dependencies [3e5f0ca]
- Updated dependencies [a0ef808]
- Updated dependencies [545e818]
- Updated dependencies [3b2b8ba]
- Updated dependencies [f460e42]
- Updated dependencies [84bd986]
- Updated dependencies [f8c9dd9]
  - @harness-engineering/types@0.24.0

## 0.11.9

### Patch Changes

- Updated dependencies [ef62251]
  - @harness-engineering/types@0.23.0

## 0.11.8

### Patch Changes

- Updated dependencies [eb74585]
  - @harness-engineering/types@0.22.0

## 0.11.7

### Patch Changes

- Updated dependencies [681e173]
- Updated dependencies [f004f04]
- Updated dependencies [ec649e6]
- Updated dependencies [abbaa89]
- Updated dependencies [ea36b3c]
- Updated dependencies [787e033]
- Updated dependencies [0c8e2ac]
  - @harness-engineering/types@0.21.0

## 0.11.6

### Patch Changes

- Updated dependencies [db24d89]
- Updated dependencies [eb8435f]
- Updated dependencies [be3c714]
  - @harness-engineering/types@0.20.0

## 0.11.5

### Patch Changes

- Updated dependencies [bae23ad]
  - @harness-engineering/types@0.19.0

## 0.11.4

### Patch Changes

- Updated dependencies [965cfd3]
  - @harness-engineering/types@0.18.0

## 0.11.3

### Patch Changes

- Updated dependencies [3d772e9]
  - @harness-engineering/types@0.17.0

## 0.11.2

### Patch Changes

- Updated dependencies [4df8934]
- Updated dependencies [863df8f]
  - @harness-engineering/types@0.16.2

## 0.11.1

### Patch Changes

- Updated dependencies [8e8e7c1]
  - @harness-engineering/types@0.16.1

## 0.11.0

### Minor Changes

- 7c66168: Index `docs/architecture/<topic>/ADR-*.md` (the `harness-architecture-advisor` storage convention) as `decision` graph nodes via a new `DecisionIngestor.ingestArchitecture()` method, wired into `KnowledgePipelineRunner.extract()`. Projects whose primary docs are ADRs no longer report empty knowledge extraction. Markdown-style ADRs (no YAML frontmatter — H1 + `**Date:** / **Status:** / **Deciders:**` lines) are parsed; node IDs are namespaced by topic so duplicate ADR numbers across topics coexist. Closes the Finding-3 feature request in issue #504.

  `KnowledgePipelineResult` now exposes `errors: readonly string[]` aggregating BK + decision ingestor failures across the convergence loop; `harness knowledge-pipeline` text output surfaces the new `decisions` extraction count (previously silently omitted) and prints ingestion warnings to stderr — same silent-discard pattern PR #511 closed for `harness ingest`. `harness ingest --all` now also runs `BusinessKnowledgeIngestor`, restoring symmetry with `--source knowledge`.

- aaefe1b: Add `BusinessKnowledgeIngestor.ingestStrategy()` for the Strategic Anchor system (phase 7). Reads a repo-root `STRATEGY.md` and emits one `business_fact` node per non-empty section, tagged with `metadata.domain === 'strategy'` and `metadata.source === 'STRATEGY.md'`. Soft-fails on missing file. Wired into `KnowledgePipelineRunner.extract()` alongside the existing business-knowledge and solutions ingestors. Adds `@harness-engineering/types` as a workspace dependency to pull the strategy contract via type-only imports; runtime section-name constants are inlined locally to preserve the graph → types layer boundary.

### Patch Changes

- 99b5cbf: Fix two silent-failure parsers reported in chat-504:
  - `MermaidParser` no longer drops `.mmd` files whose first non-empty line is a `%%` comment. `detectDiagramType` now skips Mermaid comment lines (matching Mermaid's own grammar) so files starting with provenance headers like `%% Source: docs/foo.md` extract entities normally.
  - `harness ingest --source knowledge` now also runs `BusinessKnowledgeIngestor` against `docs/knowledge/`, `docs/solutions/`, and `STRATEGY.md`. Previously this command only invoked `KnowledgeIngestor`, leaving the business-knowledge substrate reachable only via `harness knowledge-pipeline` and surfacing as a silent `+0 nodes` for users who probed the natural CLI.
  - `harness ingest` CLI output now surfaces `IngestResult.errors[]` to stderr when non-empty, so frontmatter / schema validation failures stop being silently discarded. JSON output is unchanged (errors were already serialized there).

- Updated dependencies [5f9ed8c]
- Updated dependencies [318b878]
  - @harness-engineering/types@0.16.0

## 0.10.0

### Minor Changes

- d1c9bda: Add `harness check-design` — single-pass design verifier (design-pipeline sub-project #4).

  Mirrors `harness check-docs` exactly. Composes the two design audits shipped in PRs #372 + #390 (audit-component-anatomy + design-craft critique) into one command. Designed to be invoked by the (future) #5 design-pipeline orchestrator inside its convergence fix loop — same pattern harness-docs-pipeline uses to compose check-docs.

  **CLI:**
  - `harness check-design` — runs both verifiers, aggregates findings, persists to graph
  - `--mode fast|full` (default `full`)
  - `--files <glob>...` for scoping
  - Standard `--json`/`--verbose`/`--quiet`
  - Exit codes: 0 = no error-severity findings; 1 = error-severity findings present; 2 = at least one verifier failed (degraded)

  **New exports:**
  - `runDesignCraft` from `packages/cli/src/mcp/tools/design-craft.ts` — programmatic entry point that returns `Result<DesignCraftOutput, ...>` (unwrapped from the MCP response wrapper). Same contract as `handleDesignCraft`.
  - `CraftFindingRecord` type from `@harness-engineering/graph` (was internal to `DesignConstraintAdapter.ts`; needed by check-design to format findings for `recordFindings()`).

  **Verifier-shape convention** (NOT extracted as a formal interface in this PR per the spec's "data points reveal shape" principle):

  Both invoked audits return `{ findings: F[], summary: { bySeverity, byCode, durationMs, ... }, ... }`. `check-design.ts` notes this convention in a top-of-file comment so the next check-\* author follows the pattern. The `Verifier<F>` interface gets extracted when the **third** check-\* command lands.

  **Graceful degradation:** if either verifier throws, the other still runs; failed verifiers surface in `summary.verifiersFailed`; exit code 2 (degraded) instead of crashing.

  **Long-term trajectory** (documented in proposal — not in this PR):
  - v2 = `harness validate` wraps `check-design --fast` internally (one impl, two surfaces)
  - v3 = check-\* commands become facades over graph queries (`harness findings`)

- 0eac8eb: Design-pipeline coordination commits — wire up the Phase 1 vertical-slice MCP tools end-to-end.

  **MCP server registration** — `mcp__harness__audit_anatomy` and `mcp__harness__design_craft` are now registered in `TOOL_DEFINITIONS` / `TOOL_HANDLERS` and discoverable to MCP clients (previously exported but unregistered).

  **`harness.config.json` schema extensions** — adds optional `design.audit.componentAnatomy.*` (gates audit-component-anatomy + the harness-accessibility deferral; controls catalog scoping, fast-mode behavior) and `design.craft.*` (gates harness-design-craft; controls fast/deep mode, autoCapture B' behavior, LLM provider, catalog scoping, signal feedback threshold). All fields optional with sensible defaults; omitting either block uses built-in defaults. Zero impact on existing configs.

  **`DesignConstraintAdapter.recordFindings()`** — generic finding-ingestion entry point that both audit-component-anatomy (ANAT-\*) and harness-design-craft (CRAFT-\*) call to persist findings as graph state. Idempotent (re-running produces no duplicate edges). Per finding: lazy `design_constraint` node creation + `violates_design` edge from file to constraint with per-finding metadata (line, severity, message, evidence, runId). Uses existing graph taxonomy — no NodeType/EdgeType additions.

  **`harness-accessibility` deferral patch** — Phase 1 step 2.6 added: when `design.audit.componentAnatomy.enabled = true` (default), A11Y-010 (interactive without accessible label) and A11Y-050 (input/select/textarea without label) are deferred to audit-component-anatomy for components in its catalog. Same i18n-style deduplication pattern proven in step 2.5. Catalog set loaded via `getCatalogTypes()` from audit-component-anatomy's public export — zero rule-content duplication.

  **Deferred to a follow-up commit:** `harness validate` fast-mode hook for audit-anatomy (the largest individual coordination item; requires touching the validate command path). The other coordination items are surgical extensions that close the loop on Phase 1 without requiring validate changes.

## 0.9.0

### Minor Changes

- bb7658b: fix(graph/ingest): materialize general Markdown as `document` nodes (#302); consolidate skip-dir usage across walkers and glob excludes

  **`@harness-engineering/graph`:**
  - Issue #302 — `KnowledgeIngestor.ingestAll()` only ran `ingestADRs`, `ingestLearnings`, and `ingestFailures`. Top-level `README.md`/`AGENTS.md` and `docs/**/*.md` (non-ADR) were silently skipped, so no `document` nodes existed and no `documents` edges were created for general docs. The `detect-doc-drift` skill's graph-enhanced traversal was a no-op on any project without a `docs/adr/` directory.
  - New `KnowledgeIngestor.ingestGeneralDocs(projectPath)` materializes `document` nodes for top-level `*.md` (non-recursive) and `docs/**/*.md` (recursive), skipping subdirs owned by sibling ingestors (`docs/adr` → `ingestADRs`, `docs/knowledge` → `BusinessKnowledgeIngestor`, `docs/changes` → `RequirementIngestor`, `docs/solutions` → solutions pipeline). Node id format: `doc:<rel-path>`. Title parsed from the first H1, falling back to the filename. Runs `linkToCode(content, nodeId, 'documents')` so mentioned code symbols get `documents` edges automatically. Wired into `ingestAll()`, so both the MCP `ingest_source` (knowledge|all) handler and the CLI `harness ingest --source knowledge` path benefit without further changes.
  - New `skipDirGlobs(skipDirs?)` helper exported from `@harness-engineering/graph`. Converts a skip-dirs set (default: `DEFAULT_SKIP_DIRS`) into minimatch glob patterns of the form `**/<name>/**`. Use this for tools that exclude via globs (security scan, doc coverage, entropy snapshot) instead of by reading directory names during traversal — the previously hand-maintained `['**/node_modules/**', '**/dist/**']` mini-lists across packages now derive from the canonical 60+ entry set automatically.
  - Consolidated all hand-rolled skip-dir lists inside the graph package around `DEFAULT_SKIP_DIRS`: `KnowledgeIngestor.findMarkdownFiles`, `BusinessKnowledgeIngestor.findMarkdownFiles` (the byte-identical twin of the #302 bug), `DiagramParser.findDiagramFiles`, `ExtractionRunner.walkSources`. Each picks up the full coverage from #274 (Python `__pycache__`/`.venv`, JS framework caches `.next`/`.turbo`/`.vite`, AI agent sandboxes `.claude`/`.cursor`/`.codex`, etc.) for free, and any future addition to `DEFAULT_SKIP_DIRS` propagates everywhere.

  **`@harness-engineering/core`:**
  - `architecture/collectors/module-size.ts` and `architecture/collectors/dep-depth.ts`: `isSkippedEntry` now combines `name.startsWith('.')` with `DEFAULT_SKIP_DIRS.has(name)`. Preserves the existing broad dotfile heuristic and adds curated non-dotfile names (`vendor`, `out`, `target`, `build`, `coverage`, etc.).
  - `entropy/detectors/size-budget.ts:dirSize`: skip-set widened from `{node_modules, .git}` to the full `DEFAULT_SKIP_DIRS`. Size budgets now exclude `dist`, `build`, `.turbo`, etc., matching intent.
  - `performance/critical-path.ts`: source-file walker uses `DEFAULT_SKIP_DIRS`.
  - `security/types.ts:DEFAULT_SECURITY_CONFIG.exclude` and `security/config.ts:SecurityConfigSchema.exclude`: default exclude list is now `[...skipDirGlobs(), '**/*.test.ts', '**/fixtures/**']` — file-type/fixture filters preserved, dir-skip portion derives from the canonical set.
  - `ci/check-orchestrator.ts`: same treatment for the two `excludePatterns` defaults (doc-coverage fallback and security-scan ignore fallback).
  - `entropy/snapshot.ts`: `excludePatterns` fallback now derives from `skipDirGlobs()`. Also corrects a latent bug — the previous `'node_modules/**'` (no leading `**/`) only matched top-level `node_modules`, missing nested ones in monorepos.

  **`@harness-engineering/cli`:**
  - `commands/migrate.ts:walk`: skip-set uses `DEFAULT_SKIP_DIRS`.
  - `commands/install.ts`: skill-scan walker combines `startsWith('.')` with `DEFAULT_SKIP_DIRS.has(name)`.
  - `config/schema.ts:EntropyConfigSchema.excludePatterns`: default is now `[...skipDirGlobs(), '**/*.test.ts']`.

  **Tests:**
  - New `general docs ingestion (issue #302)` block in `packages/graph/tests/ingest/KnowledgeIngestor.test.ts`: 5 cases covering top-level README/AGENTS creation, `documents`-edge linking to mentioned code symbols, ADR non-duplication, ownership-aware subdir skipping (`docs/{adr,knowledge,changes,solutions}`), and `.harness/*.md` exclusion. Revert-and-fail check confirms 3 of the 5 fail without the fix; the remaining 2 guard against future over-ingestion.
  - Updated `packages/cli/tests/commands/install.test.ts` `child_process` mock to use `importOriginal()` partial pattern so transitively-loaded code from `@harness-engineering/graph` resolves correctly.

## 0.8.0

### Minor Changes

- fix(ingest, graph): resolve `harness ingest` OOM/recursion crashes (#274) and `loadGraph` V8 string-cap crashes (#276) on real-world monorepos.

  **`@harness-engineering/graph`:**
  - Issue #274 — recursive walker with a 22-entry inline if-chain skip list crashed with `Maximum call stack size exceeded` or heap-OOM on monorepos with populated build caches. The skip list missed `.turbo`, `.vite`, `.cache`, `.docusaurus`, `.wrangler`, `.svelte-kit`, `.parcel-cache`, `storybook-static`, `playwright-report`, `test-results`, `.pytest_cache`, `.pnpm-store`, `.nuxt`, and AI agent sandbox dirs (`.claude`, `.cursor`, `.codex`, `.gemini`, `.aider`). The `.claude/worktrees/` omission alone could multiply walker workload by 50× on heavy users of Claude Code's worktree feature.
  - New shared `DEFAULT_SKIP_DIRS` constant (60+ entries) at `packages/graph/src/ingest/skip-dirs.ts`, exported from the package barrel along with `resolveSkipDirs`. Covers VCS, package managers, JS/TS framework caches, test/coverage outputs, Python virtualenvs and bytecode, JVM build outputs, IDE metadata, and AI agent sandboxes.
  - `CodeIngestor.findSourceFiles` rewritten as an iterative BFS walker — no more recursion, bounded by frontier size rather than path depth.
  - New `CodeIngestorOptions` constructor parameter: `skipDirs` (replace defaults), `additionalSkipDirs` (extend defaults), `excludePatterns` (minimatch globs), `respectGitignore` (default-on, supports the common `.gitignore` subset; negation is dropped silently).
  - Issue #276 — `loadGraph` slurped `graph.json` into one V8 string and crashed with `RangeError: Invalid string length` on graphs > ~512 MB. Production monorepos with thousands of source files hit this easily.
  - On-disk schema bumped v1 → v2: `graph.json` is now NDJSON, one record per line with a `kind` discriminator (`"node"` or `"edge"`). Reader uses `readline` so peak string size is bounded by the largest single record. Old v1 graphs trigger the existing `schema_mismatch` path → automatic rebuild on next scan.
  - New `loadGraphMetadata` helper (exported) reads only `metadata.json`. New `nodesByType` field on `GraphMetadata` enables a fast-path for summary callers that never touch `graph.json`.
  - `RangeError: Invalid string length` now wraps into an actionable error pointing at the offending file and likely cause.

  **`@harness-engineering/cli`:**
  - New `ingest` config block on `HarnessConfigSchema` mirroring `CodeIngestorOptions`. Use `additionalSkipDirs` to extend the comprehensive defaults without replacing them, `excludePatterns` for glob-based exclusions, and `respectGitignore: false` to opt out of `.gitignore` honoring.
  - `harness scan` and `harness ingest --source code` load the `ingest` block via best-effort `loadIngestOptions` — if `harness.config.json` is missing or malformed, falls back to defaults silently.
  - `harness graph status` now reads only `metadata.json` (via `loadGraphMetadata`) and returns instantly with full per-type node breakdown, even on multi-GB graphs that previously failed to load.
  - `harness graph status` reports a clear `schema_mismatch` message instead of an opaque parse error when the graph was written by an older schema version.
  - The CLI's MCP `glob-helper` now imports the shared `DEFAULT_SKIP_DIRS` so the MCP file walker and the graph ingester can no longer drift.

  **Documentation:**
  - `docs/reference/configuration.md` — new `ingest` section documenting `skipDirs`, `additionalSkipDirs`, `excludePatterns`, `respectGitignore`, the comprehensive default list, and a worked example.

  **Tests:**
  - New `packages/graph/tests/ingest/CodeIngestor-skip-dirs.test.ts` — asserts default coverage of `.claude`/`.vite`/`.turbo`/etc., custom `additionalSkipDirs`/`skipDirs`/`excludePatterns` work, `.gitignore` is honored, iterative walker handles deeply nested directories.
  - New `packages/graph/tests/store/Serializer.test.ts` — asserts NDJSON line shape, save/load roundtrip preserves nodes and edges, metadata fast-path returns counts without reading `graph.json`, schema-mismatch on legacy v1 files, large-graph (5K nodes + 5K edges) streams cleanly.
  - Existing `packages/cli/tests/commands/graph.test.ts` updated to assert the v2 NDJSON shape.

## 0.7.1

### Patch Changes

- 18412eb: Round-trip `metadata.source` through `KnowledgeDocMaterializer` ↔ `BusinessKnowledgeIngestor` so materialized knowledge docs no longer appear as a second "unknown" source contradicting their original extractor. Closes #265.

## 0.7.0

### Minor Changes

- 3bfe4e4: feat: configurable domain inference for the knowledge pipeline.

  **`@harness-engineering/graph`:**
  - New shared helper `inferDomain(node, options)` at `packages/graph/src/ingest/domain-inference.ts`. Exported from the package barrel along with `DomainInferenceOptions`, `DEFAULT_PATTERNS`, `DEFAULT_BLOCKLIST`.
  - Built-in patterns cover common monorepo conventions: `packages/<dir>`, `apps/<dir>`, `services/<dir>`, `src/<dir>`, `lib/<dir>`.
  - Reserved blocklist prevents misclassification of infrastructure paths: `node_modules`, `.harness`, `dist`, `build`, `.git`, `coverage`, `.next`, `.turbo`, `.cache`, `out`, `tmp`.
  - Generic first-segment fallback after blocklist filter; preserves existing `KnowledgeLinker` connector-source branch and the `metadata.domain` highest-precedence behavior.
  - Refinements: code-extension allowlist (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`) so directories with dots in names like `foo.bar/` retain their full segment; symmetric blocklist returns `'unknown'` when a pattern captures a blocklisted segment instead of bleeding into the generic fallback.
  - Wired into `KnowledgeStagingAggregator`, `CoverageScorer`, and `KnowledgeDocMaterializer`. Each gains an optional `inferenceOptions: DomainInferenceOptions = {}` constructor parameter — back-compat preserved for single-arg construction.
  - `KnowledgePipelineRunner` accepts `inferenceOptions` on its per-run options and threads to all four construction sites.
  - Test coverage: 19 unit tests for the helper + 11 wiring/integration tests across consumer classes + 3 end-to-end fixture tests.

  **`@harness-engineering/cli`:**
  - New optional config: `knowledge.domainPatterns: string[]` and `knowledge.domainBlocklist: string[]` on `HarnessConfigSchema`. Pattern format is the literal `prefix/<dir>` (regex `^[\w.-]+\/<dir>$`); blocklist entries are non-empty strings. Both default to `[]` and **extend** the built-in defaults rather than replacing them.
  - `harness knowledge-pipeline` reads both fields via `resolveConfig()` and maps them to the runner's `inferenceOptions.extraPatterns` / `extraBlocklist`.
  - 22 schema validation tests covering valid populated / valid empty / valid absent / invalid pattern / invalid blocklist element / default-propagation cases.

  **Documentation:**
  - `docs/reference/configuration.md` — new `knowledge` section documenting both fields, the built-in defaults, the precedence order, both refinements, and a worked `agents/<dir>` example.
  - `docs/knowledge/graph/node-edge-taxonomy.md` — new "Domain Inference" section with a 6-row precedence-walkthrough table.
  - `agents/skills/claude-code/harness-knowledge-pipeline/SKILL.md` — one-line note in EXTRACT phase pointing at the config override.

  **Known follow-up:** Phase 6 verification showed the real-repo `unknown` bucket did not close as projected on this monorepo (helper + wiring + integration test all pass independently, but the production pipeline runtime path appears to lose `node.path` between extraction and aggregation). The diagnostic is filed as `Diagnose pipeline node-path loss for domain inference` on the roadmap.

  Spec: `docs/changes/knowledge-domain-classifier/proposal.md`. Verification report: `docs/changes/knowledge-domain-classifier/verification/2026-05-03-phase6-report.md`.

## 0.6.0

### Minor Changes

- Knowledge document materialization pipeline

  **@harness-engineering/graph:**
  - Add KnowledgeDocMaterializer that generates markdown knowledge docs from graph gap analysis
  - Wire KnowledgeDocMaterializer into pipeline convergence loop
  - Pass store to generateGapReport for differential gap analysis
  - Add materialization field to KnowledgePipelineResult
  - Fix filePath normalization to forward slashes for Windows compatibility
  - Fix conditional spread for exactOptionalPropertyTypes compatibility
  - Address review findings in knowledge pipeline
  - Add integration tests for pipeline materialization

  **@harness-engineering/cli:**
  - Display differential gaps and materialization results in knowledge-pipeline output

  **@harness-engineering/dashboard:**
  - Add knowledge pipeline to skill registry

## 0.5.0

### Minor Changes

- f62d6ab: Knowledge pipeline (Phases 4-5)

  **@harness-engineering/graph:**
  - Add KnowledgePipelineRunner with 4-phase convergence loop for end-to-end knowledge extraction
  - Complete Phase 4 knowledge pipeline with D2/PlantUML parsers, staging aggregator, and CLI integration
  - Add Phase 5 Visual & Advanced pipeline capabilities
  - Add DiagramParseResult types and MermaidParser for diagram-to-graph ingestion
  - Add StructuralDriftDetector with deterministic classification
  - Add ContentCondenser with passthrough and truncation tiers
  - Add KnowledgeLinker with heuristic pattern registry, clustering, staged output, and deduplication
  - Add code signal extractors for business knowledge extraction
  - Add business knowledge foundation with `business_fact` node type and `maxContentLength` config field
  - Add `execution_outcome` node type and `outcome_of` edge type

  **@harness-engineering/cli:**
  - Add Phase 5 Visual & Advanced pipeline capabilities
  - Add business-signals source to graph ingest

- f62d6ab: Add multi-language support for Python, Go, Rust, and Java in code signal extraction and graph ingestion

### Patch Changes

- f62d6ab: Enhance external connectors
  - Enhance JiraConnector with comments, acceptance criteria, custom fields, and condenseContent
  - Enhance ConfluenceConnector with hierarchy edges, labels, and condenseContent
  - Enhance SlackConnector with thread replies, reactions, and condenseContent
  - Add retry with exponential backoff to all connectors
  - Wire KnowledgeLinker into SyncManager post-processing

- f62d6ab: Reduce cyclomatic complexity across graph modules and update arch baselines
- f62d6ab: Fix OOM and stability issues
  - Resolve OOM in CodeIngestor and optimize directory traversal
  - Prevent OOM during graph serialization by streaming JSON output
  - Add missing NodeType import in CoverageScorer
  - Add missing lokijs runtime dependency
  - Relax flaky timing assertion and increase graph test timeout
  - Address integrity review suggestions across pagination, logging, and observability

- f62d6ab: Supply chain audit — fix HIGH vulnerability, bump dependencies, migrate openai to v6

## 0.4.3

### Patch Changes

- Sync VERSION constant to match package.json
- Document PackedSummaryCache, normalizeIntent, and CacheableEnvelope in API reference

## 0.4.2

### Patch Changes

- Add missing `finalizeCommit` function, fix unused parameter, and reduce Tier 2 structural complexity

## 0.4.1

### Patch Changes

- Reduce cyclomatic complexity in `Traceability` query and `GraphStore`

## 0.4.0

### Minor Changes

- Spec-to-implementation traceability — requirement nodes, coverage matrix, hybrid test linking

## 0.3.5

### Patch Changes

- Updated dependencies
  - @harness-engineering/types@0.7.0

## 0.3.4

### Patch Changes

- Updated dependencies
  - @harness-engineering/types@0.6.0

## 0.3.3

### Patch Changes

- Reduce cyclomatic complexity across graph modules

## 0.3.2

### Patch Changes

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

- Updated dependencies
  - @harness-engineering/types@0.3.0

## 0.3.1

### Patch Changes

- Remove redundant `undefined` from optional parameters

## 0.3.0

### Minor Changes

- **GraphAnomalyAdapter** — Tarjan's articulation point detection, Z-score statistical outlier detection, overlap computation for graph anomaly analysis
- Export GraphAnomalyAdapter from package index

### Patch Changes

- Address code review findings for GraphAnomalyAdapter

## 0.2.2

### Patch Changes

- Fix `exactOptionalPropertyTypes` build error in `DesignIngestor.parseAestheticDirection()`
- Align dependency versions across workspace: `typescript` ^5.9.3

## 0.2.1

### Patch Changes

- Add missing license field (MIT) to package.json

## 0.2.0

### Minor Changes

- Add Confluence and CI (GitHub Actions) connectors for external data ingestion
  - `ConfluenceConnector`: ingests pages as `document` nodes with pagination support
  - `CIConnector`: ingests workflow runs as `build` and `test_result` nodes, links to commits
- Add `GraphFeedbackAdapter` for feedback system bridging
  - `computeImpactData()`: finds affected tests, docs, and downstream dependents for changed files
  - `computeHarnessCheckData()`: counts constraint violations, undocumented files, unreachable nodes
- Add `GraphConstraintAdapter` for constraint system bridging
  - `computeDependencyGraph()`: extracts file nodes and imports edges from graph
  - `computeLayerViolations()`: detects cross-layer violations using graph edges
- Export all adapters and connector types from package index

### Patch Changes

- Fix `exactOptionalPropertyTypes` build errors in `GraphEntropyAdapter` interfaces

## 0.1.0

### Minor Changes

- Initial release: Unified Knowledge Graph for AI-powered context assembly
  - `GraphStore`: LokiJS-backed in-memory graph with CRUD, edge deduplication, persistence
  - `VectorStore`: Brute-force cosine similarity search with serialize/deserialize
  - `ContextQL`: BFS traversal with depth limiting, type/edge filters, observability noise pruning
  - `FusionLayer`: Hybrid keyword + semantic search with configurable weight fusion
  - `CodeIngestor`: Async regex-based TypeScript parsing with method/variable/calls extraction
  - `GitIngestor`: Git log parsing, commit nodes, co_changes_with edges
  - `KnowledgeIngestor`: ADR/learning/failure ingestion with word-boundary code linking
  - `TopologicalLinker`: Module grouping and DFS cycle detection
  - `Assembler`: Graph-driven context assembly with intent-based search, budget management
  - `GraphEntropyAdapter`: Bridges graph queries to entropy-compatible formats
  - Connector architecture: `GraphConnector` interface, `SyncManager`, `JiraConnector`, `SlackConnector`
  - 24 node types, 17 edge types, Zod schemas for validation
