# Plan: Bounded remote lists say when they were cut off

**Date:** 2026-12-31 | **Spec:** `docs/changes/bounded-remote-lists/proposal.md` | **Tasks:** 10 | **Time:** about 15 minutes for an agent, without review | **Integration Tier:** medium

## Goal

A command that reads a remote list and reaches a verdict reads the whole list, or says that it did not and does not pass.

## Observable Truths (Acceptance Criteria)

Numbers in brackets are the spec's success criteria.

1. [1] When the dependent merge is past the first page of later merges, `listLaterMerges` shall return it and `classifyRevert` shall return `blocked`. Task 2, and Task 1 for the gate.
2. [2] When a pull request was opened before every other and merged after the target, it shall be found. If a pull request merged before the target was only updated since, then it shall not be reported and shall not end the walk. Task 2.
3. [3] When the walk reaches 2,000 pull requests, the decision shall be `blocked` and its reason shall name the cap. Tasks 1 and 2.
4. [4] When the target or a later merge has more than 100 changed files, the files past 100 shall take part in the check. If the list stays shorter than `changedFiles`, then the decision shall be `blocked` with that pull request named. Tasks 1 and 2.
5. [5] When a sweep lookup fills its cap or fails, the summary line shall say so, and shall give the reason for each pull request that was not proposed. Task 3.
6. [6] The open-revert lookup shall pass `--limit 1000`. If that fills without a match, then no pull request shall be opened. Task 4.
7. [7] When a milestone is on the second page, it shall resolve to its number and no milestone shall be created. Task 5.
8. [8] Each other fixed row shall have a test with a list longer than the old limit. Task 5 (advisories), Task 6 (search, Linear issues, Linear comments), Task 7 (open PRs, holiday confidence), Task 8 (`clump-issues`), Task 9 (`attribute-failure`).
9. [9] Every remote list call in `packages/*/src` and `scripts/` shall be in the sweep table. Task 10 adds the one that is missing.

## Uncertainties

- [ASSUMPTION] The sweep table missed one call: `queryOsv` in `core/security/osv-client.ts` reads one page and ignores `next_page_token`, and "no `MAL-*` advisory" is a verdict. Under D7 and criterion 9 it is fixed (Task 5) and recorded (Task 10). If the row is not wanted, drop its two files from Task 5, and the row and the changeset words from Task 10.
- [ASSUMPTION] The open-revert lookup throws when `gh` fails. Today it swallows the failure and reads it as "no existing PR". D1 says a `gh` failure throws everywhere but in the sweep lookup, so Task 4 follows it. Effect: such a failure ends a sweep, as a failed `resolveTarget` already does.
- [ASSUMPTION] The GraphQL query and the `--jq '.[].filename | @json'` listing work as written. The platform refused connections while this plan was written, so they were only run against a fake. Task 2 has a live, read-only check.
- [ASSUMPTION] "Later" stays `mergedAt > target.mergedAt`, as today. Two pull requests merged in the same second (a merge queue can do that) are not later than each other. The spec does not address it.
- [DEFERRABLE] `agents/skills/claude-code/harness-rollback/SKILL.md` describes `blocked` only as a dependent later merge. The spec lists no skill change, and one needs the generated plugin copies rebuilt, so it is left.

## Commands used by every task

```bash
export PATH=$HOME/.nvm/versions/node/v22.20.0/bin:/opt/homebrew/bin:$PATH
WT=<worktree>
cd $WT && node packages/cli/dist/bin/harness.js validate     # "harness validate"
cd $WT && node packages/cli/dist/bin/harness.js check-arch
```

- Both exit 1 on the baseline: `validate` with 497 issues, `check-arch` with 8. The gate for a task is **no new issue**. Save both outputs before Task 1 and compare. With this whole plan applied, neither had a new one.
- Run one package's tests at a time: the machine is shared.
- The diffs are against the starting commit, or against the previous task where two tasks change one file. Each was applied, formatted, typechecked, linted and tested in a scratch copy. Save a diff block to a file and use `git apply`, or make the same edit by hand.
- Stage files by name. Do not touch `packages/cli/src/commands/hooks/`, `packages/cli/src/hooks/` or `docs/roadmap*`. Do not run `generate:plugin` in write mode.

