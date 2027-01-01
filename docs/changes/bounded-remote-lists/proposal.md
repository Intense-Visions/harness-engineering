# Bounded remote lists say when they were cut off

**Keywords:** rollback, pagination, truncation, abstention, pull-request-files, milestones, tracker-adapter

## Overview

Several commands read a remote list with a fixed limit and treat what comes back as the whole list. When the list is longer than the limit, nothing says so, and the command goes on to a verdict. The worst case is `harness rollback`: it looks for later merges that touch the same files, reads at most 100 merged pull requests, and proposes a revert as "clean revert with no dependent later merge" when the dependent merge was simply not read.

The rule, already used elsewhere in this repository (the main-branch health alarm and the `#1532` fail-the-leaf fetches in the tracker client): **a list that fills its limit is an abstention, never a pass.**

### Goals

- **G1.** `harness rollback` finds a dependent later merge wherever it is in the list, and refuses, with the reason, when it could not read everything it needs.
- **G2.** The roadmap sync adapter resolves every milestone of the repository.
- **G3.** Every other remote list call in `packages/*/src` and `scripts/` has a recorded verdict, and the ones whose truncation produces a wrong verdict are fixed.

### Non-goals

- Local lists, and limits a person passes to see fewer rows (`usage --limit`, `adoption --limit`).
- Paging the graph connectors. They feed search and context, not a verdict; they are listed under "Left for later".
- `.github/workflows/*.yml` list calls. Three exist; all are recorded in the sweep.

## Evidence

Measured against this repository on 2026-12-31:

- Pull request 2491 changed 223 files. `gh pr view --json files` and `gh pr list --json files` both return 100 of them. `changedFiles` returns 223. So the changed-file list of one pull request is cut at 100 with no marker, on the **target** and on every **later merge**. Six of the last 300 merged pull requests are over that line.
- `repos/{owner}/{repo}/pulls/2491/files`, paginated, returns all 223. The platform documents a maximum of 3,000 files for that endpoint.
- `gh pr list` orders by creation. A pull request opened long ago and merged today is at the end of that order, so "stop when older than the target" is wrong on it.
- GraphQL `pullRequests(states: MERGED, orderBy: {field: UPDATED_AT, direction: DESC})` is safe to stop on: merging updates a pull request, so `updatedAt >= mergedAt` always holds, and once a page reaches a pull request last updated before the target merged, nothing after it can have merged later. 100 of 100 sampled nodes satisfy it. One page with files costs 1 rate-limit point and about 7 seconds.
- `GET /search/issues` returns `total_count: 6909` and no `rel="next"` on page 10: the search API serves 1,000 results and then looks finished.

## Assumptions

- `gh` is authenticated for the repository, as the command already requires.
- A pull request's `mergedAt` is an ISO-8601 UTC timestamp, so string comparison is order-preserving.
- Dependency stays "touches the same file path". Renames, and commits pushed straight to the default branch, are not covered today and are not covered by this change; the clean-revert check still sees their content.

## Decisions made

Every decision below is a default taken under the operator's standing instruction.

- **D1. Completeness is in the type.** A bounded read returns `BoundedList<T>`: `{ complete: true, items }` or `{ complete: false, items, reason }`. A `gh` failure is not an incomplete list: it throws, as today, except in the sweep lookup (D6). The flag sits beside `items`, and a type-checked value without it does not compile; reading `items` without checking the flag still does, so each reader is tested. Rejected: an optional `truncated?: boolean`, which a caller can ignore silently, the defect itself.
- **D2. Walk by update time over GraphQL, stop at the target's merge time.** Rejected: `gh pr list` with a bigger limit (creation order, whole history every time); `merged:>=` search (stops at 1,000 results, and the index lags behind a recent merge); `git log mergeSha..HEAD` (complete and local, but needs full history, a checkout of the right branch and a commit-to-pull-request mapping, and replaces the contract the issue asks to repair).
- **D3. A hard cap stays: 20 pages, 2,000 pull requests.** A target older than that is refused as "could not read everything", not walked for minutes. The refusal names the cap.
- **D4. Files over the inline 100 are read from the paginated REST list**, only for the target and for later merges whose `changedFiles` exceeds the files returned. If the list is still shorter than `changedFiles` (the 3,000 limit), the read is incomplete.
- **D5. An incomplete read blocks.** `action: 'blocked'`, `revertReady: false`, and a reason that says what was cut off. It is the dependency gate that could not be cleared, and `blocked` is that gate's outcome. A dependent found in a partial list is reported as well. A conflicting revert still wins as `skipped`.
- **D6. The sweep keeps its cap of 100 pull requests per crossing, and says when it is reached.** Each forwarded pull request costs an evaluation and may open a revert pull request, so raising it is not a repair. A failed lookup is reported as a failed lookup, not as "no PRs in window". The sweep line also prints the reason for each pull request that was not proposed, since the scheduled run is where the refusal is read.
- **D7. Fix the sites where truncation makes a verdict wrong; list the rest.** The sweep found more than eight defects.
- **D8. `BoundedList` lives in the rollback module.** It has one consumer family. The tracker adapters already have `TruncatedFetchError` and return `Result`, so they fail the read instead.
- **D9. The milestone walk has no cap.** It ends on a short page, like `fetchAllTickets` in the same class. A failed walk is not taken as complete, so one bad response does not make milestones look absent for the rest of the run.
- **D10. A failed open-revert lookup stops the evaluation.** It used to read as "no existing revert pull request", so a failure could open a duplicate. It now throws, as a failed target lookup already does, and that ends a sweep.

