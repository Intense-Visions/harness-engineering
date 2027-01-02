# @harness-engineering/dashboard

## 0.17.4

### Patch Changes

- Updated dependencies [95331a9]
- Updated dependencies [505f324]
- Updated dependencies [ce9689a]
- Updated dependencies [387bea9]
- Updated dependencies [81f4bd9]
- Updated dependencies [81f4bd9]
  - @harness-engineering/core@0.58.1
  - @harness-engineering/intelligence@0.16.0
  - @harness-engineering/orchestrator@0.31.0
  - @harness-engineering/types@0.39.0
  - @harness-engineering/graph@0.16.3
  - @harness-engineering/signals@0.4.3

## 0.17.3

### Patch Changes

- b7120a9: Raise dependency floors past 15 active advisories (#2203): `minimatch` ^11.0.8, `glob` ^14.0.6, `react-router` ^7.18.5, `ws` ^8.23.0, plus a root `cross-spawn@7` override (>=7.1.1). Installs of these packages no longer resolve a vulnerable range. No API change.
- c83c6ec: Dashboard shutdown no longer turns a proxied request that is still waiting for the orchestrator's answer into a 502. The orchestrator may already have acted on it (a dispatch), so the request is left to finish and the real answer is passed on; its socket is then closed so it cannot hold the server open. Only event streams (chat, analysis, `/api/v1/events`) are cut short. The proxy also stops forwarding the orchestrator's `Connection` and `Keep-Alive` headers, which describe its own connection, not the client's.
- b4385c8: The dashboard server now exits 0 promptly on SIGINT or SIGTERM with a browser tab open while the orchestrator is running. Every page holds a `/ws` socket through the orchestrator proxy, and `server.close()` waited for it, so shutdown hung for 5 s and exited 1. Shutdown now ends every connection the proxy holds open: upgraded `/ws` sockets (both ends, and an upgrade still in its handshake) and proxied responses still streaming, which now end cleanly instead of with an error. A `/ws` upgrade the orchestrator refuses now gets the orchestrator's status instead of no answer.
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

- aaa40b2: Shutdown and teardown fixes:
  - `harness orchestrator run` now waits for the orchestrator's `stop()` (up to 60 s) before it exits, on Ctrl+C or SIGTERM and after the TUI closes. Before, it exited right after starting the stop, so the webhook drain and the API server close never ran. A second Ctrl+C exits at once.
  - The TUI no longer stops the orchestrator itself: `q` and Ctrl+C (Ink's) close it, and `harness orchestrator run` then stops the orchestrator once. A Ctrl+C after the TUI has closed exits at once, and `stop()` runs at most once per process on every exit path, including a failed start.
  - `MaintenanceScheduler.stop()` and the dashboard's `SSEManager.stop()` now return a promise that waits (up to 10 s) for a run already in progress, as `Orchestrator.stop()` does for its tick. `Orchestrator.stop()` waits for the maintenance scheduler.
  - `PlanWatcher.start()` is idempotent, and `OrchestratorServer.start()` stops the plan watcher of an earlier start. `LocalModelResolver.start()` no longer arms a second probe timer when called again during its first probe, and arms none when `stop()` lands during that probe.
  - A plan file now resolves an interaction only when the interaction's issue id appears in the file name as a whole token: the plan for `CORE-42` no longer resolves `CORE-4`.
  - `Orchestrator.start()` removes interaction-queue temp files that a crashed process left behind, once they are more than a minute old.
  - On Linux and macOS, an EPERM or EACCES from the interaction queue's rename now fails at once. These codes are retried only on Windows, where they mean another handle has the file open. Before, a real permission error cost about 1.27 s of retries per write. EBUSY is still retried on every platform.

- 71ae61e: Fix #1868: a bind failure on the orchestrator API port now rejects `Orchestrator.start()` with an attributable error, and `harness orchestrator run` exits with that error. Before, the rejection was discarded and surfaced as an unhandled rejection that nothing owned. The orchestrator poll tick, the webhook delivery tick and the dashboard SSE tick now log a failed tick with its cause instead of leaking an unhandled rejection.
- 1cb1ac3: Shutdown follow-ups:
  - The dashboard server's SIGINT/SIGTERM shutdown now stops the SSE polling loop and waits (up to 4 s) for a poll already running, while it closes the HTTP server. Before, it only closed the server, so `SSEManager.stop()`'s drain never ran in production. The 5 s force exit is unchanged.
  - `harness orchestrator run` no longer brings up the TUI (or the headless wait) when Ctrl+C or SIGTERM arrived while the orchestrator was starting. Before, the TUI mounted anyway and took the next Ctrl+C as a keypress, so that Ctrl+C waited for the shutdown (up to 60 s) instead of exiting at once.

- Updated dependencies [b3439ce]
- Updated dependencies [b7120a9]
- Updated dependencies [dfdd909]
- Updated dependencies [69f9a00]
- Updated dependencies [de6b3f5]
- Updated dependencies [69a1406]
- Updated dependencies [b66cfac]
- Updated dependencies [01beb07]
- Updated dependencies [0c7891e]
- Updated dependencies [aaa40b2]
- Updated dependencies [d83a906]
- Updated dependencies [71ae61e]
- Updated dependencies [922dcbc]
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
  - @harness-engineering/orchestrator@0.30.2
  - @harness-engineering/types@0.38.0
  - @harness-engineering/intelligence@0.15.2
  - @harness-engineering/signals@0.4.2

## 0.17.2

### Patch Changes

- Updated dependencies [a761d42]
- Updated dependencies [abcabad]
  - @harness-engineering/core@0.57.1
  - @harness-engineering/orchestrator@0.30.1

## 0.17.1

### Patch Changes

- ab8ee3d: `typecheck` now also type-checks `tests/` through a new `tsconfig.tests.json`, so a type error in a dashboard test fails the gate instead of passing silently (#2230). The 99 type errors that had piled up unseen in the test files are fixed.
- 48f0ef6: Bump `hono` to `^4.13.16` and `@hono/node-server` to `^2.1.6` (lockfile resolves 4.13.18 / 2.1.8), clearing 7 `pnpm audit` advisories in the dashboard HTTP stack: GHSA-qv5m-9pm6-hqp3, GHSA-jpvv-r467-5p4w, GHSA-4m76-xfj5-7975, GHSA-h7mg-cq63-vhpq, GHSA-46wx-v44x-9hh2, GHSA-4h7h-rv7c-7m2v, GHSA-3gg2-335m-rxc6. The root `pnpm.overrides` security floors are raised to match.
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
- Updated dependencies [1d704b1]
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
- Updated dependencies [c8d94bf]
  - @harness-engineering/core@0.57.0
  - @harness-engineering/graph@0.16.1
  - @harness-engineering/types@0.37.0
  - @harness-engineering/intelligence@0.15.1
  - @harness-engineering/orchestrator@0.30.0
  - @harness-engineering/signals@0.4.1

## 0.17.0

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
- b53c95d: Duplication detection reaches the operator: `harness cleanup -t duplication` and the
  `detect_entropy` MCP tool's `type: "duplication"` report whole-unit Type-2 clone classes
  (>= 3 members, >= 40 normalized tokens, sized `tokenCount x members` in the `rank` field).
  Ordering is by `CloneClass.priority`, which the sibling `partial-extraction` entry in this same
  release introduces: it equals `rank` for a plain duplicate and twice `rank` for a labelled one.
  Both entries ship together, so this one states the ordering its sibling defines rather than the
  `rank` ordering that held only before it.

  Both surfaces are **advisory**. Clone classes never enter `CleanupResult.totalIssues`, so they
  never affect the command's exit code and never appear in the `--findings-json` maintenance
  contract; on the MCP side they are reported under `advisory.duplication`, outside
  `totalIssues`. Because `-t duplication` runs no doc-drift, dead-code or pattern analyzer, the
  command now prints "Entropy issues: not checked" instead of a green-ticked zero over three
  checks that never ran.

  `entropy.duplication` in `harness.config.json` is a new validated config block
  (`minTokens`, `minInstances`, `ignorePatterns`, `maxClasses`). It was previously stripped by
  the config schema with an "ignored unknown key" warning, so operator tuning could not reach
  the detector at all. `minInstances` has a floor of 2 (the detector hard-skips groups below 2,
  so 1 silently means "report every pair") and `maxClasses` must be positive (`0` reported zero
  classes while counting every one of them as truncated). **`ignorePatterns` REPLACES the
  shipped 21 default globs rather than appending to them** — a project that sets one pattern
  stops ignoring tests, fixtures, generated output, `dist` and `node_modules` unless it restates
  them.

  The block's PRESENCE is the opt-in for `-t all` / `type: "all"`, so unconfigured projects see
  no change; an explicit request runs on the shipped defaults. `entropy.duplication: false` plus
  an explicit request REFUSES rather than reporting a clean scan that never ran, and a detector
  that could not execute (for example a graph-fed run that bypassed the codebase snapshot) is
  reported with the analyzer's own reason instead of an empty result.

  `detect_entropy`'s payload no longer carries `duplication.byMember`: it is a `Map`, which
  `JSON.stringify` rendered as `{}` — indistinguishable from an empty index. Its contents are
  already in `classes[].members`.

  Four further refusals and one payload change came out of the review of this work, all on the
  same "never report a pass over a check that never ran" rule:
  - An unrecognized `-t <type>` / `type` value is refused on both surfaces. It previously ran NO
    analyzer and still exited 0 — and published `{"findings":0}` on the `--findings-json`
    contract — so `harness cleanup -t duplicaiton` looked like a clean project.
  - `detect_entropy` refuses when `harness.config.json` fails validation instead of silently
    analyzing on built-in defaults. zod rejects the document whole, so the fallback was
    discarding the project's `entryPoints` and `excludePatterns` and scanning a different scope
    than the configured one. `harness cleanup` already exited 2 on the same input.
  - `harness cleanup -t duplication --quiet` now prints the advisory section. The quiet gate was
    keyed on `totalIssues`, which deliberately excludes duplication, so the channel was
    suppressed entirely.
  - `CleanupResult.duplication` carries `filesSkipped`, and the printed advisory line says
    `; N file(s) skipped` when non-zero. A partial skip makes a scan incomplete, and the CLI had
    no way to say so.
  - `detect_entropy`'s detailed payload emits `summary`, `analysisErrors` and `duplication`
    BEFORE `snapshot`, and omits each file's `ast`. Response compaction truncates by prefix, and
    the snapshot was 98% of the payload, so everything a caller could act on was being truncated
    away. Pass `compact: false` for the untruncated report, ASTs excluded.

  The `@harness-engineering/dashboard` entry is a COMMENT-ONLY change, listed because the
  changeset gate requires coverage for every touched publishable package. `gatherHealth` threads
  a caller-supplied `analyze` into the entropy analyzer and returns `summary.totalIssues` — the
  aggregate clone classes ARE summed into — so it is the one remaining place a future caller
  could route advisory duplication into a gating number. Named in a comment; deliberately not
  closed, since all three callers pass only `projectPath`.

- 4038425: A configured entry point that matches no file is reported by name instead of producing a clean pass over zero analysis.

  `resolveEntryPoints` accepted any non-empty `entryPoints` array as-is:

  ```ts
  if (explicitEntries && explicitEntries.length > 0) {
    return Ok(explicitEntries.map((e) => resolve(rootDir, e)));
  }
  ```

  No existence check. The literal string became a reachability root in `snapshot.entryPoints`, and the dead-code BFS seeds its queue from exactly that array — so a root that matches no file reached no code and produced wholesale dead-export noise (nothing is reachable, so everything looks dead), while the configured intent behind that entry — usually to keep a file reachable — was silently ignored. Measured on a scaffolded project with `index.ts -> helper.ts` plus an unreferenced `orphan.ts`: `entryPoints: ["src/**/*.ts"]` flagged `helper`, `main` and `neverUsed`; `entryPoints: ["src/index.ts"]` flagged only `neverUsed`. A wrong explicit value was worse than no value, because a non-empty array also suppresses the auto-detection that gets it right.

  Configured entry points are now existence-checked, and any that match no file return `ENTRY_POINT_NOT_FOUND` naming them in `error.message` itself — the strings the author wrote rather than their absolute forms, the first three and then `and N more`, after a count (`"1 of 3 configured entryPoints match no file: src/typpo.ts"`) so a partial config is distinguishable from a wholly broken one. The names are in the message because every consumer (`cleanup`, `check-perf`, `ci check`, the MCP result adapter, the dashboard gatherers) prints only the message; the full uncapped list is also in `details.issues`. A directory is rejected for the same reason a missing path is: a reachability walk parses its entry point, so a directory is as dead a root as an absent file.

  ## Globs are still not expanded, deliberately

  The field is documented as literal paths in the schema that defines it (`PerformanceConfigSchema.entryPoints`, `EntropyConfigSchema.entryPoints`), no doc under `docs/` or template claims otherwise, and this repository's own config uses 62 concrete paths and no wildcard. Expanding globs would also not fix the reported defect — it would swap one false green for the opposite one. `entryPoints: ["src/**/*.ts"]` expanded makes **every** file a reachability root, and `detectDeadCode` skips any file that is itself an entry point, so the dead-code detector would report nothing at all on every project. A wildcard entry is therefore rejected with advice that names the field's contract (`entryPoints are literal file paths, never glob patterns`), because "that file is right there" is the first reaction to a wildcard being called unresolvable.

  ## Strict on ANY unresolvable entry, not only on all of them

  The precedent is `classifyMeasurement`'s `rules-not-received` branch in `check-arch`: declared work that never reached the analysis abstains loudly even when the surrounding denominators look healthy. A config listing nine roots of which one is a typo analyses eight and silently drops the author's intent for the ninth — which, given the documented remediation for `UNREFERENCED_ENTRY_POINT` is "declare it in `entryPoints`, do not delete it", is usually the intent to keep a file the dead-code detector would otherwise flag. Dropping it quietly is the same defect at smaller scale.

  The `Err` reaches the operator through the abstention channel built for this class under #2071: `runEntropyCheck` turns a failed analysis into `skipReason`, and `ci check` ranks an abstention above `pass`. "No analysis" was already rendered differently from "no dead code"; this change makes the entry-point case reach it.

  ## Only dead-code analysis fails on it

  Entry points are read by exactly one detector: dead-code reachability. Complexity, coupling and size-budget analyse the `include`/`exclude` file set and never touch them. So `buildSnapshot` now fails on an unresolvable configured entry point only when the run requests dead-code analysis; any other run proceeds with no entry points and carries the error as `snapshot.entryPointsError`. `check-perf` reports it as a `warning` (`metric: 'entry-points'`) and still exits 0 on an otherwise clean report, and `ci check`'s `perf` check reports it as a warning issue rather than abstaining. A typo in a field perf does not read no longer switches off the perf gate. Auto-detection that finds no entry point at all still fails every run, as before: there it is the only sign the root holds no recognisable project.

  ## `ci check` exits 3 when a check could not run and none failed

  `determineExitCode` returned `1` for an abstention, the same code as a failed check, so a pipeline could not tell "fix your code" from "fix your gate configuration". It now returns `ZERO_DENOMINATOR` (3), the code the CLI already uses for "examined nothing" (`harness validate`, `roadmap sync`, `check-docs`, `review-ci`). A failed check still exits `1` even when another check also abstained: a failure is a verdict and is not downgraded. The value is single-sourced as `ZERO_DENOMINATOR_EXIT_CODE` in `@harness-engineering/types`, which the CLI's `ExitCode.ZERO_DENOMINATOR` now references, and `CICheckReport.exitCode` is typed `CICheckExitCode` (`0 | 1 | 2 | 3`).

  ## Same defect on the auto-detection path

  `resolveTypeScript` accepted `package.json` `main`/`exports`/`bin` with no existence check either, so a `main` naming an unbuilt artifact (`dist/index.js` before a build) short-circuited resolution with a root that matches nothing **and** suppressed the conventional `src/index.ts` fallback below it — the same silent zero, on the path most TypeScript projects actually take. Those fields are now existence-filtered: the entries that exist are used, and a manifest whose declarations all point at absent files falls through to conventional resolution instead of poisoning the result. This only closes the before-a-build case. An entry that exists on disk but is never analysed — a built `dist/` file, `./package.json` in `exports`, a `bin/` script outside the analysed set — is still a dead root; that is the neighbouring defect tracked in #2296 and is not addressed here.

  ## Breaking: a green gate can go red with no change to your code

  `major` on the CLI for the reason `harness check-deps` and `audit_anatomy` took one: the observable contract of a command that gates CI changes. An adopter with a stale or wildcard `entropy.entryPoints` entry goes from `pass` to an abstention on `ci check`'s `entropy` check, and `cleanup --type dead-code` fails reporting `N of M configured entryPoints match no file: <names>`. That green was never a verdict — the configured intent behind the entry was ignored — but it was green, and it will not be after upgrading. A `ci check` run whose only problem is a check that could not run now exits `3` instead of `1`; a script that tested for exactly `1` must treat any non-zero code as red. `check-perf` and `ci check`'s `perf` check keep running and only warn. The remedy the error names is to correct or remove the offending entries, or to remove `entryPoints` entirely and let auto-detection resolve them.

  `minor` rather than `major` on core because it is a 0.x package, where minor is the breaking channel; 30 prior core changesets use it and none has used `major`.

  ## Callers that would have turned the new error into a wrong answer
  - **Dashboard Health and Perf panels.** `discoverEntryPoints` synthesised `packages/<name>/src/index.ts` for every directory under `packages/` with no existence check, then passed them as explicit entry points. This repository's own `packages/dashboard` has no `src/index.ts`, so with the core change alone both panels would have gone from a report to `ENTRY_POINT_NOT_FOUND: 1 of 13 configured entryPoints match no file`. Measured against this repo through the built analyzer: the old discovery gives that error, the filtered discovery gives 12 entry points and a report over 2428 files. The guessed paths are now existence-filtered, the same treatment as package.json `main`: a guess is not a configuration.
  - **`composeInsights` (`harness insights`, `insights_summary`).** The core change makes a failed entropy analysis reachable here for a project whose package.json `main` names an unbuilt artifact. The swallow that turned a failed analysis into zero counts and a health `passed: true` was removed by #2300 (`entropy analysis failed (<code>): …` into `safeGather`); this change adds a regression test for that specific path — stale `main`, no conventional index — asserting `entropy` and `health` are `null` with a warning, plus a positive control where the analysis runs.

  ## No effect on this repository's gates

  All 62 `entropy.entryPoints` and all 9 `performance.entryPoints` resolve to existing files, checked path by path. Before and after, with the CLI built from each: `check-perf --json` reports 1555 issues, and the only two that differ are the size and coupling-ratio findings for `entry-points.ts` itself, the file this change edits. `cleanup --type dead-code --json` reports 720 dead-code findings, identical before and after. No `analysis-error` issue appears in either run.

- e68f5b1: Patch the `serveStatic` double-decode (GHSA-5r4p-p66f-jhc7 / CVE-2026-111757, moderate, CWE-174) in
  both the gate-visible package and the code path the dashboard actually executes.

  `serveStatic` decoded the request path a second time after it had already been decoded for routing, so
  a crafted percent-encoded path could be routed as one path and served as another — bypassing middleware
  mounted on a static prefix.
  - `hono`: floor raised `>=4.13.5` -> `>=4.13.11` (the patched version). The old floor permitted the
    vulnerable `4.13.7` that was actually resolved. This is the advisory `pnpm audit` sees.
  - `@hono/node-server`: floor raised `>=2.0.10` -> `>=2.1.3`. The dashboard imports `serveStatic` from
    this adapter, which carries its **own** copy of the vulnerable decode and does not use Hono's
    middleware. No advisory is filed against it, so no audit tool would ever have flagged it; bumping
    `hono` alone would have greened the gate without changing the executed code.

  Declared ranges in `packages/dashboard` were brought up to match both floors so the two agree.

  Bump level is `patch`: dependency ranges move within the same major and no public API changes. The
  adapter's `serveStatic` does change behaviour beyond the fix — it now rejects request paths containing
  `%` unless `allowPercentInPath` is set, and passes non-GET/HEAD requests to `next()` — neither of which
  affects this dashboard (its built asset names are hash-based with no percent-encoding, and CORS
  preflight is handled by middleware registered ahead of the static handler).

- d7132fb: Fix a batch of small bugs. The roadmap parser now accepts files with Windows (CRLF) line endings, and a `## Milestone: Backlog` heading is treated as the backlog so it no longer flips after one save. The drift detector resolves root-absolute doc links such as `/packages/...` against the project root instead of the filesystem root. A tree-sitter grammar that fails to load is reported as `PARSER_UNAVAILABLE` rather than as a syntax error in the file. Two processes writing the same event-log blob at once no longer fail on Windows. `harness agent run` rejects an unknown `--trigger` and lists the valid ones instead of quietly running as `manual`, and `harness api-craft` rejects a non-numeric `--max-files` instead of reporting a clean run over zero files. The dashboard no longer crashes when an advise-skills result leaves out `reasons`.
- 0e95b0d: Security scans in the dashboard, `harness check-security` and `harness ci check` now skip the same directories. `SECURITY_SCAN_DEFAULT_IGNORE` is built from the shared walker skip-list, so build and vendor output (Cargo `target/`, `vendor/`, `build/`) is excluded everywhere. The dashboard's security gatherer also honours the project's `security.exclude`, as the CLI does (#2391).
- f58cfdf: Raise the `vite` security floor to the patched `6.4.4` for GHSA-698v-4r3x-3vcv
  (moderate, CVE-2026-112943): `launch-editor`'s `escapeCmdArgs()` omits `%`
  escaping on Windows, so a `cmd.exe` argument can expand an environment variable
  and execute a subcommand.

  The installed version was **vulnerable, not merely permitted**. The advisory's
  affected range for the 6.x line is `vite <= 6.4.3` and the lockfile resolved
  exactly `6.4.3`. Root `pnpm.overrides` goes `">=6.4.3 <7"` → `">=6.4.4 <7"` and
  the dashboard's declared devDependency range goes `^6.4.3` → `^6.4.4` so the two
  agree; `pnpm-lock.yaml` resolution moves `6.4.3` → `6.4.4` with no `vite@6.4.3`
  reference left.

  Patch, not minor: a dependency floor move inside the existing 6.x line, no API
  or behaviour change. `vite` is a devDependency used to build the dashboard
  client and, via `vitest`, to run every package's tests.

  **Read the per-range data, not the first `first_patched_version`.** The advisory
  covers six `vite` ranges; the first entry in its `vulnerabilities[]` array is the
  8.3.x branch with `first_patched_version: 8.3.3`, which reads as though this
  needs a major bump from 6.x. The entry whose `vulnerable_version_range` actually
  matches this repo (`<= 6.4.3`) gives `first_patched_version: 6.4.4`. Match the
  range first, then read its patch version.

- Updated dependencies [a6f5f19]
- Updated dependencies [58bd1ac]
- Updated dependencies [ea5c3ca]
- Updated dependencies [d7c9d31]
- Updated dependencies [8f9db1c]
- Updated dependencies [ed24d7d]
- Updated dependencies [effcc4c]
- Updated dependencies [c1a2e11]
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
- Updated dependencies [4b89e1d]
- Updated dependencies [b5b0395]
- Updated dependencies [8110b23]
- Updated dependencies [7b6d66d]
- Updated dependencies [d7132fb]
- Updated dependencies [0e95b0d]
- Updated dependencies [0e95b0d]
- Updated dependencies [a6f5f19]
  - @harness-engineering/core@0.56.0
  - @harness-engineering/orchestrator@0.29.0
  - @harness-engineering/intelligence@0.15.0
  - @harness-engineering/graph@0.16.0
  - @harness-engineering/types@0.36.0
  - @harness-engineering/signals@0.4.0

## 0.16.14

### Patch Changes

- Updated dependencies [5290f5c]
- Updated dependencies [22b5f40]
- Updated dependencies [bcfbe81]
- Updated dependencies [50f1f47]
- Updated dependencies [f8dae74]
- Updated dependencies [3cdc0ba]
  - @harness-engineering/core@0.55.0
  - @harness-engineering/types@0.35.0
  - @harness-engineering/orchestrator@0.28.0
  - @harness-engineering/intelligence@0.14.0
  - @harness-engineering/graph@0.15.3
  - @harness-engineering/signals@0.3.11

## 0.16.13

### Patch Changes

- Updated dependencies [a966085]
- Updated dependencies [4ef72cb]
  - @harness-engineering/core@0.54.1
  - @harness-engineering/orchestrator@0.27.2

## 0.16.12

### Patch Changes

- Updated dependencies [4915e23]
- Updated dependencies [9434fd5]
  - @harness-engineering/core@0.54.0
  - @harness-engineering/orchestrator@0.27.1

## 0.16.11

### Patch Changes

- Updated dependencies [c68626f]
  - @harness-engineering/core@0.53.0
  - @harness-engineering/orchestrator@0.27.0

## 0.16.10

### Patch Changes

- Updated dependencies [eaa5bbb]
- Updated dependencies [f1b3d32]
- Updated dependencies [1cb8e51]
- Updated dependencies [5297681]
- Updated dependencies [7789346]
- Updated dependencies [f1a4cfb]
  - @harness-engineering/core@0.52.0
  - @harness-engineering/orchestrator@0.26.0
  - @harness-engineering/signals@0.3.10

## 0.16.9

### Patch Changes

- Updated dependencies [16ea8f9]
  - @harness-engineering/core@0.51.0
  - @harness-engineering/orchestrator@0.25.2

## 0.16.8

### Patch Changes

- Updated dependencies [38ce1c6]
- Updated dependencies [a97e8cf]
  - @harness-engineering/core@0.50.0
  - @harness-engineering/orchestrator@0.25.1

## 0.16.7

### Patch Changes

- Updated dependencies [0924779]
- Updated dependencies [5750b7f]
- Updated dependencies [177dcb5]
- Updated dependencies [e7340f5]
- Updated dependencies [d123a10]
- Updated dependencies [1f365ad]
- Updated dependencies [7eb21eb]
  - @harness-engineering/orchestrator@0.25.0
  - @harness-engineering/core@0.49.0
  - @harness-engineering/types@0.34.0
  - @harness-engineering/graph@0.15.2
  - @harness-engineering/intelligence@0.13.3
  - @harness-engineering/signals@0.3.9

## 0.16.6

### Patch Changes

- 5ae60bd: fix(dashboard): validate a roadmap `External-ID` before interpolating it into the authenticated GitHub API path

  `assignGithubIssue` parsed `External-ID` with an unconstrained capture and spliced the
  result, unencoded, into the path of a `POST https://api.github.com/...` request carrying
  the operator's `GITHUB_TOKEN`. A crafted External-ID could therefore choose the path of
  that credentialed request (for example `github:x/../../../user/emails?#1` resolved to
  `POST https://api.github.com/user/emails`). The External-ID is now constrained to
  `github:<owner>/<repo>#<number>`, bare dot segments are rejected, and each path segment is
  percent-encoded. Malformed IDs return `false` exactly as before.

- Updated dependencies [af7e899]
- Updated dependencies [8e87cca]
- Updated dependencies [92d757a]
- Updated dependencies [c2054e4]
- Updated dependencies [b9784fd]
- Updated dependencies [9e6c8ff]
- Updated dependencies [3c3ab0e]
- Updated dependencies [463e016]
- Updated dependencies [6558ac0]
- Updated dependencies [be93b09]
- Updated dependencies [a1094db]
- Updated dependencies [b42d146]
- Updated dependencies [9bb33e0]
  - @harness-engineering/orchestrator@0.24.1
  - @harness-engineering/core@0.48.0
  - @harness-engineering/types@0.33.0
  - @harness-engineering/graph@0.15.1
  - @harness-engineering/intelligence@0.13.2
  - @harness-engineering/signals@0.3.8

## 0.16.5

### Patch Changes

- Updated dependencies [19b70bb]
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
  - @harness-engineering/types@0.32.0
  - @harness-engineering/orchestrator@0.24.0
  - @harness-engineering/graph@0.15.0
  - @harness-engineering/intelligence@0.13.1
  - @harness-engineering/signals@0.3.7

## 0.16.4

### Patch Changes

- Updated dependencies [6dddc01]
- Updated dependencies [2eb9058]
- Updated dependencies [a62b452]
- Updated dependencies [cc41531]
- Updated dependencies [6ee4878]
- Updated dependencies [8ba0cf5]
- Updated dependencies [ec12a15]
- Updated dependencies [07a57a1]
- Updated dependencies [44d58bf]
- Updated dependencies [f516731]
  - @harness-engineering/orchestrator@0.23.0
  - @harness-engineering/core@0.46.0
  - @harness-engineering/intelligence@0.13.0

## 0.16.3

### Patch Changes

- Updated dependencies [9f53c25]
- Updated dependencies [ab1c981]
- Updated dependencies [1a40ca1]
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
- Updated dependencies [315fe34]
- Updated dependencies [37b1be7]
- Updated dependencies [3646500]
  - @harness-engineering/core@0.45.0
  - @harness-engineering/intelligence@0.12.1
  - @harness-engineering/orchestrator@0.22.0
  - @harness-engineering/types@0.31.0
  - @harness-engineering/graph@0.14.0
  - @harness-engineering/signals@0.3.6

## 0.16.2

### Patch Changes

- 44ad077: Fix two client rendering defects on the Local Models page.
  - `RecommendationsCard` keyed recommendation rows by `hfRepoId` alone, which collides when the same repo is recommended at multiple quants (Q4/Q5/Q6/Q8) — React logged "two children with the same key". Rows are now keyed by `hfRepoId@quant`.
  - `NeuralOrganism` (the animated background) rendered `motion.circle`/`motion.path` elements that animate `cx`/`cy`/`r`/`d` without an `initial` prop, so framer-motion wrote `undefined` to those SVG attributes for one frame (`Invalid value for <circle> attribute r="undefined"`, `Problem parsing d="undefined"`). Each animated geometry attribute is now seeded in `initial` with its own first keyframe (no visual change).

- Updated dependencies [c81c872]
- Updated dependencies [9629e01]
- Updated dependencies [483791e]
- Updated dependencies [936c76b]
- Updated dependencies [fed338f]
- Updated dependencies [9223f18]
- Updated dependencies [847cced]
- Updated dependencies [0dda585]
  - @harness-engineering/orchestrator@0.21.4
  - @harness-engineering/core@0.44.0
  - @harness-engineering/intelligence@0.12.0
  - @harness-engineering/graph@0.13.2
  - @harness-engineering/signals@0.3.5

## 0.16.1

### Patch Changes

- 6c44555: chore(cleanup): remove dead dashboard/client code. Un-export the intra-file-only `PHASE_COLORS` constant, delete the unused `CONFLICT_PULSE_OUTLINE_COLOR` constant, and delete seven unused client files: the `useKeyboardShortcut` hook and the unreferenced React components `NeuralDecryptionLoader`, `ThreadMote`, `ScrambleText`, `HoloTooltip`, `CorePulse`, and `Biolume`. Pure dead-code removal; no behavior change.
- Updated dependencies [2f44277]
- Updated dependencies [4cbb45b]
- Updated dependencies [52e74ac]
- Updated dependencies [727edce]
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
  - @harness-engineering/orchestrator@0.21.3
  - @harness-engineering/graph@0.13.1
  - @harness-engineering/intelligence@0.11.4
  - @harness-engineering/signals@0.3.4

## 0.16.0

### Minor Changes

- 162c761: feat(dashboard): author-intent form on PM/BA roadmap lane (#711)

  Adds a first-class, plain-language "Author intent" panel to the Roadmap page
  (`/s/roadmap`, the pm-ba lane's landing route), rendered only in the `pm-ba` and
  `dev` lanes and hidden from the read/progress-oriented `client` lane. It writes a
  backlog item through the existing `appendToRoadmap` → `POST /api/roadmap/append`
  path — no chat thread, no slash command, no terminal — reusing the shipped
  conflict/toast plumbing: on success it clears, confirms with a toast, and the new
  row surfaces in the existing FeatureTable after the roadmap re-fetch; on a
  409 conflict it surfaces the existing conflict toast and preserves the entered
  content for retry. Lanes remain presentation-only (the server AUTHORIZATION SEAM
  is untouched).

- 1e91c48: feat(dashboard): UAT sign-off front door in the client lane (#710)

  Surfaces the already-shipped UAT sign-off record primitive as a **Sign-off page in
  the dashboard `client` and `pm-ba` lanes** — the missing browser front door that
  lets a non-engineer adjudicate shipped work against its intent without opening the
  CLI. Closes the inception → acceptance circle at the far end of the lifecycle.
  - `GET /api/signoff/:slug` resolves a change's acceptance basis from its
    `docs/changes/<slug>/proposal.md` `## Success Criteria`, soft-degrading to
    `## User-Visible Behavior` then `## Overview` and reporting which section was
    used; a missing proposal returns `items: []` / `basisSection: null` (never 5xx),
    and any prior `signoff.md` is surfaced as `existing` so a signed change renders
    read-only.
  - `POST /api/signoff` records the human decision through the **exact same
    `UatSignoffRecorder`** the `uat_signoff` MCP tool uses — one `execution_outcome`
    node (`metadata.source = 'uat-signoff'`, `result = success` iff `ACCEPTED`) — and
    writes `docs/changes/<slug>/signoff.md`. It rejects an incomplete decision (no
    inferred verdict) and blocks nothing: advisory / record-only.
  - A new `Signoff` React page renders one neutral disposition control per acceptance
    item, an overall-verdict control, and a signer field; the submit control is gated
    until every item is ruled, a verdict is chosen, and a signer is entered.

  Reuses the recorder, the `execution_outcome` node shape, and the `client` role
  model — a new presentation + capture surface, not a new capability, node type,
  authority, or LLM. UAT stays human-judged and advisory, distinct from the
  LLM-judged, blocking `acceptance-eval` / `outcome-eval` gates.

  The dashboard architecture layer now permits `@harness-engineering/intelligence`
  (the recorder's home) as the single build-time consequence of that mandated reuse.

### Patch Changes

- 59ef17a: Update the `tsx` dev dependency to 4.23.11

  Raises the declared `tsx` floor to `^4.23.11` (same major) in the root,
  `core`, and `dashboard` manifests. `tsx` 4.23.11 depends on `esbuild`
  `~0.28.0` and resolves the patched `esbuild` 0.28.2, replacing the 0.27.7
  copy it previously pulled.

  This also corrects the root `auditExceptions` record for
  `GHSA-g7r4-m6w7-qqqr`, whose stated precondition ("accepted pending a tsx
  release on esbuild >=0.28.1") had been met upstream and was therefore stale.

  The advisory is **not** cleared by this change and remains accepted. `tsup`
  8.5.1 — the latest published `tsup` — declares `esbuild` `^0.27.0`, so a
  vulnerable 0.27.7 copy still resolves via `tsup` and its `bundle-require`
  dependency. It stays dev-only, Windows-only, and low severity; the real fix
  is a `tsup` release on `esbuild` >=0.28.1.

  Dev-tooling only — no published runtime dependency or API surface changes.

- Updated dependencies [369839e]
- Updated dependencies [7d3c06d]
- Updated dependencies [797a42b]
- Updated dependencies [7b17174]
- Updated dependencies [06b5a72]
- Updated dependencies [80fcdbe]
- Updated dependencies [48cf10e]
- Updated dependencies [7127e28]
- Updated dependencies [56f68f3]
- Updated dependencies [def9dc6]
- Updated dependencies [8559d5e]
- Updated dependencies [c32632c]
- Updated dependencies [bbd1d37]
- Updated dependencies [23de83f]
- Updated dependencies [59ef17a]
- Updated dependencies [0876aec]
  - @harness-engineering/graph@0.13.0
  - @harness-engineering/core@0.42.0
  - @harness-engineering/orchestrator@0.21.2
  - @harness-engineering/types@0.29.0
  - @harness-engineering/intelligence@0.11.3
  - @harness-engineering/signals@0.3.3

## 0.15.2

### Patch Changes

- Updated dependencies [4830b8f]
- Updated dependencies [a05b6de]
  - @harness-engineering/orchestrator@0.21.1
  - @harness-engineering/graph@0.12.2
  - @harness-engineering/core@0.41.1
  - @harness-engineering/signals@0.3.2

## 0.15.1

### Patch Changes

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

- Updated dependencies [65d1831]
- Updated dependencies [f231e90]
- Updated dependencies [e44460c]
- Updated dependencies [5d6436c]
  - @harness-engineering/orchestrator@0.21.0
  - @harness-engineering/core@0.41.0
  - @harness-engineering/types@0.28.0
  - @harness-engineering/graph@0.12.1
  - @harness-engineering/signals@0.3.1

## 0.15.0

### Minor Changes

- 4cc1e4e: Add role-shaped front doors to the dashboard: a presentation-only `role`
  preference (`dev` | `pm-ba` | `client`) that scopes the sidebar and picks a
  per-role default landing route.
  - `dev` (default) is unchanged — every page, lands on Signals.
  - `pm-ba` sees Roadmap, Work in Flight, live agents/streams, and the proposal
    review queue, landing on Roadmap.
  - `client` sees a curated, read-only pair — Roadmap and Traceability — landing
    on Roadmap.

  The role resolves from a persisted client preference, else the
  `HARNESS_DASHBOARD_ROLE` server default, else `dev`, and can be switched from a
  lane selector in the sidebar. This is a navigation convenience, **not a
  security boundary**: a viewer can still reach any surface by typing its route.
  Real per-role authorization is left as a documented seam at the orchestrator
  proxy, pending multi-user hosting and authenticated sessions.

### Patch Changes

- 89fcfd7: Correct the `client` dashboard lane wording and stop dropping the role seed on
  the identity-failure path (follow-up to #1132).

  The `client` lane was described as "read-only", but the lanes are
  presentation-only and enforce no authorization — the lane defaults to `/s/roadmap`,
  where a live **Claim** write action (`POST /api/actions/roadmap/claim`) ships.
  The "read-only" wording implied an access guarantee that is not enforced, so it
  is dropped from the lane description and the surrounding comments (client `roles.ts`
  and shared `roles.ts`); the "presentation-only, not a security boundary" caveat
  is kept and reinforced. No behavior change — the Claim button is intentionally
  not hidden by role (that would be half-authorization, which #1132 deliberately
  avoided).

  `GET /api/identity` now returns the `role` preference (from
  `HARNESS_DASHBOARD_ROLE`) even on the 503 identity-resolution-failure path, and
  the client `useRole` hook reads the body regardless of status, so an operator's
  role seed is no longer silently dropped when GitHub identity cannot be resolved.

- ad21769: Fix `check-security` scanning no `.mjs`/`.cjs` files, and report the scan
  denominator (#1084).

  The scan glob was `**/*.{ts,tsx,js,jsx,go,py,java,rb}`, so an ESM-only Node
  project got a scan that matched none of its source and a gate that passed because
  it read nothing — indistinguishable, in the output, from a genuinely clean run. In
  the repo where this surfaced, 144 tracked `.mjs` sources went unread while a
  security ledger recorded `securityScore: 100`; a planted AWS key was detected in
  `.ts` and `.py` and invisible in the byte-identical `.mjs`.

  The glob was duplicated across `check-security`, the CI check-orchestrator, and
  the dashboard's security gatherer, and the copies had drifted (the orchestrator's
  also omitted `java`/`rb`). It now has one home,
  `core/src/security/scan-targets.ts` (exported as `SECURITY_SCAN_GLOB` /
  `SECURITY_SCAN_EXTENSIONS` / `SECURITY_SCAN_DEFAULT_IGNORE`), with `mts`/`cts`
  added alongside `mjs`/`cjs`.

  `check-security` now also reports what it read: text output appends the
  files-scanned and rules-applied counts, JSON output gains `scannedNothing` and
  `stats`, and a zero-file scan emits an explicit ABSTAINED issue instead of
  presenting as clean. New `--fail-on-empty` makes that abstention blocking for CI
  gates; the default stays non-blocking so repos with legitimately no scannable
  source are not reddened by the upgrade.

  Behaviour change to expect: projects containing `.mjs`/`.cjs`/`.mts`/`.cts`
  sources will see findings that were previously invisible, including in
  `harness ci check` and the dashboard's security panel.

- 0922728: Tier the skill catalog with first-class curation metadata and surface it.

  Skills now carry a first-class `catalog_tier` field in `skill.yaml` (`0` =
  load-bearing gear, `1` = library / on-demand reference — the default, `2` =
  deprecated / retire candidate). This is distinct from the existing `tier` field,
  which governs slash-command/catalog _loading_; the new axis names how
  load-bearing a skill is. The premise: a senior engineer can hold ~12 skills in
  their head, not hundreds — so the twelve load-bearing gear skills are marked and
  surfaced first.

  The tier is genuinely wired through the surfaces a reader sees:
  - **Skills Catalog** (`docs/reference/skills-catalog.md`) leads with a
    "Load-Bearing Gear (Tier-0)" section and annotates non-default entries with
    their curation tier.
  - **README** gains a "Load-bearing skills (Tier-0)" table mapping each gear skill
    to its slash command.
  - **Dashboard command palette** pins the load-bearing skills in their own section
    above the category groups and badges each card (`@harness-engineering/dashboard`).

  The `@harness-engineering/cli` bump adds the `catalog_tier` field to the skill
  metadata schema. The `@harness-engineering/core` bump tracks the
  `initialize-harness-project` → `harness-initialize-project` skill rename in the
  harness-strength init-skill path (the STRENGTH-005 rule and context loader); no
  runtime behavior changes.

  The load-bearing init skill is renamed from `initialize-harness-project` to
  `harness-initialize-project` so it sorts with the rest of the workflow gear. The
  slash command is unchanged — it stays `/harness:initialize-project`.

- Updated dependencies [88ea428]
- Updated dependencies [21df39b]
- Updated dependencies [0498381]
- Updated dependencies [59590da]
- Updated dependencies [fc20e42]
- Updated dependencies [18f2180]
- Updated dependencies [b83b45b]
- Updated dependencies [22c2686]
- Updated dependencies [9255687]
- Updated dependencies [bfb3500]
- Updated dependencies [2115861]
- Updated dependencies [e294b1d]
- Updated dependencies [1e5db59]
- Updated dependencies [991adce]
- Updated dependencies [29bdefe]
- Updated dependencies [f91c9c4]
- Updated dependencies [a6fb723]
- Updated dependencies [af8b56f]
- Updated dependencies [4bf8831]
- Updated dependencies [d6c160c]
- Updated dependencies [a42b4f2]
- Updated dependencies [d59c152]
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
- Updated dependencies [3aec4bd]
- Updated dependencies [5a454d5]
- Updated dependencies [c9076aa]
- Updated dependencies [0922728]
  - @harness-engineering/core@0.40.0
  - @harness-engineering/types@0.27.0
  - @harness-engineering/orchestrator@0.20.0
  - @harness-engineering/graph@0.12.0
  - @harness-engineering/signals@0.3.0

## 0.14.8

### Patch Changes

- 4276030: Refresh stale `pnpm.overrides` security pins to clear 3 un-triaged HIGH CVEs surfaced by a supply-chain audit.

  Several override floors had drifted below current patched versions, so `pnpm audit` still reported vulnerable resolved versions despite the pins being present. Bumped, all within the current major (no breaking upgrades):
  - `fast-uri` `>=3.1.2` → `>=3.1.4 <4` — clears host-confusion via backslash authority delimiter + failed IDN canonicalization (2 × HIGH; resolved 3.1.2 → 3.1.4)
  - `brace-expansion@2` (previously unmanaged) → `>=2.1.2 <3` — clears DoS via exponential-time expansion (HIGH; resolved 2.0.3 → 2.1.2)
  - `@hono/node-server` `>=2.0.4` → `>=2.0.10` — clears serve-static path traversal + unauthenticated WebSocket-handshake memory-leak DoS (2 × moderate; resolved 2.0.4 → 2.0.11)
  - `body-parser` (previously unmanaged) → `>=2.3.0` — clears limit-bypass DoS (low; resolved 2.2.2 → 2.3.0)

  Audit summary: 11 advisories (4 high, 5 moderate, 2 low) → 5 advisories (1 high, 3 moderate, 1 low). Every remaining advisory maps to an existing documented `auditExceptions` entry (all esbuild/vite, dev-only and mostly Windows-only, no in-major patch available). The last remaining HIGH (vite `server.fs.deny`, residual vite-5 via vitepress) is left as an accepted exception; the real fix is upgrading vitepress off vite 5, tracked separately.

- Updated dependencies [cc0978a]
- Updated dependencies [85de3dc]
- Updated dependencies [0f64b7d]
- Updated dependencies [14beb17]
- Updated dependencies [369f083]
- Updated dependencies [931cca0]
- Updated dependencies [21325cf]
- Updated dependencies [52e42cb]
- Updated dependencies [6e596de]
- Updated dependencies [733c73b]
- Updated dependencies [783a91d]
- Updated dependencies [2641a7a]
- Updated dependencies [6b6840b]
- Updated dependencies [0472669]
- Updated dependencies [ab8b378]
- Updated dependencies [c5c5247]
- Updated dependencies [a758a0b]
- Updated dependencies [0921ca1]
- Updated dependencies [bc96342]
- Updated dependencies [0f2ab19]
- Updated dependencies [4276030]
  - @harness-engineering/orchestrator@0.19.0
  - @harness-engineering/types@0.26.0
  - @harness-engineering/core@0.39.0
  - @harness-engineering/graph@0.11.12
  - @harness-engineering/signals@0.2.10

## 0.14.7

### Patch Changes

- Updated dependencies [bb4de5e]
- Updated dependencies [bb4de5e]
- Updated dependencies [bb4de5e]
- Updated dependencies [e35a11b]
  - @harness-engineering/orchestrator@0.18.0
  - @harness-engineering/types@0.25.0
  - @harness-engineering/core@0.38.1
  - @harness-engineering/graph@0.11.11
  - @harness-engineering/signals@0.2.9

## 0.14.6

### Patch Changes

- af503e4: Add an explicit `Hono` type annotation to the exported `app` so its inferred type is nameable via the direct `hono` dependency rather than a hoisted `.pnpm` path (fixes TS2742 in the whole-tree typecheck). Behavior-preserving.
- Updated dependencies [c14320e]
- Updated dependencies [f460e42]
- Updated dependencies [84bd986]
- Updated dependencies [1de3ce4]
- Updated dependencies [84bd986]
- Updated dependencies [84bd986]
- Updated dependencies [f460e42]
- Updated dependencies [4bd325b]
- Updated dependencies [77815a8]
- Updated dependencies [d965516]
- Updated dependencies [afd1099]
- Updated dependencies [7d05321]
- Updated dependencies [f460e42]
- Updated dependencies [f460e42]
- Updated dependencies [bad5b81]
- Updated dependencies [f460e42]
- Updated dependencies [0c9a304]
- Updated dependencies [f460e42]
- Updated dependencies [c4c1dd3]
- Updated dependencies [af503e4]
- Updated dependencies [fac4261]
- Updated dependencies [fac4261]
- Updated dependencies [3e5f0ca]
- Updated dependencies [840f92c]
- Updated dependencies [f460e42]
- Updated dependencies [f460e42]
- Updated dependencies [f460e42]
- Updated dependencies [3be9a98]
- Updated dependencies [23ed8fc]
- Updated dependencies [a0ef808]
- Updated dependencies [a06a08e]
- Updated dependencies [545e818]
- Updated dependencies [c80086a]
- Updated dependencies [3b2b8ba]
- Updated dependencies [f460e42]
- Updated dependencies [f460e42]
- Updated dependencies [402d56f]
- Updated dependencies [143fb32]
- Updated dependencies [0c8af29]
- Updated dependencies [fac4261]
- Updated dependencies [f460e42]
- Updated dependencies [c1c0b30]
- Updated dependencies [2e78d78]
- Updated dependencies [809d327]
- Updated dependencies [e3bd99e]
- Updated dependencies [84bd986]
- Updated dependencies [1c95956]
- Updated dependencies [5038b56]
- Updated dependencies [e203b5e]
- Updated dependencies [dc3c932]
- Updated dependencies [3d4c9da]
- Updated dependencies [bd850a8]
- Updated dependencies [c62e59c]
- Updated dependencies [f8c9dd9]
- Updated dependencies [fac4261]
- Updated dependencies [fac4261]
- Updated dependencies [fac4261]
- Updated dependencies [8786245]
  - @harness-engineering/core@0.38.0
  - @harness-engineering/orchestrator@0.17.0
  - @harness-engineering/types@0.24.0
  - @harness-engineering/graph@0.11.10
  - @harness-engineering/signals@0.2.8

## 0.14.5

### Patch Changes

- Updated dependencies [2880b3a]
- Updated dependencies [ef62251]
- Updated dependencies [723072d]
- Updated dependencies [723072d]
- Updated dependencies [723072d]
- Updated dependencies [723072d]
  - @harness-engineering/orchestrator@0.16.0
  - @harness-engineering/types@0.23.0
  - @harness-engineering/core@0.37.1
  - @harness-engineering/graph@0.11.9
  - @harness-engineering/signals@0.2.7

## 0.14.4

### Patch Changes

- @harness-engineering/orchestrator@0.15.1

## 0.14.3

### Patch Changes

- Updated dependencies [eb74585]
- Updated dependencies [cf3420a]
  - @harness-engineering/types@0.22.0
  - @harness-engineering/core@0.37.0
  - @harness-engineering/orchestrator@0.15.0
  - @harness-engineering/graph@0.11.8
  - @harness-engineering/signals@0.2.6

## 0.14.2

### Patch Changes

- Updated dependencies [4cf05b1]
  - @harness-engineering/orchestrator@0.14.0

## 0.14.1

### Patch Changes

- ede964d: Reduce cyclomatic complexity across dashboard pages/components, local-models,
  orchestrator, and cli hooks via behavior-preserving extraction. No public API,
  CLI contract, or runtime behavior changes; security-sensitive sentinel hooks
  verified byte-identical in their detection rules. Resolves 18 baselined
  architecture complexity violations and clears three new complexity regressions.
- Updated dependencies [681e173]
- Updated dependencies [42f771f]
- Updated dependencies [f004f04]
- Updated dependencies [d8df71d]
- Updated dependencies [ec649e6]
- Updated dependencies [abbaa89]
- Updated dependencies [ea36b3c]
- Updated dependencies [d40e0a0]
- Updated dependencies [ede964d]
- Updated dependencies [ee1f44a]
- Updated dependencies [787e033]
- Updated dependencies [0c8e2ac]
  - @harness-engineering/orchestrator@0.13.0
  - @harness-engineering/types@0.21.0
  - @harness-engineering/core@0.36.0
  - @harness-engineering/graph@0.11.7
  - @harness-engineering/signals@0.2.5

## 0.14.0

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

### Patch Changes

- f3a4d31: fix(lmlm): distinguish same-model quant rows + stop duplicate swap proposals

  Two "same item" confusions on the Local Models panel:
  - **Recommendations** listed the same `hfRepoId` at two quants (e.g. `Qwen3-32B`
    Q4_K_M @ 21.5 GB and Q8_0 @ 35.1 GB) as visually identical rows because the quant
    was never shown. The row now displays the quant, so the two options read as the
    distinct VRAM/speed trade-offs they are.
  - **Pending proposals** could show the same install target twice (e.g. two
    "Swap in llama3.3:70b" rows for different pool members). The diff engine's dedup
    was per-`(target, replaces)` pair, so across ticks the same model accumulated
    multiple pending proposals — all pulling the same blob. The engine now also
    suppresses a candidate that is already the install target of an **open** proposal
    (rejections stay pair-scoped, since declining one swap of a model does not veto a
    different swap of it).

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

- f3a4d31: fix(lmlm): round numbers on the Local Models panel so raw floats stop leaking

  Disk usage, pool entry sizes/scores, hardware values, and the model-proposal
  justification text rendered raw floats (`75.65831765532494 GB`,
  `score 57.629999999999995`, `18.067657947540283GB VRAM est`). They now follow the
  panel's existing convention via a shared formatter: sizes/VRAM to one decimal,
  absolute scores as whole numbers. The server-side `buildJustification` rounds the
  score and VRAM values it embeds, so the stored proposal summary is clean too.

- Updated dependencies [7527285]
- Updated dependencies [db24d89]
- Updated dependencies [eb8435f]
- Updated dependencies [134b055]
- Updated dependencies [caf3d70]
- Updated dependencies [be3c714]
  - @harness-engineering/core@0.35.0
  - @harness-engineering/orchestrator@0.12.0
  - @harness-engineering/types@0.20.0
  - @harness-engineering/graph@0.11.6
  - @harness-engineering/signals@0.2.4

## 0.13.2

### Patch Changes

- Updated dependencies [d0ccf48]
  - @harness-engineering/orchestrator@0.11.2

## 0.13.1

### Patch Changes

- d4c77d6: security: remediate open Dependabot advisories
  - dashboard: bump `react-router` to `^7.15.1` (fixes HIGH RCE via vendored turbo-stream and `__manifest` DoS) and `vite` to `^6.4.3`.
  - orchestrator: bump `liquidjs` to `^10.26.0` (fixes CRITICAL RCE) and `@earendil-works/pi-coding-agent` to `^0.79.0` (fixes HIGH local privilege escalation).
  - Root `pnpm.overrides` sweep the remaining transitive advisories (undici, hono, qs, shell-quote, tmp, js-yaml, brace-expansion, protobufjs, @babel/core, uuid, vite@6, @grpc/grpc-js); dev-only, vitepress-pinned residuals are recorded in `auditExceptions`.

- Updated dependencies [d4c77d6]
  - @harness-engineering/orchestrator@0.11.1

## 0.13.0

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

### Patch Changes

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

- cfc06d2: feat(dashboard): add sidebar icons for the remaining system pages

  `SystemNavItem` now maps icons for `signals`, `tokens`, `webhooks`,
  `insights-cache`, `proposals`, `routing`, and `local-models` (Brain) — pages
  that previously fell back to the default icon. Completes the Local Models panel's
  navigation affordance alongside the install/remove work.

- Updated dependencies [bae23ad]
- Updated dependencies [a9c8994]
  - @harness-engineering/orchestrator@0.11.0
  - @harness-engineering/types@0.19.0
  - @harness-engineering/core@0.34.1
  - @harness-engineering/graph@0.11.5
  - @harness-engineering/signals@0.2.3

## 0.12.0

### Minor Changes

- 965cfd3: Add the Local Model Lifecycle Manager dashboard panel at `/s/local-models`: Hardware, Pool, and Recommendations (+ pending model proposals) cards, seeded from the `/api/v1/local-models/*` read routes and kept live via the `local-models:{pool,proposal}` WebSocket topics. Model proposals are approved/rejected through the shared `/api/v1/proposals/:id/{approve,reject}` route. Renders cleanly when the pool is empty, HuggingFace is unreachable, or no hardware is detected (O3).

### Patch Changes

- Updated dependencies [965cfd3]
  - @harness-engineering/types@0.18.0
  - @harness-engineering/core@0.34.0
  - @harness-engineering/orchestrator@0.10.0
  - @harness-engineering/graph@0.11.4
  - @harness-engineering/signals@0.2.2

## 0.11.2

### Patch Changes

- Updated dependencies [fc0220f]
- Updated dependencies [3d772e9]
  - @harness-engineering/core@0.33.0
  - @harness-engineering/types@0.17.0
  - @harness-engineering/orchestrator@0.9.2
  - @harness-engineering/graph@0.11.3
  - @harness-engineering/signals@0.2.1

## 0.11.1

### Patch Changes

- 0c3d8ed: fix: make `harness graph scan` the canonical graph command and deprecate the top-level aliases

  `scan`/`query`/`ingest` are now canonical under the `graph` group
  (`harness graph scan`, etc.) — the form the post-update hook, fallback hints,
  and docs already reference. All user-facing hints now point at
  `harness graph scan`.

  The bare top-level `harness scan`/`query`/`ingest` commands are retained as
  hidden, deprecated aliases: they still run (so existing scripts, CI jobs, and
  muscle memory keep working) but print a one-line deprecation notice to stderr
  directing users to the `harness graph <op>` form. They will be removed in the
  next major. No command is removed in this release, so the change is
  non-breaking.

- 7abacd5: feat: senior-engineer pre-merge accountability brief (#569)

  Adds a senior-facing "you are pushing X; here's what to look at" surface on PRs.
  - **New package `@harness-engineering/signals`** — the curated repo-health signal
    computation (`gatherSignals`, `signalRegistry`) extracted from the dashboard into
    a shared leaf so any consumer can gather signals fresh without routing through the
    dashboard app. The dashboard now consumes it (internal rewire, behavior unchanged).
  - **New `harness pre-merge-brief` command** — composes the diff summary, the
    `review-ci --json` verdict, a curated Signal-status snapshot, the outcome-eval
    result, and a derived "👀 Worth your eyes" section into a single sticky PR comment
    (upsert by marker). Each input degrades independently to an "unavailable" line;
    never re-runs the review.
  - **New `harness:pre-merge-brief` skill** (tier 2, `on_pr` + `manual`) wrapping the
    command, plus dogfood wiring in `required-review.yml` (non-blocking).

  The acknowledgment merge gate and the adopter CI template are deferred to tracked
  follow-ups. See ADRs 0054 (composer-not-extension) and 0055 (signals shared leaf).

- Updated dependencies [abcd026]
- Updated dependencies [52a2410]
- Updated dependencies [0c3d8ed]
- Updated dependencies [7abacd5]
  - @harness-engineering/core@0.32.1
  - @harness-engineering/signals@0.2.0
  - @harness-engineering/orchestrator@0.9.1

## 0.11.0

### Minor Changes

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

- Updated dependencies [854b142]
- Updated dependencies [09524aa]
- Updated dependencies [97b55db]
- Updated dependencies [c68b780]
- Updated dependencies [924490c]
- Updated dependencies [4df8934]
- Updated dependencies [645f21e]
- Updated dependencies [863df8f]
- Updated dependencies [863df8f]
- Updated dependencies [863df8f]
- Updated dependencies [863df8f]
- Updated dependencies [863df8f]
- Updated dependencies [4790454]
- Updated dependencies [757bfac]
  - @harness-engineering/core@0.32.0
  - @harness-engineering/orchestrator@0.9.0
  - @harness-engineering/types@0.16.2
  - @harness-engineering/graph@0.11.2

## 0.10.1

### Patch Changes

- Updated dependencies [32bc061]
- Updated dependencies [e16d5fa]
  - @harness-engineering/core@0.31.0
  - @harness-engineering/orchestrator@0.8.4

## 0.10.0

### Minor Changes

- a4a1d8a: Add a **Work in Flight** kanban board (`/s/kanban`) that surfaces live orchestrator/parallel-coordinator state as kanban lanes — Queued, In Progress, Blocked, and Done. Each in-flight task renders as a card showing its owning agent (backend), worktree path, run-attempt phase, elapsed time, blocker reason, and `blockedBy` dependency chips (cross-highlighted when the blocker is also on the board).

  The board is **read-only and reuses the existing `useOrchestratorSocket` WebSocket snapshot stream — there are zero orchestrator/server changes.** Lane assignment is a pure, unit-tested `deriveLanes(snapshot)` function (`src/client/utils/kanban-lanes.ts`): `running` agents route to In Progress, or to Blocked when their phase is `RateLimitSleeping`/`Stalled`/`Failed`/`TimedOut`; `retryAttempts` carry their error into Blocked; `claimed`-but-not-running ids sit in Queued; and `completed` ids appear as compact Done chips. The client `RunningAgent`/`OrchestratorSnapshot` types were widened with `workspacePath`, `attempt`, `issue.identifier`, `issue.blockedBy`, and `completed` to match the payload `Orchestrator.getSnapshot()` already serializes. Phase coloring and elapsed-time formatting are extracted into a shared `phase-presentation.ts` helper. Complements the retrospective health surfaces and the existing Orchestrator feed view. Adoption #2 (SPECKITTY-2) from the Spec Kitty comparison analysis.

### Patch Changes

- Updated dependencies [8e8e7c1]
  - @harness-engineering/orchestrator@0.8.3
  - @harness-engineering/types@0.16.1
  - @harness-engineering/core@0.30.1
  - @harness-engineering/graph@0.11.1

## 0.9.0

### Minor Changes

- 43f7333: Add a curated five-signal dashboard panel as the default landing view. A new `/s/signals` page (with `/` redirecting to it) renders five signals — `pr-merged-without-multi-persona-review`, `coverage-trend-down-30d`, `complexity-trend-up-30d`, `baseline-auto-update-count`, and `eval-fail-rate` — each with current value, 30-day trend, threshold status, and a sparkline. Backed by a `SignalProvider` registry, a shared `SignalTimelineStore` (hybrid derive-now + cache to `.harness/signals/timeline.json`), and a `GET /api/signals` route that isolates per-signal failures via `Promise.allSettled`. `eval-fail-rate` consumes `harness:outcome-eval` verdicts through the knowledge graph's `execution_outcome` nodes with zero code coupling (documented in ADR 0037). Implements roadmap #534; signals documented in `docs/standard/signals.md`.

### Patch Changes

- 0ca37f4: Upgrade `@hono/node-server` from `^1.19.13` to `^2.0.4`. v2 is a perf-only major (up to 2.3× throughput on body-parsing) with the same public API. The pnpm.overrides floor for `@hono/node-server` is also bumped to `>=2.0.4`. v2 drops Node 18 support (we already require Node ≥22) and removes the Vercel adapter (not used).
- Updated dependencies [8128981]
- Updated dependencies [d11e2e6]
- Updated dependencies [07c399b]
- Updated dependencies [4b2f910]
- Updated dependencies [a6f7cd3]
- Updated dependencies [ca706f5]
  - @harness-engineering/core@0.30.0
  - @harness-engineering/orchestrator@0.8.2

## 0.8.2

### Patch Changes

- Updated dependencies [1cc843b]
- Updated dependencies [c17ad8b]
- Updated dependencies [99b5cbf]
- Updated dependencies [7c66168]
- Updated dependencies [5f9ed8c]
- Updated dependencies [ee2f6a0]
- Updated dependencies [7353b60]
- Updated dependencies [318b878]
- Updated dependencies [af56053]
- Updated dependencies [aaefe1b]
  - @harness-engineering/orchestrator@0.8.1
  - @harness-engineering/core@0.29.0
  - @harness-engineering/graph@0.11.0
  - @harness-engineering/types@0.16.0

## 0.8.1

### Patch Changes

- Updated dependencies [39bfd73]
- Updated dependencies [1fd39a6]
  - @harness-engineering/core@0.28.2
  - @harness-engineering/orchestrator@0.8.0

## 0.8.0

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
- Updated dependencies [16048ad]
- Updated dependencies [0eac8eb]
- Updated dependencies [dcca2ce]
  - @harness-engineering/graph@0.10.0
  - @harness-engineering/core@0.28.1
  - @harness-engineering/orchestrator@0.7.0
  - @harness-engineering/types@0.15.0

## 0.7.1

### Patch Changes

- Updated dependencies [bce809f]
  - @harness-engineering/orchestrator@0.6.1

## 0.7.0

### Minor Changes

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

- Updated dependencies [c94bac8]
- Updated dependencies [4aa241f]
- Updated dependencies [c3653ff]
  - @harness-engineering/orchestrator@0.6.0
  - @harness-engineering/types@0.14.0
  - @harness-engineering/core@0.28.0

## 0.6.7

### Patch Changes

- Updated dependencies [3d6e340]
- Updated dependencies [2481e59]
- Updated dependencies [2602530]
  - @harness-engineering/types@0.13.0
  - @harness-engineering/core@0.27.0
  - @harness-engineering/orchestrator@0.5.0

## 0.6.6

### Patch Changes

- Updated dependencies [2724dfe]
  - @harness-engineering/core@0.26.4
  - @harness-engineering/orchestrator@0.4.6

## 0.6.5

### Patch Changes

- Updated dependencies [1796528]
  - @harness-engineering/core@0.26.3
  - @harness-engineering/orchestrator@0.4.5

## 0.6.4

### Patch Changes

- Updated dependencies [48e0b5b]
  - @harness-engineering/types@0.12.0
  - @harness-engineering/core@0.26.2
  - @harness-engineering/orchestrator@0.4.4

## 0.6.3

### Patch Changes

- Updated dependencies [7ae0561]
  - @harness-engineering/core@0.26.1
  - @harness-engineering/orchestrator@0.4.3

## 0.6.2

### Patch Changes

- Updated dependencies [bed30c4]
- Updated dependencies [56176cd]
  - @harness-engineering/core@0.26.0

## 0.6.1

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

## 0.6.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [287ca16]
  - @harness-engineering/core@0.24.0

## 0.5.2

### Patch Changes

- Updated dependencies [ba8da2e]
- Updated dependencies [54d9494]
- Updated dependencies [a1df67e]
  - @harness-engineering/core@0.23.8

## 0.5.1

### Patch Changes

- Updated dependencies
  - @harness-engineering/graph@0.8.0
  - @harness-engineering/core@0.23.7

## 0.5.0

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
  - @harness-engineering/core@0.23.6

## 0.4.1

### Patch Changes

- Updated dependencies [18412eb]
  - @harness-engineering/graph@0.7.1
  - @harness-engineering/core@0.23.5

## 0.4.0

### Minor Changes

- 3bfe4e4: feat(dashboard): specialized skill-result views and chat session improvements.
  - Specialized result views per skill render structured output (status, artifacts, decisions, follow-up actions) instead of raw JSON dumps.
  - Interaction buttons (Approve / Revise / Stop) wired into the chat surface so confirmation flows complete in-product without copy-paste.
  - Fix: chat sessions now persist across page navigation and full reload (previously lost on route change).

### Patch Changes

- Updated dependencies [3bfe4e4]
  - @harness-engineering/graph@0.7.0
  - @harness-engineering/core@0.23.4

## 0.3.0

### Minor Changes

- Roadmap page enhancement: feature table with claim workflow
  - **Feature table** — Replace synthetic Gantt chart with milestone-grouped collapsible feature table showing full metadata (status, assignee, priority, spec, plan, blockers, external ID, updated-at)
  - **Stats bar** — Horizontal summary strip with total/done/in-progress/planned/blocked/needs-human/backlog counts
  - **Claim workflow** — Inline "Start Working" button on unassigned planned/backlog features with confirmation popover showing smart-routed workflow (brainstorming/planning/execution based on feature state)
  - **Identity resolution** — Server-side GitHub identity waterfall (GitHub API → gh CLI → git config) cached for server lifetime, exposed via `GET /api/identity`
  - **Claim endpoint** — `POST /api/actions/roadmap/claim` atomically updates roadmap.md (status, assignee, timestamp), syncs GitHub issue assignment, and returns detected workflow
  - **Assignment history** — Table rendering the assignment history section from roadmap.md
  - **needs-human status** — Full support across gatherer, types, StatsBar, and ProgressChart
  - **Shared utilities** — Extracted `isWorkable`, `detectWorkflow`, `externalIdToUrl`, `EM_DASH` into `roadmap/utils.ts`
  - **Dead code removal** — Deleted unused `GanttChart.tsx` (112 lines)
  - **Test coverage** — 68 new tests across 7 test files (identity waterfall, claim endpoint, 5 client components)

## 0.2.2

### Minor Changes

- Chat-first dashboard rewrite — thread-centric messaging-app layout
  - **Thread architecture** — Five thread types (chat, attention, analysis, agent, system) with Zustand ThreadStore, right context panel for live session state
  - **Two-column layout** — Persistent chat column alongside content area
  - **Attention-driven triage feed** — Replace KPI-wall overview with actionable triage items
  - **Domain pill navigation** — Expandable domain-grouped navigation replacing 13 flat nav items
  - **Route migration** — Domain-prefixed routes (`/s/roadmap`, `/t/:threadId`) with legacy redirects
  - **Agent thread enrichment** — Issue title, stats, stream history in agent threads
  - **Deep ocean theme** — Bioluminescent organisms, plankton particles, sidebar branding
  - **New pages** — Maintenance, Streams, Decay Trends, Traceability

### Patch Changes

- Fix zustand selector stabilization to prevent infinite re-render loop
- Show full analysis breakdown in attention BriefingCard
- Add knowledge pipeline to skill registry
- Add structural type guards for parsed WebSocket/SSE messages
- Performance: React.memo on dashboard rows, HTTP rate limiting
- Fix maintenance proxy, graceful shutdown, and atomic state writes
- Remove dead Chat page and ChatPanelTrigger components
- Updated dependencies
  - @harness-engineering/graph@0.6.0
  - @harness-engineering/core@0.23.3

## 0.2.1

### Patch Changes

- e3dc2e7: Add runtime validation for JSON.parse calls flagged by security scan
  - orchestrator: validate persisted maintenance history with Zod schema instead of bare Array.isArray check
  - dashboard: add structural type guards (object + discriminator check) before casting parsed WebSocket/SSE messages

## 0.2.0

### Minor Changes

- f62d6ab: Chat and agent stream UX improvements
  - Add jump to top and jump to bottom buttons to chat and agent streams
  - Virtualize AgentStreamDrawer with react-virtuoso for large stream performance
  - Add roadmap action buttons and commandArgs support
  - Add sticky auto-scroll to chat and agent stream views

- f62d6ab: Neural organism evolution and chat navigation polish
  - Evolving neural organism with genome, mitosis, and long-session vitality
  - Polish NeuralOrganism with Disney animation principles
  - Refine neural organism animation — softer, slower, more organic
  - Increase NeuralOrganism size across chat UI
  - Polish chat navigation and neural organism evolution

### Patch Changes

- f62d6ab: Chat rendering and session fixes
  - Derive drawer agent from live snapshot so session stats update in real time
  - Fix chat stream rendering and integrate NeuralOrganism
  - Remove unreachable thinking branch and fix lint errors
  - Preserve newlines in chat block rendering
  - Prevent chat session cross-pollination and redundant tab creation
  - Improve interaction tools UI, fix duplicate text rendering, and adjust whitespace formatting

- f62d6ab: Supply chain audit — fix HIGH vulnerability, bump dependencies, migrate openai to v6
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
  - @harness-engineering/graph@0.5.0
  - @harness-engineering/core@0.23.2
  - @harness-engineering/types@0.10.1

## 0.1.9

### Patch Changes

- fix: guard `localStorage.getItem()` in `useChatPanel` module-level init to prevent crash in test environments where `window` exists but `localStorage` is not a function

## 0.1.8

### Patch Changes

- 69624ba: Fix Neural Uplink chat not rendering messages or responding to skill execution

  **Root causes (3 compounding issues):**
  1. **MessageStream invisible due to zero height** — The Virtuoso virtual list container used `flex-1` but its parent was not a flex container, so the list collapsed to 0px height. Messages existed in state but had no pixels to render into. Fixed by switching to `h-full`.

  2. **First chat turn sent unrecognized sessionId** — The dashboard sent its locally-generated UUID as `sessionId` on every turn. The orchestrator interpreted this as a `--resume` request for a non-existent Claude CLI session, which exited immediately with no output. Fixed by omitting `sessionId` on first turn and capturing the orchestrator's returned session ID via the `onSession` SSE callback for subsequent turns.

  3. **Stale activeSessionId from localStorage** — `handleSkillSelect` checked `activeSessionId` (persisted in localStorage) to decide between creating or updating a session. When the ID pointed to a session no longer in the array, `updateSession` was a silent no-op. Fixed by always creating a fresh session on skill selection, and cleaning up stale IDs on session fetch.

  **Additional improvements:**
  - Added `orchestratorSessionId` field to `ChatSession` for proper multi-turn conversation support
  - Added visible error banner when `/api/chat` stream fails
  - Session fetch now merges server data with locally-created sessions to prevent race conditions

## 0.1.7

### Patch Changes

- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @harness-engineering/core@0.23.0
  - @harness-engineering/types@0.10.0

## 0.1.6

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

## 0.1.5

### Patch Changes

- Updated dependencies [f1bc300]
- Updated dependencies
  - @harness-engineering/core@0.22.0

## 0.1.4

### Patch Changes

- 46999c5: Fix `harness dashboard` returning 404 on all routes by serving built client static files from the Hono API server with SPA fallback.
- Updated dependencies [802a1dd]
  - @harness-engineering/core@0.21.4

## 0.1.2

### Patch Changes

- Add ESM `__dirname` polyfill, reduce cyclomatic complexity in page components, and fix Tier 2 structural violations
- Updated dependencies
- Updated dependencies
  - @harness-engineering/core@0.21.2
  - @harness-engineering/graph@0.4.2

## 0.1.1

### Patch Changes

- Fix SSE connection reliability and server context type guards
- Consolidate server index exports

## 0.1.0

### Minor Changes

- Initial dashboard scaffolding with SSE-based real-time updates