## File Map

- MODIFY `packages/core/src/rollback/types.ts`, `io.ts`, `index.ts`, `classify.ts`, `classify.test.ts`
- CREATE `packages/cli/src/github/pr-files.ts`
- MODIFY `packages/cli/src/rollback/io.ts`, `sweep.ts`, `compose.ts`
- MODIFY `packages/cli/src/commands/rollback.ts`
- CREATE `packages/cli/tests/rollback/io-bounded.test.ts`
- CREATE `packages/cli/tests/commands/rollback-open-lookup.test.ts`
- MODIFY `packages/cli/tests/rollback/io-cov544b.test.ts`, `sweep.test.ts`, `compose.test.ts`
- MODIFY `packages/cli/tests/commands/rollback.test.ts`, `json-result-channel.test.ts`
- MODIFY `packages/core/src/roadmap/adapters/github-issues.ts`, `packages/core/tests/roadmap/github-issues.test.ts`
- MODIFY `packages/core/src/security/osv-client.ts`, `packages/core/tests/security/osv-client.test.ts`
- MODIFY `packages/core/src/roadmap/tracker/adapters/github-http.ts`, `github-http.test.ts`, `linear.ts`, `linear.test.ts`
- MODIFY `packages/orchestrator/src/core/pr-detector.ts`, `pr-detector.external-id-1857.test.ts`
- CREATE `packages/orchestrator/src/core/pr-detector.open-pr-limit.test.ts`
- MODIFY `packages/signals/src/holiday-confidence.ts`, `packages/signals/tests/holiday-confidence.test.ts`
- MODIFY `packages/cli/src/commands/fleet/clump-issues.ts`
- CREATE `packages/cli/src/commands/fleet/clump-issues-truncation.test.ts`
- MODIFY `packages/cli/src/ci/attribute-failure.ts`, `packages/cli/tests/ci/attribute-failure.test.ts`
- CREATE `.changeset/bounded-remote-lists.md`
- MODIFY `AGENTS.md`, `docs/changes/bounded-remote-lists/proposal.md` (one sweep row)

## Skeleton

1. Rollback: types, classifier, adapter, sweep, open-revert lookup (4 tasks)
2. Core readers: milestones, advisories, tracker search, Linear (2 tasks)
3. The other fixed rows: orchestrator, signals, `clump-issues`, `attribute-failure` (3 tasks)
4. Docs, changeset, full check (1 task)

_Skeleton approved: no. Autonomy is supervised and no person has seen it; it goes to sign-off with the plan._

## NFR targets

None elicited: this ran without a person to ask. No NFR task is emitted.

## Tasks

Tasks 1 to 4 are a chain. Tasks 5, 6, 7 and 8 depend on nothing, and Task 9 needs Task 2. Run them in order anyway: one worktree, one shared machine.

### Task 1: `BoundedList` and the classifier gate (core)

**Depends on:** none | **Files:** `packages/core/src/rollback/types.ts`, `packages/core/src/rollback/io.ts`, `packages/core/src/rollback/index.ts`, `packages/core/src/rollback/classify.ts`, `packages/core/src/rollback/classify.test.ts`
**Skills:** `ts-type-guards` (reference), `ts-testing-types` (reference)

1. Apply the test changes:

`classify.test.ts` is the one core fixture that breaks on the new types: every `changedFiles` and `laterMerges` literal goes through the new `all(...)` helper.

_The exact diff is in the commit named at the end of this task._

2. Run `cd $WT/packages/core && npx vitest run src/rollback/classify.test.ts`. Expect failures: the old classifier reads `changedFiles.length` on a `BoundedList`.
3. Apply the source changes:

_The exact diff is in the commit named at the end of this task._