## Sweep

| Call                                                                            | Bound                           | Verdict                                                                                                                                                                     |
| ------------------------------------------------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cli/rollback/io.ts` `listLaterMerges`                                          | 100, creation order             | **Defect, fixed.** Paged by update time; capped at 2,000 and says so                                                                                                        |
| `cli/rollback/io.ts` `resolveTarget` files                                      | 100 inline                      | **Defect, fixed.** Paged when over 100; incomplete past the platform maximum                                                                                                |
| `cli/rollback/sweep.ts` `createPrResolver`                                      | 100                             | **Defect, fixed.** Capped and says so                                                                                                                                       |
| `cli/commands/rollback.ts` `findOpenRevertPrNodes`                              | 30 (the `gh` default, implicit) | **Defect, fixed.** 1,000; refuses to open a pull request if that fills without a match, since it could be a duplicate                                                       |
| `core/roadmap/adapters/github-issues.ts` `loadMilestones`                       | 100                             | **Defect, fixed.** Paged                                                                                                                                                    |
| `core/roadmap/tracker/adapters/github-http.ts` `search`                         | 1,000 (API)                     | **Defect, fixed.** Throws `TruncatedFetchError` when fewer items than `total_count` arrive                                                                                  |
| `core/roadmap/tracker/adapters/linear.ts` `fetchAll`, `fetchHistory`            | 250                             | **Defect, fixed.** Paged by cursor                                                                                                                                          |
| `orchestrator/core/pr-detector.ts` `fetchOpenPRClosures`                        | 200                             | **Defect, fixed.** 1,000, and a warning when filled; the closures found are still used                                                                                      |
| `signals/holiday-confidence.ts` `fetchMergedPrs`                                | 500                             | **Defect, fixed.** Capped and says so in `notes` and `detail`                                                                                                               |
| `cli/commands/fleet/clump-issues.ts` `readBacklog`                              | `--limit`, default 1,000        | **Defect, fixed.** Warns on stderr and sets `truncated` in the JSON when filled                                                                                             |
| `cli/ci/attribute-failure.ts` changed files of the pull request                 | 100 inline                      | **Defect, fixed.** Paged when over 100; a list still short fails the command, because "the pull request did not touch this test" is what excuses a failure as environmental |
| `core/security/osv-client.ts` `queryOsv`                                        | first page                      | **Defect, fixed.** Paged by `next_page_token`. A page can be empty and still name a next one, and "no `MAL-*` advisory" is a verdict                                        |
| `cli/ci/attribute-failure.ts` `listNearbyRuns`                                  | 5 pages, newest first           | Defect, left: past 500 runs in the window the nearest may be missed                                                                                                         |
| `cli/ci/attribute-failure.ts` `listRunJobs`                                     | 100                             | Defect, left: a run with more than 100 jobs may hide the matching job                                                                                                       |
| `cli/ci/attribute-failure.ts` `statusCheckRollup` of the pull request           | inline                          | Left. It picks which failing checks to attribute, so the verdict covers only the checks `gh` returned; no cut-off was observed                                              |
| `graph/connectors/SlackConnector.ts` history, replies                           | API default page                | Defect, left: older messages are not ingested and nothing says so                                                                                                           |
| `graph/connectors/JiraConnector.ts` `fetchComments`                             | server default                  | Defect, left: depends on the server's page size                                                                                                                             |
| `graph/connectors/MiroConnector.ts` board items                                 | API default page                | Defect, left: items past the first page are not ingested                                                                                                                    |
| `signals/providers/pr-review.ts` `fetchPrList`                                  | 500                             | Capped and says so                                                                                                                                                          |
| the inline `reviews` of those two PR lists                                      | 100 per PR                      | Left. The review marker of a PR with more than 100 reviews could be missed; the most on any of the last 300 merged PRs here is 3                                            |
| `core/roadmap/adapters/github-issues.ts` `fetchAllTickets`, `fetchComments`     | 100 a page                      | Paged                                                                                                                                                                       |
| `core/roadmap/tracker/adapters/github-issues.ts` `fetchAll`, `fetchHistory`     | 100 a page                      | Paged, fails on a cut-off page                                                                                                                                              |
| `core/roadmap/tracker/adapters/linear.ts` team states, user lookup              | 50 (API default)                | Complete in practice: workflow states of one team; first exact match                                                                                                        |
| `core/roadmap/tracker/adapters/waypoint-http.ts` `listItems`, `listEvidence`    | none sent                       | Complete by that API's contract; `limit` is the caller's                                                                                                                    |
| `core/comprehension/public-outposts.ts` `fetchPublicOutposts`                   | none sent                       | Complete by that API's contract; no verdict reads it                                                                                                                        |
| `cli/github/pr.ts` comments                                                     | 100 a page                      | Paged (`--paginate`)                                                                                                                                                        |
| `graph/connectors/ConfluenceConnector.ts` pages                                 | 25 a page                       | Paged (`_links.next`)                                                                                                                                                       |
| `graph/connectors/JiraConnector.ts` issues                                      | 50 a page                       | Paged (`total`)                                                                                                                                                             |
| `graph/connectors/CIConnector.ts` runs                                          | `maxRuns`, default 10           | Most recent N by design                                                                                                                                                     |
| `cli/copy-craft/extract/pr-descriptions.ts`                                     | caller's limit                  | Sample by design                                                                                                                                                            |
| `cli/registry/npm-client.ts` skill search                                       | 20                              | Best 20 matches by design                                                                                                                                                   |
| `graph/connectors/FigmaConnector.ts`, `local-models/huggingface/client.ts`      | none sent, caller's limit       | Complete: one document per file; the caller chooses the limit                                                                                                               |
| `local-models/ranker/benchmarks/sources.ts`                                     | 100                             | Top 100 by downloads by design                                                                                                                                              |
| `burn/pr-linkage.ts` closing references of one issue                            | inline                          | Complete in practice: pull requests that close one issue                                                                                                                    |
| `orchestrator/core/pr-detector.ts` `branchHasPullRequest`, `hasOpenPRFor…`      | 30                              | Complete: only "more than zero" is read                                                                                                                                     |
| `orchestrator/workspace/manager.ts`, `maintenance/pr-manager.ts` by head branch | 30                              | Complete: one open pull request per head branch                                                                                                                             |
| `scripts/main-health-check.mjs` `fetchRuns`                                     | `lookback`                      | Most recent N by design; abstains when too few are decisive                                                                                                                 |
| `scripts/main-health-check.mjs`, `scripts/audit-alarm.mjs` open alarm issue     | 10                              | Complete in practice: the upsert keeps one open issue per label                                                                                                             |
| `.github/workflows/ci.yml` stale refresh sweep                                  | 100 open                        | Outside scope; a later run picks up what one missed                                                                                                                         |
| `.github/workflows/roadmap-auto-done.yml` closing issues                        | 50                              | Outside scope; one pull request closing over 50 issues                                                                                                                      |
| `.github/workflows/snapshot.yml` open snapshot pull request                     | 30 (the `gh` default, implicit) | Outside scope, a defect: with more than 30 newer pull requests open it can miss the waiting one and open a second                                                           |

## Technical design

### Core: `packages/core/src/rollback/`

```ts
/** A remote list and whether it is the whole list. */
export type BoundedList<T> =
  | { complete: true; items: T[] }
  | { complete: false; items: T[]; reason: string };