4. Run `cd $WT/packages/core && npx vitest run src/rollback/classify.test.ts`. Expect 17 passing.
5. `cd $WT/packages/core && npx tsc --noEmit && npx eslint src/rollback`
6. Rebuild core, which cli consumes as built `dist`: `cd $WT && pnpm --filter @harness-engineering/core build`. Until Task 2 is done, cli does not typecheck against it.

**No commit.** cli is broken between this task and the next, so Task 2 commits both.

### Task 2: the rollback adapter reads every later merge and every file (cli)

**Depends on:** Task 1 | **Files:** `packages/cli/src/github/pr-files.ts`, `packages/cli/src/rollback/io.ts`, `packages/cli/tests/rollback/io-bounded.test.ts`, `packages/cli/tests/rollback/io-cov544b.test.ts`, `packages/cli/tests/commands/rollback.test.ts`, `packages/cli/tests/commands/json-result-channel.test.ts`
**Skills:** `ts-type-guards` (reference)

1. Apply the test changes:

Existing fixtures that break on the new types, all changed here:

- `io-cov544b.test.ts`: the `gh pr view` replies gain `changedFiles` and `url`. Its two `listLaterMerges` tests faked `gh pr list`, which is no longer called; `io-bounded.test.ts` covers both cases (target not merged; target and earlier merges left out).
- `commands/rollback.test.ts`: `fakeIo`.
- `json-result-channel.test.ts`: the mocked `createNodeRollbackIO`.

_The exact diff is in the commit named at the end of this task._

2. Run `cd $WT/packages/cli && npx vitest run tests/rollback/io-bounded.test.ts tests/rollback/io-cov544b.test.ts tests/rollback/io.test.ts tests/commands/rollback.test.ts tests/commands/json-result-channel.test.ts`. Expect every test in `io-bounded.test.ts` and the two `resolveTarget` tests in `io-cov544b.test.ts` to fail.
3. Apply the source changes:

_The exact diff is in the commit named at the end of this task._

4. Run `cd $WT/packages/cli && npx vitest run tests/rollback/io-bounded.test.ts tests/rollback/io-cov544b.test.ts tests/rollback/io.test.ts tests/commands/rollback.test.ts tests/commands/json-result-channel.test.ts`. Expect all passing (11 in `io-bounded.test.ts`).
5. `cd $WT/packages/cli && npx tsc --noEmit && npx eslint src/rollback/io.ts src/github`
6. Live check, read-only, needs network. The query has not been run against the platform (see Uncertainties). From `$WT`:

   ```bash
   npx tsx -e "import { createNodeRollbackIO } from './packages/cli/src/rollback/io.ts'; const io = createNodeRollbackIO(); (async () => { const t = await io.resolveTarget(2491); console.log(t.changedFiles.complete, t.changedFiles.items.length); const l = await io.listLaterMerges(2491); console.log(l.complete, l.items.length, l.complete ? '' : l.reason); })()"
   ```

   Expect `true 223` on the first line, and either `true` with a count or `false` with the cap named on the second. If there is no network, record the check as not run in the handoff; do not call it passed.

7. Run `harness validate` and `check-arch` (commands above); no issue that is not in the baseline.

Commit Tasks 1 and 2: `fix(rollback): block when a remote list was not read to its end`

### Task 3: the sweep says when its lookup was cut off or failed (cli)

**Depends on:** Task 2 | **Files:** `packages/cli/src/rollback/sweep.ts`, `packages/cli/src/commands/rollback.ts`, `packages/cli/tests/rollback/sweep.test.ts`, `packages/cli/tests/commands/rollback.test.ts`
**Skills:** `ts-type-guards` (reference)

1. Apply the test changes:

`sweep.test.ts` breaks on `PrResolver` returning a `BoundedList<number>`: its resolver fakes go through `all(...)`, and the "degrades to []" test is replaced, because a failed lookup is no longer an empty window.

_The exact diff is in the commit named at the end of this task._

2. Run `cd $WT/packages/cli && npx vitest run tests/rollback/sweep.test.ts tests/commands/rollback.test.ts`. Expect failures in `runRollbackSweep`, `createPrResolver` and `summarizeSweepReport`.
3. Apply the source changes:

_The exact diff is in the commit named at the end of this task._

4. Run `cd $WT/packages/cli && npx vitest run tests/rollback/sweep.test.ts tests/commands/rollback.test.ts`. Expect all passing.
5. `cd $WT/packages/cli && npx tsc --noEmit && npx eslint src/rollback/sweep.ts src/commands/rollback.ts`
6. Run `harness validate` and `check-arch` (commands above); no issue that is not in the baseline.

Commit: `fix(rollback): report a sweep lookup that failed or hit its cap`

### Task 4: the open-revert lookup has an explicit limit and refuses when it fills (cli)

**Depends on:** Task 3 | **Files:** `packages/cli/src/rollback/compose.ts`, `packages/cli/src/commands/rollback.ts`, `packages/cli/tests/rollback/compose.test.ts`, `packages/cli/tests/commands/rollback-open-lookup.test.ts`, `packages/cli/tests/commands/rollback.test.ts`
**Skills:** `ts-type-guards` (reference)

1. Apply the test changes:

The `fakeGh` fixtures in `compose.test.ts` and `commands/rollback.test.ts` break on the new return type.

_The exact diff is in the commit named at the end of this task._

2. Run `cd $WT/packages/cli && npx vitest run tests/rollback/compose.test.ts tests/commands/rollback.test.ts tests/commands/rollback-open-lookup.test.ts`. Expect failures in all three files.
3. Apply the source changes:

_The exact diff is in the commit named at the end of this task._

4. Run `cd $WT/packages/cli && npx vitest run tests/rollback/compose.test.ts tests/commands/rollback.test.ts tests/commands/rollback-open-lookup.test.ts`, then `npx vitest run tests/rollback` in the same directory. Expect all passing.
5. `cd $WT/packages/cli && npx tsc --noEmit && npx eslint src/rollback src/commands/rollback.ts`
6. Run `harness validate` and `check-arch` (commands above); no issue that is not in the baseline.

Commit: `fix(rollback): do not open a revert PR that could be a duplicate`

### Task 5: page the milestones and the malware advisories (core)

**Depends on:** none | **Files:** `packages/core/src/roadmap/adapters/github-issues.ts`, `packages/core/src/security/osv-client.ts`, `packages/core/tests/roadmap/github-issues.test.ts`, `packages/core/tests/security/osv-client.test.ts`
**Skills:** none

1. Apply the test changes:

_The exact diff is in the commit named at the end of this task._

2. Run `cd $WT/packages/core && npx vitest run tests/roadmap/github-issues.test.ts tests/security/osv-client.test.ts`. Expect 3 failures: two milestone tests and the `MAL-*` test.
3. Apply the source changes:

_The exact diff is in the commit named at the end of this task._

4. Run `cd $WT/packages/core && npx vitest run tests/roadmap/github-issues.test.ts tests/security/osv-client.test.ts`. Expect 44 passing.
5. `cd $WT/packages/core && npx tsc --noEmit && npx eslint src/roadmap/adapters src/security/osv-client.ts`
6. Run `harness validate` and `check-arch` (commands above); no issue that is not in the baseline.

Commit: `fix(core): read every milestone and every malware advisory`

### Task 6: tracker search and Linear reads fail or page (core)

**Depends on:** none | **Files:** `packages/core/src/roadmap/tracker/adapters/github-http.ts`, `packages/core/src/roadmap/tracker/adapters/linear.ts`, `packages/core/src/roadmap/tracker/adapters/github-http.test.ts`, `packages/core/src/roadmap/tracker/adapters/linear.test.ts`
**Skills:** `ts-error-handling-types` (reference)

1. Apply the test changes:

The existing search test with `total_count: 2` and one item described a truncated reply, so its count becomes 1.

_The exact diff is in the commit named at the end of this task._