```

- `ResolvedTarget.changedFiles` and `ClassifyInput.changedFiles` become `BoundedList<string>`; `RollbackIO.listLaterMerges` and `ClassifyInput.laterMerges` become `BoundedList<LaterMerge>`. `LaterMerge` itself is unchanged: an unreadable file list of one later merge makes the whole list incomplete, with the pull request named in the reason.
- `classifyRevert` gate order: no changed files (on a complete list) → not merged → conflict (`skipped`) → dependent merge or incomplete read (`blocked`, every applicable reason) → ready. `RollbackDecision` does not change shape.

### CLI: `packages/cli/src/rollback/io.ts`

- `resolveTarget` adds `changedFiles,url` to its `gh pr view` fields and completes the file list when `files.length < changedFiles`.
- `listLaterMerges` reads the target's `mergedAt` and `url`; host, owner and name come from the URL so `gh api` asks the same repository `gh pr view` resolved, on GitHub Enterprise too. It walks GraphQL pages until a node's `updatedAt` is before the target's `mergedAt`, the pages end, or 20 pages are read.
- A pull request that is updated while the walk is running moves to the front, past the page already read. When the walk took more than one page, the list is read again from the front, back to the newest `updatedAt` the walk began with, and merged in by number.
- A `gh` failure still throws, as today. It is never turned into an empty list.
- `maxBuffer` is raised for these calls: 100 pull requests with 100 paths each can pass the 1 MB default.

### Other sites

As described in the sweep table. `GitHubHttp.search` compares the items it collected with the last `total_count`. Linear pages with `pageInfo { hasNextPage endCursor }` and `after`; a page that claims a next page without a cursor fails the read. The OSV walk gives up after 100 pages. When it is cut off, an advisory already read still counts as malware and is not cached; without one the check fails as it does for any network error. The holiday-confidence note is added only when the row count reaches the cap.

## Integration points

- **Entry points:** none new. `harness rollback evaluate`, `harness rollback sweep`, `harness roadmap sync`, `harness holiday-confidence` and `harness fleet clump-issues` change behaviour.
- **Registrations required:** `BoundedList` exported from `packages/core/src/rollback/index.ts`; reference docs regenerated if they list it.
- **Documentation updates:** the Post-Ship Rollback paragraph in `AGENTS.md`; a changeset for `core`, `cli`, `orchestrator` and `signals`.
- **Architectural decisions:** none. The rule is not new; this applies it.
- **Knowledge impact:** `docs/knowledge/cli/pre-launch-osv-guard.md` says what a partly read answer means.

## Success criteria

1. (G1) Given more than 100 later merges with the dependent one past the first page, `listLaterMerges` returns it and `classifyRevert` blocks on it.
2. (G1) Given a pull request created before every other and merged after the target, or in the same second, it is found; given an old pull request merged before the target but updated since, it is not reported and does not stop the walk.
3. (G1) Given a walk that reaches the page cap, the decision is `blocked`, not revert-ready, and the reason names the cap.
4. (G1) Given a later merge or a target with more than 100 changed files, the files past 100 take part in the check; given a file list that stays shorter than `changedFiles`, the decision is `blocked` with that pull request named.
5. (G1) A sweep whose lookup fills its cap, or fails, says so in its summary line.
6. (G1) The open-revert lookup passes an explicit limit, and does not open a pull request when that limit fills without a match.
7. (G2) A milestone on the second page resolves to its number and no milestone is created.
8. (G3) The remaining fixed rows each have a test with a list longer than the old limit.
9. (G3) Every remote list call in `packages/*/src` and `scripts/` is in the sweep table.

## Implementation order

### Phase 1: Bounded remote lists

<!-- complexity: medium -->

One phase: rollback core types and classifier, the rollback adapter, sweep and lookup, the milestone walk, then the remaining fixed rows, each test-first; then docs and the changeset.

## Left for later

The rows marked "Defect, left". Each loses evidence or coverage rather than reporting a wrong verdict: fewer runs or jobs can only move `attribute-failure` toward `inconclusive`, which is its abstention, and a connector ingests less.

Also left:

- The tracker search check compares counts, so a result that moves between pages during the read can offset a missing one.
- The rollback breadcrumb records `blocked` without saying whether an incomplete read or a dependent merge caused it.
- A sweep that stops on a failed evaluation does not print the line for the pull requests it already handled. Their breadcrumbs are written.
- A sweep walks the later merges again for each pull request it forwards. A window of 100 pull requests can take over an hour, and a failed page ends the sweep. Reading the list once per sweep would fix both.
- The open-revert lookup matches any mention of the pull request's number, so a revert of another pull request that mentions it can suppress the proposal, as before.
- When a milestone page cannot be read, the ticket is created without its milestone, as before.
- The rollback and issue-fleet skills do not describe the new refusal reason or the `truncated` field.