2. Run `cd $WT/packages/core && npx vitest run src/roadmap/tracker/adapters tests/roadmap/tracker`. Expect 6 failures: one search test and five Linear tests.
3. Apply the source changes:

_The exact diff is in the commit named at the end of this task._

4. Run `cd $WT/packages/core && npx vitest run src/roadmap/tracker/adapters tests/roadmap/tracker`. Expect all passing (one file is skipped on the baseline too).
5. `cd $WT/packages/core && npx tsc --noEmit && npx eslint src/roadmap/tracker/adapters`
6. Rebuild core: `cd $WT && pnpm --filter @harness-engineering/core build`.
7. Run `harness validate` and `check-arch` (commands above); no issue that is not in the baseline.

Commit: `fix(tracker): fail a truncated search and page Linear reads`

### Task 7: the open-PR check and holiday confidence say when they were cut off (orchestrator, signals)

**Depends on:** none | **Files:** `packages/orchestrator/src/core/pr-detector.ts`, `packages/signals/src/holiday-confidence.ts`, `packages/orchestrator/src/core/pr-detector.open-pr-limit.test.ts`, `packages/orchestrator/src/core/pr-detector.external-id-1857.test.ts`, `packages/signals/tests/holiday-confidence.test.ts`
**Skills:** none

1. Apply the test changes:

`pr-detector.external-id-1857.test.ts` pins the old 15-second timeout. 1,000 PR bodies take up to ten pages and pass Node's 1 MB default buffer; either limit would turn the check into "failed", which lets every candidate through.

_The exact diff is in the commit named at the end of this task._

2. Run `cd $WT/packages/orchestrator && npx vitest run src/core/pr-detector tests/orchestrator-pr-guard.test.ts`, then `cd $WT/packages/signals && npx vitest run tests/holiday-confidence.test.ts`. Expect 3 failures in orchestrator and 1 in signals.
3. Apply the source changes:

_The exact diff is in the commit named at the end of this task._

4. Run `cd $WT/packages/orchestrator && npx vitest run src/core/pr-detector tests/orchestrator-pr-guard.test.ts`, then `cd $WT/packages/signals && npx vitest run tests/holiday-confidence.test.ts`. Expect 41 and 14 passing.
5. `cd $WT/packages/orchestrator && npx tsc --noEmit && npx eslint src/core/pr-detector.ts`, then the same in `packages/signals` with `src/holiday-confidence.ts`
6. Run `harness validate` and `check-arch` (commands above); no issue that is not in the baseline.

Commit: `fix(orchestrator,signals): say when a PR list was cut off`

### Task 8: `clump-issues` says when the backlog filled its limit (cli)

**Depends on:** none | **Files:** `packages/cli/src/commands/fleet/clump-issues.ts`, `packages/cli/src/commands/fleet/clump-issues-truncation.test.ts`
**Skills:** none

1. Apply the test changes:

_The exact diff is in the commit named at the end of this task._

2. Run `cd $WT/packages/cli && npx vitest run src/commands/fleet/clump-issues src/commands/fleet/clump-dispatch`. Expect 2 failures, both in the new file.
3. Apply the source changes:

_The exact diff is in the commit named at the end of this task._

4. Run `cd $WT/packages/cli && npx vitest run src/commands/fleet/clump-issues src/commands/fleet/clump-dispatch`. Expect all passing.
5. `cd $WT/packages/cli && npx tsc --noEmit && npx eslint src/commands/fleet/clump-issues.ts`
6. Run `harness validate` and `check-arch` (commands above); no issue that is not in the baseline.

Commit: `fix(fleet): mark a clump set built from a cut-off backlog`

### Task 9: `attribute-failure` reads every changed file (cli)

**Depends on:** Task 2 (`github/pr-files.ts`) | **Files:** `packages/cli/src/ci/attribute-failure.ts`, `packages/cli/tests/ci/attribute-failure.test.ts`
**Skills:** none

1. Apply the test changes:

_The exact diff is in the commit named at the end of this task._

2. Run `cd $WT/packages/cli && npx vitest run tests/ci/attribute-failure`. Expect 3 failures, all in the new "more than 100 changed files" block.
3. Apply the source changes:

_The exact diff is in the commit named at the end of this task._

4. Run `cd $WT/packages/cli && npx vitest run tests/ci/attribute-failure`. Expect all passing.
5. `cd $WT/packages/cli && npx tsc --noEmit && npx eslint src/ci/attribute-failure.ts`
6. Run `harness validate` and `check-arch` (commands above); no issue that is not in the baseline.

Commit: `fix(ci): do not excuse a failure on a partial changed-file list`

### Task 10: docs, changeset and the full check

**Depends on:** Tasks 1-9 | **Files:** `AGENTS.md`, `.changeset/bounded-remote-lists.md`, `docs/changes/bounded-remote-lists/proposal.md` | **Category:** integration
**Skills:** none

1. In `AGENTS.md`, in the "Post-Ship Rollback (circuit breaker)" paragraph, replace

   ```text
   revert **and** no dependent later merge; blast-radius
   ```

   with

   ```text
   revert **and** no dependent later merge; a list it could not read to its end (over 2,000 pull requests merged since the target, or fewer files listed than a pull request changed) is `blocked` with the reason, never revert-ready; blast-radius
   ```

2. Create `.changeset/bounded-remote-lists.md`:

```markdown
---
'@harness-engineering/core': minor
'@harness-engineering/cli': minor
'@harness-engineering/orchestrator': patch
'@harness-engineering/signals': patch
---

Remote lists that fill their limit are no longer read as complete. `harness rollback` finds every later merge (up to 2,000) and every changed file, and refuses with the reason when it could not read them all; `harness rollback sweep` says when its lookup failed or hit its cap, and why a pull request was not proposed. Roadmap sync resolves milestones past the first 100. Tracker search, Linear reads, the OSV malware check, `ci attribute-failure`, `holiday-confidence`, `fleet clump-issues` and the orchestrator's open-PR check read further, fail, or say that the list was cut off. In `@harness-engineering/core`, `ResolvedTarget.changedFiles`, `ClassifyInput.changedFiles`, `ClassifyInput.laterMerges` and `RollbackIO.listLaterMerges` now use the new `BoundedList` type.
```

3. In `docs/changes/bounded-remote-lists/proposal.md`, insert this row in the sweep table, above the `listNearbyRuns` row:

```markdown
| `core/security/osv-client.ts` `queryOsv` | first page | **Defect, fixed.** Paged by `next_page_token`. The first page holds at most 1,000 and can be empty, and "no `MAL-*` advisory" is a verdict |
```

4. Format (this pads the new row): `cd $WT && npx prettier --write AGENTS.md .changeset/bounded-remote-lists.md docs/changes/bounded-remote-lists/proposal.md`.
5. Rebuild: `cd $WT && pnpm --filter @harness-engineering/core build && pnpm --filter @harness-engineering/signals build && pnpm --filter @harness-engineering/orchestrator build && pnpm --filter @harness-engineering/cli build`.
6. Check the generated reference docs: `cd $WT && node scripts/generate-docs.mjs --check`. It passes on the baseline. If it reports a stale page, run `node scripts/generate-docs.mjs` and commit that page.
7. Run the suites, one package at a time: `npx vitest run` in `packages/signals`, `packages/core`, `packages/orchestrator`, then `npx vitest run tests/rollback tests/commands tests/ci src/commands/fleet` in `packages/cli`. Only the targeted files above were run while planning, so a failure here is new information: compare it with the starting commit before changing anything.
8. Check that shipped code cites no issue or PR number: `cd $WT && git diff 1bbf7d024 -- 'packages/*/src/**' | grep -E '^\+.*[^&$]#[0-9]{3,}'` prints nothing but the test fixtures, if anything.
9. Run `harness validate`, `check-arch` and `harness check-deps`; no issue that is not in the baseline.

Commit: `docs(rollback): say that an incomplete read blocks a revert`
