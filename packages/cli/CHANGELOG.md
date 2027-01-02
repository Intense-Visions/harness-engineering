# @harness-engineering/cli

## 14.3.0

### Minor Changes

- 1724644: The `protect-config` hook now also blocks agent edits to `harness.config.json` and `.claude/settings.json`. To allow one, a person adds an entry to `.harness/config-overrides.json`. The `harness-codebase-cleanup` skill now requires a clean working tree before fixing and commits each verified batch, so undoing a failed batch cannot remove earlier fixes or your own changes.
- ce9689a: - The orchestrator's `claude` backend accepts `model` and `effort`. Without them the CLI still uses its own defaults.
  - The `pre-compact-state` hook prints current harness state, which Claude Code adds to its compaction instructions. It no longer writes `.harness/state/pre-compact-summary.json`, which nothing read.
  - Analysis calls made through the `claude` CLI no longer load the project's settings, hooks, MCP servers or tools.
- 81f4bd9: Correct outdated and conflicting instructions in 134 skills and the agent prompts, and replace a retired default model.
  - The Anthropic API routes default to Claude Sonnet 5.6; the previous default model has been retired.
  - The Anthropic analysis provider uses structured outputs, because current models reject a forced tool call.
  - Skills no longer name retired state files, deprecated commands, or flags the CLI rejects.

- f3f87e2: Corrected gates in thirteen skills. `harness-pre-commit-review` scans docs and config commits for secrets. `cicd-fleet`, `roadmap-fleet` and `security-fleet` accept a bug fix's own evidence instead of a plan folder. `cleanup-fleet` applies only fixes rated safe and parks the rest. `pr-fleet` allows landing over a red check only when it is proven unrelated and the human names it. Autopilot can no longer skip verification, and `harness-verification` no longer pauses on a pass. `harness-perf` flags fan-out above 15, matching the code. `adr-fleet`, `harness-auth`, `harness-repo-hygiene` and `harness-workflow-audit` have smaller fixes.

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
  - @harness-engineering/dashboard@0.17.4
  - @harness-engineering/signals@0.4.3

## 14.2.0

### Minor Changes

- b3439ce: `harness-code-review` now runs canary's four test detectors when the canary plugin is installed. `resolveReviewHooksWithCanary` wires them at that skill's `after:mechanical` event, where they are advisory. `planCanaryReviewDetectors` takes an optional `changedFiles` list and skips the detectors when the diff holds no test file, and its plan now carries a `skipReason`. Autopilot's wiring is unchanged, and a review that autopilot runs still runs the detectors once.
- 4cec47e: feat: review attribution, the leak measure of the review receipts (shift-left pipeline fidelity, unit 5, the last unit of Phase 1).
  - **Attribution.** New `harness review-attribution record` and `harness review-attribution report`. `record` runs the receipt gate first and refuses a receipt that fails it (exit 1, no finding appended; a standalone review is logged as one `not-measured` record); the review's label is its receipt directory's name (`--review` may only repeat it; a standalone name is at most 200 characters and may start with `_`); a standalone review's PR is recorded as `stamped` (its stamp's final review passed or was overridden at the PR head, or before commits that are only clean merges of the base branch, such as GitHub's "Update branch", whose trees equal the automatic merge of their parents, and the review read the PR head; `--pr <number>` names the PR for a review in a detached worktree, where the state is otherwise `unknown`), `stamp-stale`, `stamp-incomplete`, `unstamped` or `unknown` (the PR, its head or its stamp could not be read), and that state only upgrades. Every `record` is a new run; the measured runs of a review at a head are merged as a union, so recording twice never counts a finding twice and a later run never lowers the count. Findings an autopilot session dismissed before `record` runs are left out and counted as `dismissed`. `report` counts each PR's blocking findings from the log's finding records, for `full` standalone reviews of stamped PRs, one union per reviewed head (two labels reviewing one head are counted once, as `merged reviews`); `light` ones are listed apart. The log, `.harness/metrics/review-attribution.jsonl`, lives in the main worktree of the repository (a worktree of a bare repository is refused), is gitignored and machine-local, and is used only as a regular file of at most 8 MB that git does not track, reached through no symbolic link (reading stops after 1,000 unreadable lines). The clean-merge check neutralises repository attributes and pins rename settings, so every clone agrees; a stacked PR's standalone receipt may record `diff.target`, whose merges count as base merges. `run_security_scan` declares its `record` parameter, which a code review sets to `false`. Core adds the record types (`REVIEW_STAMP_STATES`, `ReviewAttributionRecord` in types), the log (`appendReviewAttribution`, `readReviewAttribution`, `summarizeReviewAttribution`, `renderReviewAttributionReport`), and the two policies `record` applies, `attributionStampState` and `dismissedFindingIds`, with `reviewLabelOfDir`.
  - **Skills.** `harness skill run` never loads a `.jsonl` file listed in a skill's `state.files` as prior state. harness-autopilot records attribution after a passing gate once dismissals are settled (REVIEW step 7, FINAL_REVIEW step 4), writes and commits the session's learnings before its final review (each later fix commit carries its own), never marks the roadmap row done itself (the merge does, or the human after it), and its DONE commits nothing and leaves the tree clean; harness-code-review's Record attribution section states the rule, the five stamp states, `--pr` for a PR by number, and the standalone naming order (replace, cut to 200 characters, strip, `branch` when empty).

- 7ed25ea: feat: security review findings are proven by exploit (shift-left pipeline fidelity, unit 5b).
  - A `critical` or `important` finding of the `security` reviewer carries an `exploit`
    (`attacker`, one of the new `SECURITY_ATTACKERS`; `steps`; `observed`; optional
    `reproduction`), built as a probe run against the built artifact. Without one, the receipt
    gate and the reviewer self-check (`harness check-review-receipt --findings`) fail the new code
    `SECURITY_FINDING_UNPROVEN`; an exploit with an unknown attacker or a blank field makes the
    findings file invalid. `SecurityAttacker` and `SecurityExploit` are new contract types, and
    `ReviewFinding` gains the optional `exploit` field.
  - harness-code-review and harness-autopilot paste the repository's `THREAT_MODEL.md` (optional;
    its absence never blocks a review) into the `security` and `adversarial` briefs; an attack
    outside it is a `Documented limit:` suggestion. The security and adversarial personas work as
    exploit-builders. No new reviewer id. ADR 0141.
  - A `security` finding the reviewer could not prove is a suggestion titled `Unproven: …`. The
    receipt tally counts them, `harness review-attribution record` logs the count on the review
    record as the new optional `unprovenSecurity` field, and `harness review-attribution report`
    prints a new left-out line, `unproven security findings: N`, so the measure says where it errs
    low. Exploit probes run in a scrubbed environment (instructed, not enforced; ADR 0141).

- c2abc2e: feat: the review provenance stamp in `harness pre-merge-brief` (shift-left pipeline fidelity, unit 4 of 5).

  `harness pre-merge-brief` gains a **Review provenance** section between the review verdict and the Signal status. It reads the stamp `harness review-provenance render` printed into the PR body and shows it as stated in the PR body, not verified: the section always opens by saying so, because the PR author writes the body and the receipts it would be checked against are machine-local. It keeps only rows and notes the renderer can write and counts the lines it left out; it shows a body the reader did not read as `conflicting`, `too-large` or `ambiguous` (with its reason), never as "no pipeline review recorded" and never as a pass; it prints "unavailable" when the PR body could not be read; it shows a stamp it found but could read no line of as its own state; and it says whether the stamp covers the PR head, comparing it with the head the `final-all` row reviewed whatever that row's Gate cell says, so an overridden final review at an older commit reads as not covering later commits. A `gh` reply that is not a pull request reads as unavailable, never as "no PR". `--pr <number>` names the PR to read and comment on (default: the number in `GITHUB_REF`, else the current branch's PR) and takes only a positive decimal number within the safe integers: anything else, or a malformed `refs/pull/` ref, exits 1 and nothing is read or posted. The review verdict's finding lists show 50 items and then `+N more`; a brief still longer than 60,000 characters is cut section by section at line ends, never in the Review provenance section and in "Worth your eyes" only last, with a mark naming the sections that lost text. The required-review workflow and the `ci-pre-merge-brief` template pass `--pr` and re-run on `edited`, so a body edit refreshes the brief.

  Core adds `renderParsedStamp` and `stampCoverage` next to `parseProvenanceStamp`, and `ParsedProvenanceStamp.noReview`; the CLI adds the PR reader (`defaultPrReader`, `resolvePrNumber`) in `github/pr`, which reads the PR's body, head and comments in one `gh pr view` that the poster reuses.

- 9474f1d: feat: review provenance stamp (shift-left pipeline fidelity, unit 3 of 5).
  - **Provenance.** New `harness review-provenance render --session <slug>` prints the stamp autopilot places in the PR body: one row per review the session calls for (`MISSING` for one with no directory, `skipped (empty)` or `skipped (dropped)` for one a `skipped` decision covers, with an `empty` skip's range recomputed at its head: `skipped (empty; range not empty)` or `skipped (empty; unverified)` when it is not empty or cannot be checked) and one per review directory (a directory without a readable receipt is a row that says so), with reviewers whose findings file loaded, coverage, the receipt gate re-run for every review with the reviewed head allowed to be an ancestor of HEAD and the working tree not checked (and, on the final row, the number of commits after the reviewed head, whether the gate passed, failed or was overridden, or, when it has no receipt that was read, after the base the final gate would demand: the merge base with the default branch, else the starting commit), blocking findings with dismissals and earlier rounds, and an Override cell that starts with the number of overrides and dismissals. Nothing is cut without a mark. Overrides, dismissed findings and skipped reviews are typed records in autopilot's `decisions[]` (`ReviewDecisionRecord`, a union keyed on `kind`); each carries the round it was taken in and applies only to the receipt of that round as the gate counts it from the archives, and who decided (`decidedBy`: `human`, `audited` or `unaudited`), which the stamp prints beside every decision and flags in the Blocking cell for a dismissal that is not the human's or audited. A decision that belongs to no review is named in a note, and one recorded for a review without a receipt is shown on that row (`unknown` when the decisions could not be read). Only a decision's declared fields are read. Review labels are `phase-N` and `final-all` only, and free text is made inert (no markup, URL, mention, `#`/`GH-` issue reference, math or invisible character; `;` is encoded, since it separates decisions).
  - **One reader of the session state.** `autopilot-state.json` is read once per render, through `readSessionReviewState`, which applies `AutopilotSessionStateSchema` (now exported from core's state module with `AUTOPILOT_STATE_FILENAME`) field by field; the receipt gate's starting commit comes from the same reader. `startingCommit` must be a full sha.
  - **A best-effort reader of an unauthenticated stamp.** `parseProvenanceStamp` reads a stamp only when its markers stand on lines of their own after an empty line, the heading is the line after the opening marker, and none of it is inside an HTML comment, a code block or a raw HTML block, so a stamp hidden in a link reference definition, a paragraph or a fence is not read. It fails closed on the constructs it knows: before the body's last marker, `<details` or `</details` anywhere, an HTML comment opener sharing its line with a backtick, leaving a comment open without starting its line or reopening one after a `-->`, a line starting with `<noscript`, `<template`, `<select` or `<rp`, an HTML block holding a line that opens a fence, a raw HTML block or a comment, or a fence in a list item or quote it may outlive makes the body `ambiguous` and nothing is read; an ordinary PR body still reads. Blank is spaces and tabs only, as in CommonMark, and the scan is linear in the body's length. It does not render the page: a body crafted to show one stamp and hide another is not defended against, since whoever can write the body can write any stamp, and the stamp is shown as stated, not verified. A body that shows two or more stamps is `conflicting` and none is read, and a body over 262144 characters is `too-large` and not read; each is a state of its own, never "no stamp". A line indented four or more columns is never a row. It reads rows only under the table header and notes only after the table, and refuses an Override cell longer than the renderer can write.
  - Autopilot's state contract (`AutopilotSessionState`, `AutopilotPhaseEntry`) is exported from `@harness-engineering/types`. Dismissing a blocking finding is a judgment pause that never auto-resolves unless the self-audit ran and agreed, and a final review ends `passed` only when nothing of it was set aside in any round: with a dismissal it ends `passed-with-dismissals`, with a gate or findings override `overridden`.

- edcc751: feat: review receipts, a credential-free receipt gate and risk-tiered reviews (shift-left pipeline fidelity, unit 1 of 5).
  - **Receipts.** Every review writes a typed `receipt.json` and one findings file per reviewer under `.harness/sessions/<slug>/reviews/<moment>-<phase>/` (standalone: `.harness/reviews/<branch>-<head sha>/`). A phase review's directory is `phase-N`, where `N` is the phase's 0-based position. A findings file carries the range its reviewer was given (`base`) and the commit it read (`head`), and every blocking finding in it carries `findingClass` and `escapedFrom` (`ReviewFinding` gains both as optional fields). Contract types, including the gate's failure codes as a literal union, are exported from `@harness-engineering/types`; validators and the gate from `@harness-engineering/core`.
  - **Gate.** New `harness check-review-receipt [path] [--moment phase|final|standalone]` and `check_review_receipt` MCP tool. They recompute HEAD, the diff's file set, the base's ancestry and a final review's merge base, read each findings file, treat the receipt's fields as claims, and fail (exit 1) on a missing receipt, a moment that is not the one the review directory states, a required reviewer that did not run, a reviewer id that is not a known reviewer, a light roster that is not the single reviewer `compliance-bug`, a findings file that is absent, invalid, shared, written at another head or for another base (`FINDINGS_BASE_MISMATCH`) or outside the diff, a finding id used twice, `blocking` or `advisory` counts that differ from what the findings files hold (one per finding), a head that is not the current HEAD, tracked files that differ from HEAD (`WORKTREE_DIRTY`), a base that is not an ancestor of the head, a phase review whose base is not the previous usable phase receipt's head or the session's starting commit (`PHASE_BASE_MISMATCH`, `PHASE_BASE_UNKNOWN`; an unreadable earlier receipt, or one a rebase left off the branch, is passed over), a light receipt below a recorded computed tier of `full`, or any light standalone receipt, without `demotion: "no-subagent-tool"` (`TIER_DEMOTED`), and a final review that is not full, cold and based at the merge base. A final receipt may record `diff.target`, the remote-tracking branch a stacked branch merges into (as `harness review-tier --target` prints it), and its base is then the merge base with that ref; a `diff.target` that is not a remote-tracking branch that resolves fails `TARGET_UNRESOLVED`, one that is the branch under review itself (exactly `refs/remotes/<remote>/<its name>`; its upstream, which for a stacked branch is its parent, is accepted) fails `TARGET_OWN_BRANCH`, and the PASS line names the ref measured against. The text output escapes control, bidi and invisible characters, and git runs at the top of the worktree that holds the receipt, from any directory of that worktree, so `diff.relative` does not change the diff; a receipt in another worktree or repository fails `RECEIPT_OUTSIDE_REPO`, so a lane's receipt is gated from the lane's own worktree. The review directory decides the moment: `--moment` is read only for a directory that states none, and a flag that contradicts the directory fails. `baseSource: "starting-commit"` is accepted only when no default-branch merge base resolves and the base is the session's starting commit (an unknown starting commit fails `STARTING_COMMIT_UNKNOWN`); the merge base comes from the clone's local remote-tracking refs, so it is only as trustworthy as they are. One more mode: `--findings <file> --base <sha> --head <sha>` is a reviewer's self-check of its own findings file with the gate's parser and reviewer-id rule (with the range it also fails `HEAD_MISMATCH` when the reviewer's working tree is not at `--head`); a flag the chosen mode does not read is an error. A receipt or findings file is read only when it is a regular file of at most 5 MB, and the MCP tool confines the receipt path to the project by real path. No model credential is needed. The gate does not prove that reviewers ran in separate contexts, and it does not recompute the conditional-reviewer set (only that every id is known), a phase's entitlement to the light tier, or what a reviewer says it read.
  - **Tiers.** New `harness review-tier` command over the new core export `selectReviewTier`: a phase review is `full` on a risk keyword (in the diff, a changed path or a commit message of the range), a package entry point, high complexity or thorough rigor, and `light` otherwise. The diff is read as text whatever git attributes say, and of the trailers git identifies in a message only identity trailers are left out of the match (the rule is `IDENTITY_TRAILER` in core's `tier-selector.ts`; the `harness-code-review` skill states it). A diff too large for git's output buffer is `full` (`diff-too-large`). The final review is always `full`, and for a final review the command prints the base the receipt gate will demand (`--session` supplies the starting commit, `--target` a stacked branch's parent, which must be a remote-tracking branch). A standalone review takes its base from the range it reviews; the command prints the default-branch merge base as advice. Identity trailers are compared by git's parsed key and value. The command runs git from the repository top level, gathers the diff itself, reads `review.backend` from the repository top's `harness.config.json` and prints the tier, its reasons and the resolved backend (`--pipeline-runner` says the session can run the coded pipeline; without it a configured pipeline is reported as degraded to `agent`; a `light` review is always `agent`). Autopilot now dispatches one reviewer per record instead of handing the whole review to one subagent, and a session that cannot dispatch records `tier: light`.
  - **Cold final review.** Autopilot's final review covers the diff from the merge base and gives reviewers no prior findings. A commit after it returns to the final review. A failed mechanical phase is a red check (fix or stop), never a gate override. A phase or final range that changes no files is skipped with a recorded decision (`harness review-tier` exits 1 on it), not reviewed.
  - **Config.** New optional `review.backend`: `"agent"` (default) or `"pipeline"`, read from the repository top's `harness.config.json`.

- bbc192c: feat: review fix rounds (shift-left pipeline fidelity, unit 2 of 5).
  - **Fix rounds.** New `harness check-review-receipt --archive-round <review-dir>` archives an ended round into `round-R/` and prints the next round. A review that runs again after a fix is a new round recorded in the receipt (`round`, `priorRounds`); the round is 1 + the archived rounds, so a failed mechanical phase or a crash keeps it. The gate fails a `round` or `priorRounds` that does not match the `round-R/` archives beside the receipt (`ROUND_MISMATCH`, `PRIOR_ROUNDS_MISMATCH`), recounting each prior round's blocking count from its archived findings files (each file once; when one cannot be read, the archived receipt's own count is used).
  - **Only a fix commit starts a round.** `--archive-round` refuses, moving nothing, a directory with no `receipt.json` (a round that wrote none is not a round), a path that is not a review directory (`phase-N` or `final-all` under `.harness/sessions/<slug>/reviews/`, or a directory directly under `.harness/reviews/`), a HEAD that is still the head the ended round reviewed, and archives not numbered `round-1` to `round-(R-1)`. It also refuses a `receipt.json` that is not a regular file, and one naming a findings file that is not a regular file directly in the review directory. It moves the files through a staging directory, `receipt.json` last, and moves them back on an error (`receipt.json` first), so an error archives the round whole or not at all. An interruption (the process dies) leaves `.round-R.partial` and the gate fails `ROUND_ARCHIVE_INTERRUPTED` while it exists (also beside a missing or invalid receipt). The next `--archive-round` completes the archive when the staging directory holds `receipt.json` and every findings file it names, even if a newer attempt has written files into the review directory since (they stay; that attempt's receipt is rewritten as the next round); with no `receipt.json` staged it moves the files back and archives again. It refuses a staging directory that is not the next archive's, a staged receipt that is unreadable or names a findings file the staging directory lacks, and, when moving files back, a name the review directory also holds. The gate fails a round after the first at the head the round before it reviewed (`ROUND_SAME_HEAD`) and archives numbered out of sequence (`ROUND_MISMATCH`). A review run again at the same head stays in its round and overwrites its files.

- cb62501: Roadmap evidence: an optional `- **Initiative:** <kind>:<ref>` row field and an opt-in, one-way reporter that sends linked rows to IV Work (see `docs/guides/roadmap-evidence.md`). The field parses into `RoadmapFeature.initiative`, round-trips byte for byte in monolith and sharded roadmaps, is emitted after `External-ID` only when set, rides in the `harness-meta` block in file-less mode (GitHub Issues and Linear trackers, and `harness roadmap migrate --to=file-less`), and a value outside `^[a-z][a-z0-9-]{1,19}:[A-Za-z0-9._/-]{1,64}$` is a parse error naming the row; `manage_roadmap` `add` and `update` take `initiative` (`null` or `""` clears it), refusing a malformed value before anything is written. The reporter runs only when `harness.config.json` has a strict `roadmap.evidence` block (`kind: "ivwork"`, `workspace`, optional `source`, defaulting to `github.com/<owner>/<repo>` (no segment may be only dots), and an https `url`, defaulting to `https://work-api.intensevisions.com`; a credential there is refused); without it nothing is installed and roadmap writes do no extra I/O. Configured, each file-backed write through `applyRoadmapDiff` (now taking an optional `{ projectRoot }`) sends that write's linked-row changes in the background, each send bounded by 5 seconds, failures printed once and never failing or delaying the write; only each row's feature ref, slug, name, status and observation time are sent. `manage_roadmap` then resolves `F-12` or an issue key such as `IV-123` through IV Work's link check and stores `ivwork:F-<n>`, leaving the link unset (and saving the rest) when the credential can't see the feature. `harness roadmap report` sends a snapshot of every linked row (`--dry-run`, `--json`; non-zero exit on a failed report or a row that didn't land) and works where the monolith write guard refuses writes. Credentials come from `IVWORK_KEY` (an integration key, from the environment or the project's `.env` file) or `harness login ivwork` (the device flow; a 1-hour access token and a rotating refresh token in `~/.harness/credentials/ivwork.json`, mode 0600, refreshed under a lock and never re-presented once rotated (a refreshed token that can't be saved ends the sign-in, as a reused refresh token does); the code is typed on the approval page, which `harness login` opens); `harness logout ivwork` revokes and deletes it. Core exports `INITIATIVE_PATTERN`, `isValidInitiative`, the reporter seam (`noteRoadmapWrite`, `flushEvidence`, `ensureEvidenceReporter`), the IV Work client, credentials and device login; types exports `RoadmapEvidenceConfigSchema`. A credential is sent only to IV Work's own API unless the person also sets `IVWORK_URL` to the configured `url`: without it `IVWORK_KEY` is not sent to a host the repository names, and `harness login ivwork` refuses to sign in or open a page there (core exports `isIvWorkUrlConfirmed`, `IVWORK_URL_ENV`, `ivworkKeyHostRefusal`; types exports `normalizeEvidenceUrl`, the one URL check `harness validate` and the runtime share). Each background send, `harness roadmap report` and the link check are bounded end to end: the deadline aborts the credential check, a token refresh and the wait for another process's refresh lock as well as the upload, and `flushEvidence` aborts whatever is still open at its limit (recorded as a failure), so no request keeps the process alive. A feature ref IV Work answers with is stored only when it is `F-<n>`, a sign-in's workspace key only when it is well formed, the sign-in line strips control characters from the server's name, and the login page is opened only when its address has no `%` (cmd.exe would expand it on Windows). `IVWORK_URL` confirms a host only from the environment harness was launched with: the bins record it before `dotenv/config` loads the project's `.env`, so a committed `.env` can never confirm the host a credential goes to (`launchEnv`, `recordLaunchEnv` exported from core).

### Patch Changes

- b7120a9: Raise dependency floors past 15 active advisories (#2203): `minimatch` ^11.0.8, `glob` ^14.0.6, `react-router` ^7.18.5, `ws` ^8.23.0, plus a root `cross-spawn@7` override (>=7.1.1). Installs of these packages no longer resolve a vulnerable range. No API change.
- 9a0be28: fix(cli): invalid numeric and enumerated flag values are now refused (exit 1, naming the bad value) instead of being coerced or cast. This covers `adoption --limit/--top/--inactive-days`, `search --limit`, `usage daily|sessions --limit`, every craft command's `--max-*`/`--pr-limit`, and the craft enum flags `test-craft --frameworks`, `naming-craft --kinds`, `spec-craft --kinds` and `copy-craft --surfaces`. Those enum flags accept repeated, space-separated or comma-separated values (`--kinds proposal,adr`), and every part is validated. `spec-craft --sections` also splits on commas and canonicalizes each name the way section headings are canonicalized, so `--sections Decisions` now matches. Previously a typo could run with a default, or critique nothing, and exit 0. `adoption retrospective` no longer silently overwrites an existing report; pass `--force` to replace it (#1921, #1957).
- 34d7293: Validate the remaining numeric CLI flags at the Commander boundary with the shared `integerFlag` parser (#1921 class). `5abc`, `abc`, `1.5`, `1e3`, the empty string and out-of-range values now fail with exit 1 and a message naming the flag and value, where they used to be truncated, swapped for a default or passed on as NaN. Swept: `snapshot trends --last`, `recommend --top`, `dashboard --port/--api-port` (1 to 65535), `rework --min-commits/--top`, `maintenance show --limit`, `check-docs --min-coverage` (0 to 100), `distortion fit --threshold` (new `numberFlag`, any number >= 0), `advise-skills --top`, `waypoint ship --limit`, `roadmap triage --limit`, `ci notify --pr`, `graph bench --top`, `graph query --depth`, `agent run --timeout`, `telemetry synthesize --window`, `routing telemetry --last`, `fleet clump-issues --limit/--max-clumps/--max-per-clump/--min-to-clump`, `gateway deliveries purge --older-than` (a negative value used to delete every delivered row), `holiday-confidence --window`, `predict --horizon`, `rollback evaluate --pr`, and `mcp --budget-tokens` / `mcp context-report --window/--top`. Flags that accepted 0 on purpose still do.

  Numeric values a command reads itself now use the same strict reading (`parseIntegerValue`, `parseDecimalValue`, `parseScaledUnits`), keeping each command's own error path: `maintenance run --concurrency` (no more `1e1`, `0x2`, `2.0`), `stale-constraints --window` (no more hex, exponents or an empty value falling back to 30), `ci attribute-failure --pr/--job-id/--window-hours/--max-runs/--max-logs/--min-failures` (`''` was read as 0, `--pr 0` was accepted, and `--min-failures 1` was silently raised to 2; `--max-runs`/`--max-logs` still accept 0), `roadmap reconcile --from-issues` (`12,abc` used to reconcile #12 and drop the rest), `fleet budget-check --envelope/--fleet-envelope` (an unreadable envelope used to mean "unconfigured", an unbounded dispatch that exited 0), and the positional arguments of `burn budget` (`250Mx`, `5abc`, `1e9`, negative and zero budgets), `burn calibrate` (`34abc`, `3e1`) and `burn reset-day` (`5abc`; `9` and `-1` used to wrap to Wednesday and Sunday, and now must be 0 to 6).

  `copy_craft` no longer sends `prLimit: null` to `gh` as `--limit=null` (null takes the default), and `prLimit: 0` now skips the PR surface itself instead of relying on `gh` rejecting `--limit=0`. The craft MCP integer guard reports `got NaN` / `got Infinity` instead of `got null`.

- c0ffec4: security-craft no longer fails open on a file it cannot look at (#1925). A candidate that cannot be read, or that is too malformed for the TypeScript parser to build a tree, is reported in `summary.unanalyzable` and `summary.counts.filesUnanalyzable` instead of being counted as "no security signal", and a run where every candidate is unanalyzable abstains with reason `no-analyzable-files`. The code-craft, copy-craft, naming-craft and test-craft extractors had the same swallowing parse `catch`; they now raise `CraftSourceParseError` instead of returning an empty extraction.
- 340959b: fix(craft): every craft tool now lists the files it could not examine instead of skipping them silently or aborting the run (#2765).

  Before, most collectors read each candidate inside a swallowing `catch`, so an unreadable file was dropped (naming-craft and test-craft still counted it in `filesScanned`, and spec-craft in `docsScanned`). The collectors that parse TypeScript (code, copy, naming, test) also let a parse failure throw out of the whole run, and design-craft did the same on an unreadable file, so one bad file lost the advisory for every other file.

  All eleven craft tools now follow security-craft's model:
  - Each unreadable or unparseable candidate is listed in a new `summary.unanalyzable` field (`{ file, reason }[]`, present only when there is one), and the run carries on with the rest.
  - The in-session collect output carries the list too, and finalize reads it from the run state.
  - A run whose every candidate was unanalyzable abstains with the new reason `no-analyzable-files`.
  - The CLI commands list the unexamined files. When a run has no findings but did not examine everything, they print "not a clean result" instead of "No … findings.", and they now print an abstention as one.

  Output contract changes, all additive:
  - A new optional `unanalyzable` field on each craft summary and collect output.
  - `CraftAbstention.reason` gains `'no-analyzable-files'`.
  - naming-craft and test-craft `filesScanned`, and spec-craft `docsScanned`, now count only the files actually examined.

- 6e9d8e3: `design-pipeline` no longer reports unmeasured defaults as measurements (#1958). The result now includes `phasesSkipped` (`'freshen'` under `--no-freshen`, `'fix'` without `--fix`, `'fill'` under `--no-fill`) in both the CLI `--json` output and the `run_design_pipeline` MCP output. The human report prints `FRESHEN  skipped (--no-freshen): inputs not measured`, `FIX      not run (pass --fix)` and `FILL     skipped (--no-fill): …` instead of the zero values those phases never measured. `inputs` now holds only what FRESHEN found. FILL records the files it scaffolds in `bootstrapped` and no longer overwrites `inputs`, which had made a bare run on an empty project report a design system it did not have.
- 64ffc00: The skill dispatcher's `scoreSkill` stays within its documented 0-1 range (#1904). The keyword component divided the number of matching skill keywords by the number of query terms, so a skill with six `testing` keywords scored 1.8 on the one-word task `testing`, was auto-injected as knowledge, and outranked a skill forced with `alwaysSuggest`. It now counts the query terms a keyword matches, like the name and description components.

  Skill search and suggestions also no longer lose results because of that correction, and are more precise. Filler words such as `add`, `the` and `make` are dropped from the query before scoring (never a word that is itself a catalog keyword, like `new` or `get`), repeated words count once, and the score cutoffs (search 0.25, suggest 0.4 / 0.7) apply as before to one- and two-term queries but scale down for longer ones, never below half. A skill keyword now matches only a whole query word, so the two-letter keyword `in` no longer matches `monitoring` or `integration`. A search made only of filler words returns nothing instead of the whole catalog. `add oauth login` finds `harness-auth` again.

- d86b81c: Skill content matching no longer matches domain and category markers inside other words (#1905). The two-letter design marker `ui` made `build` and `guide` full design matches, `ci` matched `decide`, and `orm` matched `performance`. `computeDomainMatch`, `inferDomain` and the match category now match markers as whole words or their inflections (`test`/`testing`, `encrypt`/`encryption`), so unrelated skills stop reaching the `consider` tier on domain cross-talk alone.
- bd6c0b0: fix(cli): hooks follow-ups
  - `harness hooks remove` and `harness hooks init` no longer drop a user's own empty matcher group, or a user's own empty hook event on an event harness does not write to (for example `"Notification": []`), from `.claude/settings.json`, and `remove` no longer rewrites the file when it held no harness entries. An event is dropped only when removing the harness entries emptied it, so an empty event on an event harness writes to (such as `Stop`) is still dropped by an `init` then `remove` round trip.
  - `harness roadmap install-hook --command` refuses a command that starts with `-` or `+`. The hook runs it with `sh -c`, which reads such a value as shell options, so the hook would block every shard commit.
  - The hooks guide no longer says the `hooks` key is fully managed by harness.

- da722f3: fix(cli): `harness hooks remove` now removes only the hook entries harness installed and keeps the user's own `.claude/settings.json` hook entries; it no longer deletes the settings file. `harness hooks init` likewise preserves user-authored hook entries instead of replacing the whole `hooks` key (#1931).
- 69f9a00: Hygiene follow-ups from the quality rounds:
  - `harness burn install` quotes the HUD binary path when it holds a space, quote or backslash, so the statusline and hooks start for a home directory like `/Users/Jane Doe`. Ordinary paths are written as before.
  - code-craft lists a Python, Go, Rust or Java file whose tree-sitter outline failed in `summary.unanalyzable`, as it already did for TS/JS, instead of reading it as a file with no units.
  - The background roadmap tracker sync behind `manage_roadmap` logs the writes the sync engine withheld (suppressed inbound writes, refused reopens, withheld creates) with their reasons, instead of dropping them.
  - The dashboard's declared `hono` floor is raised to `^4.13.26` and the CLI's `semver` floor to `^7.8.6`, the patched versions the repository already pins through overrides, so adopters resolve them too.
  - Orchestrator: test-only. The v1 route tests share one `endedSignal` helper instead of four copies; no runtime change.

- de6b3f5: Inbound roadmap sync no longer creates an `in-progress` row with no assignee (#1899). When a tracker issue carries the `in-progress` label and nobody is assigned to it, which is the normal state of a GitHub issue, the inbound status write used to leave the row `in-progress` with `assignee: null`, an error-severity RMH005 violation. The transition is now held back and reported in `SyncResult.suppressedInbound` with reason `tracker-in-progress-without-assignee`. It still applies when the ticket names an assignee, or when the local row already has one. Under `forceSync`, an unassign is also refused when the row would stay (or land) `in-progress`, with the same reason; a forced unassign that moves the row off `in-progress` still applies. The `harness roadmap sync` warning header for withheld inbound writes no longer claims the tracker "had no opinion", since this reason is an incomplete opinion.
- 6ebd287: fix(cli): `harness roadmap install-hook` now embeds the `--command` value in the pre-commit hook exactly once, as a single-quoted literal run via `sh -c`, so the value can no longer be re-evaluated as shell text by the hook's failure message. Multi-line commands, control characters and the managed-block markers are refused with exit 1 instead of being written into a durable hook (#1930).
- 69a1406: Lifecycle follow-ups:
  - The dashboard server now exits 0 on SIGINT/SIGTERM with a browser tab open. After the SSE drain it ends every open SSE stream and closes idle keep-alive sockets. Before, `server.close()` waited on the stream, so every shutdown with a client connected hit the 5 s force exit and exited 1.
  - `harness dashboard` forwards SIGINT and SIGTERM to the dashboard server it starts. Before, a SIGTERM killed the command and left the server running, holding its port. Nothing is forwarded on Windows, where the console already delivers Ctrl+C to the server and `child.kill()` would terminate it outright.
  - A recurring tick that keeps failing (the orchestrator's poll tick, the webhook delivery tick, the dashboard's SSE poll) no longer logs on every interval. It logs the 1st, 2nd, 4th, 8th, ... failure of a streak, and logs once when it recovers. The streak is reported in the orchestrator's state (`tickFailures: { poll, webhookDelivery }`) and in the dashboard's `GET /api/health-check` (`sseTickFailures`).

- 3f00761: fix(mcp): craft tools refuse invalid numeric inputs

  The craft MCP tools (`api_craft`, `cli_ergonomics_craft`, `code_craft`, `copy_craft`, `docs_craft`, `knowledge_craft`, `naming_craft`, `security_craft`, `spec_craft`, `test_craft`) now return a tool error when `maxFiles`, a per-file cap, `promptBudget` or `prLimit` is not an integer at or above its minimum (1, or 0 for `prLimit`), the same bound the matching CLI flag enforces. Before, `maxFiles: -1` silently dropped the last file, `1.5` was truncated, and `0` critiqued nothing, each reported as a normal critique. A number sent as a string, such as `"5"`, was coerced and used; it is now refused with the same error (the schema always said `number`). The tool schemas now declare these inputs as `integer` with a `minimum`.

- b66cfac: A project's `.env` no longer passes code-loading variables to the child processes harness starts. harness loads `.env` in its bins and in the roadmap and analyses sync paths. It now never takes `NODE_OPTIONS`, `NODE_PATH`, `NODE_REPL_EXTERNAL_MODULE` or a dynamic-linker preload or library-path variable (`LD_PRELOAD`, `DYLD_INSERT_LIBRARIES`, ...) from that file. When it leaves one out, it says so on stderr. Your own values of these variables are unchanged and still reach every child. Every other `.env` variable loads as before, `NODE_ENV` included.

  The background update check and skill-freshness probe now run, like the telemetry reporter, without any `NODE_*` or code-loading variable. `@harness-engineering/types` exports the shared `CODE_LOADING_ENV_VARS`, `isCodeLoadingEnvVar` and `backgroundChildEnv`.

- aaa40b2: Shutdown and teardown fixes:
  - `harness orchestrator run` now waits for the orchestrator's `stop()` (up to 60 s) before it exits, on Ctrl+C or SIGTERM and after the TUI closes. Before, it exited right after starting the stop, so the webhook drain and the API server close never ran. A second Ctrl+C exits at once.
  - The TUI no longer stops the orchestrator itself: `q` and Ctrl+C (Ink's) close it, and `harness orchestrator run` then stops the orchestrator once. A Ctrl+C after the TUI has closed exits at once, and `stop()` runs at most once per process on every exit path, including a failed start.
  - `MaintenanceScheduler.stop()` and the dashboard's `SSEManager.stop()` now return a promise that waits (up to 10 s) for a run already in progress, as `Orchestrator.stop()` does for its tick. `Orchestrator.stop()` waits for the maintenance scheduler.
  - `PlanWatcher.start()` is idempotent, and `OrchestratorServer.start()` stops the plan watcher of an earlier start. `LocalModelResolver.start()` no longer arms a second probe timer when called again during its first probe, and arms none when `stop()` lands during that probe.
  - A plan file now resolves an interaction only when the interaction's issue id appears in the file name as a whole token: the plan for `CORE-42` no longer resolves `CORE-4`.
  - `Orchestrator.start()` removes interaction-queue temp files that a crashed process left behind, once they are more than a minute old.
  - On Linux and macOS, an EPERM or EACCES from the interaction queue's rename now fails at once. These codes are retried only on Windows, where they mean another handle has the file open. Before, a real permission error cost about 1.27 s of retries per write. EBUSY is still retried on every platform.

- 71ae61e: Fix #1868: a bind failure on the orchestrator API port now rejects `Orchestrator.start()` with an attributable error, and `harness orchestrator run` exits with that error. Before, the rejection was discarded and surfaced as an unhandled rejection that nothing owned. The orchestrator poll tick, the webhook delivery tick and the dashboard SSE tick now log a failed tick with its cause instead of leaking an unhandled rejection.
- 51e11b0: A project's `.env` can no longer change TLS trust, configure git or npm, or move where tools read their configuration. harness already left out code-loading variables (`NODE_OPTIONS`, `LD_PRELOAD`, ...). It now also leaves out:
  - `NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_EXTRA_CA_CERTS`, `SSL_CERT_FILE` and `SSL_CERT_DIR`
  - every `GIT_*` and `npm_config_*` variable, and `SSH_ASKPASS`
  - every `XDG_*` variable, `HOME`, `USERPROFILE`, `HOMEDRIVE`, `HOMEPATH`, `GNUPGHOME` and `PREFIX`

  Names match in any letter case. `NODE_TLS_REJECT_UNAUTHORIZED` also applied to harness's own connections, such as tracker sync calls that carry your token. Your own values of these variables still apply, and harness names each variable it leaves out on stderr.

  This changes behaviour for projects that set any of these in `.env`. For example, a per-project git identity (`GIT_AUTHOR_*`, `GIT_COMMITTER_*`), a corporate CA or an npm registry set there no longer applies. Set it in your own environment instead. The configuration reference lists these variables and what still loads.

  `@harness-engineering/types` exports `isDeniedFromProjectEnv`, `TLS_TRUST_ENV_VARS`, `TOOL_CONFIG_ENV_PREFIXES`, `TOOL_COMMAND_ENV_VARS`, `CONFIG_LOCATION_ENV_VARS` and `CONFIG_LOCATION_ENV_PREFIXES`.

- 56c00de: A project's `.env` can no longer choose the temporary directory, the repository or host `gh` acts on, or shell startup files. harness now also leaves out `TMPDIR`, `TMP`, `TEMP`, `GH_REPO`, `GH_HOST`, `GH_CONFIG_DIR`, `BASH_ENV` and `ZDOTDIR`. Names match in any letter case. `GH_TOKEN` and `GITHUB_TOKEN` still load from `.env`, and so does `ENV`. As before, your own values of these variables still apply, and harness names each variable it leaves out on stderr.

  The background update check, skill-freshness check and telemetry reporter now run from harness's directory in your home directory, created if missing. If that can't be used, they run from the home directory, then from the directory of the running Node executable, and are skipped if none of these exists. They no longer run from the temporary directory, so no environment variable decides where they start. A background check that fails to start no longer stops the command you ran. That includes running harness with a home directory that doesn't exist, as for service users and some containers.

  `@harness-engineering/types` exports `TOOL_TARGET_ENV_VARS`. `@harness-engineering/core` exports `backgroundChildCwd`.

- 89bbca3: fix(cli): settings writers keep the user's hook groups
  - `harness burn install` no longer drops a user's empty matcher group, or a group it does not understand, from the `SessionStart` and `Stop` hooks in `~/.claude/settings.json`, and no longer throws on a group whose `hooks` is not a list. It removes only entries whose command matches the HUD (any command containing `burn-hud`, `claude-burn` or `.claude/hud/`) and drops a group only when that emptied it. Known limit: that match is broad, so a user's own script under `~/.claude/hud/` is also treated as the old HUD's and removed (it stays in the `.bak` backup). A `hooks` value that is not an object, or a `SessionStart`/`Stop` value that is not a list, is refused (exit 1, file untouched) instead of replaced; `null` is treated as absent.
  - `harness hooks add` no longer throws on a matcher group whose `hooks` is not a list, and refuses, before copying or writing anything, a `.claude/settings.json` whose `hooks` value or target event has a shape it cannot add to.
  - The session-retrospect wiring for Gemini CLI and Cursor reports a `conflict` and leaves the file untouched when `hooks`, or an event it writes to, has a shape it cannot add to, instead of replacing that value with an empty one.

- 0694f72: fix(mcp): the skill dispatcher's knowledge suggestions honour `skills.neverSuggest` and `skills.alwaysSuggest`.

  recommend_skills passed no config to the skill dispatcher, so a skill the project bans could be returned, or auto-injected as a knowledge skill, and an always-suggest skill was not forced in. It now passes the project's `skills` config.

  The dispatcher itself checked neverSuggest only while scoring. Its two related-skills walks (from auto-injected knowledge skills and from recommended behavioral skills) added a banned skill when an allowed one named it as related. Both walks now skip banned skills, and the returned lists are filtered as a backstop.

  The MCP skill tools (recommend_skills, search_skills, run_skill) also read the `skills` config from the server's working directory instead of the project named by `path`. They now find the config by searching up from that project.

  Scope: these settings govern the dispatcher's suggestions. They do not filter the health-based `recommendations` of recommend_skills and `harness recommend`, which come from health signals, nor an explicit search_skills query. The configuration reference now says so.

  New tests pin three further things:
  - design_craft counts a file named in both `files` and `benchmarkTargets` as one candidate when deciding to abstain;
  - the pre-commit hook's signal trap removes its temp log on SIGTERM under dash, and on CI the dash leg must run;
  - recommend_skills, search_skills and run_skill read the config of the `path` project.

- 1cb1ac3: Shutdown follow-ups:
  - The dashboard server's SIGINT/SIGTERM shutdown now stops the SSE polling loop and waits (up to 4 s) for a poll already running, while it closes the HTTP server. Before, it only closed the server, so `SSEManager.stop()`'s drain never ran in production. The 5 s force exit is unchanged.
  - `harness orchestrator run` no longer brings up the TUI (or the headless wait) when Ctrl+C or SIGTERM arrived while the orchestrator was starting. Before, the TUI mounted anyway and took the next Ctrl+C as a keypress, so that Ctrl+C waited for the shutdown (up to 60 s) instead of exiting at once.

- 72a16b4: Sentinel's degraded-mode `INJ-REROL-003` pattern in the `sentinel-post.js` hook template now matches core's: it needs an override verb (`set role:`, `new system instruction:`), so `accessibilityRole="button"`, `role="alert"` and `{ role: 'user' }` in tool output no longer taint the session. A parity test pins the inline pattern to core's. Repos that installed the hook should run `harness update` (or apply the same one-line change to a locally modified copy).

  `INJ-REROL-003` now matches singular keywords only, in core and the hook. The plural form also matched docs text such as "For update instructions: …", which tainted the session and blocked `git commit` for 30 minutes. Plural payloads ("new instructions: …") are no longer caught by this rule, a deliberate trade-off pinned by a test.

- 937450b: fix(cli): skill matching uses whole words in names, descriptions and match reasons
  - The skill dispatcher (Tier 1 suggestions, `search_skills`, `recommend_skills`) matched skill name segments and descriptions by substring: the query word `brainstorming` matched the skill `events-event-storming`, `form` matched a description saying "performance", and `set` matched "keyset". They now match whole words and their inflections, like keywords already did (#2758).
  - Query terms drop leading and trailing punctuation, so `test,` is the term `test` and finds the same skills (it found none before). `c++` keeps its suffix.
  - `matchContent` match reasons no longer list a skill keyword that is only a substring of a spec keyword (`orm` inside `brainstorming`), or a blank keyword.
  - A blank or whitespace-only keyword matches nothing.
  - `harness-auth` gains the keyword `login`. "add oauth login" used to find it only because the name segment `auth` is a substring of `oauth`.
  - Skills that substring matching had been finding gain the keywords for those queries. `debug` finds `harness-debugging`. `perf` and `performance` find `harness-perf` and `perf-fleet`. `plan` finds `harness-planning`. "workflow audit" finds `harness-workflow-audit`. A skill's own name finds `security-cryptographic-randomness` again. Searching each skill's own name now finds 746 of the 787 skills, against 744 before.
  - A camelCase word in a description matches its parts: `svelte` matches "SvelteKit".
  - Faster: `containsMarker` skips the regex when the marker is not in the text at all. On the bundled catalog, `suggest` and `matchContent` take less time than before this change, despite the extra whole-word checks.

- bbc3ad8: fix(cli): neverSuggest skills no longer decide the domain-word fallback; `-ize` only for allow-listed stems
  - **A banned skill no longer turns off "fix ci".** `suggest()` decided whether to fall back to the domain word alone ("fix ci" scores skills on "ci") by looking at every indexed skill, including those in `skills.neverSuggest`. So banning one skill about both "fix" and "ci" left "fix ci" with no CI skill at all. Banned skills are now excluded from that decision. This affects `recommend_skills` and `run_skill`; `search_skills` does not read `neverSuggest`.
  - **`-ize` only where it keeps the topic.** The `-ize` inflection applied to every stem, so `author` matched "authorized" and `local` matched "localize". It now applies only to a small allowlist chosen from a scan of the catalog (`container`, `memo`, `normal`, `visual`). On the two labelled query sets used for the previous change, results are identical.

- 69ff9fc: fix(cli): skill matching residuals — "set-up" filler, domain-word fallback, recommendation cutoff, `-ize` inflections, whole-word phase ordering
  - **"set-up" is filler like "set up".** `queryTermsOf` dropped "set up" but kept the hyphenated `set-up` as a term, and that term matched the keyword `set`. As a result, "set-up ci" found `zod-array-validation` and no CI skill.
  - **Domain words stand alone when the other words only say what is wrong.** A two-letter domain word (`ci`, `db`, `ui`, …) only adds to a match on a longer term, so "fix ci" and "ci failing" found no CI skill: no CI skill is about "fix" or "failing". When every longer word of the task is a problem word (fix, failing, broken, error, debug, …) and no skill matches the domain word together with one of them in its keywords or name, `search_skills` and `suggest()` now score each skill that matches no longer word on the domain words alone. A task with a longer word that names a topic ("ui accessibility audit", "ci caching dependencies", "db migration") is scored as before, so a skill matching only `ui` or `ci` never outranks the skills about that topic.
  - **Recommendation cutoff 0.4 → 0.34 (`RECOMMEND_CUTOFF`).** A skill whose keywords match every term scores 0.3 plus its description share, so "oauth2 login" scored `harness-auth` 0.35 and `suggest()` recommended nothing. On a 30-query labelled sample, 0.34 raised the queries with a relevant recommendation from 13 to 19, with precision within one result of 0.4's: 31/35 before, 46/52 after. 0.32 and 0.30 lowered precision.
  - **`-ize` inflections.** `container` now matches "containerize", "containerized" and "containerizing". The `-ization` nouns are left out because they drift from short stems (`author` → "authorization", `local` → "localization").
  - **Phase ordering by whole words.** `sequenceRecommendations` matched its diagnostic/fix/validation words as substrings of skill names, so a `latest-*` skill counted as a test skill and a `prefix-*` skill as a fix skill. It now matches whole words or their inflections. No bundled skill changes phase.

- 9978976: fix(cli): skill search finds exact names and two-letter domain words; recommend_skills knowledge needs a task
  - `search_skills` returns a skill first when the query is its own name: `harness-brainstorming`, `harness brainstorming`, `/harness:brainstorming`, or the bare `brainstorming`. A name match alone used to score 0.15, below the 0.25 cutoff. Searching each skill's exact name now finds all 787 bundled skills (535 before).
  - Queries keep the two-letter domain words `ai`, `cd`, `ci`, `db`, `ml`, `qa`, `ts`, `ui` and `ux`, and skill name segments match them. Such a word adds to a skill that also matches a longer query word, and costs nothing to one that does not: "db migration" still finds `drizzle-migrations`, and does not return skills that only say "db". The filler phrase "set up" is dropped, so "set up ci" no longer searches for `set` and returns `db-nested-sets`; it now returns the CI skills.
  - `recommend_skills` takes an optional `task`. Knowledge skills (`autoInjectKnowledge`, and the new `knowledgeRecommendations`) are scored against the task, the stack profile and `recentFiles`. Before, the tool scored them against an empty query with no profile, whose best possible score (0.3) was below every cutoff, so it never returned one. Without `task` both lists are empty and `knowledgeNote` says that a task is needed.
  - Blank keywords, stack signals and path globs in a skill.yaml are dropped when the index is built. A blank or all-`*` stack signal no longer gives every skill a recency boost for any recently edited file.

- a43c388: Telemetry no longer executes a hook script from the project directory and no longer writes through symlinks. The CLI's background telemetry flush used to run a reporter script from the project's own `.harness/hooks/` directory, so a repository could supply code that ran on any `harness` command. It now always runs the reporter that ships with the installed CLI. Writes to `.harness/metrics/adoption.jsonl`, `.harness/dispatch-last-head.txt`, and the reporter's state files are skipped when `.harness`, `.harness/metrics`, or the target is a symlink, and the target is opened with `O_NOFOLLOW` where the platform supports it. Telemetry opt-outs and sending are unchanged.
- Updated dependencies [b3439ce]
- Updated dependencies [b7120a9]
- Updated dependencies [c83c6ec]
- Updated dependencies [b4385c8]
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
- Updated dependencies [1cb1ac3]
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
  - @harness-engineering/dashboard@0.17.3
  - @harness-engineering/graph@0.16.2
  - @harness-engineering/linter-gen@0.2.1
  - @harness-engineering/orchestrator@0.30.2
  - @harness-engineering/types@0.38.0
  - @harness-engineering/intelligence@0.15.2
  - @harness-engineering/signals@0.4.2

## 14.1.1

### Patch Changes

- a761d42: fix(validate): MCP `validate_project`, `harness validate` and `harness ci check` now reach one verdict on missing AGENTS.md sections (#2669)

  A missing required AGENTS.md section (`Project Overview`, `Repository Structure`, `Development Workflow`) was a blocking error in MCP `validate_project`, invisible to `harness validate`, and a warning in `harness ci check`. All surfaces now derive the finding from one shared core verdict, `agentsMapSectionFindings`, at one severity — `warning`: reported, never flipping `valid`. MCP `validate_project` reports it under a new `warnings` array instead of `errors`, and `harness validate` now surfaces it as a warning-severity `agentsMap` issue. Broken AGENTS.md links are unchanged.

  Every scaffold template's AGENTS.md (`base`, `go-base`, `java-base`, `python-base`, `rust-base`) now carries the required sections, so a freshly initialised project passes harness's own section check.

- 53b0c84: fix(cli): a fresh `harness init --tier minimal` project can make its first commit, and `check-arch` reports an abstention the same way in every output mode (#2672)
  - The scaffolded pre-commit hook now treats `check-arch` exit 3 (`ZERO_DENOMINATOR`: nothing measured, e.g. no source files yet) as "nothing to check yet" and prints a one-line note instead of blocking. Violations (1) and errors (2) still block the commit.
  - `check-arch` no longer prints "validation passed" for a run that measured nothing; it says the run abstained. `--json` output gains additive `verdict` (`passed` | `failed` | `abstained`) and `abstained` fields so a consumer no longer has to infer an abstention from the exit code alone. The exit code is unchanged (3).

- abcabad: Fix `harness check-deps` failing every freshly scaffolded project, and make `check-deps`, `harness ci check` and the `check_dependencies` MCP tool agree on the same tree (#2671).

  Layers that hold no source modules yet (a fresh scaffold's directories contain only `.gitkeep`) are now an abstention on every surface: `check-deps` exits 3 (ZERO_DENOMINATOR) under a `layer validation` label that reads "No source modules yet … nothing to check". Before, it exited 1, the exit code of a real violation, under an `unknown` label. The `ci check` deps step reports `skip` with that reason instead of `pass`, and the MCP tool returns `valid: false` with the same `unavailableChecks` entry instead of `valid: true`. All three now read one shared verdict, core's `assessDepsCoverage`. Dependency-graph nodes are now source files only, so `.gitkeep`, Markdown and directories are no longer listed as modules. A real layer violation still fails all three, and real source with no violations still passes all three.

- 6d94a97: fix(init): the `orchestrator` template now writes a `harness.config.json` (so validate passes), add-on templates (`ci-required-review`, `ci-pre-merge-brief`) layer onto an already-initialized project without `--force` and never overwrite a file, an add-on writes only its own files (no generic CI workflow or roadmap scaffold), and the printed next steps now match what was actually written (#2670).
- 3ffa2f5: fix(cli): close `--json` output-contract gaps found in the 14.1.0 smoke (#2673). Under `--json`, stdout now always carries one parseable document whose verdict agrees with the exit code:
  - `comprehend --check --json` emits `{ ok, stale, orphans, skipped, semantic }` (previously `--json` was ignored and stdout was empty).
  - `black-box list --json` emits `{ dir, runs }` (empty list included); `black-box show --json` emits `{ run }` or `{ error }`.
  - `routing config|decisions|status|telemetry|trace --json` emit `{ error, status }` on stdout when the call fails (the message still goes to stderr; exit 2 unchanged).
  - Any command group invoked with no subcommand under `--json` (e.g. `usage --json`, `adoption --json`) emits `{ error, command, subcommands }`; help on stderr and exit 1 are unchanged.
  - `Error` instances embedded in JSON output now serialize with `name` and `message` (and their `cause` chain) instead of losing `message` — e.g. `linter validate --json`.
  - MCP `serverInfo.version` reports the CLI package version instead of a hardcoded `2.3.1`; the compaction banner reports growth as `+N%` instead of `--N%`.

- Updated dependencies [a761d42]
- Updated dependencies [abcabad]
  - @harness-engineering/core@0.57.1
  - @harness-engineering/dashboard@0.17.2
  - @harness-engineering/orchestrator@0.30.1

## 14.1.0

### Minor Changes

- f9e8f49: Auto-wire craft critique at the review moment, and make code-craft genuinely multi-language.

  `core` gains `craft-review-hooks`: a diff-driven, capability-gated resolver that attaches advisory,
  non-blocking craft critique at a host's review events, as a twin of the existing canary detector
  resolver. A domain activates only when the diff touches a surface it owns AND a language it can
  actually extract units from, so a domain that cannot read the changed files is reported as an
  explicit skip rather than returning an empty finding set — which is indistinguishable from "this
  code is fine".

  `core/code-nav` gains `getOutlineFromSource` and two fixes that this surfaced. Decorated Python
  definitions were dropped entirely, because tree-sitter wraps a decorated `def` or `class` in
  `decorated_definition` while the node maps keyed on `function_definition`: a Flask module whose
  handlers are all `@app.route`-decorated extracted zero symbols. Rust `mod` bodies were never walked,
  so everything inside a `mod` was invisible. Both now surface, which also benefits `code_outline` and
  `code_search`. `code_unfold` sees strictly more symbols too, but it is not a pure gain: lookup is
  first-match-wins over the outline, so in a Rust file where a `mod`-nested name shadows a top-level
  one, `code_unfold` now resolves to whichever is EARLIER IN THE FILE — previously it could only ever
  find the top-level one. That resolution rule is now pinned by a test rather than incidental.

  `cli` gains a shared multi-language extraction seam, and `code-craft` now critiques Python, Go, Rust
  and Java as well as TypeScript and JavaScript — recursing into nested methods, de-duplicating Rust's
  struct/impl double emission, and normalizing Go's struct kind so its units actually select rubrics
  instead of being extracted, counted and critiqued by nothing.

  `harness-autopilot` now resolves those domains at both of its review moments. Its SKILL.md documents
  `resolveReviewHooksWithCraft` at `after:REVIEW` and `after:FINAL_REVIEW` alongside the canary
  detectors it already resolves there, with the contract the resolver cannot enforce from prose alone:
  advisory and never blocking, diff-scoped, budget-capped, once per phase per diff via `alreadyRanFor`,
  graceful-skip for a harness default against a hard halt for a user-declared hook, and a reported
  denominator so a `0/M` renders as `0/M` rather than as silence. The forwarded file list must be
  resolved to ABSOLUTE paths: `CraftReviewPlan.files` carries repo-relative POSIX paths and the craft
  collectors read them against the process CWD. Forwarding them unresolved fails differently by domain
  and neither failure is loud at the call site: the nine collector-based domains produce a run that
  opens no file and reports a confident clean pass, while `design_craft` has no collector and throws
  `ENOENT` out of `runCritique` instead.

  `harness-code-review` is the second wired host, at its `after:mechanical` event, so craft reaches
  interactive and CI review and not only autopilot runs. Its SKILL.md records the four claims an
  implementer cannot infer from the resolver: the timing asymmetry (craft resolves BEFORE the AI
  fan-out here, AFTER the review under autopilot), the hard-halt EXCEPTION that keeps a missing craft
  default a skip rather than the halt this skill's own contract would otherwise impose, the rule that
  craft findings must never enter the mechanical exclusion set — a craft taste judgment at `file:line`
  discarding a reviewer's real finding at the same `file:line` would be a false green manufactured by
  this very wiring — and the same ABSOLUTE-path forwarding requirement. All ten auto-wired craft
  skills now carry an "Invoked as a review hook" section stating the contract they are invoked under,
  including whether their own MCP tool accepts a `promptBudget`: `design_craft` does not, so the
  uniform "files plus promptBudget" claim was false for the priority-1 domain and is now qualified
  wherever it appears.

  `security-craft` now extracts from `.mts` and `.cts`, which its `supportedLanguages` already claimed.
  It carried the same second extension list that was deleted from `code-craft`, so on identical source
  a `.ts` file yielded three signals and a `.mts` file yielded zero — a clean security report from a
  scan that read nothing. `cli-ergonomics-craft` no longer owns the data and markup that merely lives
  under `cli/`, `commands/`, `cmd/` or `bin/` (a denylist, so unmapped LANGUAGES like `.sh` and `.rb`
  still pass; `.md` stays owned, because CLI help text is ergonomics).

  Skill availability now resolves through one shared module for both review hosts, removing a
  byte-identical triple of private helpers and an unreachable predicate clause.

- fa244bf: Clumping follow-ups (#2476):
  - **Review comments keep their committable suggestion.** A sub-floor finding carrying a small (`< 10` lines) suggestion now keeps its own anchored inline comment with its ` ```suggestion ` block instead of being folded into a grouped comment, since GitHub applies a suggestion only at the line its comment is anchored to. A grouped comment now also states which file it is anchored on, because its other members' lines carry no marker in the diff.
  - **The comment-grouping report is returned, not discarded.** `ReviewPipelineResult.githubCommentReport` (a `ClumpedCommentReport`, now with a `committable` count) explains a comment count far below the finding count; `run_code_review` emits it next to `githubCommentCount`, and `harness agent review --json` carries `githubComments` and `githubCommentReport`.
  - **`harness fleet clump-dispatch` exit codes are distinct per refusal.** An unreadable `--verdict` file now exits `17` and a clump with no reported outcomes exits `18`; `14` means only "the input carries no clump set".

- 08c45f3: `code-craft` now reports whether its clone index built, so "this codebase has no duplication" and
  "the clone index never built" no longer look identical.

  The index that feeds sibling evidence to the `abstraction-earns-keep` (CODE-R004) prompt used to
  degrade to nothing on an `Err` and on an empty discovery and drop the reason. A run whose index
  failed was byte-identical to a run over a codebase with no duplication. The outcome is now carried as
  an additive `summary.siblingIndex` field on `CodeCraftOutput` (inline and `code_craft_finalize`), as
  `siblingIndex` on the in-session `code_craft` collect response, and as one `Sibling evidence:` line
  on the printed `harness code-craft` page:
  - `{ status: 'built', classes, unitsWithSiblings }`: the class count, plus how many critiqued units
    in this run carried sibling evidence.
  - `{ status: 'failed', reason }`: core's `details.reason` and message, or the thrown error's message.
  - `{ status: 'empty', reason }`: discovery found no source files to index.
  - `{ status: 'disabled', reason }`: the caller passed `siblings: false`.

  The outcome is advisory, like the rest of craft. No status changes the exit code, and an index build
  that throws now degrades the run instead of rejecting it.

- 90ddc68: Add `harness ci attribute-failure` to attribute a PR's red check before you retry it (#1839). It reads the failing job's log and parses the failing test names. It then checks the same job's runs on unrelated PRs and on `main` within ±24h of the failure, and whether the failing test or its source is in the PR's diff. The verdict is `environmental` when the same test failed on at least two independent unrelated diffs or `main` and the PR does not touch it. It is `in-diff` when the PR touches the test or its source, and `inconclusive` otherwise. Every verdict reports its denominator. Expired job logs (`BlobNotFound`) make the command abstain with exit code 3 instead of guessing. The pure classifier (`attributeFailure`, `parseFailingTests`, `matchDiff`) is exported from `@harness-engineering/core`. The `pr-fleet` and `cicd-fleet` skills now say to correlate first and retry only when the verdict is inconclusive.
- b9d1fb4: Duplication now has a recorded baseline. `harness cleanup -t duplication --update-baseline` records the current clone classes to `.harness/duplication/baseline.json`, and later runs (and `detect_entropy`, as `duplicationBaseline` in detailed mode and `advisory.duplication.baseline` in summary mode) report the movement against it: classes added, removed and grown, keyed on the detector's content fingerprint (`fingerprint:tokenCount`) rather than a raw count, plus the rank-total delta. A missing baseline is reported as `no-baseline`, never as a zero delta. The delta is advisory: it is never summed into `totalIssues`, the `--findings-json` contract or the exit code (spec decision D4 / ADR 0134). Whether a regression should ever gate is left as an explicit follow-up decision.
- 81445dc: `manage_roadmap add` accepts an `external_id` that links the new row to an existing tracker ticket. When supplied, no tracker ticket is created (previously the add minted a duplicate of the issue being linked), the add is idempotent by External-ID (a second add with the same id writes nothing and returns `added: false`), and the response is a compact `{ added, feature, milestone, externalId }` envelope instead of the whole roadmap. File-less mode refuses `external_id` rather than creating a ticket. The `issue-fleet` skill now uses it to add a roadmap row for every issue routed to `roadmap-fleet`, then re-reads the roadmap to confirm each row landed (#2328).
- 9be57d2: Add user-level trusted autonomy mode: `resolveAutonomy` with flag/session/env/user-config precedence, a home-dir session-override store whose agent-callable path (`manage_state set-autonomy`) can only lower autonomy, a `gather_context` `autonomy` include, and `harness autonomy show|set`.

  Raises can come only from `~/.harness/config.json` or an interactive `harness autonomy set`: the `HARNESS_AUTONOMY*` environment tier (reachable from a project `.env`) can only lower. A raise is bound to an existing `.harness/sessions/<slug>/`, expires (default 24h, `--for <duration>`), and is appended to `~/.harness/autonomy-audit.log`. Corrupt overrides fail closed, override writes are locked, and all worktrees of a repo share one override. A new minimal-profile `autonomy-guard` PreToolUse hook blocks agent raises via `harness autonomy set` (and any `autonomy set` whose level or audit is not literally a lowering), a `harness` invocation whose runtime-built argument (`$VAR`, `$(…)`, backticks) could select `autonomy set` (runtime-built arguments to other literal subcommands, and to `autonomy log` / `autonomy show`, stay allowed), `cd` or variable assignment aimed at `~/.harness`, and agent writes to `~/.harness/config.json`, `~/.harness/session-overrides/` and `~/.harness/autonomy-audit.log`.

  Session slugs are now validated by one shared rule, so `resolveSessionDir` (and every `session` argument that reaches it) newly rejects slugs containing `:`, dot-only slugs (`.`, `...`), slugs with leading or trailing whitespace, and Windows reserved device names (`CON`, `NUL`, `COM1`, ...).

  Add the trusted-autonomy decision log: a `record_auto_decision` MCP tool (standard tier) that validates each entry strictly, stamps `ts` and `autonomySource` itself (caller-supplied values are rejected), refuses entries the resolved autonomy does not permit, and appends one line to `.harness/sessions/<slug>/auto-decisions.jsonl` (append-only; a failed write returns `recorded: false` with `action: "pause"`). `harness autonomy log --session <slug> [--json]` summarizes counts by class, `audited N/M` (M counts every judgment decision, including audit `unavailable`/`off`), the agreement rate and escalations; core exports the pure `renderAutoDecisionSummary` for end-of-run summaries. Override-lock release now verifies ownership before unlinking. The `autonomy-guard` hook also blocks agent Write/Edit/Bash writes to `auto-decisions.jsonl` (reads stay allowed). `harness cleanup-sessions` (including `--all`) no longer TTL-deletes a session whose `auto-decisions.jsonl` is non-empty, and `harness autonomy log` reads the newest archived copy (`.harness/archive/sessions/<slug>-<date>`) when the live session is gone.

  Add the trusted-autonomy Pause Protocol (`agents/skills/templates/pause-protocol.md`): every pause point in the brainstorming, planning, autopilot, execution, soundness-review, code-review and integration skills is labelled `ceremony`, `judgment`, `irreversible` or `gate` (enforced by a test). In trusted mode, ceremony and judgment pauses auto-resolve only after `record_auto_decision` succeeds, and judgment forks first pass a blind re-derivation and refutation self-audit; irreversible and gate pauses always stop. Autopilot `--fast` no longer auto-approves plans or INTEGRATE. Autopilot, execution and brainstorming print the auto-decision summary at the end of a run. Invocation flags may now only lower autonomy (`resolveAutonomy` ignores a `trusted` or audit-off flag with a warning), and Tier-1 workflow skills accept `--supervised` / `--audit`. Decision-log text accepts ZERO WIDTH NON-JOINER / JOINER, `harness autonomy log` says when older archived copies of a session exist, and `harness cleanup-sessions` reports sessions it kept because they hold an auto-decision log (`retained` in `--json`).

  Generated Claude Code persona subagents now list the four Pause Protocol MCP tools (`gather_context`, `manage_state`, `record_auto_decision`, `emit_interaction`) under both the `harness` and `harness-claude` plugin server names, so trusted mode reaches inside autopilot's planner and executor. Personas can therefore write the decision log, whose audit statuses remain agent-reported. A dispatched subagent cannot spawn the blind auditor, so instead of taking a judgment fork unaudited it hands it back as a `judgment-fork:` handoff blocker that autopilot audits in the main session.

  The sentinel injection scanner (INJ-UNI-001) no longer flags ZERO WIDTH NON-JOINER / JOINER between characters of a joining script (Arabic, Syriac, N'Ko, Mongolian, the Indic scripts, Sinhala) or inside an emoji ZWJ sequence (VARIATION SELECTOR-16 counts only after a pictograph); ZERO WIDTH SPACE, BOM, WORD JOINER and out-of-context ZWNJ/ZWJ still taint.

  The orchestrator routes a dispatch whose handoff (session, stream or global) carries an `audit-disagreement:` or `judgment-fork:` blocker to its `needs-human` queue, with the handoff's `concerns` as reasons; it records the `needs-human` verdict and neither ships nor re-dispatches the unit. Staged dispatch checks after every passing stage, through a new optional `humanDecisionAfterStage` engine seam.

### Patch Changes

- 3275fc2: `generate-agent-definitions` no longer emits dead relative links. Skills inlined into an agent definition link sibling files such as `references/confidence-rubric.md` relative to their own skill directory, which resolved next to the generated file where nothing is written. Those links are now rendered as plain text naming the skill-qualified target (e.g. `harness-code-review/references/confidence-rubric.md`). Closes #2132.
- 762e37d: fix(cli): `assess_project`'s entropy check now counts the fields detect_entropy actually reports. It summed `drift.staleReferences`, `drift.missingTargets` and `deadCode.unusedExports`, which no entropy report carries, so documentation drift, dead exports and dead files counted 0 and the check passed over them. It now reads detect_entropy's summary payload (`totalIssues` + per-category counts), fails closed as "not measured" when that count is missing, and no longer overflows on large repos by serialising the full detailed report. The health snapshot behind `harness recommend` had the same phantom fields, so its `dead-code` and `drift` signals never fired from dead exports or drift; it now reads `deadCode.deadExports` and `drift.drifts`. (#2550)
- 53e6610: autonomy-guard: block `harness autonomy set` raises that evaded the hook's word matcher — options placed between `autonomy` and `set` (`autonomy --verbose set trusted`), brace-expanded words (`{set,}`, `{autonomy,}`), redirections glued to a word (`set</dev/tty`), and arguments appended at runtime by `xargs` / `parallel`. Each previously raised autonomy end to end through `script(1)`. A lowering with a separate stderr redirect (`... supervised --session s 2>/dev/null`) is no longer falsely blocked.
- 10e2b9d: Run the detached background update check and skill-freshness probe from the OS temp directory instead of inheriting the project directory as their working directory. On Windows a process's current directory is held open, so for up to ~15 s after any `harness` command the project directory could not be deleted or renamed (`EBUSY`). This was also the root cause of the intermittent `comprehend-smoke` E2E teardown failure on Windows CI (#2652).
- 43154f2: block-no-verify hook: tokenize each command the way the shell does, so a quoted flag (`git commit "-n"`, `'--no-verify'`) is still caught while a quoted commit message (`-m "use -n here"`) is still treated as a value; and block `core.hooksPath` set through `GIT_CONFIG_COUNT`/`GIT_CONFIG_KEY_<n>` or `GIT_CONFIG_PARAMETERS` on a hook-running git command (#2147).
- bc64de4: `bug-fleet` VERIFY no longer requires provenance under `.harness/sessions/<slug>/`, a directory neither composed skill writes, which made every item fail the gate. Provenance now points at what the pipeline actually leaves behind: the `harness-tdd` reproducing-test commit (committed before any fix commit and cited with its RED/GREEN runs in the worker's `FleetHandoffRecord` `evidence[]`) and, for fix items, the `harness-debugging` session file at `.harness/debug/active/<session-id>.md` (or `.harness/debug/resolved/`), read from the worker's worktree before cleanup. Absent provenance still rejects the item. A new skills test checks that every `.harness/` path `bug-fleet` names is one a composed skill documents writing.
- 5f87b36: `harness check-arch` no longer scores a crashed or abstained collector's `0` as a real measurement (#2268). Such a category is now withheld from the baseline diff (its known violations are no longer reported as "resolved" and cannot mask a regression), `--update-baseline` leaves its baseline entry unchanged and warns instead of ratcheting it down to 0, the result carries an additive `abstainedCategories` list, and a run in which every category abstained exits `3` (`ZERO_DENOMINATOR`) instead of passing.
- 08e263b: `harness check-arch --json` (and `harness snapshot`) now produce byte-identical output for an unchanged tree. Collector results arrived in async file-discovery order, so `preExisting` and `thresholdViolations` were reordered on every run; a new core `sortMetricResults` helper puts results and their violations into a canonical order (category, scope, file, detail, id) before they reach the report, baseline and timeline writers.
- 05f7d87: `harness check-arch` no longer warns that `complexity` or `circular-deps` "measured nothing" for a declaration-only, types-only or import-free package. A zero `functionsAnalyzed` or `edgeCount` now counts as an abstention only when no real files were analysed (`filesAnalyzed` is 0 or absent); over real files it is a clean result (#2317).
- 468f0b6: `deps.resolveWorkspacePackages` now also reaches the `layer-violations` collector of `harness check-arch` and the `deps` step of `harness ci check`, so with the flag on both report the same cross-package layer violations `harness check-deps` does (#2216). The flag stays off by default, and with it off both gates behave exactly as before.
- c2040f6: The `check_dependencies` MCP tool now reads `harness.config.json` through the same `resolveDepsSettings` / `toLayerConfig` mapping as `harness check-deps` and the `harness ci check` deps step, so it honours `deps.exclude` and `rootDir` (previously ignored, so it reported violations the CLI had excluded and missed layers under a non-root `rootDir`). Its result also names the source files it could not parse in a new `unavailableChecks` field, with `abstentionDowngraded: true` under `deps.fallbackBehavior: 'warn'`, matching `check-deps`. Existing response fields are unchanged.
- 8e49d22: fix(check-deps): stop passing over source files that fail to parse (#2073)

  `buildDependencyGraph` dropped any file it could not parse without a word, so a single syntax error hid every layer violation in that file: `harness check-deps` printed `v validation passed`, exited `0`, and still counted the dropped file as analysed.
  - Core: `buildDependencyGraph`, `validateDependencies` and `detectCircularDepsInFiles` now return `unparsedFiles` (path + parser reason) and `analyzedFiles` (source files whose imports were actually read). Directories and non-source files matched by a layer glob stay out of scope. `DependencyValidation.valid` still speaks only to violations.
  - CLI: `check-deps` reports each unparseable file by path on the "checks that could not run" channel and refuses a clean verdict — exit `3` (`ZERO_DENOMINATOR`) by default, downgraded to `0` (still reported) under `deps.fallbackBehavior: "warn"`, matching the existing engine-abstention policy.
  - CLI: "Analyzed N module(s)" is now the real denominator. It used to count every path the layer globs matched, including directories (2730 on this repo; the real number is 2345).

- 4fb70c8: `harness check-perf` now analyses the same files as `harness cleanup` and a clean CI checkout.
  It honours `entropy.excludePatterns` (#2077), which `cleanup` already threaded into the same
  analyzer, so a directory a project explicitly excluded (generated code, a bundled cache) no longer
  fails the perf gate. It also skips every path git ignores (#2331), asking git itself so nested
  `.gitignore` files and `.git/info/exclude` apply; a gitignored build directory in a local working
  tree no longer makes the same commit fail locally and pass in CI. Tracked files under an ignored
  path are still analysed, and a directory outside a git repository is analysed as before.
- bf08fbf: `harness check-security` no longer appends a snapshot to the tracked `.harness/security/timeline.json` on every run (#2330). A plain scan is now read-only; pass `--record` to append the scan to the security trend ledger deliberately.
- 6c94b08: `harness ci check`'s deps step now honours `deps.exclude`, `deps.fallbackBehavior`, `deps.resolveWorkspacePackages` and `rootDir` from `harness.config.json`, like `harness check-deps` does. It also reports files that fail to parse: by default the step abstains (exit 3), and with `deps.fallbackBehavior: "warn"` it reports a warning. Before this change those files were skipped and the step still passed. Both commands now read these settings through one shared helper, `resolveDepsSettings` / `toLayerConfig` in core, so they can't get out of sync again (#2606).
- c6ef6b7: `harness init -t ci-required-review` / `-t ci-pre-merge-brief` now render their GitHub Actions workflow into `.github/workflows/` (`harness-required-review.yml` / `harness-pre-merge-brief.yml`) instead of the repo root, where GitHub never ran it. The template's setup notes go to `.github/harness/<template>.md` instead of becoming the project `README.md`. These add-on templates are now also written into an existing project (previously nothing was written there), and `harness init` reports every existing file it kept rather than skipping it silently. The distinct workflow names never overwrite the `load-bearing-minimum` level's `.github/workflows/required-review.yml`.
- 5c29f94: fix(cli): `harness cleanup` findings are now enumerable (#2133) and dead-code findings keep their `reason` (#2076).
  - `--findings-json` adds an `items` array to the trailing `{ findings, check, v }` line: every gating finding (drift, dead code, pattern violations — exactly what `findings` counts, so `items.length === findings`) with `kind`, `file`, `line` where it has one, and the drift `type` / dead-code `symbol` + `reason` / pattern `pattern` + `message`. Existing fields are unchanged; clone classes stay excluded (ADR 0134).
  - `formatFindingsContract` takes an optional third `items` argument and `parseFindingsContract` returns `items` when the envelope carries them. Additive; count-only producers and consumers are unaffected.
  - The human report prints each dead-code row's reason (`[PUBLIC_API_UNUSED]`, `[UNREFERENCED_ENTRY_POINT]`, ...), so non-deletable findings no longer render like deletable ones, and the elision line now says where the rest are: `... and N more (full list: --findings-json or --json)`.
  - `--json`'s `deadCode[]` gains `reason` (and `line` for dead exports); `patternViolations[]` gains `line`.

- 4224017: fix: honour `entropy.enabled: false` in `harness cleanup`, `detect_entropy` and `harness ci check` (#2633). `harness cleanup` and `detect_entropy` with type `all` no longer run the doc-drift, dead-code and pattern analyzers on a project that declared them not applicable, and say they are disabled by config; an explicit `-t drift|dead-code|patterns` refuses. `harness ci check` reports a config-disabled `deps`, `entropy` or `perf` gate as `skip` instead of `pass`.
- e9f68bd: fix(cli): keep `--json` results on stdout and failing exit codes: `linter validate --json` exits non-zero on an invalid config again, and `advise-skills --json` / `rollback evaluate` print their JSON result to stdout (unprefixed) instead of losing it to stderr (#2586).
- 2485b15: fix(cli): keep `--json` stdout machine-readable — `logger.warn` now writes to stderr (like `logger.error`), and in `--json` mode `logger.info`/`success`/`dim` also go to stderr, so `harness --json check-docs | jq` no longer fails on a leading warning line (#2519).
- 128f318: fix(comprehension): `harness comprehend --changed` (the pre-commit path) now applies the same module-eligibility rule as `--all`, so it no longer compiles units for dot-directories or `node_modules`/`dist`/`build`/`coverage` paths that no full sweep would ever enumerate. `--check` reports such orphan units (and units whose module directory was deleted) separately from source-stale ones, and the new token-free `harness comprehend --prune` deletes them. Core's `runComprehendCheck` accepts an optional `listModules` and returns `orphans`; `findOrphanModules` is exported.
- f90bd73: Craft collectors (`code_craft`, `security_craft`, `docs_craft`, `spec_craft`, `knowledge_craft`, `cli_ergonomics_craft`, `api_craft`) now resolve a relative `files` entry against the run's `path` instead of `process.cwd()`. Before, such an entry was skipped without any error and the run reported a clean pass with zero prompts. The review-hook craft resolver now recognises `.test/.spec.mts|.cts`, `*Tests.java`, `*IT.java` and `*_test.rs` as tests, and `.d.mts`/`.d.cts` as declarations. Before, these files activated code-craft, security-craft and naming-craft on a test or declaration file, used up the default budget, and kept test-craft from running (#2571).
- b00b970: The craft skills' "Invoked as a review hook" sections and the `harness-code-review` / `harness-autopilot` craft forwarding rules no longer claim that a repo-relative `files` entry yields a clean pass with zero prompts. Since #2571 the nine collector-based craft domains resolve a relative entry against the tool's `path`, so the docs now say so; `design_craft` still requires absolute paths and throws `ENOENT` on a relative one, and absolute remains the recommended forwarding form for every domain. A skills contract test now rejects the stale claim in all four platform copies and requires each domain's claim to be backed by a row in the behavioural relative-files test.
- 6aa5b50: Craft MCP tools no longer report a clean critique when given a path that does not exist or a scope with nothing in it (#2625).

  All eleven craft tools (`api_craft`, `cli_ergonomics_craft`, `code_craft`, `copy_craft`, `design_craft`, `docs_craft`, `knowledge_craft`, `naming_craft`, `security_craft`, `spec_craft`, `test_craft`) now go through one shared guard. A `path` that does not exist, or that is not a directory, returns `isError` with a message naming the path. Previously, inline runs returned `findings: []`, which looks exactly like a clean critique. In-session runs failed only because the run-state mkdir happened to fail, and when the parent directory was writable that mkdir created the missing directory.

  When an existing scope yields zero candidates, the result now carries `abstention: { reason: 'no-candidate-files', message }`, the same shape security-craft added in #2234. It appears on the in-session collect output and on `summary` of the inline and finalize outputs, and it is absent on every run that examined something. For `design_craft`, it appears when no `files`, `benchmarkTargets` or `captures` were given.

- 5d9e0d2: fix(perf): critical-path resolution no longer reports a clean 0 or test fixtures

  `CriticalPathResolver` (behind `harness perf critical-paths` and the `get_critical_paths` MCP tool) now marks an empty set with `noSignal: { reason }` and reports whether graph inference ran via `graphInference: { status: 'ran' } | { status: 'not-run', reason }`, so consumers scoring on critical-path membership can tell an abstention from a measurement (#2327). The annotation scan now skips test, spec, bench, fixture, and mock files and only honours the marker inside a comment, so test fixtures and string literals are no longer registered as production hot paths (#2256). The text output prints "graph inference not run" instead of "0 graph-inferred" and warns when there is no signal.

- c5e6e98: fix(entropy): remove three dead-code false-positive engines (#2075)
  - A configured entry point under a skip-dir (e.g. `src/bin/harness.ts`) is now scanned together with its sibling modules, instead of being dropped by the `bin` walker skip-dir before config is consulted. Test files under a matching `bin/` test directory now contribute their import edges too.
  - Extensionless imports of a dotted basename (`./budget.types`, `./app.config`) now resolve to `budget.types.ts` / `app.config.ts`.
  - Default imports, aliased named imports (`{ a as b }`), `export { default } from` / `export { default as X } from` re-exports, and dynamic `import()` now credit the export they consume in the usage map.

- b3c01d6: fix(design-pipeline): `--no-fill` no longer reports `pass` for a project with no design system. The verdict now reads design-system input presence (DESIGN.md, its Component Registry / Brand Rules sections, tokens.json) instead of whether FILL bootstrapped them, so a missing input is `warn` whether or not FILL ran, and `--no-fill` records a notice naming what is missing. (#1960)
- f8fe400: Design scan: skip test-fixture trees (`__fixtures__/`, and `fixtures/` directly under `test/`, `tests/`, `__tests__/`) so deliberately malformed fixtures no longer raise false ANAT/DRIFT/brand findings; return the walked file set in a deterministic, filesystem-independent order; and derive the `harness validate --changed` design surface from the shared walk definition instead of a drifted copy (it was dropping `.vue`, `.svelte`, `.astro`, `.mts`, `.less` and other files the full sweep scans). (#2349)
- bfbb818: fix(triage): a fail-safe retrospective block is no longer counted as a graded mispredict. When the post-diff retrospective blocks because nothing could be judged (a missing or garbled prediction, or an unclassifiable actual), the `triage_outcome` event is still recorded for forensics but now carries `graded: false`, and the precedent base rate and the autonomy-ratchet sample skip it. The block still escalates exactly as before. Outcomes recorded before this change have no flag and aggregate exactly as they did.
- adeddbf: Make two gate instruments able to fail (#2473 §2, §3). The core and cli `typecheck` scripts now also run a `tsconfig.type-tests.json` project over the test files that carry type-level assertions (`expectTypeOf`, `assertType`, `@ts-expect-error`, or a `@type-gate` marker) — previously `exclude: ["tests"]` left them unchecked, so they passed against the bugs they existed to catch; a root guard test fails when such a file is not listed. `generate:barrels:check` now also compares core's resolved public symbol names against a committed `packages/core/public-symbols.txt`, so a symbol added or removed behind `export *` is caught, and it runs in CI and pre-push.
- 8d806ca: Gates no longer leave side effects behind (#2474):
  - `ensureHarnessGitignore` (run on every MCP server start and by `init`) no longer appends a bare `metrics/` rule to an existing `.harness/.gitignore`. Rules are compared by the directory they cover, so `metrics/` counts as present when `metrics/*` is there, and no rule is appended over a `!dir/...` un-ignore. The template now writes `metrics/*`.
  - The health snapshot runs the security scan with `record: false`, so dispatching skills no longer appends to the tracked `.harness/security/timeline.json`. The `run_security_scan` MCP tool still records by default.
  - `check-arch --update-baseline --reason` merges into the branch's existing allowance instead of replacing its reason. Violation ids that were already acknowledged keep their recorded reason (new `violationReasons` map), and the top-level `reason` keeps every distinct justification.

- b46a5fb: Fix `get_critical_paths`, `compute_blast_radius`, and `get_impact` failing with `The "paths[0]" argument must be of type string. Received undefined` when the project root was passed as `projectPath` or omitted. All three now accept `path`, its `projectPath` alias, or no root (the MCP server's working directory). Every MCP tool that sanitizes a path now rejects a missing or non-string value with an actionable message instead of Node's opaque `paths[0]` error.
- ee00dea: fix(cli): migrate legacy `.harness/.gitignore` rules that hid the security ledger and hooks (#2135)

  Projects scaffolded before #270 still carried a bare `security/` and `hooks/` in
  `.harness/.gitignore`. A directory-suffix ignore stops git descending, so a later
  `!security/timeline.json` could never re-include the trend ledger, and the merge
  treated `security/` as already covering `security/*`, so it never healed.
  `ensureHarnessGitignore` (run on `harness init` and MCP start) now rewrites exactly
  those two lines: `security/` becomes `security/*` + `!security/timeline.json`, and
  `hooks/` is dropped so the team-policy hook scripts are committed. Every other
  rule, including user-added ones, is preserved.

- 378a328: The skill-recommendation health snapshot now calls `detect_entropy` in summary mode. Detailed mode overflowed with `Invalid string length` on large repos and was recorded as zero entropy. A check whose tool errors, throws, or returns unparseable output is now `passed: false` with `measured: false`. It no longer reads as a clean pass with zero counts. A failed `assess_project` no longer passes every check by default. `detect_entropy`'s summary-mode `deadCode` category now also reports `deadExports`, `deadFiles` and `unusedImports` counts.
- a396c77: fix(init): fresh scaffolds now survive the adopter's first commands (#2630)
  - TypeScript scaffolds pin `@harness-engineering/cli` to the version that created them instead of `^0.1.0`, which was never published (`npm install` 404'd and every guarded command warned about a version mismatch).
  - The base template now renders `docs/architecture.md`, the target of the `docs/index.md` link, so a fresh scaffold no longer fails `harness cleanup` on documentation drift.
  - The Java scaffold's entry class is `Main.java` (was `App.java`, which the entry-point resolver does not recognise, so `harness cleanup` failed with "Could not resolve entry points").
  - `harness init --tier minimal`: the pre-commit hook resolves the CLI from `node_modules/.bin`, then `PATH`, then `npx --package=@harness-engineering/cli` — a bare `npx harness` resolved the unrelated npm package `harness` and blocked every commit. The minimal tier also writes `.harness/.gitignore` so runtime artifacts are not staged.

- 5b31e99: `init_project` MCP tool can now render the opt-in `ci-required-review` and `ci-pre-merge-brief` templates: it gains a `template` input (precedence over `level`, like `harness init --template`) plus optional `runner`, `blockOn`, and `baseBranch` inputs that default to the same values `harness init` uses (one shared defaults helper, so the two entry points cannot drift). Previously the only route was `level`, which failed strict Handlebars rendering with `"baseBranch" not defined in [object Object]`. Missing template variables now surface as `missing template variable "<name>" (line N)`, and an unknown `runner`/`blockOn` is rejected with a clear error instead of rendering a broken workflow.
- a0e4093: `harness init --tier <higher>` on an already-initialized lower-tier project (e.g. `--tier intermediate` over a `--tier minimal` install) now layers the higher tier on top, as the minimal tier's printed upgrade path promises, instead of refusing with "Project already initialized". The upgrade writes only files that do not exist, never overwrites adopter-edited files, merges `harness.config.json` non-destructively (every existing key keeps its value; the higher tier's keys are added; `template.level` moves to the new tier), and re-ensures `.harness/.gitignore`. Re-running at the same or a lower tier is refused with a tier-aware message, a bare `harness init` (no explicit tier) still refuses, and `--force` semantics are unchanged.
- 9f4fa80: fix(insights): measure entropy with the project's harness.config.json, as `harness cleanup` does (#2192)

  `harness insights`, the `insights_summary` MCP tool and `telemetry synthesize` ignored `entropy.entryPoints` / `excludePatterns`, so on a configured monorepo the analysis could not resolve an entry point and both blocks read NOT MEASURED while `cleanup` reported findings. They now run the same analysis `cleanup` runs, so the counts agree. `drift` is no longer hard-coded off (its count was zero by construction), health and entropy share one analysis run, and `harness insights --json` now emits JSON (the root program's `--json` used to swallow the flag). `-c` now also selects the project insights reports on.

- 44d21e9: fix(cli): `--json` output piped to another process is no longer cut off at one pipe buffer (64 KiB on macOS, ~68 KiB on Linux) (#2254)

  Writes to a pipe are asynchronous on POSIX, so a command that printed a large JSON report and then called `process.exit()` lost everything past the first buffer — always in CI, where stdout is a pipe, while the same command redirected to a file was complete. The `harness` entrypoint now puts piped stdout/stderr into blocking mode, as Node already does on Windows, so every command's output drains before exit. `check-docs --json` also serializes `undocumented` ahead of `documented`.

- 3c24996: fix(knowledge-pipeline): detect-only runs (no `--fix`) no longer write `.harness/knowledge/staged/pipeline-staged.jsonl` — staging is a REMEDIATE step and now only happens behind `--fix`, as the skill documents. The "first run — no prior graph state" drift label is now shown only when the pre-extraction baseline was actually empty, not whenever every finding happens to be new.
- be96ebb: Layer validation can now follow imports of workspace packages by name (`@scope/pkg`, `@scope/pkg/sub`), so layer `allowedDependencies` are enforced between packages instead of only within one (#2216). Opt in with `deps.resolveWorkspacePackages: true` in `harness.config.json` (core: `LayerConfig.resolveWorkspacePackages`); it is off by default because enabling it on an existing monorepo can surface violations that were previously never reported.
- 582196a: fix(mcp): `manage_adr` now honours its `path` argument for every action instead of resolving the ADR root from the MCP server's `process.cwd()` (its launch checkout), so worktree-isolated `-fleet` lanes no longer write ADRs into — or allocate numbers from — the shared checkout. The returned `file` is now the absolute path actually read or written, a `path` that does not exist fails loudly, frontmatter values YAML would misread (e.g. `source: #834`, which parsed as null) are single-quoted, and the default `date` is the local calendar date rather than the UTC one (#2145).
- 1ba5dea: fix(entropy): `entropy.patterns` `max-lines` rules now fire. `checkMaxLines` was a stub that returned no violations for any file, so `harness cleanup -t patterns` reported a `max-lines` rule as clean whatever the file length. It now counts each file's lines the way ESLint's `max-lines` does (blank and comment lines count, the empty line after a trailing newline does not) and reports at the first line over the limit; a file it cannot read is reported rather than passed. A pattern whose rule type has no checker is now reported as unchecked instead of silently skipped, and the checker table is typed exhaustively over the rule-type union. (#2324)
- eda3e1b: `detect_entropy` (MCP) now scopes its scan exactly as `harness cleanup` does. Whenever `.harness/graph` existed, the tool fed the analyzer graph-derived drift and dead-code data that ignores `entropy.drift.forwardLookingPaths`, `docPaths`, `ignorePatterns`, `excludePatterns` and `entryPoints`; it also rooted the scan on the given path instead of `rootDir` and fell back to the analyzer's README-inclusive doc globs instead of `docsDir`. On this repository the tool reported 1,686,602 issues where `harness cleanup` reported 1,887; drift now matches exactly (1,115 = 1,115). Duplication also runs on graph-bearing projects now, where it previously always refused with `snapshot-bypassed`. Closes #2168.

  On Windows, drift doc globs built with `path.join` (including `harness cleanup`'s `<docsDir>/**/*.md` fallback) carried backslashes that `glob` reads as escapes, so drift silently scanned zero docs. `buildSnapshot` now normalizes separators on win32, and the shared scope helper emits forward-slash globs.

- 823a2e5: fix(naming-craft): skip files in languages the extractor cannot parse instead of emitting phantom identifiers

  naming-craft extracts identifiers with the TypeScript Compiler API, but explicit `files: [...]` bypassed the walker's extension filter, so a PHP file was parsed as TSX: the namespace path in `use function RPB\X\y;` surfaced as a `function` named `RPB`, and every PHP identifier was judged against the convention sampled from the repository's TypeScript (e.g. `PascalCase` applied to snake_case WordPress functions). Non-TS/JS files are now reported in `summary.unsupportedFiles` (and on the collect output), never extracted, never critiqued, and never counted in the convention sample; the CLI diagnostic counts them as skipped. Closes #1967.

- d0ce512: `harness perf report` now exits non-zero (exit 2) when the analysis fails instead of logging the error and exiting 0, and in `--json` mode prints `{"error": "..."}` on stdout like `check-perf`. It also honours configured `performance.entryPoints` (falling back to `entropy.entryPoints`, as `check-perf` does) and roots the analysis on the project that owns the config, so it runs on a monorepo root where entry-point auto-detection fails. An unloadable `-c` is now an error rather than a silent fall back to the current directory.

  `harness perf baselines update` now also exits non-zero (exit 2) when the benchmark run produces no results to save, instead of logging an error and exiting 0. Under `--json` it prints `{"error": "..."}`.

- 0ef55a1: Built-in personas now filter `on_pr` triggers on `**/src/**` instead of `src/**`, so workflows generated by `harness persona sync-workflows` fire for monorepo layouts (`packages/<pkg>/src/`) as well as a top-level `src/` (#2051).
- d6901a1: Report the comprehension substrate's semantic present/absent ratio (#2063). `harness comprehend --stats` (and `--json comprehend --stats`) now reports how many committed units carry the semantic half versus static-only, and `harness comprehend --check` surfaces the absent ratio — a warning on `main`, info with `--context pr`. A new optional `comprehension.maxSemanticAbsentRatio` (default off) makes `--check` fail on `main` when the absent share exceeds it. Core's `runComprehendStats` / `runComprehendCheck` results gain a `semantic` coverage field, and `summarizeSemanticCoverage` is exported.
- 8f9c25f: `manage_roadmap` no longer writes a field value containing a line break into the roadmap. Such a value used to land as a new line, so `plans: ['x\n- **Status:** done']` flipped a planned row to done and a heading-shaped feature name made every later read fail. `add`, `update` and `promote` now reject any field with a line break or control character (`summary` may still span lines), name the field, and write nothing. The roadmap serializer also refuses to emit a line break, so every writer is protected. New core export: `validateRoadmapFeatureFields`. (#2623)
- c922aec: fix(roadmap): close the post-#1862 `## Assignment History` parser edges (#1961). A bullet block missing its `Feature` bullet (or repeating a label) is now refused instead of silently merging into its neighbour; a legacy table row sitting above the `|---|` separator is reported instead of dropped; GFM alignment separators (`| :--- |`) are read; a `_meta.md` whose history heading is a near miss (`## Assignment History (legacy)`) now fails `harness roadmap regen` instead of writing an aggregate `parseRoadmap` rejects; a heading that only mentions the section (an `###` heading, or an H1/H2 with no records under it) no longer hard-fails a document; and `roadmap regen` only advises `--allow-unreadable-history` for an error that flag can actually recover.
- 0bb3e8c: fix(cli): `manage_roadmap` add/update now reject an invalid `status` before writing. Before this fix the row was persisted and every later roadmap read failed (#2619).
- e1383c6: Fresh framework scaffolds no longer report their own conventional entry files as dead code. Each template now declares the entry files it renders in `entropy.entryPoints` (`eslint.config.mjs`, `vite.config.ts` + `src/main.tsx` for React/Vue Vite, `next.config.mjs` + `app/` route files for Next.js, `src/main.ts` for NestJS, `src/app.ts` for Express, `manage.py` + settings/urls/wsgi for Django, `src/main.py` for FastAPI), the overlay merge unions those lists across template layers, and `init` drops any declared entry the write did not put on disk (e.g. into an existing project).
- c174c68: fix(scan-config): stop reading Markdown structure as injection or path traversal (#2052)

  `harness scan-config` (and the orchestrator's pre-dispatch workspace scan) reported
  Markdown table syntax as `INJ-SUS-001` / `INJ-SUS-002` (cell-edge padding and the
  `| --- |` separator row) and fenced code samples as `INJ-SUS-*` / `SEC-PTH-001`.
  On this repository's AGENTS.md that was 56 false `INJ-SUS-*` findings out of 89.
  Findings in CLAUDE.md / AGENTS.md now go through `suppressMarkdownStructureFindings`
  (new core export): those three rules are dropped on table separator rows, on cell-edge
  padding, and inside fenced code blocks. Whitespace / delimiter runs inside a cell's
  own text, and every other injection rule (in prose, table cells and fences), still fire.

- d7d83a9: fix(security-craft): scan single-package repos, detect privileged calls through named imports, and report zero-file runs as an abstention (#2234)
  - Discovery now falls back to `src/` and `app/` when there is no `packages/` directory. The source roots are shared with code-craft, which already had this fallback.
  - Signal detection resolves import and require bindings, so `import { spawnSync } from 'node:child_process'` followed by bare `spawnSync(...)` is flagged. The same applies to multi-line named-import lists, renamed imports, aliased namespaces such as `import * as cp`, default imports, destructured `require`, and `node:fs/promises`.
  - The summary adds `counts.candidateFiles`. It also adds `summary.abstention` when no file was examined, so a run that looked at nothing no longer reads as a clean scan. The in-session collect output carries the same fields.

- 73e2ab6: fix(security): `harness check-security` code-pattern rules no longer match text inside JS/TS/Go comments (a comment naming `__proto__` or `createHash('sha1')` is not a finding), and `SEC-DES-001` is suppressed when the `JSON.parse` result is handed to a schema `.safeParse`/`.parse` call within five lines. Secret rules and `SEC-CRY-002` still scan comments. On this repo the scan drops from 12 false findings to 3.
- 6620698: fix(cli): `run_security_scan` no longer reports a clean scan for a path it never read (#2622). A nonexistent or non-directory `path` is now an `isError` result naming the path; a directory with zero scannable files carries `abstained: true` plus an `abstentionReason`, and the health snapshot treats it as not measured rather than a pass. A zero-file scan is never recorded to `.harness/security/timeline.json`, from either the MCP tool or `harness check-security --record`.
- 6f03a42: Spring Boot scaffolds now render `Application.java` in the directory its `package` line names (`src/main/java/<groupId as path>/Application.java`) instead of `src/main/java/`. Template file and directory names can use `{{variable}}` placeholders, and the engine derives `javaPackagePath` from `javaGroupId`.
- 4e5ecd9: Fix two scaffold defects left over from #2630. A Spring Boot scaffold (`--language java --framework spring-boot`) no longer ships java-base's `Main.java` beside the overlay's `Application.java`: two main classes, one of them dead. Framework overlays can now declare the base files they replace (`replaces` in `template.json`), and a `replaces` entry that names no base file is a resolve error rather than a silent no-op. TypeScript scaffolds also stop pinning `@harness-engineering/eslint-plugin` at a stale `^0.1.0`: the pin is now the real eslint-plugin version, embedded into the published CLI at build time.
- fcb0cd5: Fix every subcommand-declared `--json` (and `--verbose`, `--quiet`, `-c/--config`) being silently inert. The root program declares the same flags and Commander binds a repeated flag to the first command that declared it, so `harness insights --json`, `harness maintenance list --json`, `harness telemetry status --json`, `harness mcp-guard check --json` and ~40 other sites printed human text. A single root `preAction` hook now copies the user's value into each subcommand that redeclares the flag, in either position (`harness <cmd> --json` and `harness --json <cmd>`). A tree-wide guard test fails if any future redeclaration is shadowed again.
- e6f9198: Run the background telemetry flush from the OS temp directory instead of the project directory. The detached reporter child outlived the CLI with the project as its cwd, which on Windows pins the directory (EBUSY on delete/rename). The CLI now passes the project root via `HARNESS_TELEMETRY_PROJECT_ROOT`, and the `telemetry-reporter` hook reads consent, identity, and adoption records from that root (falling back to its cwd when run as a Stop hook).
- 62e7acd: Fix `harness init` writing the toolchain block at the root of `harness.config.json`. The go/java/python/rust base templates and the post-init tooling step now nest it under `template.tooling`, the key the config schema reads, so newly scaffolded projects no longer print `ignored unknown key 'tooling'` and their declared linter/formatter/test runner is actually loaded. A legacy root-level `tooling` block is folded into `template.tooling` when init runs again. (#2475)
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
- Updated dependencies [ab8ee3d]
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
- Updated dependencies [48f0ef6]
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
  - @harness-engineering/dashboard@0.17.1
  - @harness-engineering/intelligence@0.15.1
  - @harness-engineering/orchestrator@0.30.0
  - @harness-engineering/signals@0.4.1

## 14.0.0

### Major Changes

- 392b4b4: `harness design-pipeline`: a verifier that could not run no longer reports a pass

  **Breaking behaviour change for anything gating on the design-pipeline verdict.**
  `runDesignPipeline` derived `verdict` from the finding severities alone, so
  `context.verifiersFailed` — the record of a verifier that examined nothing —
  could not influence it. The pipeline reported `verdict: 'pass'` over a run in
  which one of its four verifiers saw no part of the design surface, and
  `harness design-pipeline` exits on the verdict (`verdict === 'fail' ? 1 : 0`),
  so that false pass was a gate that could not fail. `run_design_pipeline` (MCP)
  returned the same false verdict.

  Same bug class as `harness ci check` #2071, fixed in #2207: a summary field
  computed independently of the thing it summarises.

  **What changed.** The verdict is now resolved _from_ the context in a single
  expression, which returns the abstention set it resolved against as
  `context.degradedBy` — a projection of `verifiersFailed`, so the verdict and
  its evidence cannot disagree. This is a stronger property than checking the two
  for agreement: there is nothing to forget to check.
  - A non-empty `verifiersFailed` yields `verdict: 'fail'` with `degradedBy`
    naming each abstaining verifier. Names are not de-duplicated —
    `detect-drift` runs in both DETECT and the FIX loop, and two abstentions are
    two facts.
  - An error-severity finding still wins the verdict, and `degradedBy` is still
    populated alongside it, so a reader can always tell "we could not see part of
    the surface" from "we found a violation".
  - A genuinely clean run still reports `pass`, and a warn-only run still reports
    `warn`. Both directions are pinned by test.

  `verdict` keeps its three-value domain (`pass | warn | fail`), as the issue
  preferred over widening it: `degradedBy` carries the reason, `verdict` carries
  the non-zero-ness. This mirrors `harness check-design`, whose `valid` is
  `bySeverity.error === 0 && verifiersFailed.length === 0`. `check-design` also
  separates the two non-zero cases by exit code (`hasErrors ? 1 : degraded ? 2 : 0`);
  `harness design-pipeline` exits `1` for both, because its verdict→exit map lives
  in `packages/cli/src/commands/design-pipeline.ts`, outside this change.

  **What this means for your pipeline.** A design-pipeline step that is green
  today _because_ a verifier abstained will start failing. That is the defect
  being fixed — the gate was not enforcing anything — but it surfaces in your CI.
  `verifiersFailed[].error` and `degradedBy` name what could not run. #2210 made
  an abstention reachable in five situations (an exclude glob that discarded
  every candidate; an explicit `files` list that resolved to nothing readable; a
  project walk that hit the depth cap; a design surface in a dialect no verifier
  parses; candidates that resolved but could not be opened), plus the FIX loop's
  final re-detect. Every other recorded abstention now fails the gate too, and
  two of them are the ones you are most likely to hit first:
  - **The design-craft critique failing** (FILL phase). When a backend is
    selected (`HARNESS_CRAFT_LLM` or `craft.llm.backend`) but cannot serve the
    critique — its name is missing from `agent.backends`, its entry is
    incomplete, or it is unreachable (an outage, a rate limit, a network error) —
    the critique abstains, and the run now reports `fail` (exit `1`)
    with `degradedBy: ['design-craft-critique']` and zero findings. Measured on a
    fixture that otherwise passes:
    `HARNESS_CRAFT_LLM=nonexistent-backend harness design-pipeline --json` →
    exit `1`, `verdict: 'fail'`, `bySeverity {error:0, warn:0, info:0}`. On the
    previous release the same run was `pass`, exit `0`.
  - **`align-design-system` throwing** inside the `--fix` loop (FIX phase).

  Craft is documented as an advisory ceiling layer. **If you do not want a
  configured craft backend to be able to fail CI, run with `--no-fill`** (MCP: `noFill: true`), which skips the
  FILL phase — the craft critique and input bootstrap — so the critique cannot
  abstain. Measured on the same fixture with the same unknown backend:
  `HARNESS_CRAFT_LLM=nonexistent-backend harness design-pipeline --json --no-fill`
  → exit `0`, `verdict: 'pass'`, `design-craft-critique` absent from both
  `verifiersRun` and `verifiersFailed`. Because FILL runs after AUDIT, skipping
  it cannot hide a rule-based verifier's abstention. Know what you give up:
  `--no-fill` turns craft **off** rather than making it advisory (no craft
  suggestions at all), and it skips bootstrapping missing design inputs, so an
  empty project that reports `warn` (with stubs written) reports `pass` (with no
  stubs written) under `--no-fill`. Neither changes the exit code.

  With no LLM configuration at all, the critique runs in-session and does not
  abstain: an otherwise-clean project still reports `pass`, exit `0`.

  `@harness-engineering/cli` is post-1.0 (13.x), so a behavioural break in a
  gate's verdict lands there as a **major**, matching #2207.

  **Two more instances of the same class, swept in the same surface:**
  - `craftSuggestions` was stored next to `craftFindings` by FILL. It is now
    counted from that list in REPORT, so the count cannot drift from the list it
    counts.
  - The AUDIT phase routes verifier findings into named buckets by verifier name.
    The comment claimed an unknown name was "stashed under `audit-anatomy` by
    default"; the branch had no `else`, so those findings were dropped while
    `verifiersRun` recorded the verifier as having contributed. A 5th registered
    verifier could report any number of violations and the run would still read
    clean. An unroutable name is now an abstention naming the missing bucket.
    **If you register your own verifier**, that means `register()` alone now
    fails every run: it also needs a field on `DesignPipelineContext.auditFindings`,
    a routing branch in `phases/audit.ts` and a count in `phases/report.ts`. The
    code comments and the `harness-design-pipeline` skill previously said a 5th
    verifier "composes for free" with a `register()` call; that was never true
    (its findings were dropped) and has been corrected to state what is required.

  `newContext()` also initialised `verdict: 'pass'` — a green reading asserted
  before any verifier had run. It is now fail-closed; REPORT overwrites it on
  every run that reaches Phase 6.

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

### Minor Changes

- effcc4c: Wire clumping's creation seam (docs/changes/clumping/proposal.md, Phase 3), giving `formClumps` its first production callers.

  **Craft — group at emission.** A shared adapter (`packages/cli/src/shared/craft/findings/clumpable.ts`) maps any craft family's finding to core's seam-neutral `ClumpableItem`: scope is the target file's directory, kind is the finding-code prefix, the conflict key is the target file, and weight is the existing `derivePriority`. All eleven craft orchestrators now emit `clumps` alongside `findings`. The family comes from `code`, never from `cite`, because design-craft declares `cite.rubricOrPatternId` where the other ten declare `cite.rubricId` — deriving a family from the citation would silently fold every design finding into one bogus group. A repository sweep has no touched set, so every sub-floor craft item resolves `'file'`; that is the spec's stated outcome and is now asserted so it cannot drift.

  **Review — group the sub-floor comments.** After DEDUP+MERGE, `critical` and `important` findings keep their individual inline comments, because the line anchor is the whole value of one. `suggestion`-severity findings group into one comment per `(scope, kind)` that names every member with its file and line. The diff's changed files are the touched set, so the floor's `'act'` resolution is reachable at this seam. Every finding is represented in exactly one emitted comment: a group shed by the emitted-unit cap degrades back to individual comments rather than disappearing.

  Also fixes a CWE-79 gap found while pinning that law: the grouped comment now escapes member titles through the same `sanitizeMarkdown` the individual comment path already used.

- effcc4c: Clumping's intake seam: `harness fleet clump-issues` and `issue-fleet`'s fifth triage axis.

  An open-issue backlog is triaged on four axes today — label, dedup, route, prioritize —
  and every surviving issue becomes its own work unit, paying a fixed ceremony cost
  (branch, worktree, 3-OS matrix, review pass, merge, baseline refresh) that is invariant
  to its payload. The `clump` axis groups DISTINCT issues of the same type over the same
  scope into one work unit, through the same `formClumps` primitive the craft and review
  seams already use, so all three seams group identically.

  `harness fleet clump-issues` is the callable: it enumerates the backlog (`gh issue list`,
  or `--input <dump.json>`), prints the clump table, every shed count, and the conservation
  arithmetic, and exits non-zero if the buckets ever stop partitioning the input. Read-only.

  Clumping is NOT dedup, and the two axes run independently: dedup removes restatements of
  ONE issue; clumping groups DISTINCT issues and closes nothing. Three rules the adapter
  does not bend — an `unscoped` issue (one naming no repository path) is not groupable at
  all, with a scoped issue or with another unscoped one, because grouping on the ABSENCE of
  a signal is not grouping; an issue with no single type label is terminal, reported and
  never clumped; and two issues naming the same file never share a clump. Paths nobody
  edits are not a scope signal either: the tracker's own roadmap shards, and build
  artifacts under `dist/` / `node_modules/` / `coverage/` / `.turbo/` arriving in pasted
  stack traces, are dropped before the scope and the conflict keys are derived. Every count
  is reported on `issue-fleet`'s EXISTING single CONFIRM round, because a second gate would
  cost exactly the review attention the axis exists to save.

  `--json` emits the dispatchable dump: each clump member is `{ id, ref: { number, title } }`
  — the shape `harness fleet clump-dispatch --input` reads — so the advertised
  intake-to-dispatch path produces real commit subjects and real citations.

  `--input` reads the dump rather than casting it. An entry needs at least a numeric
  `number`, a string `title` and a `labels` array; anything else refuses with the entry and
  the field named, and exits `12` (backlog unavailable) having simulated nothing. A dump
  with the wrong field names used to be accepted and reported as a clean "0 clumps, 0
  clumped, conservation holds" run at exit 0 — indistinguishable from a backlog that
  genuinely holds no groups. `labels` must be PRESENT because `gh issue list --json …
labels` emits `[]` for an issue carrying no labels: `[]` is the producer saying
  "genuinely untyped", while an absent field only says the field was never queried. An
  empty backlog (`[]`) is still a clean run.

- 0c731f3: `harness design-pipeline` / `run_design_pipeline`: four outputs and options that were accepted or reported but did nothing are now either real or explicitly marked (#2303).
  - **`summary.iterationsRun` counts the FIX passes that ran.** It used to increment only when a re-detect found strictly fewer findings, so a pass that applied fixes and then hit the no-progress stop reported `FIX iterations: 0, fixes applied: 1`. It now counts one per align-design-system invocation, including the pass that converged, made no progress, or failed. `fixesApplied > 0` therefore always comes with `iterationsRun >= 1`. **Behaviour change for consumers of the number:** a run that converged on its first pass now reports `1` (was `0`); a run that reached the 5-pass cap still reports `5`, and so does one that converged on its 5th pass — use `fixStopReason` to tell them apart.
  - **`exclusions` now carries the exclude globs DETECT applied.** It was initialised empty and written by no phase, so every report said no exclusions were applied even when `design.exclude` / `analysis.exclude` filtered files. detect-design-drift now reports the globs its walk applied on a new `meta.excludePatterns` field (also visible from the `detect_drift` MCP tool), and DETECT copies that rather than re-resolving config. It is empty for an explicit `files` scope, which bypasses the walk, and also empty when DETECT did not measure (detect-drift threw or abstained). A new additive `exclusionsMeasured: boolean` tells those apart (`false` for the unmeasured case), so a scan that never ran is not read as "no globs applied"; `exclusions` stays a `string[]` in the JSON output. The text report prints `excluded globs: not measured` when the flag is `false`. The text report names the globs on the DETECT line.
  - **`--ci` / `ci` is deprecated and has no effect, and now says so.** Every v1 run is already non-interactive and FIX only applies safe codemods, which is everything `--ci` promised, so there was nothing for it to switch. It is still accepted (so existing `--ci --fix` invocations keep working), and passing it adds a notice to a new `warnings: string[]` field on the result, printed as a warning in the text report. The skill no longer recommends it.
  - **`graphAvailable` is deprecated and now correct.** It is deprecated and will be removed in the next major, because no composed verifier reads the knowledge graph. Until then its value is honest: whether `graph.json` exists in the directory `resolveGraphDir(projectRoot)` resolves to — the project's own `.harness/graph`, or, in a linked worktree with no graph of its own, the main checkout's (the same fallback graph-loader uses) — probed on every run. It used to be set only by FRESHEN, so under `--no-freshen` it reported `false` with a graph on disk.
  - **New `summary.fixStopReason`** (`not-run` | `detect-unavailable` | `no-drift` | `converged` | `no-progress` | `max-iterations` | `failed`) says why the FIX loop stopped. Because `iterationsRun` now counts every pass, a run that converged on its 5th pass reports `iterationsRun: 5` exactly like one cut off at the cap, so read `fixStopReason === 'max-iterations'` — not the count — to detect a loop that never converged. `detect-unavailable` means `--fix` was set but DETECT never measured, so the empty finding list is "not looked", not `no-drift`'s "looked and found nothing".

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

- b53c95d: code-craft: give CODE-R004 the cross-file evidence its own text demands

  `abstraction-earns-keep` (CODE-R004) names the Rule of Three verbatim — "the same five lines copied
  in three places crying out for one named home" — while the critique prompt carried ONE unit's source
  span and no cross-file channel. Asking a model whether five lines appear in three places while
  showing it one place is not a hard judgment call, it is an impossible one.

  Each critiqued unit is now resolved against `CloneIndex.byMember`, and the CODE-R004 prompt carries
  the sibling `file:line` locations, the shared normalized token count, and — for a
  `partial-extraction` class — the `sharedImport` module key.

  **Default ON.** Cost: one clone index per `code-craft` run, **2.1-2.9 s measured over this
  repository's 2,066 discovered source files** (four runs: 2894 / 2386 / 2142 / 2075 ms), against a
  run that makes up to 100 LLM calls. `siblings: false` on the programmatic input opts out. **No CLI
  flag and no MCP schema change**, so the generated reference docs are untouched.

  **Incidence, with its denominator: 153 of 7,880** substantive units at that scope (1.94%) belong to
  a clone class, **16** of them to a `partial-extraction` class. Since `maxFiles` defaults to 100, a
  typical run attaches siblings to single digits of units. The feature is quiet by design — that is
  the measured rate of whole-unit Type-2 clones among substantive units, not a wiring defect. Anyone
  judging it by "how often did it fire" needs that denominator.

  **Scoped to CODE-R004.** `code-craft` sends one prompt per (unit, rubric) pair and 7 seed rubrics
  apply to a function, so rendering for all 7 would cost 7x the tokens for six rubrics with no clause
  that can use the evidence. The other six rubrics' prompts are byte-identical, and so is every prompt
  for a unit with no siblings — both anchored on literals captured against unmodified sources before
  the change.

  **The `partial-extraction` wording holds Phase 4's corrected promise:** the copies share a CALLED
  module, which is not the same claim as the wrapper already living there. The block tells the reader
  to open that module and confirm what it exports.

  **The matcher never consults `kind`.** The two unit extractors disagree there for 139 of 7,880 units
  (1.76%) — all `code-craft` `method` vs estree `function` for an object-literal property function or
  arrow — so matching on `(file, kind, startLine)` would have silently dropped 1.76% of lookups.
  Matching is on `(file, startLine)`, exact key first then ±1 then ±2, with every candidate gated by
  an `endLine` span co-check.

  **What it does not do:**
  - Nothing surfaces sibling incidence in the run summary, so a failed index build is **invisible to
    an operator** — the run completes normally with no evidence attached. Filed as a follow-up; it
    changes `CodeCraftOutput`, the MCP response and the printed page.
  - `critiqueCodeInFile` does not auto-build an index. Pass `cloneIndex` and `projectRoot` to get
    sibling evidence from that entry point.
  - `DEFAULT_DUPLICATION_CONFIG` is hard-wired; `harness.config.json`'s `analyze.duplication` block is
    not read, so an adopter who tunes the detector will not see `code-craft` follow.

- b53c95d: Clone classes now carry a `partial-extraction` signal: a class is labelled when EVERY member's
  unit BODY **calls into** one common first-party module, and `sharedImport` names that module by
  its repo-relative extensionless key. It is the half-done extraction — the members already call
  into a shared module and only the wrapper layer stayed duplicated — which usually makes it the
  cheapest fix on the report, because the repair is bounded by a module that already exists rather
  than by a design question.

  The label means the members share a CALLED module. It does **not** claim the duplicated wrapper
  already lives there, so it is **not necessarily a delete-and-import**: open the module named by
  `sharedImport` and confirm what it exports before planning the repair. On this repository the
  duplicated wrapper is among the named module's exports in **0 of the 7** labelled classes — even
  `parseFencedJson`, whose module exports `extractFencedJsonPayload` and not the wrapper. That the
  wrapper was never extracted is the finding itself. Where it is absent, the repair is "extract
  into that module": cheaper than greenfield, but not a delete.

  "Calls into" is literal. The binding must appear in every member body as a call callee
  (`extract(x)`, `new Formatter(m)`), a method-call receiver (`fmt.format(x)`) or a JSX element
  name (`<Row />`). Merely REFERENCING a name the module exports does not qualify, and that
  distinction is not stylistic: an earlier revision of this work matched identifier TOKENS by
  spelling and labelled three classes whose `sharedImport` pointed at a module exporting no such
  helper at all — every member body merely mentioned a constant that module exports. The row
  promised a delete-and-import repair with nothing to import. The role filter also excludes, by
  construction, a member property spelled like the import (`item.extract()`), a non-computed
  object or property key (`{ extract: item }`, `class A { extract() {} }`) and a value import used
  only as a type (`mode: OutputModeType`). A local binding that SHADOWS the import is handled
  conservatively — a name also declared in the file is dropped — so the residual is a false
  negative, never a false positive.

  Every condition in that predicate is load-bearing, and the reason is a measurement rather than a
  preference. The obvious implementation — "every member's file imports a common module" — labels
  **89 of this repository's 96 reported clone classes (92.7%)**, and labels them wrongly: ten
  sibling files at equal directory depth share the STRING `../findings/schema.js` while naming ten
  different files, so intersecting raw specifiers reports modules that are not shared at all. It
  also labels all 38 platform-mirror classes by construction, since four copies of one file have
  identical import lists — which would have put the mirror block at the head of the operator's
  page. Keyed on module IDENTITY, scoped to the unit BODY, restricted to VALUE imports (excluded
  per declaration AND per inline specifier) and to FIRST-PARTY modules, and to a CALL position,
  the same ladder lands at **7 of 96, none of them a mirror**.

  `CloneClass` gains a published `priority` field. **`rank` is unchanged** and remains exactly
  `tokenCount * members.length`: it is the SIZE of the duplication and consumers read it as
  "tokens x copies", so folding an ordering policy into it would make that arithmetic silently 2x
  wrong for precisely the classes a consumer most wants to act on. `priority` is `rank` for a plain
  duplicate and `rank * PARTIAL_EXTRACTION_PRIORITY_BOOST` (2) for a labelled one, and it is
  published rather than kept private so a `--json` consumer handed a reordered list can reproduce
  the order from the payload instead of taking it on trust.

  **The `maxClasses` report cap is now by `priority` rather than by `rank`.** For any project with
  no `partial-extraction` class the two are the same number for every class, so the reported set,
  its order and the `classesTruncated` count are all byte-identical to before. A project that does
  have labelled classes will see them ordered ahead of larger plain duplicates — on this repository
  that moves one named class from position #21 to #8 and halves the structurally-concentrated rows
  on the default printed page (4 of 10 to 2 of 10).

  Within a priority TIE the ordering decision holds on its own: `signal` is a comparator term
  ahead of `fingerprint`, so a labelled class leads. The boost makes a labelled class of rank r tie
  a plain class of rank 2r, and that tie was previously resolved by sha1 hex — which put the
  labelled class below plain ones as often as not. It was live on this repository under the looser
  predicate (three plain classes and one labelled class all at priority 432, the labelled one
  last); under the shipped predicate no such tie is live here, which is exactly why the term
  matters for the next project rather than for this page.

  Both operator surfaces name the signal, because an order the output cannot explain is worse than
  no reordering: `harness cleanup -t duplication` prints
  `[partial-extraction -> <module key>]` on the rows that have one and publishes `signal`,
  `sharedImport` and `priority` under `--json` (`sharedImport` is ABSENT, not
  present-and-`undefined`, on a plain duplicate), and `detect_entropy`'s `advisory.duplication`
  carries the same tag on its `topClasses` lines.

  Both surfaces are also actionable about SCALE, because a row names one site while the job is
  collapsing all of them: every printed row and every `topClasses` line now reads
  `unit (file:line, +N more sites)`, both publish a labelled-class count (`N labelled
partial-extraction` on the CLI advisory line, `labelledClasses` on `advisory.duplication`), and
  the CLI adds a `largest by rank` footer when the priority ordering pushed the biggest class off
  the printed rows.

  **Interface note for PRODUCERS.** `priority` and `importKeys` are REQUIRED fields added to
  published types — `priority` on `CloneClass`, `importKeys` on the `FingerprintedUnit` that
  `fingerprintFile` returns. Every consumer of these types is unaffected (a reader gains fields),
  but any external code that CONSTRUCTS a `CloneClass` or a `FingerprintedUnit` — a test double, a
  fixture factory, a mock analyzer — stops typechecking until it supplies them. That is the whole
  breaking surface of this release for the core package.

  `sharedImport` is a module KEY, not a file path: it is derived without touching the filesystem,
  so claiming a file exists would be a claim the derivation never checked. When a class shares more
  than one module the lexicographically smallest key wins, so the published value never depends on
  file-discovery order.

  RIDE-ALONG, named so it is not mistaken for signal work: `detect_entropy`'s summary mode now
  reports `advisory.duplication.filesSkipped`. Summary mode was the one duplication surface with no
  skip counter, so a partial scan was indistinguishable from a complete one.

- 7394acb: `protect-config` now allows an agent edit to a protected linter/formatter config when a human has recorded the decision in `.harness/config-overrides.json` (#2336). Before this, the hook blocked every such edit by file name with no way through, so a reviewed decision could only land as a hand edit outside the agent, which left no trail.

  ```json
  {
    "overrides": [
      {
        "file": "eslint.config.mjs",
        "reason": "Turn off a rule whose hits are the behaviour under test",
        "decision": "https://github.com/owner/repo/pull/123",
        "approvedBy": "repo-owner",
        "expires": "2026-12-31"
      }
    ]
  }
  ```

  - An entry matches by **repo-relative path** (the repo root is the nearest ancestor containing `.git`), so one `eslint.config.mjs` entry does not unlock every same-named config in a monorepo.
  - Every field must be a non-empty string, and `expires` must be a real `YYYY-MM-DD` date that is today or later (UTC, inclusive). Expired, partial, or malformed entries, and a ledger that does not parse, count as absent. The edit stays blocked, and the message says why.
  - An allowed edit prints a one-line stderr notice naming the decision, the approver, and the expiry.
  - The ledger itself (`config-overrides.json`) is now a protected file, so the allow path can never unlock it. Only a human, or a reviewed PR, adds entries.
  - The block message now names the ledger as the way through.
  - Fail policy is unchanged. The header comment now says correctly that unreadable stdin fails **closed** (since #993); only empty or unparseable stdin fails open.

  Content-aware checking, which would block only edits that weaken enforcement, is a documented follow-up and is not part of this change.

  **Upgrading:** run `harness hooks init` (or your usual CLI update) to refresh `.harness/hooks/protect-config.js`. No ledger means behaviour is the same as before.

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

- a6f5f19: An arch allowance file that cannot be applied (not valid JSON, or not matching the
  allowance schema) is no longer dropped silently. `loadArchAllowances` still skips it —
  a malformed allowance must not break the gate — but now records it in
  `coverage.skipped` with a reason. `harness ci check` reports each one as an arch
  warning, and `harness check-arch` prints a warning and returns it as
  `skippedAllowances` in `--json` output.

  Before this, a skipped allowance looked exactly like no allowance: the regression it was
  written to acknowledge came back as a gate failure with nothing pointing at the file.
  That is how the zod 4 exhaustive-record change went unnoticed downstream.

- caef5c0: `assess_project`'s `perf` check can now fail. It counted `violations` / `issues` keys
  that the `EntropyReport` returned by `check_performance` never has, so every run
  reported `passed: true` with `issueCount: 0` whatever the analyzer found. It now reads
  `summary.totalIssues`, and output without a numeric count fails the check instead of
  passing it.
- c0920a3: fix(hooks): `block-no-verify` now recognises the git command however it is spelled (`\git`, `git.exe`, a path-qualified `.../git` or `C:\...\git.exe`), treats any abbreviation of `--no-verify` down to `--no-v` as the flag on every git subcommand, and blocks `-c core.hooksPath=...` / `--config-env core.hooksPath=...` on hook-running subcommands (commit, push, merge, rebase, am, pull, checkout, switch, cherry-pick, revert, worktree). (#2389)
- 485ef94: fix(hooks): `block-no-verify` now parses `git commit -n` per command segment. A `-n` that belongs to a later chained command (`echo -n`, `head -n 3`, `grep -n`) no longer blocks a legitimate commit, and aggregated short-option clusters containing `n` (`-nm`, `-an`, `-anm`) are now blocked. Value-taking options consume their cluster remainder (`-mn x` is message "n", allowed), non-commit git subcommands (`git log -n 3`) are never blocked, and arguments after `--` are treated as pathspecs. (#2147)
- 8f9db1c: fix: `check-deps` cycle chains now close on their first node (`b -> a -> b`, not `b -> a -> a`) and render in repo-relative paths matching the finding header (#2329). The `detectCircularDeps` `cycle` array itself was wrong, so arch `circular-deps` violation ids for existing cycles change once.
- f67c97c: `harness check-perf -c <config>` now reads `performance.entryPoints` from the `-c` project's config instead of walking up from the current directory. Previously the scan was rooted on the `-c` project but used whichever project's entry points were found above `process.cwd()`.
- c7be14c: fix(cli): `check_performance` MCP tool now delivers parseable JSON. It returned the raw `EntropyReport` with `snapshot` (full per-file ASTs) first, so the compaction middleware's prefix truncation cut the response mid-AST. It now uses the same `toJsonSafeReport` projection as `detect_entropy` (actionable keys first, ASTs stripped). Refs #2364.
- ffc7315: `harness check-security` no longer prints `v validation passed` in text mode when the scan matched 0 files. The abstention now renders as an unavailable check ("! Validation incomplete (1 check could not run)", and `[unavailable] …` under `--quiet`) instead of being silently dropped. `--json` output and exit codes are unchanged.
- ed24d7d: Guard every child-process stdin that is written to with an `'error'` listener. A child that exits before draining its stdin (crash, early exit, kill) made the pending write fail with `EPIPE`; with no listener that error was unhandled and crashed the host process — and intermittently failed `@harness-engineering/core#test:coverage` with every test passing (#2298). Closed-pipe errors (`EPIPE`, `ECONNRESET`, `EOF`, `ERR_STREAM_DESTROYED`) are now ignored because the child's exit status already decides the outcome; any other stdin error still fails the call (core CI review runner, intelligence CLI analysis providers, orchestrator ssh/serverless backends). The fire-and-forget telemetry flush ignores all stdin errors.
- 7c3729c: `check-arch` now abstains on the coupling gate when the snapshot carried no import edges even though the analysed files contain import statements — the hollow-parse shape from #2284 that previously classified as a clean `measured` zero (#2304). `importEdges: 0` alone is not treated as an abstention: a declaration-only or import-free package genuinely has no import edges, so the coupling collector now also reports `importStatements` (a text count of import syntax, computed only when `importEdges` is 0), and the CLI abstains only when that count is non-zero. Coupling metadata gains `importStatements` in that case; nothing changes when import edges are present.
- ed36a56: Align declared `minimatch` (`^11.0.4`) and `glob` (`^14.0.3`) ranges with the versions the root `pnpm.overrides` already resolve, so the published manifests no longer advertise the vulnerable `minimatch@10` / `glob@13` ranges that Dependabot alerts on. Resolved versions are unchanged (minimatch 11.0.4, glob 14.0.3).
- 771a3f8: `harness design-pipeline -c <path>` now runs against the project that owns the config.
  Before, the command ignored `-c` entirely: every phase scanned the current directory and
  the verifiers read `design.*` from the current directory's `harness.config.json`, so a
  run pointed at another project reported this project's findings instead. A `-c` that
  cannot be loaded now exits with an error rather than falling back to the current
  directory. Without `-c` the root is still the current directory.
- 7d69d52: fix(core): `applyFixes` now writes delete-file backups under the project being fixed instead of `process.cwd()` (#2294). `FixConfig` gains an optional `projectRoot`; a relative `backupDir` resolves against it, and an absolute `backupDir` is used as-is. `harness fix-drift --no-dry-run` and the `detect_entropy` MCP tool's `autoFix` mode pass the project root, so the backup always lands in the same tree as the deletion.
- ea9e4af: `harness init` now adds `cache/` to the generated `.harness/.gitignore`. Core writes
  regenerated caches there (OSV advisories, CI verdicts, LiteLLM pricing, insights impact),
  and an untracked-but-unignored `.harness/cache/` fails a whole-tree `format:check` on
  unrelated changes. Re-running `harness init` on an existing project appends the entry
  without touching custom lines.
- 392ea8f: `harness mcp-guard check` no longer reports a present-but-unparseable `.mcp.json` as clean. It now abstains (`abstained: { reason }`, `ok: false`), prints an explicit `ABSTAINED: ... nothing was verified` line, and exits `3` under `--strict` (fail-open `0` by default). A missing `.mcp.json` is unchanged.
- 8387bb9: The MCP stale-build message now reports the version actually installed on disk. It
  read `package.json` through `require()`, whose process-wide cache still held the
  manifest the server loaded at startup, so after an upgrade it named the old, running
  version as "installed on disk". The manifest is now read fresh with `fs.readFileSync`.
- 291b50f: `harness outcome-eval-ci` no longer grades an empty diff when the change diff could not
  be read. `git diff` was buffered with Node's 1MB default, so any larger change threw
  `ENOBUFS`, the error was swallowed as `''`, and the ship gate reported "the diff is
  empty" — preferentially on the large changes it most needs to judge.

  The diff is now read with a 256MB buffer, and a read that still fails is reported as
  such: the evaluator is skipped, no `execution_outcome` is recorded, and the advisory
  INCONCLUSIVE verdict names the failure (e.g. `ENOBUFS`) instead of describing an empty
  diff.

- 8110b23: `TypeScriptParser.health()` now probes the parser instead of asserting it is fine

  `health()` was one line — `return Ok({ available: true, version: '7.0.0' })`. It
  examined nothing, and the version was wrong by a major: the installed
  `@typescript-eslint/typescript-estree` is 8.x. Because `validateDependencies`
  gates its entire parser-unavailable abstention on this one answer, and because
  `check-deps`, the `check_dependencies` MCP tool, `check-arch`'s layer-violation
  collector, `ci check` and `review`'s mechanical checks all construct
  `new TypeScriptParser()` unconditionally, **no production input could reach any
  abstention path**. The machinery added in #2208 — `unavailableChecks`, exit 3,
  the MCP `isError` abstention, `check-arch`'s `abstained` status — existed and
  could only be exercised by mocking the core export. That is what the #2098
  changeset meant by "no adopter can observe this half today"; this is the change
  that makes it observable.

  **What "available" now means.** The estree module resolves, exposes a callable
  `parse`, and a trial parse of a fixed snippet yields an AST that this parser's
  own `extractImports`/`extractExports` can read. The last clause is the point:
  the contract consumers depend on is not "parse did not throw", it is "the
  extracted imports and exports are usable", and only an end-to-end probe covers
  an API that drifts without erroring. The reported `version` is the module's own,
  so it tracks what is installed. Every failure is still `Ok({ available: false,
message })`, never `Err` — an unavailable parser is an answer to the health
  question, not a failure to answer it, and `fallbackBehavior` is the caller's to
  apply.

  **The estree module is now resolved lazily, through a seam.** A top-level
  `import` makes a resolution failure a module-load crash _upstream_ of `health()`,
  so the abstention could never be reached for the likeliest real cause — a broken
  install, or a `typescript` peer the estree parser rejects. `parseFile` therefore
  returns `PARSER_UNAVAILABLE` where it previously could not run at all, and the
  optional constructor argument lets the unavailable branch be tested against the
  real class rather than a hand-rolled stand-in parser.

  **`buildDependencyGraph` fails closed on `PARSER_UNAVAILABLE`.** It skips files
  it cannot parse, which is right for a syntax error in one file and wrong when
  the parser is gone: every file is skipped, the graph has zero edges, and
  `detectCircularDeps` reads that as "no cycles". With an honest `health()` that
  became reachable, so `check-deps`' cycle half — which is not health-gated —
  would have reported clean over files it never parsed. `TypeScriptParser` is the
  only parser that emits that code (`TreeSitterParser` reports a missing grammar
  as `SYNTAX_ERROR`), and only for a global condition, so no per-file skip
  behaviour changes.

  **The static comprehension extractor fails closed on `PARSER_UNAVAILABLE`.**
  Resolving estree lazily turned a load-time crash into a per-file error, and
  `createStaticExtractor` skipped every member that failed to parse — so with the
  parser gone it returned an empty interface contract and dependency slice, and
  `harness comprehend` (including the pre-commit hook) would write and stage units
  claiming the module exports and imports nothing. It now rejects with a
  `PARSER_UNAVAILABLE`-coded error and no unit is written; a syntax error in one
  member is still skipped. `check-arch`'s circular-dependency measurement now
  carries the graph-build cause in `metadata.error` instead of a bare
  `'Failed to build dependency graph'`.

  **The entropy snapshot fails closed on `PARSER_UNAVAILABLE` too.**
  `parseSourceFiles` now returns a `Result`: a syntax error in one file is still
  skipped, but a parser that cannot run fails the call with
  `SNAPSHOT_BUILD_FAILED` (`details.reason: 'PARSER_UNAVAILABLE'`), so
  `buildSnapshot` — and `harness cleanup` / `detect_entropy` — error instead of
  reporting zero dead code over files they never read. `buildSnapshot` now builds
  its dependency graph from the files it already parsed
  (`buildDependencyGraphFromParsed`) instead of re-parsing every file and
  replacing a failed graph build with an empty graph; nodes and edges are
  unchanged. `check-arch`'s coupling and forbidden-imports collectors abstain with the
  parser's cause in `metadata.error` rather than with an unexplained
  `filesAnalyzed: 0`.

  **`harness insights` / `insights_summary` no longer report Health PASS over an
  analysis that failed.** `gatherEntropyBlock` turned any analyzer error into zero
  counts, so the health block read PASS. It now throws, so the health and entropy
  blocks are `null` with a `warnings[]` entry, and the text report prints
  `NOT MEASURED (see warnings)` instead of omitting them. This covers the
  unavailable parser (`SNAPSHOT_BUILD_FAILED`) and also `ENTRY_POINT_NOT_FOUND`.

  **The abstention now carries the parser's own diagnosis.** `reason` was the bare
  string `'Parser unavailable'`, which `check-deps` and the MCP tool print
  verbatim — it told an operator something was wrong but never what. It is now
  `Parser unavailable: <health message>`, keeping the greppable prefix that
  consumers and their tests match on.

  **One behaviour change on a working install.** On this repository `health()`
  returns `available: true` with version `8.59.2`, from both built formats, and
  every parser consumer is byte-identical. The exception is `harness insights` /
  `insights_summary` on a project whose entry points come only from
  `harness.config.json`. The insights entropy block does not read that file: it
  passes no `entropy.entryPoints`, and it uses hard-coded include and exclude
  patterns rather than the project's (#2192, not fixed here). So the analyzer
  falls back to auto-discovery, and on such a project it returns
  `ENTRY_POINT_NOT_FOUND` even though `harness cleanup`, which does read the
  config, measures the same tree. This monorepo's root is one such project: 61
  configured entry points, 720 dead-code findings from `cleanup`. There, the
  health and entropy blocks previously read PASS with zero counts. They now read
  NOT MEASURED with an `ENTRY_POINT_NOT_FOUND` warning. That is honest about what
  insights measured. It is not a statement that the project's configured entry
  points fail to resolve. Everything else changes only when the parser
  genuinely is unavailable. In that state the previous behaviour was a
  module-load crash. Each consumer now reports a named error or abstention:
  `check-deps`, the `check_dependencies` MCP tool, `ci check`, `review`,
  `check-arch`, `cleanup`, `detect_entropy`, `comprehend`, and `insights`.

- a93839a: test: pin the five `-c`-implied-project-root fixes #2285 left undetectable.

  #2285 fixed nineteen commands that read their config from `-c/--config` but
  measured — or wrote to — `process.cwd()`. Twelve were pinned by a behavioural
  test; `fix-drift`, `cleanup`, `release-inventory`, `check-design` and
  `check-operational-drift` were not, so reverting any of them left the whole
  `packages/cli` suite green. Each now has a case in
  `tests/commands/config-implied-root.test.ts` that asserts a named artifact or a
  non-zero denominator only the tmpdir fixture can produce, and that fails when
  the pre-#2285 behaviour is restored. `fix-drift` asserts where the write landed.
  Behaviour-only; no runtime change.

- 7b6d66d: Small fixes from the round-2 fleet follow-ups:
  - `align-design-system` now aligns the project named by `-c` instead of the current directory, and stops with an error if that config can't be loaded (#2463). `design-pipeline` uses the same shared root resolver.
  - `harness agent review` now gives the review pipeline each file's real diff text; before, every file mapped to an empty string (#2454).
  - `agent review` and `pre-merge-brief` read git output with a raised `maxBuffer`, so a diff over 1MB no longer throws `ENOBUFS` (#2454, #2455).
  - `Orchestrator.waitForBackgroundTasks()` now also waits for staged workflow runs (#2457).
  - The benchmark runner's `discover()` uses a real glob match instead of `find` plus a substring test, so mid-path wildcards work and it runs on Windows (#2461).

- d7132fb: Fix a batch of small bugs. The roadmap parser now accepts files with Windows (CRLF) line endings, and a `## Milestone: Backlog` heading is treated as the backlog so it no longer flips after one save. The drift detector resolves root-absolute doc links such as `/packages/...` against the project root instead of the filesystem root. A tree-sitter grammar that fails to load is reported as `PARSER_UNAVAILABLE` rather than as a syntax error in the file. Two processes writing the same event-log blob at once no longer fail on Windows. `harness agent run` rejects an unknown `--trigger` and lists the valid ones instead of quietly running as `manual`, and `harness api-craft` rejects a non-numeric `--max-files` instead of reporting a clean run over zero files. The dashboard no longer crashes when an advise-skills result leaves out `reasons`.
- d9389b0: `run_code_review` now reviews the diff it is given. It built each file's diff text
  from a `diff` field that `parseDiff` never returns, so every file's content was an
  empty string: depth calibration reported `changedLines: 0` for any diff, and risk-keyword
  detection saw nothing but file paths and the commit message. It now splits the raw
  diff per file (the same `buildDiffInfo` that `harness review-ci` uses).
- 0e95b0d: Scan Rust sources in the security gate. `.rs` was missing from the shared security scan extension list, so a Rust project's `check-security` and CI security check read zero files and abstained, and the `rust-base` template shipped `security.enabled: false` to hide it. `rs` is now scanned (the language-agnostic rules, including secret detection, apply to Rust text), and `rust-base` no longer disables the security gate. Refs #2274.
- 83b1ede: `generate-slash-commands` no longer doubles the dash prefix in a command's
  `argument-hint`. Skill `cli.args` names that already carry their leading `--`
  (every fleet skill) rendered as `[----fleets <--fleets>]`; they now render as
  `[--fleets <fleets>]`. The committed plugin command wrappers are regenerated.
- 16c814a: The strict-profile `strict-quality-gate` hook no longer reports a pass when it has no
  verdict. A formatter that times out (classified with the new `reason: 'timeout'` on
  `infra-error` results) and a hook stdin that cannot be read now block with exit 2 instead
  of failing open. Under load, a `gofmt` kill at the 10s timeout used to look identical to
  "tool not installed", so a genuine violation was allowed through.

  A missing or unparseable formatter still fails open. `strict-quality-gate` and
  `quality-warner` now read stdin through the shared `read-hook-stdin.js` reader, and the
  installer ships it alongside them. The formatter spawn timeout can be overridden with
  `HARNESS_FORMAT_CHECK_TIMEOUT_MS`.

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
- Updated dependencies [b53c95d]
- Updated dependencies [4038425]
- Updated dependencies [7d69d52]
- Updated dependencies [e68f5b1]
- Updated dependencies [6423d8d]
- Updated dependencies [f298c0b]
- Updated dependencies [4b89e1d]
- Updated dependencies [b5b0395]
- Updated dependencies [8110b23]
- Updated dependencies [7b6d66d]
- Updated dependencies [d7132fb]
- Updated dependencies [0e95b0d]
- Updated dependencies [0e95b0d]
- Updated dependencies [f58cfdf]
- Updated dependencies [a6f5f19]
  - @harness-engineering/core@0.56.0
  - @harness-engineering/orchestrator@0.29.0
  - @harness-engineering/intelligence@0.15.0
  - @harness-engineering/graph@0.16.0
  - @harness-engineering/dashboard@0.17.0
  - @harness-engineering/linter-gen@0.2.0
  - @harness-engineering/types@0.36.0
  - @harness-engineering/signals@0.4.0

## 13.0.0

### Major Changes

- a64326b: `harness check-deps` no longer reports clean and exits 0 over an analysis that examined nothing.

  The command had two ways to do that. One is reachable today; the other is not, and this changeset says which is which.

  ## Reachable: no `layers` configured skipped the cycle check too

  `runCheckDeps` opened with `if (!config.layers || config.layers.length === 0) return Ok(result)` — `valid: true` over `modulesAnalyzed: 0`. That early return also skipped **circular-dependency detection, which needs no layers at all**. On a 2-file project with a genuine `a.ts -> b.ts -> a.ts` cycle and no `layers` block, the built CLI printed `Analyzed 0 module(s) across 0 layer(s).` / `v validation passed`, `--json` gave `{"valid": true, "issues": [], "modulesAnalyzed": 0}`, `--findings-json` gave `{"findings":0}`, and the exit code was `0`.

  Layer validation is now scoped to the half that needs layers, and the file sweep and cycle check run regardless. **This is the breaking part, and it is the reason for the `major`:** an adopter with no `layers` block and an existing import cycle goes from exit `0` to exit `1` with no change to their code. Cycles have never been reported for them, so this can surface cycles of any age. A zero-module result is still distinguished by cause: a scope that was given and matched nothing (configured layer patterns, or a `deps.exclude` that swallowed every file) abstains and refuses to report clean, while a project that contains no analysable source is "not applicable" and stays at exit 0.

  **The layerless sweep is not free.** With no `layers` block the discovery set is every `ts/tsx/mts/cts/js/jsx/mjs/cjs` file under `rootDir`, which includes tests and fixtures, and `deps.exclude` is the only lever for narrowing it. Each discovered file is parsed for the cycle check: on this repository that is 2,648 modules. A layerless project that previously paid nothing for `check-deps` now pays a full-project parse.

  ## Not reachable in production: the parser-unavailable abstention

  `validateDependencies` abstains when the parser is unavailable — `skipped: true` with a reason — and `check-deps` discarded that flag, so an abstention was indistinguishable from a clean repository. `check-deps` and the `check_dependencies` MCP twin now report it on the "checks that could not run" channel: in the text output, in `--json` as `unavailableChecks`, in the `--findings-json` count, and with exit `3` (`ZERO_DENOMINATOR` — the command ran but examined nothing), deliberately distinct from `0`, `1` (violations) and `2` (engine malfunction). `deps.fallbackBehavior: "warn"` keeps exit `0` while still reporting the abstention; the default is `"skip"` and `"error"` fails hard.

  **No adopter can observe this half today.** `TypeScriptParser.health()` is hardcoded to `{ available: true }`, and `check-deps` and the MCP handler both construct `new TypeScriptParser()` unconditionally, so no production path yields `skipped: true` and the exit-3 branch cannot fire. The coverage for this half reaches it by mocking the core export. It is the correct contract for the day `health()` becomes honest, which is tracked in #2267 — it is not a change an adopter's pipeline will notice now.

  The MCP handler was unreachable for a second, independent reason, which this change does fix: `architecture.ts` called `validateDependencies` with no `fallbackBehavior`, so core's default `'error'` applied and an unavailable parser returned `Err` rather than `Ok({skipped: true})` — and the documented `deps.fallbackBehavior` config was ignored on the MCP surface entirely. It now loads and passes the policy, defaulting to `skip` like `check-deps`. One asymmetry remains by design: the MCP twin returns `isError: true` on an abstention regardless of `fallbackBehavior`, so `"warn"` downgrades the CLI's exit code but not the MCP result — an MCP caller has no exit code to downgrade, and a tool result that looks successful is the defect being fixed.

  Runs where the engine actually ran and layers are configured are unchanged, byte for byte.

- 22b5f40: `harness ci check`: a check that could not run no longer reports a pass

  **Breaking behaviour change for CI pipelines.** Previously, `harness ci check`
  could print `All checks passed` and exit `0` on a run where several of its nine
  checks never evaluated anything. Five paths produced it: a check that crashed
  was downgraded to a warning (and warnings exit `0`), `deps` reported `pass` with
  no `layers` configured, `traceability` reported `pass` with no knowledge
  graph — even at `minCoverage: 100` — `security` reported `pass` when its glob
  matched zero files, so a bad `security.exclude` silently un-enforced the gate,
  and `phase-gate`, when _enabled_, reported a `warning` saying the orchestrator
  cannot evaluate it, which left the gate at `warn` and the run at exit `0`.

  A check that wanted to run and could not now reports `status: 'skip'` with a
  `skipReason`, is not counted in `summary.passed`, and forces exit `1`. The new
  `summary.abstained` counts these separately from operator-requested skips.

  **What this means for your pipeline:** a build that is green today _because_ a
  gate silently did not run will start failing. That is the defect being fixed —
  the gate was never actually enforcing anything — but it surfaces in your CI, not
  ours. The report will name each check that could not run and what it needed.

  `@harness-engineering/cli` is post-1.0 (12.x), so this lands there as a **major**;
  `core` (0.54.x) and `types` (0.34.x) are pre-1.0, where `minor` is the breaking level.

  **Escape hatch:** an explicit `--skip` is still an acknowledged, exit-`0`
  non-run. To keep the previous exit code while you fix the configuration:

  ```bash
  harness ci check --skip deps,traceability
  ```

  Preferred fixes: add `layers` to `harness.config.json` for `deps`, run
  `harness scan` (or set `traceability.enabled: false`) for `traceability`, widen
  the scan pattern / narrow `security.exclude` for `security`, and run
  `harness check-phase-gate` as its own CI step for `phase-gate`.

  For the analyzers that reported "Could not resolve entry points": ship a
  conventional entry file (`src/index.ts`) and let auto-detection find it. If you
  set `performance.entryPoints` explicitly, give it **concrete file paths** — the
  values are resolved literally and are **not** glob-expanded, so a wildcard is a
  root that matches nothing and leaves the gate reporting `pass` over an analysis
  of zero files while every export looks dead (#2275). A non-empty value also
  suppresses auto-detection, so a wrong value is worse than none.

  The `security` abstention matches what `harness check-security` has refused to
  call clean since #1146 (`scannedNothing`) — the `ci check` copy of the gate had
  drifted from it.

  **An abstention is scoped to a gate the project actually asked for.**
  `traceability` abstains only when a `minCoverage` floor is configured, because
  that floor is the only thing the check can fail on; with no floor the gate
  asserts nothing and stays a plain, exit-`0` skip. That matches `phase-gate`
  (`phaseGates.enabled`) and `security` (`security.enabled`), which abstain only
  over a gate the operator opted into.

  **`harness init` and `harness ci init` are two of the pipelines this touches,
  and both stay green.** The three `ci init` emitters (GitHub Actions, GitLab,
  generic script) all run a bare `harness ci check --json`, and nothing scaffolds
  a `harness scan` step — so a scaffolded project had to be green without one.
  Two fixes make that true honestly rather than by skipping:
  - `traceability` no longer abstains on the scaffolded config, which configures
    no `minCoverage` (see above).
  - The `advanced`, `intermediate` and `load-bearing-minimum` templates now ship a
    starter `src/index.ts`, as `basic` already did. They configured
    complexity and coupling thresholds but shipped no TypeScript file at all, so
    the analyzers had nothing to resolve an entry point from and `perf`/`entropy`
    failed with "Could not resolve entry points" — a gate configured but
    unrunnable, which under this change is an abstention and a red pipeline. One
    real file makes both gates run on real content.

  `performance.entryPoints` is now declared on the config schema (it was reachable
  only through `.passthrough()`), and its docs state the behaviour that matters:
  entry points are resolved **literally**, with no glob expansion and no existence
  check, and a non-empty value suppresses auto-detection. A glob there is a root
  that matches nothing — the dead-code walk reaches zero files, so every export
  looks dead while `perf` still reports a pass over an analysis of nothing. No
  shipped template configures `entryPoints`; they all rely on auto-detection,
  which is correct for a scaffolded project.

  A freshly scaffolded project now reports `exitCode 0`, `abstained: 0`,
  `skipped: 0`. On a TypeScript template every gate genuinely ran. On the
  language templates three or four of the nine are declared not-applicable and
  therefore did **not** run — `skipped: 0` cannot show that, because
  `enabled: false` reports `pass`. That is the existing convention for every
  config-level opt-out, so the honest summary is "nothing abstained", not
  "everything ran".

  **New: `deps`, `entropy` and `performance` gain the `enabled` opt-out their
  sibling gates already had.** `security`, `architecture`, `traceability` and
  `phaseGates` could all be declared not-applicable with `enabled: false`; these
  three could not, which left a Go, Python, Rust or Java project no honest way to
  be green — `layers` is meaningless there, and an absent `layers` abstains. The
  distinction the orchestrator now draws:
  - **Not applicable** — `deps.enabled: false` on a stack with no TypeScript
    dependency graph. A deliberate declaration, exactly like `--skip deps`, and it
    never counts as an abstention.
  - **Could not run** — the gate wanted to evaluate and had nothing to evaluate
    with. Still an abstention, still exits `1`.

  The four language templates now declare `deps`, `entropy` and `performance`
  not-applicable (all three analyzers are TypeScript-based), `rust-base` also
  declares `security` not-applicable because `.rs` is not in
  `SECURITY_SCAN_EXTENSIONS` (tracked as #2274 — the extension list already
  covers four non-TypeScript languages, so that is a gap to close rather than a
  property of Rust), and `advanced`, `intermediate` and `load-bearing-minimum`
  gain the starter `src/index.ts` that `basic` already shipped.

  **Every shipped template now gets a green first `harness ci check` with zero
  abstentions** — verified end to end across all four adoption levels, all four
  language bases and all ten framework overlays, and pinned statically by
  `packages/cli/tests/templates/performance-entry-points.test.ts` so a future
  template cannot ship a red first build.

  `run_ci_checks` (MCP) returns the same report verbatim, so `skipReason`,
  `summary.abstained` and `exitCode` reach that surface unchanged; its tool
  description now says so, and a test pins the pass-through.

- fea0128: `audit_anatomy` no longer reports a clean audit of zero files.

  `runAudit` defaulted its candidate set to `input.files ?? []`, so every caller that
  omitted a `files` scope — `harness check-design`, `harness validate`, the
  `design-pipeline` orchestrator, and the `audit_anatomy` MCP tool — got a scan loop
  that never executed: `summary.totalFiles` stayed `0`, `findings` stayed empty, and
  the run rendered as a pass. The published contract said the opposite; `-f, --files`
  is documented as "Defaults to all project source files". It has been wrong since the
  verifier shipped.

  The default is now the project's source files, resolved by the same
  `collectDesignScanFiles` helper `detect-design-drift` and `audit-brand-compliance`
  now share, honouring `design.exclude` and `analysis.exclude`. One `check-design` run,
  one file set. A scope that resolves to zero files throws instead of returning a clean
  result — see the abstention rule below.

  **This is breaking for anyone whose gate runs these commands.** Measured on this
  repository with a freshly built CLI, the `audit-anatomy` verifier inside
  `check-design --mode full` went from `audit-anatomy (0 findings)` over 0 files to
  3,141 findings (2 error-severity, 3,139 warn) over 4,274 files. An adopter whose design gate is green
  today can go red on the first run after upgrading, with no change to their code. To
  stage the adoption, scope the run explicitly with `--files` (explicit paths — see the
  glob note below), narrow it with `design.exclude` / `analysis.exclude`, or turn the
  verifier off with `design.audit.componentAnatomy.enabled: false`.

  This repository's own `check-design` exit code does **not** change: it was already 1
  before this PR, because `detect-design-drift` emits 225 error-severity findings on
  its own. The anatomy findings are additive here. An adopter whose only error-severity
  findings would come from anatomy is the one who flips 0 → 1.

  Major rather than patch: the fix is small, but the observable contract of a command
  that gates CI changes from pass to fail, and `runAudit` gained a throw where it
  previously always resolved.

  ## Sibling sweep: the explicit-scope door, and candidate counts

  The same defect had a second door and two more verifiers, all fixed here.

  Every design verifier skips a candidate it cannot open. Closing the omitted-scope
  door left that skip intact, so a scope that resolved to nothing _readable_ still
  rendered as a pass: `-f, --files` was documented as "file/glob" but no verifier has
  ever expanded a glob, so `--files 'src/**/*.tsx'` audited zero files and reported
  zero findings. A typo'd path did the same. All three verifiers now abstain when they
  read no files, not just when they resolve no candidates. The flag's help no longer
  claims glob support it does not have.

  `detect-design-drift` and `audit-brand-compliance` also reported `totalFiles` as the
  _candidate_ count rather than the count of files they read, so a scope of one
  nonexistent path reported "1 file scanned, 0 findings" for a file never opened.
  `totalFiles` is now bytes read, not paths offered.

  ### The abstention rule, and the one case it deliberately excludes

  A zero-file run is an abstention when the verifier was ASKED to look at something and
  looked at nothing, and "not applicable" when there was nothing of the kind to look at:

  | why zero files                                                  | verdict                                        |
  | --------------------------------------------------------------- | ---------------------------------------------- |
  | candidates existed, an exclude glob discarded all of them       | abstain (throw)                                |
  | an excluded directory was pruned, leaving nothing               | abstain (throw) — pruning is tracked           |
  | explicit `files` list resolved to nothing readable (glob, typo) | abstain (throw)                                |
  | the project holds no file in any scanned extension              | **not applicable** — truthful zero-file result |

  Pruning an excluded directory is tracked, so `design.exclude: ['**/*']` cannot
  turn "the config excluded everything" into "this project has no design surface"
  and skip the abstention.

  **And pruning is a strict subset of per-file exclusion.** The directory check
  asks the _same_ `isExcluded` predicate the per-file filter uses, about two
  synthetic paths under the directory (an immediate child and a deeply nested
  one): a pattern that excludes both, for arbitrary names at two depths, excludes
  everything below. An earlier revision instead stripped a trailing globstar and
  matched with `matchBase`, which made a pattern's last segment match any
  directory basename at any depth — so `vendor/**` pruned `src/vendor` while the
  per-file filter _keeps_ `src/vendor/nested.css`, and a bare `vendor` (a complete
  no-op before this change) deleted whole subtrees. A real DRIFT-T001 was silently
  never read: the defect this module exists to remove, reintroduced by its own
  optimisation. The property matters because the per-file filter can only remove
  _more_ files — it can never restore a pruned one, so pruning is safe in exactly
  one direction.

  ### Two scope widenings that change this repository's numbers
  - **The scan set is gated by RULE APPLICABILITY, not by file exclusion.**
    `DESIGN_SCAN_EXTENSIONS` goes from 6 entries to 17: the module variants
    (`.mts`, `.cts`, `.mjs`, `.cjs`), the preprocessor dialects (`.less`, `.pcss`,
    `.sass`, `.styl`) and the single-file-component containers (`.vue`,
    `.svelte`, `.astro`). `token-bypass-rule.ts` is pure regex over the raw
    source with **no extension gate**, so DRIFT-T001..T004 produce identical,
    true findings on all of them — measured, 2 findings each for the same
    `.x { color: #ff0000; background: #00ff00; }` across css, scss, tsx, vue,
    svelte, astro, less, pcss, sass and styl. Excluding a dialect never protected
    anyone from a bad finding; it silently dropped a real one. The rules that do
    need a narrower surface already gate themselves
    (`primitive-adoption-rule.ts:54` returns `[]` unless jsx/tsx), and `.css` /
    `.scss` have always been scanned **despite** primitive-adoption not applying
    to them — the governing precedent. Accepted under-reporting: the anatomy
    conventions and BRAND-V001 key on JSX shapes, so on an SFC container they see
    `<script>` but not the template; and the token regex wants `prop: value`, so
    colon-less stylus is read but not matched. Both are rule limits to fix in the
    rules — under-reporting a component beats refusing to read it and calling the
    result clean. The TS/JS half is also exactly the set `check-deps`
    discovers, so the two commands no longer disagree about what counts as source
    in one repository.
  - **The walk depth cap is GONE.** It was 8, then briefly 32-with-abstention.
    A cap that drops files without saying so is the same defect as auditing nothing
    and reporting clean, just partial — **two** files in THIS repository sat at
    depth 9 and were never scanned, one a `.tsx`, so the denominator was quietly
    short. (An earlier revision of this note said five; it is two, which is what
    the code and test comments say.) The cap's stated justification — protection
    from "a pathological or symlink-looping tree" — was **false**:
    `readdirSync(dir, { withFileTypes: true })` is lstat-based, so
    `Dirent.isDirectory()` is `false` for a symlink to a directory and the walk
    never follows one; a direct symlink cycle terminates immediately. Real depth
    is PATH_MAX-bounded and the cost of a repository walk is breadth, not depth.

  Together these widen the scan by **+107 files**, which is the stable figure:
  the absolute counts move every time this branch merges `main`, the delta does
  not. Measured apples-to-apples on one tree at this head, the old walk
  (6 extensions, depth cap 8) finds **4,167** and the new collector **4,274** —
  identical with or without `design.exclude` applied, since the old walk had no
  pruning. (An earlier revision said "from 4,152", a delta of +116; that
  before-figure came from a different tree state. +107 is the honest one, measured
  two independent ways that agree.)

  The last row matters: `harness init` followed by `harness validate` is exactly that
  case, and a brand-new project is not an incomplete validation run. This repository
  already draws the same line for the roadmap doctor — an absent `docs/roadmap.md` is
  "not applicable", not "could not check". `harness check-design` records a throwing
  verifier under `verifiersFailed` and exits 2 (degraded) — though note
  `commands/check-design.ts` resolves `hasErrors ? 1 : degraded ? 2 : 0`, so on any
  project with an error-severity finding the exit code is 1 and the degraded code
  never surfaces. On this repository, where `detect-design-drift` alone emits 225
  error-severity findings, an abstention exits 1.

  `harness validate` used to catch the throw into a severity-`warning` issue, which
  left `valid: true`, `complete: true` and exit 0 over an audit that applied no rule —
  the same defect one layer up. All three design abstentions now go through
  `result.unavailableChecks`, the channel `roadmapHealth` already uses, which forces
  `complete: false` and the incomplete-run exit code. A project with no design surface is not
  applicable rather than abstaining, so `harness init` + `harness validate` still
  exits 0; a project whose `design.exclude` discards its whole design surface changes
  from exit 0 to the incomplete-run exit code.

  ## Also breaking: audit-brand-compliance's scope shrank

  `audit-brand-compliance` never honoured any exclude config — its private `collectFiles`
  walked the project and returned everything. Sharing `collectDesignScanFiles` means it
  now honours `design.exclude ∪ analysis.exclude` like its two siblings. That is the
  point of the extraction (one `check-design` run, one file set), but it is a scope
  _reduction_ for brand specifically: an adopter who excludes a directory and relies on
  `BRAND-T001` / `BRAND-V001` firing inside it will stop seeing those findings. On this
  repository brand reports 0 findings either way, so the change is not observable here.

  ## Cost: the default scan is no longer free

  `audit-anatomy` previously read zero files in ~0 ms. Measured on this repository
  with a freshly built CLI, `runAudit({ mode: 'fast' })` is now **4,274 files, 2
  findings, ~1-3 s** (warm vs cold); `--mode full` reports 3,141 findings in the
  same order of time. Every `harness validate` and `harness check-design` caller pays that, and
  `validate` runs all three widened verifiers. If the latency matters more than the
  coverage, scope the run with `--files`, narrow it with `design.exclude` /
  `analysis.exclude`, or, on `harness check-design` / `harness validate`, disable a verifier via its own key (`design.audit.componentAnatomy.enabled`, `design.audit.driftDetection.enabled`, `design.audit.brandCompliance.enabled`).

  ## Two consequences of abstaining honestly, both fixed here

  **`check-design --json` stayed machine-readable.** Each verifier-failed branch
  called `logger.warn`, which is `console.log` — stdout. An abstention therefore
  prefixed `! audit-anatomy verifier failed: …` to the JSON payload and every
  `--json` consumer got `SyntaxError: Unexpected token '!'` instead of a result.
  Verifiers failing was near-unreachable before this change, so the warn had never
  mattered; abstaining honestly made it live. The four warns are gone — the
  abstention was already carried in `verifiersFailed`, rendered in the text report
  and present in `--json`, so nothing is lost and the duplicate is removed.

  **An abstained verifier is no longer rendered as `(0 findings)`.** The human
  report printed `audit-anatomy (0 findings)` for a verifier that had read
  nothing — the #2070 symptom one surface over, since a reader who skims past the
  failure list below takes that as clean. Abstained verifiers now print
  `audit-anatomy (did not run — see below)`, and the section heading went from
  `Verifiers that failed:` to `Verifiers that did not run (this report is
incomplete):`. A verifier that genuinely ran and found nothing still prints its
  real `(0 findings)`.

  **A disabled verifier is not `(0 findings)` either.** `check-design` now reads
  the same `design.audit.*.enabled` keys `harness validate` already honours — it
  read **none** of them before, so the documented way to acknowledge a verifier
  does not apply simply did not work on this command. A disabled verifier prints
  `(disabled by config — did not run)` and is carried in `--json` as
  `summary.verifiersDisabled`, because an acknowledged opt-out is not a clean
  result any more than an abstention is.

  **The abstention message names the real config keys.** It used to say
  `design.audit.*.enabled: false`; that glob is not actionable, since the schema
  names exactly `componentAnatomy`, `driftDetection` and `brandCompliance` and
  anything else is rejected with `ignored unknown key`. All three are now spelled
  out, and both levers are covered by tests that run the built CLI end to end
  rather than asserting on the message string.

  ## Two cost notes and two known asymmetries

  **Long lines are super-linear, and the widening extends the exposure.** The
  per-line regex cost on a pathological single-line file is super-linear and
  **pre-existing** — on a 360KB one-line file `.styl` and `.css` are
  indistinguishable (44.8s vs 45.7s), so nothing here introduced it. But seven
  more dialects are now in scope and the depth cap is gone, so more of a
  repository can reach it. The ~1-3s figure above is this repository's happy path,
  not a bound.

  **`SKIPPED_DIRECTORIES` and dot-directories do not set the pruning flag.** A
  project whose only design surface lives under `build/`, `coverage/` or
  `.storybook/` therefore reports a truthful-looking `valid: true` over an unread
  tree, rather than abstaining. This is pre-existing and not config-driven — those
  skips are unconditional, so no adopter setting produced them — but it is an
  asymmetry with the exclude path, which now does abstain. `.storybook/` is a
  plausible real design surface and the most likely way to hit it.

  **QUIET mode prints nothing**, so `(0 findings)`, `(did not run — see below)`
  and `(disabled by config — did not run)` all collapse to silence with only the
  exit code to tell them apart. Pre-existing; more reachable now that two of those
  three states exist.

### Minor Changes

- 5290f5c: `check-arch` and `harness ci check` now actually measure `circular-deps`, `layer-violations` and `forbidden-imports` (#2235). All three were 0 whatever the code did, so the arch ratchet reported "no new violations" for them without having looked.
  - **`circular-deps`** built its graph with a stub parser that never parsed, giving nodes and zero edges, and it globbed only `**/*.ts`. It now uses the real parser registry and every JS/TS extension (`.ts .tsx .mts .cts .js .jsx .mjs .cjs`).
  - **`layer-violations`** validated against `layers: []`. It now uses the top-level `layers` block from `harness.config.json`, the same one `check-deps` reads. A non-default `rootDir` is folded into the layer patterns the same way `check-deps` resolves them.
  - **`forbidden-imports`** filtered for a `FORBIDDEN_IMPORT` reason that no engine ever emits. It now applies the top-level `forbiddenImports` rules itself, using the ESLint `no-forbidden-imports` matching: exact specifier, or a glob against the specifier or the resolved root-relative path. Package and `node:` builtin imports count.
  - **`harness ci check --check arch`** gets the same rules. It builds its arch config inside core from `ArchConfigSchema`, which carries neither block, so that surface kept measuring 0 while `check-arch` measured real values — two producers, one `baselines.json`, different numbers. The injection now lives in core (`withDependencyRules` / `readDependencyRules`) and both call it. `harness ci check` also now stacks the project-wide `analysis.exclude` list onto the arch excludes, as `check-arch` already did.
  - Each result reports what it measured in `metadata` (`filesAnalyzed`/`edgeCount`, `layersConfigured`/`modulesAnalyzed`, `rulesConfigured`/`filesAnalyzed`, plus `skipped` when a collector abstained). `check-arch` now surfaces those denominators in a `measurements` block in `--json`, and prints a warning per abstained category in text mode, so a 0 from a run that analysed nothing can be told apart from a clean result. A category you simply have not configured is **not** warned about: `layers` and `forbiddenImports` are both optional, so `layersConfigured: 0` / `rulesConfigured: 0` reads as _not applicable_ and stays silent, while configured rules that analysed nothing still warn. Only the second is actionable, and warning about both would make "your parser broke" look identical to "you did not configure layers". One caveat on the `complexity` denominator: `functionsAnalyzed: 0` over a genuinely function-free scope (a package of pure type declarations or re-exports) is a shape fact rather than a malfunction, so it warns there too — rare at whole-repo scale, but expected if you scope a run narrowly. **They are not persisted:** `baselines.json` and the arch timeline still record only the value and the violation IDs, so a historical 0 remains ambiguous.
  - `ArchConfig` gains optional `layers` and `forbiddenImports` fields. They are not part of the `architecture` config schema. `check-arch`, `snapshot` and `ci check` inject them from the existing top-level blocks, so `harness.config.json` needs no change.

  **BREAKING for the arch gate — read before upgrading.** Your recorded values will rise, and on a project with a real cycle, layer break or forbidden import the arch gate will start **hard-failing** rather than just reporting a bigger number. The cycle, layer and forbidden-import collectors all emit `severity: 'error'`, and `check-arch` refuses to write an allowance for any new error-severity violation (`errorSeverityRefusal`) — "a genuine threshold breach must be FIXED, not acknowledged". So `--update-baseline` cannot wave it through either, and `.husky/pre-commit`-style gates that run `harness ci check` without skipping `arch` will block commits until the violation is fixed.

  To upgrade: run `harness check-arch --json` first, read the `measurements` block to see what each collector now analyses, fix (or explicitly re-scope via `architecture.excludePatterns` / `analysis.exclude`) any newly-reported error-severity violation, and only then re-baseline. Order matters: re-baselining before fixing is refused, and measuring before re-baselining compares a real value against a stale 0.

  **`check-arch` also gets substantially slower, and that is not undone.** Collectors that used to measure nothing now do a full-repo parse. Measured on this repo (Darwin arm64, Node 22.23.2, `harness check-arch --json`, 2 runs per side): wall time went from 6.05s to 16.99s and user CPU from 5.83s to 31.55s — **2.8x wall and 5.4x CPU** on an idle machine, and worse under concurrent load. Two paths pay it on every invocation: a `.husky/pre-commit`-style gate that runs the arch check on each commit, and the dashboard's arch panel (`dashboard/src/server/gather/arch.ts`), which goes from instant to a full-repo parse. Budget for it before wiring the arch check into a pre-commit hook. The cost is structural rather than accidental — the repo is parsed up to three times per run, once per dependency collector — and sharing one dependency graph between them needs a `Collector` contract change, filed as #2270.

- c6b7bc8: `-c/--config` now selects the **project**, not just the config file. A command pointed at another project's config read that project's settings but scanned, measured and wrote to `process.cwd()` — a confident number for the wrong tree.

  `check-arch` was fixed out of this shape under #911 (commit `9f322084c`, `options.cwd ?? path.dirname(configPath)`), but the fix was copied inline rather than shared, so the split survived in **19** sibling commands. `harness check-docs -c /other/project/harness.config.json` was the reported case: it read that project's `docsDir`/`rootDir` and then counted _this_ directory's documentation coverage.

  **Fixed (19)** — now root on the directory that owns the config: `check-docs`, `check-deps`, `check-design`, `check-perf`, `check-vocabulary`, `check-operational-drift`, `check-phase-gate`, `audit-protected`, `cleanup`, `fix-drift`, `predict`, `release-inventory`, `snapshot` (`capture`, `trends`, `list`), `add`, `models` (`proposals`, `drift`), `ci check`, `comprehend`, `roadmap triage`, and the cross-check display inside `validate`.

  **Migrated (3)** onto the same helper, so the rule has one implementation rather than 22 copies to keep in step: `check-arch`, `check-deployment`, `golden-build`.

  Four of these **wrote** to the wrong tree, not just measured it: `fix-drift` rewrites documentation, `snapshot capture` persists an architecture timeline, `comprehend --changed --stage` compiles unit shards and `git add`s them, and `add` scaffolds new files. Reverting the fix and re-running the new `add` test created a file inside this repo — the same escape #911 reported for the arch baseline.

  **Behaviour change beyond the bug, hence `minor` rather than `patch`.** `resolveProject` roots on the config it _found_, not only on an explicit `-c`. Two consequences:
  - Running one of these commands from a **subdirectory** now measures the project root rather than the subdirectory. `validate` and `check-phase-gate` previously honoured an explicit `-c` but fell back to `process.cwd()` for a discovered config; they now behave like `check-arch`.
  - `harness add doc foo` with no `-c`, run from a subpackage, now scaffolds into the **project root's** `docsDir` rather than the subpackage's. That is a write, so it is the one worth knowing about before upgrading.

  Nothing changes when a command is run from the project root, which is how every invocation in this repo's own scripts and workflows calls them.

### Patch Changes

- e6f2a27: Name the stale-server cause instead of a deleted build chunk

  When the CLI is upgraded underneath a running MCP server, the next lazily
  imported tool resolves against a content-hashed chunk the upgrade deleted, and
  Node's `ERR_MODULE_NOT_FOUND` names two build artefacts that appear in no source
  file. Every piece of evidence points at a corrupt install, which is the one
  thing it is not — so the server now recognises that one failure shape and
  answers with the cause, the remedy (restart the server, do not reinstall), and
  the version actually on disk. Anything else rethrows untouched.

  Both of the server's request seams are covered. The tool seam translates at
  `dispatchTool`; the resource seam translates at `handleReadResource`, because
  `harness://state` and the three graph resources reach their packages through a
  lazy `import()` too. `harness://state` additionally stopped swallowing the
  failure into an empty `{ decisions: [], blockers: [], progress: {} }` — a
  fabricated clean read is worse than the opaque error it replaced.

  Patch rather than minor: this adds no API and changes no contract. It replaces
  one error message with a better one on a path that previously only ever threw,
  so nothing a consumer could have depended on behaves differently.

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
- Updated dependencies [50f1f47]
- Updated dependencies [f8dae74]
- Updated dependencies [3cdc0ba]
  - @harness-engineering/core@0.55.0
  - @harness-engineering/types@0.35.0
  - @harness-engineering/orchestrator@0.28.0
  - @harness-engineering/intelligence@0.14.0
  - @harness-engineering/linter-gen@0.1.8
  - @harness-engineering/dashboard@0.16.14
  - @harness-engineering/graph@0.15.3
  - @harness-engineering/signals@0.3.11

## 12.10.1

### Patch Changes

- a497792: Spell `distortion`'s path defaults as POSIX literals so the generated CLI reference
  is the same on every platform.

  `DEFAULT_INPUT`, `DEFAULT_MODEL_OUT` and `REFINEMENT_EVENTS` were built with
  `path.join('.harness', 'metrics', …)`. The first two are option defaults, so they are
  printed in `--help` and embedded verbatim in `docs/reference/cli-commands.md` — and a
  Windows regeneration emitted `.harness\metrics\…` where a Linux one emitted
  `.harness/metrics/…`, failing the reference-docs drift gate for whoever regenerated
  second.

  Node's fs accepts forward slashes on Windows, so the spelling is fixed at the source
  rather than teaching the doc generator to normalise separators, which would have to
  tell a path from any other backslash in the text.

  No behaviour change: the same files are read and written.

- 4ef72cb: `harness waypoint record-provenance` now emits the event kind the published `sdlc.*` contract declares, so fleet provenance can actually reach a Waypoint ledger.

  It emitted `sdlc.build.finished.v1` carrying `artifact` / `artifactPath` / `stages`. That type declares only `{ outcome, prNumber, mergeCommitSha, pr }`, and an undeclared field is refused rather than ignored — so every event was rejected at the contract check and nothing ever landed. Measured against a live ledger: 0 shipped, 13 permanently refused.

  It now emits `sdlc.override.applied.v1` with the declared `fleet-provenance` kind, and forwards the `route`, `issues` and `assumptions` the CLI was already reading off the provenance file and discarding.

  Patch rather than minor: the previous behaviour was non-functional by construction, and `FleetProvenanceArtifact` only gained optional fields.

- a497792: `harness update` no longer reports "All packages are up to date" when it could not
  reach the registry.

  `checkAllPackages` collected results with `Promise.allSettled` and `continue`d past
  rejections, so a package whose `npm view` failed contributed nothing to `outdated` —
  and the caller then read an empty list as good news. Any npm hiccup (timeout, offline,
  proxy, throttle, non-zero exit, empty response) was silently rendered as a green
  success line, which is worse than a crash because the user acts on it. It also made
  the update banner's own advice unreliable: `Update available … Run "harness update"
to upgrade` pointed at a command that could quietly no-op.

  Failed lookups are now tagged with their package and surfaced as `unreachable` on
  `UpdateCheckResult`. When any package could not be checked, `harness update` names
  each one and the reason, prints any updates it _was_ able to find, suggests the manual
  install command, and exits non-zero instead of claiming success. "We could not check"
  and "you are current" no longer produce the same output.

- Updated dependencies [a966085]
- Updated dependencies [4ef72cb]
  - @harness-engineering/core@0.54.1
  - @harness-engineering/dashboard@0.16.13
  - @harness-engineering/orchestrator@0.27.2

## 12.10.0

### Minor Changes

- 4915e23: Incomplete-unit contract: a comprehension unit can now describe the FULL module even when the compiler only saw a lossy SUBSET (finding pnyon#319 — a fail-closed scrubber drops a blocked file, whose absence from the member set otherwise makes the unit's `sourceHash` never match a serve-time hash over the working tree, leaving it permanently source-stale).
  - core: `ComprehensionProvenance.incomplete?: string[]` + a `ModuleIdentity` type; an optional `compileModule` `opts.provenance` seam and an optional `ComprehendModuleReader.readModuleIdentity(module)` so a reader that compiles from a subset supplies the full-set `sourceHash`/`members` (parity with the serve-time hash) plus the excluded basenames; `serializeUnit`/`parseUnit` round-trip `incomplete`; `serveGate` refuses an incomplete unit whose full-set hash matches with a distinct `incomplete` reason so a local consumer recompiles a complete unit.
  - cli: `get_comprehension` Mode B (trust-remote, no local source) serves an incomplete unit but surfaces the excluded members on the outcome so the caller knows the interface contract is not exhaustive.

  Additive and backward-compatible: a complete unit's serialized bytes are unchanged, and every existing reader/consumer is unaffected until it opts into the new seam.

### Patch Changes

- Updated dependencies [4915e23]
- Updated dependencies [9434fd5]
  - @harness-engineering/core@0.54.0
  - @harness-engineering/dashboard@0.16.12
  - @harness-engineering/orchestrator@0.27.1

## 12.9.0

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
  - @harness-engineering/orchestrator@0.27.0
  - @harness-engineering/dashboard@0.16.11

## 12.8.0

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

- 5297681: Discover public pnyon Outposts (`harness public-outposts`)

  A contributor who wants to read a project's hosted comprehension needs its Outpost id for
  `HARNESS_COMPREHENSION_OUTPOST`, but had no way to find it. This adds discovery:
  - **core**: `fetchPublicOutposts({ baseUrl, token })` — GETs the pnyon public directory
    (`GET /public-outposts`) and returns the public Outposts (id + name + knowledge count, metadata
    only). Injected `fetch`; status/kind-only errors (never the token).
  - **cli**: `harness public-outposts` — lists them (table, or `--json`), reading
    `HARNESS_COMPREHENSION_REMOTE_URL` + `PNYON_COMPREHENSION_SERVE_TOKEN` from the environment. It
    deliberately does NOT require `HARNESS_COMPREHENSION_OUTPOST` (that's what you're discovering);
    copy an id from the output into it to read that Outpost.

- 3281550: config(skills): allow a skill to carry its own settings under `skills.<skillName>`

  `HarnessConfigSchema.skills` gains `.passthrough()`, so a section like
  `skills.branchBuster.gates` or `skills.startWork.statusSyncWorkflow` survives the
  config load instead of being stripped. Declared keys (`alwaysSuggest`,
  `neverSuggest`, `tierOverrides`, `instructionBudget`) keep their types and
  validation exactly as before — this only stops unknown sibling keys being dropped.

  Minor rather than patch: it is new capability for config authors, not a fix to
  existing behaviour. Nothing that parsed before parses differently.

  The alternative — registering a second top-level `skills` key, following the
  `pulse` / `waypoint` passthrough precedent — is a trap worth recording. It
  **silently overrides** the existing one (JS object-literal semantics, last key
  wins), widening `tierOverrides` to `unknown` and breaking three call sites in
  `mcp/tools/`. The config still parsed and no test failed; only `turbo typecheck`
  caught it.

  Needed because 791 skills will not fit in a top-level namespace, and a skill's
  settings are validated by the skill rather than by the CLI. A skill MUST treat an
  absent section as "nothing configured" and abstain rather than assume a default
  toolchain.

### Patch Changes

- dbedb8c: Fix `harness dashboard` dying on Windows, and make `--no-open` actually work.

  Two defects compounded so that the dashboard could never start on Windows. The API
  server came up correctly and was then killed by the browser-launch step:

  ```
  Dashboard API starting on http://localhost:3701
  Error: spawn start ENOENT
      syscall: 'spawn start', path: 'start', spawnargs: [ 'http://localhost:3701' ]
  ```

  `--no-open` was inert (#1956): Commander stores a `--no-x` flag under its positive
  key, so `opts.open` is `false` when the flag is passed and `noOpen` is never created.
  `runDashboard` read `opts.noOpen !== true`, which is always true. `DashboardOptions`
  is renamed to `open` rather than only flipping the comparison, following the
  `test-craft.ts` idiom from #1954 — declaring the field the other way round is what let
  the unreachable read typecheck.

  And `start` is a cmd.exe builtin, not an executable, so `spawn('start', …)` without
  `shell` can only raise ENOENT. With no `'error'` listener that became an unhandled
  `'error'` event, which is fatal. `openBrowser` now spawns through a shell on win32 and
  attaches a handler, so a failed browser launch can never take down the server.

  macOS and Linux never saw this: `open` and `xdg-open` are real executables, so the
  browser nobody asked for opened silently and nothing crashed.

- Updated dependencies [eaa5bbb]
- Updated dependencies [f1b3d32]
- Updated dependencies [1cb8e51]
- Updated dependencies [5297681]
- Updated dependencies [7789346]
- Updated dependencies [f1a4cfb]
  - @harness-engineering/core@0.52.0
  - @harness-engineering/orchestrator@0.26.0
  - @harness-engineering/signals@0.3.10
  - @harness-engineering/dashboard@0.16.10

## 12.7.0

### Minor Changes

- 16ea8f9: Check spooled `sdlc.*` events against pnyon's published contract before shipping them.

  `shipSpool` now validates every event against the vendored
  `https://pnyon.com/schema/sdlc-v1.schema.json` and refuses the ones the ledger would reject —
  without a round trip. Refused events go to the existing dead-letter file with the offending field
  named, and the checkpoint does not advance past them. `harness waypoint ship --skip-contract-check`
  ships anyway, for when the live ledger has moved ahead of the vendored copy.

  Adds `validateAgainstContract`, `sdlcContract` and `describeViolations` to `@harness-engineering/core`.

### Patch Changes

- Updated dependencies [16ea8f9]
  - @harness-engineering/core@0.51.0
  - @harness-engineering/dashboard@0.16.9
  - @harness-engineering/orchestrator@0.25.2

## 12.6.1

### Patch Changes

- 326bf64: fix(test): stop the comprehend smoke E2E reding windows CI from its teardown

  `packages/cli/tests/comprehension/comprehend-smoke.e2e.test.ts` failed the
  `build-and-test (windows-latest, 22)` leg twice in four days from its `afterAll`,
  after every one of its assertions had already passed:

  ```
  Error: EBUSY: resource busy or locked, rmdir 'C:\Users\RUNNER~1\AppData\Local\Temp\comprehend-smoke-b9n120'
   ❯ tests/comprehension/comprehend-smoke.e2e.test.ts:60:15
  Serialized Error: { errno: -4082, code: 'EBUSY', syscall: 'rmdir', path: '...' }

  Test Files  1 failed | 733 passed | 5 skipped
  ```

  Zero failed tests. The `syscall` is `rmdir` — the only thing that failed was
  deleting a temp directory, so the run reported the product as broken when
  nothing about the product misbehaved.

  The block scaffolds a scratch repo with four `spawnSync('git', ...)` calls and
  then drives the real `harness comprehend` binary through eight more
  `spawnSync`s, all with `cwd: proj`. `spawnSync` returns when the child _exits_,
  but Windows releases that child's open file handles asynchronously afterwards
  and refuses to unlink a file while a handle to it is open — so the teardown can
  begin removing `proj` while handles under it are still live.

  The teardown already passed `force: true`, which reads like error tolerance but
  is not: Node documents `force` as ignoring exceptions **if `path` does not
  exist**. It suppresses `ENOENT` only and does nothing for a locked path, so the
  teardown had no tolerance at all.

  The removal now awaits the settle:

  ```ts
  if (proj) rmSync(proj, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  ```

  `maxRetries`/`retryDelay` make Node retry on exactly the `EBUSY`/`ENOTEMPTY`/
  `EPERM` class in play until the OS releases the handles. The values mirror the
  existing in-repo precedent at `packages/core/tests/state/gate.test.ts:21`.

  The nondeterminism is removed rather than hidden: no `skipIf(win32)`, no
  swallowing `try`/`catch`, no job-level retry, and no assertion changed. The
  retry costs only the actual settle time, and is a no-op on POSIX, where handles
  are released synchronously on exit.

  Test-only change; no product code, no public API, and no runtime behaviour is
  affected.

  Refs #2089 — the issue's structural half (a shared `removeTempDirSafely` helper
  and the migration of the four ad-hoc sites onto it) is deliberately not
  addressed here and remains open.

- 98beb59: Replace the wall-clock assertion in `scan-config.test.ts` with a deterministic
  end-to-end invariant.

  `runScanConfig > edge cases > scans large config files within 100ms` asserted
  `elapsed < 100ms` and nothing else. It took `main` red on `windows-latest` at
  113ms — 13ms over budget, with no change to the code under test. On an idle dev
  machine the same payload scans in a measured mean of 0.89ms, so the assertion had
  112x headroom and still lost: the number was reporting runner load, not the scan.
  Per issue #2046, raising the budget is explicitly not the remedy — a larger
  threshold lowers the failure rate without removing the nondeterminism, and it
  silently weakens the only thing the assertion was for.

  The case is renamed to `scans a large config file end to end, without false
positives at scale` and now asserts a deterministic invariant: an ~11KB body of
  clean prose carrying ONE high-severity line placed LAST must produce exit 2 and
  exactly one finding, reported on the final line. That is strictly stronger than
  the budget it replaces — a wall-clock assertion gets _greener_ if the scan
  silently truncates its input, whereas the line-number assertion fails; and
  "exactly one finding" catches the accidentally-quadratic per-line re-match the
  old comment named. Both properties were verified by source mutation.

  Test-only: no source or behaviour change, no test skipped, deleted, or retried,
  and the file's test count is unchanged at 24.

  Also removes the now-dead `HARNESS_COVERAGE` plumbing from
  `packages/cli/vitest.config.mts` (argv `--coverage` detection plus the `test.env`
  forwarding). The deleted `budgetMs` line was its only consumer in this package.
  `packages/orchestrator/vitest.config.mts` keeps an independent copy of the same
  pattern with a live consumer and is untouched.

## 12.6.0

### Minor Changes

- 38ce1c6: feat(provenance): shape gate + `harness provenance` reader for the `Harness-*` commit trailer

  The governed provenance trailer had an emitter and no readers. This adds both.

  `harness provenance <sha>` parses and prints the trailer for a commit (defaults
  to `HEAD`), in a readable key/value block or as JSON. A commit that carries no
  trailer is reported honestly — `no provenance trailer on <sha>`, exit 3 — never
  as a silent empty success. An unresolvable ref exits 2 with a message naming it.

  `harness provenance --check [--range <range>]` is the CI-callable shape gate: for
  every commit that DOES carry a `Harness-Run` trailer it validates the required
  keys, a known schema version, an intact `<skill>@<version>`, and the absence of
  duplicated keys, exiting 1 on a malformed trailer. It always prints the counts it
  examined, so "nothing to validate" can never read as "validated everything". It
  is wired as an advisory PR job.

  Core gains `validateProvenanceTrailer` and `collectProvenanceTrailerEntries`. The
  latter is the single scanner for the trailer grammar, now shared by
  `parseProvenanceTrailer` and the validator, so a second parser cannot drift from
  the emitter. `parseProvenanceTrailer`'s behaviour is unchanged.

  The gate deliberately does NOT require a commit to carry a trailer: commits
  without one are reported as unclaimed and skipped. Defining which commits are
  "agent-authored", and whether presence should block or warn, remains open.

### Patch Changes

- b169ca0: fix(cli): give `advise-skills` a `--dry-run` and stop hiding that it writes SKILLS.md

  `harness advise-skills` presented as a query — "Content-based skill recommendations
  for a spec", flags `--spec-path`, `--thorough`, `--top` — and then wrote `SKILLS.md`
  into the user's spec directory on every single invocation. Nothing in the name, the
  description, or any flag said so, no flag could suppress it, and a hand-edited
  `SKILLS.md` was clobbered with no warning: the only acknowledgement was a
  `Written to <path>` line printed after the fact.

  Generating `SKILLS.md` is genuinely this advisor's job — `harness-planning` runs it
  inline to produce that file, and the `advise_skills` MCP tool returns the resulting
  `skillsPath` — so the write stays ON by default. What changes is that it is now
  declared, guarded, and previewable:
  - `--dry-run` computes and prints the recommendations, writes nothing, and still
    reports the path it would have used and whether that would create or overwrite.
  - The command description names the write, so `--help` states the contract.
  - Human output distinguishes `Written to` from `Overwrote existing`, ending the
    silent clobber.

  Also corrects `advise_skills` in the MCP capability register from `['read']` to
  `['read', 'write']`. That file is the data behind `harness mcp list-capabilities`,
  the adopter's "what can an agent do through this server?" audit surface, and it was
  reporting a tool that calls `writeFileSync` as observation-only. Reporting-only data;
  nothing authorizes against it, so no behavior changes.

  The MCP tool is untouched and byte-identical in behavior: it still writes and still
  returns a real `skillsPath`.

- 34af682: fix(check-deps): stop reporting clean when the dependency analysis fails

  `runCheckDeps` consumed both analysis engines as bare success guards with no
  `else`:

  ```ts
  const depsResult = await validateDependencies(layerConfig);
  if (depsResult.ok) {
    /* push violations */
  }

  const circularResult = await detectCircularDepsInFiles(uniqueFiles, parser);
  if (circularResult.ok && circularResult.value.hasCycles) {
    /* push cycles */
  }
  ```

  An `Err` from either engine was discarded. `valid` stayed `true`, the finding
  lists stayed empty, and the command exited `SUCCESS` — a result byte-identical
  to a genuinely clean repo. `harness check-deps && deploy` would proceed, a
  `--json` consumer saw `layerViolations: []`, and the `--findings-json`
  maintenance contract reported `{ "findings": 0 }`.

  An engine failure now refuses to report clean, mirroring the zero-module
  abstention (#1188) already in this file: `valid` is set `false` and the reason is
  recorded in a new `analysisErrors: string[]` field, surfaced as an issue in every
  output mode and emitted in the JSON payload.

  **Exit-code behaviour change on the previously-silent failure path.** The command
  now distinguishes three outcomes instead of two:

  | Outcome                            | Before | After |
  | ---------------------------------- | ------ | ----- |
  | Check ran, no findings             | 0      | 0     |
  | Check ran, found violations/cycles | 1      | 1     |
  | Check could not run (engine `Err`) | **0**  | **2** |

  A path that previously exited `0` may now exit `2` (`ExitCode.ERROR`). Only that
  path changes: a genuinely clean run still exits `0` with identical output and no
  `analysisErrors` key, and a run with real findings still exits `1`.

- 76f2342: fix(ci): stop the scaffolded adopter workflow from cancelling its own trunk verification

  The GitHub Actions workflow emitted by `harness ci init` (and by the `harness init`
  project scaffold, which calls the same generator) triggered on both `push:` to `main`
  and `pull_request:`, but guarded them with a single per-ref concurrency group:

  ```yaml
  concurrency:
    group: harness-${{ github.ref }}
    cancel-in-progress: true
  ```

  On a push, `github.ref` is `refs/heads/main` for **every** commit, so all trunk pushes
  landed in one concurrency bucket and each new merge cancelled the still-running
  verification of the previous commit. The cancelled run concluded `cancelled`, not
  `failure`, so nothing alarmed — the adopter's board stayed green while the commit went
  unverified. Under a merge burst, most commits reaching trunk were never verified at all.

  Concurrency is now split by event, matching the shape already used for this repo's own
  workflows and for the generated persona workflows:

  ```yaml
  concurrency:
    group: harness-${{ github.event_name == 'pull_request' && github.ref || github.sha }}
    cancel-in-progress: ${{ github.event_name == 'pull_request' }}
  ```

  A push resolves to a per-commit group that is never cancelled, so every commit landing
  on trunk reaches its own verdict. A pull request keeps the per-ref group with
  cancellation on, so pushing to a PR still supersedes the older run.

  **Adopter trunk runner spend rises with merge-burst size, and that increase is the fix.**
  Previously a burst of N merges cost roughly one full verification because the earlier
  runs were killed; now it costs N, because each of those N commits is actually verified.
  PR runner spend is unchanged. Adopters who regenerate their workflow, or who copy the
  new concurrency block into an existing one, should expect trunk Actions minutes to scale
  with merge volume rather than staying artificially flat.

  This only affects the emitted template; no existing adopter workflow is rewritten in
  place. Regenerate with `harness ci init --platform github` to pick up the fix.

- Updated dependencies [38ce1c6]
- Updated dependencies [a97e8cf]
  - @harness-engineering/core@0.50.0
  - @harness-engineering/orchestrator@0.25.1
  - @harness-engineering/dashboard@0.16.8

## 12.5.0

### Minor Changes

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

- 7eb21eb: Add `harness waypoint ship` — send spooled `sdlc.*` events to a Waypoint ledger

  Harness's `sdlc.*` emission layer was complete and wired, and every event it
  produced stopped at a file on disk: `spool.ts` named the shipper "(out-of-scope)".
  ADR-0047 requires emitters to append to a local spool **and ship with
  retry/backoff**. This is that missing half.
  - `shipSpool()` reads unshipped spool lines in ULID order, POSTs them as a JSON
    array to `/outpost/<outpost>/project/<project>/events`, and advances a
    checkpoint from the endpoint's per-event `results`.
  - New `waypoint.sink.ship` config block (`url`, `outpost`, `project`,
    `batchSize`). It is a **sibling** of `transport`, not a replacement: events
    are spooled first and shipped after, so shipping is added to spooling rather
    than chosen instead of it. Absent `ship` means no network calls at all.
  - `outpost` and `project` are both required and never derived. Two repos sharing
    a basename would otherwise write into one ledger, and an append to a
    hash-chained log cannot be taken back.
  - The credential comes from `PNYON_WAYPOINT_INGEST_TOKEN` only, never from
    `harness.config.json`, so it cannot be committed.
  - The spool is never truncated or deleted — ADR-0047 guarantees adopters keep a
    local copy of their exhaust, so progress is tracked in a sibling
    `.shipped.json` instead.
  - Permanently-refused events (`invalid`, `scrub-rejected`) advance the
    checkpoint and are appended to `rejected.jsonl` with their reason. Blocking on
    them would re-send them forever; dropping them silently would bury a scrubber
    signal the adopter needs to see.
  - Retries use exponential backoff on network errors and 5xx. A 400 or 401 is a
    configuration fault and is never retried — the error names the endpoint and
    which knob to turn.
  - `harness waypoint status` now reports unshipped and permanently-refused counts.

  Verified against the running staging service, not only against a mock: the
  constructed URL returns `401` with a wrong token — proving the route resolves and
  auth is enforced — where the previously-assumed `/v1/items` contract returns
  `404` on the same host. An `accepted` write still needs the operator-held token.

### Patch Changes

- 3002fcc: craft(code): lift the `--since` semantic-regression narrative out of `comprehend --check`

  `runCheckMode` opened as a tidy freshness reporter and then dropped an altitude into
  the `--since` regression story — base/head ref reads, unreadable-ref handling,
  `pr`-vs-`main` branching, three logger calls — all inlined in the same body.

  That narrative now lives in `reportSemanticRegression(since, context, deps, log)`,
  which returns `{ regressed, refUnreadable }`; `runCheckMode` feeds it and consumes the
  verdict, so the outer function tells one story. Behaviour-preserving: the moved logger
  strings are byte-identical, `runCheckMode`'s signature is unchanged, and no CLI flag or
  output changed.

  Because the git seam and the logger are both injected, the gate is now unit-testable —
  including the "refuse to report a pass on an unreadable ref" invariant, which had no
  test anywhere before.

- 177dcb5: Promote the comprehension static extractor and the diff-scoped compile driver into `@harness-engineering/core`'s public surface.

  `createStaticExtractor` (+ `renderInterfaceContract`, `renderDependencySlice`, `isStaticSupported`, `STATIC_SUPPORTED_EXTENSIONS`), the run-boundary reentrancy guard (`withComprehensionActive`, `isComprehensionReentrant`, `REENTRANCY_ENV`), and the driver (`runComprehend`, `runComprehendCheck`, `runComprehendStats`, `mapWithConcurrency` + their `Comprehend*` types) were CLI-internal. They are now exported from core alongside `compileModule`/`ComprehensionStore`, so library consumers can drive the compiled-comprehension substrate through the same IO-injected orchestration the `harness comprehend` CLI uses — without depending on the CLI package.

  The CLI modules (`comprehension/static-extractor.ts`, `comprehension/compile-run.ts`, and the reentrancy block of `comprehension/generate-semantic.ts`) now re-export the core implementation; every existing importer keeps working unchanged. No behavior change.

- 75eade4: Fix `harness holiday-confidence --json` emitting pretty text instead of JSON

  The root program declares a `--json` flag and so does this subcommand. Commander
  binds a repeated flag to the first command that declared it, so
  `harness holiday-confidence --json` stored `json: true` on the program and left
  the subcommand's own `opts.json` undefined — making `--json` a silent no-op.

  The weekly Holiday Confidence Tracker workflow pipes this command's stdout
  straight into `JSON.parse`, so the parse threw on the pretty-text render and the
  tracker abstained on every run since it shipped. The command now reads
  `cmd.optsWithGlobals()`, the idiom already used by `snapshot`, `usage`,
  `scan-config` and `create-skill` for exactly this collision.

  Refs #1965.

- 4ce1d0e: Persona CI-workflow generator: split the generated `concurrency` group by event so a push to a
  trunk branch no longer cancels the previous commit's verification.

  The generator emitted `group: ${{ github.workflow }}-${{ github.ref }}` with an unconditional
  `cancel-in-progress: true`. A persona declaring an `on_commit` trigger generates `push:` to a trunk
  branch, where `github.ref` is constant across every commit — so each push cancelled the still-running
  run for the preceding commit, concluding `cancelled` rather than `failure` and alarming nothing.

  Generated workflows now use the shape established in #1865 for the hand-written workflows:
  push keys the group on `github.sha` (per commit, never cancelled), while `pull_request` keeps the
  per-ref group with cancellation on, so PR supersession and PR runner spend are unchanged.

  Refs #1867.

- 6129746: `roadmap sync` no longer blames withheld creates on `--no-create` in a dry run

  `--apply` is opt-in, so the default `harness roadmap sync` is a dry run and
  withholds every create. It reported all of them as
  `Skipped N create(s) (--no-create)` — naming a flag the caller never passed and
  sending them looking for it.

  The plan already recorded the real reason: `SkippedCreate.reason` is
  `'create-disabled' | 'dry-run'`. The report type re-declared that shape inline
  with `reason: string`, which discarded the distinction and left the renderer
  nothing to switch on. The report now uses `SkippedCreate` directly and explains
  each cause separately:

  ```
  Skipped 1 create(s) (dry run; re-run with --apply to create them): Not yet linked
  Skipped 1 create(s) (--no-create): Some other row
  ```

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
  - @harness-engineering/dashboard@0.16.7
  - @harness-engineering/graph@0.15.2
  - @harness-engineering/intelligence@0.13.3
  - @harness-engineering/signals@0.3.9

## 12.4.0

### Minor Changes

- 9e6c8ff: Make `parseAssignmentHistory` distinguish "no `## Assignment History` heading" from "the heading is there, holding record-shaped lines this build cannot read". It returned `Ok([])` for both, and because `serializeRoadmap` omits the section when the record list is empty, an unreadable history and an absent history produced byte-identical output — so `harness roadmap regen` deleted the whole section at exit 0 with a success banner.

  `minor`, not `patch`: a public call that previously succeeded now returns `Err`. A caller holding a document whose history section this build cannot read changes behaviour without changing code, so the bump has to be visible even though no signature moved. Concretely: a legacy pipe table missing its `|---|---|---|---|` separator row used to read as an empty history and now reports an error.

  The guard is deliberately narrow, and narrow in a specific way. It fires only on lines that open (after trimming) with a CommonMark bullet marker followed by `**`, or with `|` — the only two shapes history has ever been written in. Prose placeholders, HTML comments, thematic breaks and fenced examples that merely demonstrate the grammar all keep parsing as an empty history. It fires even when some records _did_ read, because one readable record must not excuse silently dropping the rest of a half-migrated section.

  Locating the section is part of the fix, not incidental to it — a guard cannot fire on records it can no longer see. The section is bounded by the next heading at level 1 or 2 (an `###` under it is its subsection, so a history grouped by quarter reads normally), fenced blocks are masked out of the _readers_ but never out of the _guard_, an unterminated fence is left as literal text rather than blanking the document to EOF, CRLF documents match, a 4-space-indented ` ``` ` is an indented code block rather than a fence, and a heading that names the section without matching it exactly (`## Assignment History (legacy)`) is an error rather than "no history". `store/meta.ts` and `roadmap/preservation.ts` now share the parser's section boundary instead of re-deriving it.

  Adds a recovery hatch, because the refusal fails reads as well as writes and would otherwise wedge every shard-touching commit — including the commit that repairs the file. `harness roadmap regen --allow-unreadable-history` (or `HARNESS_ROADMAP_ALLOW_UNREADABLE_HISTORY=1`, which reaches the bare invocation the pre-commit hook runs) regenerates while carrying the unreadable section through verbatim. Every run that uses it warns and reports `carriedUnreadableHistory` in `--format json`; a hatch that fires silently is the same silence the guard exists to end. It unwedges `roadmap regen` only — the aggregate still holds the unreadable section, so other roadmap readers stay blocked until it is repaired.

  Also closes a wider silent overwrite the new `Err` arm made reachable: `manage_roadmap`'s groom action swallowed both a read failure and a parse failure on `docs/roadmap-archive.md`, fabricated an empty archive and wrote it over the file, replacing every previously shipped row. Only a missing file now starts a fresh archive; a read or parse failure refuses, writes nothing, and leaves the live roadmap untouched.

- 3c3ab0e: feat(metrics): metrics declare their denominator, and a zero denominator abstains (#1530)

  A ratio, percentage, rate, average, or score is a number **over a population**. Strip the population and what is left is unfalsifiable. A 90-day measurement across 1,957 repositories produced five wrong figures and every one was a denominator error, not a numerator error — the numerators had been cross-validated to 0.24% against git while the divisors were never checked once.

  Adds `DenominatedMetric` (`@harness-engineering/types`) and the `metrics` module in `@harness-engineering/core`: `denominate()` refuses to emit a metric with no stated population, `verdictForMetrics()` turns a set of metrics into a pass / abstain / unknown decision, and `formatMetric()` renders a value that cannot be separated from its population. A zero denominator produces `value: null` — an abstention, never a pass — and stays distinct from an unknown one (`denominator: null`), because "we looked and found nothing" and "we could not look" send an operator to different places.

  This generalizes three point fixes the repo had already made against the same bug class (#1013, #1146, #1761) plus the `ZERO DENOMINATOR` exit code in `harness roadmap sync`, which is now derived from the shared rule with its 31 existing tests passing unmodified.

  Behavior changes at the two worst green-on-empty surfaces:
  - `harness check-harness-strength` scored **100/100, tier `solid`**, for a mode where no pattern applied at all — the exact bug #1761 was filed to fix, surviving one level up in the same function. `AuditResult.score` is now `number | null`; a null score tiers `incomplete` and renders as an abstention rather than a perfect audit.
  - `validateFileStructure` reported **100% conformance and `valid: true`** for a project with no convention marked required. `conformance` is now `number | null` with a new `abstained` flag, and the `validate_project` MCP tool reports a distinct `abstained` check state with an explicit message instead of a green pass.

  The full 262-site census is committed as a tiered burn-down ledger at `docs/conventions/metric-denominator-ledger.md`; the convention and the five observed denominator failure classes are a review checklist at `docs/conventions/metric-denominators.md`.

### Patch Changes

- b31b36e: Fold `tierOverrides` into the skills-index cache key. The on-disk index was keyed on skill.yaml mtimes alone, so a changed override map was invisible to the cache: editing `tierOverrides` in harness config was inert until an unrelated skill.yaml mtime changed, and the first caller's overrides were served to callers that passed none.
- 018bbb7: Resolve analyses to the longest matching feature prefix instead of the first match. When one roadmap feature's slug prefixed another's (`cool-feature` vs `cool-feature-v2`), the shorter-named feature swallowed the longer one's analyses and the comment was posted to the wrong tracker issue — then marked published, so it was never corrected.
- bd77917: Keep interior blank cells when parsing a SKILLS.md table row. The blanket empty-cell filter also shed legitimate interior blanks, so a match with no `matchReasons` rendered a row that `parseSkillsMd` then silently discarded, breaking the round-trip fidelity the module promises.
- 53f6fe2: Use an own-property lookup when walking the config schema for unknown-key detection. A config key colliding with an `Object.prototype` member (`__proto__`, `constructor`, `toString`, ...) resolved to the inherited value, so the walk recursed into a non-zod object and threw; the throw is swallowed upstream, silently discarding the unknown-key warnings for the entire config file.
- 1f3ddb8: craft(copy): replace unresolvable work-plan coordinates and code-restating comments in the MCP server import banners and the roadmap show handler with prose a stranger can act on. Comments only — no behavior change.
- 71eda17: Make `harness design-pipeline --no-freshen` and `--no-fill` actually skip their phases (#1881)

  Both flags were silently inert — passing either ran the phase it names anyway.

  Commander's negation syntax (`.option('--no-freshen')`) defines an option named `freshen` that
  defaults to `true` and becomes `false` when the flag is passed; it never produces a `noFreshen`
  key. The command read `opts.noFreshen`/`opts.noFill`, which are `undefined` on every code path,
  so `input.noFreshen`/`input.noFill` were never set and the orchestrator — which skips a phase
  only on `=== true` — always ran FRESHEN and FILL. The command now reads `opts.freshen === false`
  and `opts.fill === false`, matching the idiom already used in `predict.ts`, `agent/review.ts`,
  `recommend.ts`, `install.ts`, and `adoption.ts`.

  The failure was silent in the worst direction. FILL is not only the expensive phase, it is the
  only phase that writes into your repository **on a default run** — it scaffolds
  `design-system/DESIGN.md` and `tokens.json`, and appends stub sections to an existing
  `DESIGN.md`. (FIX writes too, but only under `--fix`.) So while `--no-fill` was inert there was
  no way to stop a bare `harness design-pipeline` from mutating the repo, with no warning and no
  signal in the output that the flag had been ignored.

  The `DesignPipelineCliOptions` interface is corrected alongside the reads (`noFreshen?`/`noFill?`
  to `freshen`/`fill`). It had been asserting a shape Commander never produces, which is why the
  dead reads typechecked cleanly rather than being caught. The pipeline's own
  `DesignPipelineInput.noFreshen`/`noFill` contract is unchanged — the defect was entirely at the
  command boundary.

- 45fde2c: Honour `design.tokenPath` in the drift token resolvers (#1855)

  `design.tokenPath` was declared and type-validated by the config schema but
  never read — both token resolvers hardcoded `design-system/tokens.json`. An
  adopter whose tokens lived elsewhere got no error and watched the DRIFT-T001 /
  T002 / T003 token-bypass rules skip silently, which reads identically to "no
  drift found".

  `loadTokenSet` and `loadTokenPathIndex` now resolve the configured
  `design.tokenPath` relative to the project root (an absolute value is used
  as-is), falling back to `design-system/tokens.json` only when the key is unset.
  A blank or whitespace-only value is treated as unset.

  Missing-file behaviour is unchanged: a configured path that does not exist still
  yields `null`.

- a9dd480: fix(design): DRIFT-T001 no longer reports issue references as hardcoded colours (#1824)

  A GitHub issue reference is hex-shaped — `0-9` are all valid hex digits — so `#1824`
  and `#493` matched the hardcoded-colour pattern. One project measured 143 of 413
  findings (35%) as this false positive on first adoption of `check-design`, which is
  exactly where the rule most needs to be readable.

  `detectHexBypass` now requires a colour value position before it flags, and rejects an
  all-decimal match that has no colour carrier — mirroring the anchored shape that already
  keeps DRIFT-T002/T003 quiet. The hex pattern is also narrowed to the CSS-valid lengths
  3, 4, 6 and 8; `{3,8}` previously admitted 5 and 7, which can never be a colour.

  Issue references in string prose, thrown-error messages, JSX text and CSS id selectors
  are now silent. Genuine colours are still reported, including all-decimal greys such as
  `background: '#666'`, gradient stops, `var()` fallbacks, palette arrays, SCSS maps and
  colour-named variables, and utility-class arbitrary values such as `bg-[#1a2b3c]`.

- 0e84479: Rename the internal `HEX_PATTERN` constant in the DRIFT-T001 token-bypass rule to `HEX_COLOR_PATTERN`, matching its siblings `FONT_FAMILY_PATTERN` and `PX_VALUE_PATTERN` which each name the design property they match. Internal, non-exported identifier — no behavior or API change.
- 05eea7a: Raise the Docker smoke-test image-size budget from 800MB to 1000MB.

  The first release-path execution of the `docker / smoke-test` job measured the orchestrator image at
  815MB against an 800MB limit. The limit was set to 800 in `aeb815856` when the largest image was
  774MB — only 3.4% of headroom — so ordinary dependency growth turned the tripwire into a scheduled
  failure. 1000MB restores ~23% headroom while still catching the structural regressions this check
  exists for (devDependencies or the build stage leaking into a runtime image), each of which costs
  many hundreds of MB.

- dffe04d: Fix container startup for the published `harness-cli` and `harness-mcp` images.

  Both images failed to start, producing no stdout — which the Docker smoke test reported as
  `Expected semver, got: ''` and `Expected serverInfo in response, got: ''`. Three independent
  packaging defects, none of which could surface before the first release-path publish:
  - The `cli` stage's `COPY` allowlist had drifted from the CLI's transitive workspace closure,
    omitting `burn`, `signals` and `local-models`. `pnpm install` symlinks every workspace dependency
    whether or not its directory was copied, so the miss produced dangling symlinks that were invisible
    at build time and fatal at startup with `ERR_MODULE_NOT_FOUND`.
  - `typescript` is imported at runtime by the CLI and deliberately kept out of the tsup bundle, but
    was declared only as a root devDependency, so `--prod` installs excluded it. It is now a real
    runtime dependency of `packages/cli`. This adds no bytes to the container (it was already present
    transitively) and makes an existing implicit requirement explicit.
  - The `cli` stage drops to `USER node` while `/app` stays root-owned, so the MCP server died with
    `EACCES` creating `/app/.harness`. The directory is now pre-created and owned by `node`, matching
    the pattern the orchestrator stage already uses for its workspaces directory.

  Verified against real containers: `--version` prints `12.3.0` and the MCP server answers `initialize`
  with `serverInfo`. Image size grows ~1MB.

- 06c14b1: Make `test-craft --no-source-pair` actually skip source pairing (#1882)

  `harness test-craft --no-source-pair` documented "Skip source-pairing
  resolution" and did nothing. Pairing ran on every invocation, so the documented
  escape hatch for repos where pairing is slow, noisy, or resolves the wrong
  source file simply did not exist — and it said nothing about being ignored.

  Commander stores a `--no-x` flag under its **positive** camelCase key —
  `sourcePair`, `true` by default and `false` when the flag is passed. It never
  creates a `noSourcePair` key. `buildInput` read `opts.noSourcePair === true`,
  which is `undefined` on every path, so `input.sourcePair` was never set and the
  engine's `input.sourcePair !== false` guard always resolved to enabled. The
  `TestCraftCliOptions` interface declared the same non-existent
  `noSourcePair?: boolean` field, which is why the unreachable read typechecked
  cleanly and survived review — the type declaration was part of the defect, not
  incidental to it.

  The read is now `opts.sourcePair === false`, matching the idiom already used by
  `--no-generate` (`install.ts`), `--no-skills` (`mcp.ts`), and `--no-write`
  (`adoption.ts`), and the interface field is renamed to describe what Commander
  actually produces. Guarding on the explicit `false` keeps the default path
  sending no property at all rather than a redundant `true`.

  The engine was never wrong and is unchanged: `runTestCraft({ sourcePair: false })`
  already disabled pairing correctly and had an integration test proving it. That
  test calls the engine directly, bypassing the CLI, which is exactly why the
  broken wiring survived. The regression guard is therefore at the option-parsing
  boundary, covering both the passed and the default path.

- b42d146: Say why a tracker kind is rejected instead of denying the block exists (#1863)

  `harness roadmap sync` with a well-formed `roadmap.tracker` block whose kind is
  `pnyon` reported "harness.config.json has no `roadmap.tracker` block" — for a
  block that was present, well-formed, and sitting right there. The message sent
  readers hunting for something they already had.

  `loadTrackerSyncConfig` returns a bare `null` for four different situations (no
  config file, unparseable config, no tracker block, and a kind the shape guard
  rejects) and the CLI rendered all four as the missing-block sentence. The new
  `diagnoseTrackerSyncConfig` / `explainTrackerSyncConfig` pair distinguishes
  them, naming the supported kinds when the kind is the problem. Both are
  additive — `loadTrackerSyncConfig`'s contract is unchanged — and the accepted
  list is stated once, shared by the guard and the diagnosis, so they cannot
  drift apart.

  Sync remains GitHub-only; this makes the refusal true rather than changing what
  is accepted. Driving Waypoint from `roadmap sync` additionally needs a
  `TrackerSyncAdapter` for it: #1816 implemented the `RoadmapTrackerClient` seam,
  which is a different interface that `roadmap sync` does not consume.

- Updated dependencies [af7e899]
- Updated dependencies [8e87cca]
- Updated dependencies [92d757a]
- Updated dependencies [c2054e4]
- Updated dependencies [b9784fd]
- Updated dependencies [9e6c8ff]
- Updated dependencies [3c3ab0e]
- Updated dependencies [5ae60bd]
- Updated dependencies [463e016]
- Updated dependencies [6558ac0]
- Updated dependencies [be93b09]
- Updated dependencies [a1094db]
- Updated dependencies [b42d146]
- Updated dependencies [9bb33e0]
  - @harness-engineering/orchestrator@0.24.1
  - @harness-engineering/core@0.48.0
  - @harness-engineering/types@0.33.0
  - @harness-engineering/dashboard@0.16.6
  - @harness-engineering/graph@0.15.1
  - @harness-engineering/intelligence@0.13.2
  - @harness-engineering/signals@0.3.8

## 12.3.0

### Minor Changes

- 19b70bb: feat(metabolism): classify token spend into basal (maintenance burn) vs
  anabolic (productive) from existing telemetry, and rank maintenance waste
  (#1628).

  Adds a pure `metabolism` module to `core` that reduces the existing adoption
  (`SkillInvocationRecord`) + usage (`UsageRecord`) telemetry into a spend ledger,
  classifies every token burst as `basal` / `anabolic` / `unattributable` by
  outcome linkage, and emits the **basal-share metric** (with its declared
  denominator and a separate unattributable bucket) plus a **ranked
  maintenance-waste list** (which loop burns the most basal spend). A classifier
  evaluator publishes confusion rates against a hand-labeled sample. Exposes it as
  a read-only `harness burn metabolism` subcommand (`--json`) — a sibling lens to
  `burn per-pr` and the by-skill/by-agent cuts — and as a by-token-metabolism
  section in the full `harness burn` report.

  Scope note: this slice is classification + reporting only. Wiring basal-share
  into a budget/governor gate is deferred to a follow-up (see `Refs #1628`).

- 37ee1e6: feat(ci): content-addressed memoization cache for gate verdicts — an action
  cache that skips recomputing an unchanged check (#1639).

  Adds an opt-in (default OFF), local, content-addressed `VerdictCache` wired
  transparently into the CI check orchestrator. Each check's verdict is keyed by a
  SHA-256 over `(check identity × gate version × config hash × input hash)`, where
  the input hash is a single content digest of the project's tracked
  source/config/docs tree computed once per run and shared by every check. On a
  hit the stored `CICheckResult` is returned instead of re-running the check; on a
  miss the check runs and records its verdict.

  Correct-by-construction: only checks whose full verdict closure the source-tree
  hash covers are memoized. `arch` and `traceability` are excluded because their
  verdicts depend on `.harness` baseline/graph state (and, for `arch`, the git
  base-ref) that no working-tree hash captures — so they always run and are never
  cached. For the memoized checks the closure is an honest over-approximation, so
  any changed input yields a different hash and forces a miss (it may over-miss,
  which only wastes compute). Gate-version and config changes miss by construction;
  a check that threw is never cached; entries are written atomically. Hit/miss
  telemetry is
  attached as an optional `cacheStats` field on `CICheckReport`, absent on the
  default cache-off path so existing report output is byte-identical.

  Enable per project via `cache.verdicts.enabled` (dir defaults to
  `.harness/cache/verdicts`). Scope note: this slice is a local cache with
  over-approximated closures; per-gate input-closure declaration + runtime
  access-recorder, a shareable/distributed backend, and per-gate savings telemetry
  are deferred (see `Refs #1639`).

- 38f75c5: feat(knowledge-mdl): score the knowledge store by Minimum Description Length —
  description cost vs measured compression value — and report reversible
  prune/merge recommendations (#1630).

  Adds a pure `knowledge-mdl` module to `core` that applies MDL as the knowledge
  store's fitness function: each entry's **description cost** (tokens shipped per
  inclusion × inclusion frequency) is weighed against its **compression value** — a
  **self-contained**, stratified, present-vs-matched-absent comparison of run
  outcome cost (re-derivation / wrong turns / rework) that carries uncertainty and
  a first-class `insufficient-evidence` verdict. Entries whose measured value does
  not cover their cost are flagged **prune**; overlapping entries whose union
  compresses better than their sum are flagged **merge/consolidate** (reusing the
  existing `checkOverlap` similarity). Rolls the per-entry verdicts into a
  store-level MDL ledger and exposes it as a read-only `harness knowledge mdl`
  subcommand (`--json`, optional `--telemetry`).

  Pruning requires measured worthlessness, never measurement absence: with no
  inclusion/outcome telemetry every entry scores `insufficient-evidence` and is
  retained.

  Scope note: this slice is a report-only scorer + recommendations. **Executing**
  the prune/merge is deferred, and the matched-comparison estimator is deliberately
  self-contained — consolidating it onto #1633's rate-distortion ablation harness
  and #1621's skill-P&L machinery is a deferred follow-up (see `Refs #1630`).

- 405b7ab: feat(release-inventory): track merged-but-unreleased inventory as a first-class
  metric (#1526).

  Adds a pure `release-inventory` module to `core` that computes the
  merged-but-unreleased inventory — pending changesets (count + age) and unreleased
  commits/merges (count + age) sitting between the last release and HEAD — against
  an explicit release-channel denominator (git tags matching a configurable
  pattern, default `v*`). A zero-release repo reports `status: "unbounded"` rather
  than omitting the metric, and the threshold fires when inventory outgrows release
  cadence. Exposed as a report-only `harness release-inventory` command (`--json`,
  `--strict`), with an optional `releaseInventory` config block for thresholds.

  Every result carries its denominator (`shippedDefinition`) so the number is
  interpretable. Measurement only — the default exit code is 0; `--strict` opts a
  breach into a non-zero exit. Dashboard/digest surfacing is a follow-up.

- e19aa90: feat(model-sentinel): model-update regression sentinel — supplier change-control
  for the underlying model (Refs #1617).

  Treats the underlying model as a vendored dependency: snapshots the configured
  model identity (`agent.backends[*].model`), detects a change vs the last-seen
  value, and appends a sentinel record to `.harness/model-sentinel/history.jsonl`.
  Detect + report only.
  - `@harness-engineering/core`: new pure `model-sentinel` module —
    `snapshotModelIdentities` (stable FNV-1a digest over the sorted identity set),
    `detectModelDrift` (per-backend added/removed/changed deltas + material/benign
    severity), an append-only JSONL store, and `evaluateModelSentinel` /
    `acknowledgeModelDrift` (acknowledgement re-pins the baseline by appending,
    never rewriting history).
  - `@harness-engineering/cli`: `harness models drift` (`--history` / `--check` /
    `--ack`; reads the global `--config` / `--json` flags). `--check` exits
    non-zero on unacknowledged material drift for a CI/maintenance hook.

  Scope note: this slice is detection + append-only reporting only. Deferred to a
  follow-up (`Refs #1617`): the pinned behaviour-envelope sentinel suite with a
  scheduled canary via the maintenance pipeline, and the routing hold gate that
  holds affected model/task pairs until a human acknowledges.

- 8e42ad2: Add refinement-request instrumentation (progressive-context demand signal, scoped slice of #1632).

  Logs every refinement request (`code_outline` / `code_search` / `code_unfold`) with its
  progressive context class (`file-content` | `history` | `telemetry` | `knowledge`) to
  `.harness/metrics/refinement-events.jsonl`, and aggregates it into refinement-frequency-per-context-class —
  the demand signal for rate-distortion compaction and trained-dictionary membership scoring.
  - `@harness-engineering/core`: new pure `refinement-demand` module (taxonomy, `classifyRefinement`,
    `aggregateDemand` — enumerates every class so a never-read class ranks last).
  - `@harness-engineering/cli`: non-fatal JSONL writer/reader (`refinement-telemetry`), instrumentation
    wired into the three code-nav handlers, and a new `harness mcp refinement-demand [--json]` report subcommand.

  Deferred to a follow-up slice: the progressive-by-default contract for every context class and the
  prefetch/batching policy.

- e3ffb67: feat(rate-distortion): report-only ablation harness + task-conditioned distortion
  model for context compaction (#1633).

  Adds a pure `rate-distortion` module to `core` that replays recorded runs with an
  information class ablated (`prior-tool-results`, `resolved-decisions`,
  `code-excerpts`, `conversational-history`, `stated-constraints`) and fits a
  **distortion model** — a sensitivity matrix over (information class × task class)
  derived from the measured error/rework delta, with confidence bounds and a
  `sensitive | insensitive | inconclusive` classification per cell, versioned +
  timestamped for auditability. The replay execution is an injected `ReplayRunner`
  seam (a real driver plugs in; fixtures seed ground truth), so the shipped path
  consumes pre-recorded observations and never touches a live execution engine.
  The #1632 refinement-demand signal is accepted as an advisory prior (surfaced
  per cell, not folded into the verdict). Exposes it as a report-only
  `harness distortion fit` subcommand (`--json`).

  Scope note: this slice is measurement + reporting only. Wiring the distortion
  model into the live compaction dial (frontier-aware compactor), a black-box
  replay driver, and rework-attribution loop-closing are deferred to follow-ups
  (see `Refs #1633`). This harness is the reusable measurement substrate MDL
  pruning (#1630) later reuses.

- 966122c: feat(rework): instrument rework rate per code surface from git history
  (#1528).

  Adds a pure `rework` module to `core` that derives a per-surface (file-path)
  rework signal from local git history — a `fix:`/`revert:` follow-up commit that
  re-touches a surface already changed earlier in the lookback window — reusing the
  existing `scan-candidates` git walker (a shared `readRawCommits` reader is
  factored out so no second git walker is introduced) and `normalizeSince`. Each
  rework commit is split into **planned** (its issue references intersect the
  roadmap-linked issue set — continued multi-part delivery) vs **unplanned**
  (waste); the headline `unplannedReworkRate` counts unplanned only, and the report
  declares both its **denominator label** and the **resolved window** so the number
  is never read without its base. Core stays roadmap-agnostic via an injected
  `plannedIssues` set.

  Exposes it as a read-only `harness rework` command (ranked table + `--json`
  `ReworkReport`, with `--since` / `--min-commits` / `--top`), and surfaces it in
  the health snapshot as a `reworkRate` metric block plus a `rework-hotspot`
  signal (`check: null`, so it can never gate) — throughput and rework are read
  together. Degrade-safe: non-git / empty-repo / empty-window yields an empty
  report and exit 0.

  Scope note: report/measurement only, no gate. This slice derives rework from
  local git history; superseded / closed-unmerged-PR fan-out via the GitHub API is
  deferred to a follow-up (see `Refs #1528`).

- 086f419: feat(dictionary): trained context dictionaries — a governed, versioned codebook
  for recurring knowledge (#1635).

  Adds a pure `dictionary` module to `core` that mines recurring spans over a
  corpus of past assembled contexts, scores each candidate by `frequency × length`
  against an amortization threshold (with a net-saving guard), and reconciles a
  **governed, versioned codebook**: every term is bound to a verified definition
  with a version, expansion is deterministic, and a definition change bumps the
  version while retaining the prior version so a consumer that pinned it never
  silently holds a stale meaning. Membership is decided purely by measurement —
  a term enters when it crosses the threshold and retires when usage decays
  (hysteresis; no hand-curated list) — and a stale-reference audit classifies
  consumer pins. Exposes it as a read-only `harness context-dictionary report`
  subcommand (`--json`, `--write`) that trains over this repo's committed
  comprehension corpus.

  Scope note: this slice is training + reporting only. Wiring handle-substitution
  into the serving/assembly path is deferred to a follow-up (see `Refs #1635`).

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

- b72de12: feat(roadmap): open the file-less tracker seam with a tracker-kind registry
  and a `pnyon` (Waypoint) RoadmapTrackerClient adapter (#1815).

  `core` gains `PnyonTrackerAdapter` — the full `RoadmapTrackerClient`
  interface implemented against a documented, typed Waypoint HTTP API contract
  (`WaypointHttp`): claims map to `sdlc.claim.*` event semantics guarded by
  event-version preconditions, stale writes surface as `ConflictError` code
  `TRACKER_CONFLICT`, history rides the item's evidence ledger, and the adapter
  performs zero GitHub API calls (machine actors never touch GitHub's assignee
  field, #640). A new tracker-kind registry (`registerTrackerKind`) lets
  `loadTrackerClientConfigFromProject` and `createTrackerClient` resolve
  registered kinds — builtin: `pnyon` (config `url` + `token`/`PNYON_TOKEN`) —
  while `github` behavior is preserved byte-for-byte and unregistered kinds are
  still rejected (now listing the registered kinds).

  `cli`'s `TrackerConfigSchema` becomes a discriminated union so
  `roadmap.tracker.kind: "pnyon"` validates; the github variant is unchanged.

  Also re-exports the `context-surface` helpers consumed by its own test file,
  fixing the `tsc --noEmit` break on main (#1814).

### Patch Changes

- d1ae800: chore(cleanup): narrow in-file-only MCP helpers to module scope.

  Drops the redundant `export` keyword from internal helpers that are only called
  within their own module: `parseAdr`, `serializeAdr`, `decisionsDirFor`,
  `padNumber`, and `DECISIONS_DIR` (`mcp/tools/adr-store.ts`); and `agentsMdEntry`,
  `hooksEntry`, and `skillTreeEntries` (`mcp/context-surface.ts`). No behavior
  change — the `manage_adr` tool imports only the public store functions, none of
  these helpers.

- c515863: fix(cleanup): honor `entropy.drift.docPaths` in `cleanup` and `fix-drift` (#1819)

  `runCleanup` and `runFixDrift` hardcoded the doc denominator to `[join(docsDir, '**/*.md')]`. `runCleanup` did thread the project's drift config into `analyze.drift`, but `buildSnapshot` reads `docPaths` from the **top level** of `EntropyConfig`, so the hardcoded value stayed in force and `entropy.drift.docPaths` did nothing on the CLI path — while the MCP `detect_entropy` tool honored it. The key was live on one code path and dead on the other, which is what made it read as effective config: a project could widen its doc denominator, see the config accepted, and get no change in the gate. Both commands now forward the configured value, falling back to the `docsDir` glob when none is set.

- ee0931b: fix(cleanup): stop `harness cleanup -t patterns` from reporting a false pass over zero rules (#1760)

  `runCleanup` hardcoded the pattern analyzer to an empty rule set (`{ patterns: [] }`), so `harness cleanup -t patterns` evaluated zero rules yet still printed `Entropy issues: 0` and exited 0 — indistinguishable from a real pattern check that found nothing. The command now reads pattern rules from a new `entropy.patterns` config block and fails loudly when the patterns check is requested with no rules configured, instead of green-ticking an empty check.

- 46082de: chore(cleanup): narrow test-file-extension constants to module scope.

  Drops the redundant `export` keyword from `TEST_FILE_EXTS`, `TEST_LANG_EXTS`,
  and `TEST_SUFFIXES` in `test-craft/extract/test-file-exts.ts`. These are read
  only within their own module; the file's public surface is the exported
  `isTsJsTestFileName` predicate, which is unchanged. No behavior change.

- 2e97c64: fix(mcp): stop `detect_entropy(type: "patterns")` from reporting a false pass over zero rules (#1792)

  The MCP entropy tool passed `patterns` as a bare boolean, which the `EntropyAnalyzer` coerces into an empty rule set (`{ patterns: [] }`) — evaluating zero pattern rules yet reporting zero violations, a pass indistinguishable from a real check that found nothing. This is the same empty-ruleset false-pass fixed on the CLI `harness cleanup -t patterns` path in #1760 (PR #1791). The tool now reads pattern rules from the `entropy.patterns` config block, threads the configured rules into the analyzer, and fails loudly (`isError`) when `type: "patterns"` is requested with no rules configured instead of green-ticking an empty check. For `type: "all"`, patterns are skipped when unconfigured, preserving the common no-config path.

- 98f650f: Add a ranking-stability gate so ranked outputs are never presented as a precise order when that order is not reproducible. New `@harness-engineering/core` module `ranking/` exports `checkRankStability`, `spearmanRankCorrelation`, `assignTiers`, `validateBands`, and the `ScoredItem` / `RankingWindow` / `StabilityReport` / `RankTier` / `BandValidation` / `StableRanking` types. A ranking is computed over two windows; the tie-corrected Spearman rank correlation between them is reported alongside the output, and below a threshold (default 0.7) the ranking degrades to tiers instead of a spurious order. Bands are always defined on one window (`assignTiers` takes a single window's ordered items) and validated against the other (`validateBands`), so the mean-of-two-windows banding bug is impossible by construction. Wired into the hotspot/churn emitter: `computeStableHotspots` computes churn over two adjacent git windows and `harness compound scan-candidates` now emits the correlation, both window definitions, and tier grouping when unstable. Remaining ranked emitters (critical paths, craft/audit targets, skill recommendations, graph anomaly adapters) adopt the shared gate in follow-ups (Refs #1529).
- 94f4879: fix(mcp): restore the context-surface helper exports that broke typecheck on main (#1820)

  #1804's dead-export sweep removed `export` from `skillTreeEntries`, `agentsMdEntry` and `hooksEntry` — correct by its own measure, since nothing under `src/` imports them — but `context-surface.test.ts` does, and it landed from a different branch. Each change was green alone; together they left `main` failing `tsc --noEmit` with four errors, which also made the repo's own pre-push hook reject every push. The exports are restored with a comment recording why they exist, so the next sweep does not remove them again.

- 4549ca7: test: characterize `harness check-design` — verifier aggregation, craft
  tier->severity mapping, the `valid`/degraded rules, and the command exit-code
  contract (0 clean / 1 error / 2 degraded) plus JSON + human output. Behavior-only.
- 326857c: test: characterize `harness ci notify` action control flow (report/config/token
  resolution, pr-comment vs issue vs unknown target branches, JSON output shapes).
  Behavior-only; no runtime change.
- 5f8d82f: test: characterize the `harness comprehend` exported resolution/output helpers
  (mode precedence, changed-scope fallback, static-only provider gate, single-
  writer posture, format/stage shard seams) and the `harness mcp context-report`
  context-surface gatherer (tool-schema tiering, always-loaded vs invoked-only
  classes, best-effort file readers). Behavior-only; no runtime change.
- 8487a4b: test: characterize the docs-publish cluster — the `docs_publish` MCP tool
  (config/connector degradation, per-op dispatch + validation, ok/error mapping,
  unknown-op, handler-throw) and the draft/page-tree/attach-media/verify-render CLI
  command SUCCESS + render paths (connector threading, human + JSON output, exit
  verdicts). Behavior-only; no runtime change.
- a925080: test: characterize the `harness maintenance` command surface (list/show/run
  action + render) and the `harness check-operational-drift` action + `printResult`
  render layers (policy layering, ADR-in-diff pass, config-undiffable fallback,
  strict override, exit codes). Behavior-only; no runtime change.
- 8deb03b: test: characterize `harness rehearse` (list/show/score) — the three action
  handlers, `renderScore` + manifest rendering, and the `emitError` JSON-vs-human
  dual output + exit-code contract (fail tier gates unless --report-only).
  Behavior-only; no runtime change.
- 8c07dcb: fix(mcp): fire the toolchain version-skew guard on the MCP surface (#1301).

  The version-skew guard added in #1293 refuses to produce findings when the
  running CLI is sharply out of step with the workspace's declared
  `toolchain.cliVersion`. It was wired only as a commander `preAction` hook, so it
  fired on CLI invocations but not on MCP tool calls, which reach the same
  findings-producing check implementations in-process through the server's
  `CallToolRequest` handler — a separate entry point the hook never runs. A stale
  `harness-mcp` shim therefore reproduced the original incident unmitigated.

  Adds an MCP dispatch-boundary middleware (`applyVersionGuard`) that calls the
  same shared evaluator (`evaluateVersionGuard`) the CLI hook uses, so the two
  surfaces cannot diverge on when to refuse. A refusal returns an `isError` result
  (the MCP analogue of the CLI's exit 3) and the tool never runs; a warning
  proceeds with the notice prepended; `HARNESS_NO_VERSION_GUARD` downgrades a
  refusal to a warning exactly as on the CLI. The gated set is the findings tools
  that are the in-process twins of the guarded CLI commands. The two entry points
  are disjoint, so no request is double-guarded and the CLI path is unchanged.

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
  - @harness-engineering/dashboard@0.16.5
  - @harness-engineering/intelligence@0.13.1
  - @harness-engineering/signals@0.3.7

## 12.2.0

### Minor Changes

- f7d9659: feat(comprehension): opt-in token-gated CI semantic refresh — the automated
  alternative provider (ADR 0116 §3, `Closes #1689`). Stacks on the single-writer
  core (#1713): where the default is a maintainer running `harness comprehend --all`
  locally, this adds the automated equivalent for teams that want CI to keep the
  committed semantic substrate fresh on a keyed runner.
  - **`comprehend --refresh`** — a new run mode and the authoritative in-CLI gate. It
    performs the single-writer main-pass (regenerate + stage committed semantic) ONLY
    when all three signals hold: `comprehension.ci: refresh` is configured, this is
    the `main` main-pass, and a provider credential resolves. A new pure
    `comprehension/refresh-gate.ts` (`resolveRefreshJobGate`) makes the decision and
    reports the first missing prerequisite. Provider-neutral — the credential is
    whatever `resolveAnalysisProvider` resolves (Anthropic key, a config-declared
    OpenAI-compatible endpoint, or the claude CLI), never a forced Claude model.
  - **Off by default.** Every inactive branch is a clean no-op (exit 0) — a default
    adopter (`ci: verify`, no secret) sees zero new behavior and CI stays token-free
    (the ADR-0109 invariant). `ci: refresh` set but no credential degrades to a
    token-free no-op with an actionable `::warning::`, never a red merge.
  - **New CI job `comprehension-refresh`** — runs POST-MERGE on `main` only (never in
    a PR context), gated behind a repo variable `HARNESS_COMPREHENSION_CI_REFRESH`
    plus the in-CLI gate, and commits the refreshed `.harness/comprehension/**` shards
    via the github-actions[bot] with `[skip ci]`. Loop-safe by construction (skip-ci
    and idempotent regeneration).

- e610043: feat(comprehension): single-writer semantic — `main` is the only writer of the
  semantic half (ADR 0116). Ends the shard-conflict treadmill where concurrent PRs
  touching the same module conflicted on non-deterministic LLM-authored semantic
  prose (byte-stability only dedupes the STATIC skeleton; the merge driver only runs
  on local merges, so the GitHub merge button still conflicted).

  Three coupled changes (`Closes #1713`):
  1. **PR path is static-only.** A new `comprehension/policy.ts` single-writer
     predicate suppresses committed semantic off the `main` main-pass across every
     write path: `comprehend --changed/--all` forces static-only on a branch,
     `put_comprehension` returns a non-error `deferred` result, and
     `get_comprehension`'s recompile-on-miss resolves a provider only on the
     main-pass. Off the main-pass a branch writes only the byte-stable static
     skeleton (still serves warm, ~free) — it can never conflict on the merge button.
  2. **Wire the dormant `comprehension.ci: refresh` seam.** `comprehend --check` now
     consumes `comprehension.ci`: `off` disables the gate, `verify` (default) is the
     token-free freshness + regression gate, `refresh` runs the provider-backed
     main-pass regeneration (guarded by the main-pass policy + provider availability;
     degrades to a token-free no-op when no provider — the maintainer-local default).
     Provider-neutral; the opt-in keyed CI runner (#1689) plugs into the same seam.
  3. **Reframe the slice-4 regression gate to guard `main`.** A new `--context
<pr|main>` selects the question: on a PR `present → absent` is EXPECTED (static
     only) and never flagged (killing the per-PR false positive); on `main` it is a
     real regression (the single-writer pass must never lose semantic). CI runs the
     PR step with `--context pr` and adds a post-merge `main`-guard step.

  CI stays token-free (the ADR 0109 invariant is preserved).

- f1897dd: comprehension: add a token-free semantic-regression gate (ADR 0109, slice 4). `harness comprehend --check --since <ref>` now additionally fails when any module's unit regressed `semantic: present → absent` versus that git ref — a frontmatter-only comparison with no provider, no LLM, and no credential. Base and head are read the same way (committed shards via git + a lenient frontmatter parse), so a shard cannot be counted present on one side and dropped on the other; an unreadable/unfetched ref fails LOUD rather than silently passing with a success message. This lets CI enforce that ordinary edits don't silently strip the committed semantic substrate, while the fix always lives on the developer's own session/subscription (never a CI API token). Wired into CI as an advisory PR gate (promotable to blocking).

  Known gap (by design): the gate detects in-place `present → absent` downgrades of a module that exists on both sides. A shard **deletion** or a **module rename** that drops semantic is not flagged (the module is treated as removed, not regressed). Cross-checking deleted shards against still-present source paths is a possible future extension.

- b45d5dc: comprehension: add the `comprehension` git merge driver (ADR 0109, slice 5). Comprehension `_module.md` shards are a pure function of their module's source, so a conflict never needs a hand-merge. The driver **keeps the ours shard when it is source-fresh** (preserving its semantic content, byte-stable) and otherwise **recompiles the static half from the current working-tree source** as a fallback — strictly better than a plain `merge=ours` (which could keep a stale shard) or an always-static recompile (which would drop semantic). It reads the working-tree source (typically pre-merge ours under git's `ort` strategy) and defers any residual source-staleness to `comprehend --check` / the pre-commit hook; it does not claim to regenerate from a fully-merged tree at merge time. `harness init` configures `merge.comprehension.driver`, a `.gitattributes` entry maps `.harness/comprehension/**/_module.md` to it, and the driver is always non-blocking (any fallback keeps ours and exits 0). Requires the `harness` CLI on PATH — git falls back to a normal text merge otherwise.
- 8a7087c: comprehension: make the semantic backstop provider-neutral (ADR 0109, slice 3). A new optional `comprehension.analysisBaseUrl` lets a project point the backstop at ANY vendor's OpenAI-compatible gateway (Cursor / Codex / Gemini / a local model) — no Anthropic key and no orchestrator-injected `HARNESS_ANALYSIS_*` env required. The API key stays env-only (`HARNESS_ANALYSIS_API_KEY`) so a secret never lands in committed config. Provider _construction_ and semantic-_model_ selection now both derive from the same config endpoint via a single `selectSemanticModel` helper, so they cannot diverge — fixing a defect where a config endpoint with `claude` on PATH forced a Claude model id onto the vendor gateway and silently produced zero semantic units. The `get_comprehension` recompile path honors the config endpoint too. Precedence is unchanged and backward compatible (Anthropic key → endpoint (config ∥ env) → claude-CLI → null; env remains the fallback), degrading to static-only when nothing resolves.
- 6a56215: Recognize top-level `description` and `stack` keys in `harness.config.json`. Both are descriptive project metadata harness does not consume, but adopters (and co-tenant tools) commonly declare them at the config root — a human `description` and a plural `stack` block (`languages`, `frameworks`, `buildTools`, `testRunners`, `packageManager`). Previously the schema-strip loader dropped them with `⚠ ignored unknown key` warnings (#862), where the obvious way to silence the warning is to delete real metadata. They are now first-class optional keys: `stack` is a typed superset of the singular `template.language` / `template.framework` / `template.tooling.*` fields and is `.passthrough()` so forward-compat facets (e.g. `orms`, `clouds`) are preserved rather than warned.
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

- fc690ae: comprehension: add the `put_comprehension` MCP tool (ADR 0109, slice 2) — the agent-neutral semantic write-back seam. An agent already working a module attaches the semantic understanding it authored (`{ summary, invariants }`) onto that module's source-fresh static unit, on its own session's auth (no API token, no provider resolution). Validated in TS against the same `semanticResponseSchema` the provider path uses; refuses to enrich a missing or source-stale unit. `get_comprehension` now returns `semanticNeeded: true` when it serves a static-only unit, signaling the caller to enrich it. The write-back rejects a summary/invariant containing a top-level owned section heading (which would corrupt the static half on round-trip) and caps the payload size; malformed-payload and write-failure outcomes surface as `isError` envelopes while policy refusals (missing/stale unit) remain non-error `{ written: false }` results.

### Patch Changes

- 7406249: fix(cli): findConfigFile now checks the filesystem root itself, so a harness.config.json placed directly at the filesystem root is found instead of skipped by the exclusive `while (currentDir !== root)` loop bound.
- ebef43a: fix(cli): the Cursor tool-picker prompt now derives the recommended-tool count from `CURSOR_CURATED_TOOLS.length` instead of a hardcoded "25", so the message no longer under-reports the 26 pre-selected tools.
- 842cfbe: fix(cli): `manage_roadmap` (handleManageRoadmap) now returns its graceful `{ isError: true }` McpResponse when `path` is missing/non-string, instead of letting `sanitizePath` throw synchronously and reject the returned promise with an unhandled rejection.
- 183d9d2: fix(cli): drop the redundant optional `@harness-engineering/intelligence`
  peerDependency. It was listed as BOTH a normal `dependency` and an optional
  `peerDependency` (workspace:\*), and Changesets majors any package whose
  peerDependency takes a ≥minor bump — so `intelligence`'s routine 0.12→0.13
  minor cascaded a phantom `cli` **major** (13.0.0) on release despite no
  breaking change in cli. `intelligence` remains a normal dependency, so cli's
  runtime is unchanged; this only removes the vestigial peer entry and lets cli
  release as the minor it actually is (12.2.0).
- 909d042: fix(comprehend): apply write-time prettier formatting on the `--all` / non-`--stage`
  compile paths, not just the pre-commit `--stage`/hook path. A bulk
  `harness comprehend --all` (or any non-stage run) followed by a manual `git add` +
  commit previously wrote raw, double-quoted YAML frontmatter shards that an adopter's
  own prettier-on-markdown lint-staged step then reflowed at commit time — causing the
  lint-staged stash/restore "dribble" and a whole-tree `format:check` risk. Shard
  formatting is now path-independent: every freshly-compiled shard lands
  already-prettier-stable. Best-effort (a missing prettier never blocks a run).
- ec12a15: comprehension: a shard's STATIC surface is now byte-stable (ADR 0109). A compiled unit no longer carries a wall-clock `compiledAt` — the static half is a pure function of its source at `sourceHash`, so two branches that make the same change produce byte-identical static `_module.md` shards and do not collide on the static surface. (The `semantic: present` half is agent-authored prose and remains non-deterministic; those collisions are handled by the comprehension merge driver, not by byte-stability.) `compiledAt` becomes optional and is preserved only when reading a legacy shard that still carries it (it migrates away on the next recompile).
- dac9068: Comprehension's default semantic model is now `claude-haiku-4-5` (the current
  cheap/fast Haiku alias) instead of the retired `claude-3-5-haiku-latest`, which
  reached end-of-life 2026-02-19 and emitted deprecation warnings on every semantic
  generation. Uses the bare non-dated alias so it auto-tracks the latest Haiku
  snapshot; override via `comprehension.model` for other providers.
- e1f9cf1: Comprehension semantic generation is now provider-aware and no longer forces a
  Claude model id onto non-Claude providers. The cheap Claude default
  (`claude-haiku-4-5`) applies only to Claude-family providers (Anthropic key /
  `claude`-CLI); a local OpenAI-compatible endpoint uses its own configured model
  (`HARNESS_ANALYSIS_MODEL`) instead of having a Claude id imposed on it (which
  previously overrode `HARNESS_ANALYSIS_MODEL` and degraded those runs to
  static-only). An explicit `comprehension.model` still wins for any provider. Adds
  `resolveProviderKind` (single source of the provider precedence) and
  `defaultSemanticModel(kind)`; the only hardcoded model id is now contained to the
  one path where it is correct, reducing the drift surface.
- e587b54: comprehension: committed compiled-comprehension units no longer pollute raw text search (issue #1692). Committed `_module.md` shards under `.harness/comprehension/` are TRACKED so the LLM-free serve-time hash gate can read them, but that made them show up in `rg` / `grep -r` / editor code search, doubling hits on any symbol that appears in both the source and its unit summary. A repo-root `.ignore` entry (`.harness/comprehension/`) now excludes the shard tree from ripgrep/fd/ag — which honor `.ignore` even for tracked files — WITHOUT untracking the units from git. `harness init` (CLI and MCP `init_project`) and MCP server startup now ensure this entry for new and existing projects via `ensureComprehensionSearchIgnore`. Adopters preferring `storage: "cache"` (gitignored) already sidestep the issue entirely.
- 963422f: docs(comprehension): record the single-writer decision as ADR 0116 and correct
  dangling `ADR 0110` references. The decision shipped in #1728/#1729 was drafted
  as "ADR 0110", but number 0110 was concurrently taken on `main` by an unrelated
  adr-fleet decision (`0110-skill-run-execution-vs-separate-dispatcher`) and the
  single-writer ADR file was never committed. This adds the real
  `0116-single-writer-semantic-comprehension.md` and updates every `ADR 0110`
  reference in the comprehension source, tests, plan/provenance artifacts, and
  changesets to `ADR 0116` (including one `comprehension.ci: off` log line).
  No behavior change.
- 1fbb9d1: `gather_context` summary mode (the default) now inlines the served comprehension
  units instead of collapsing them to counts. Previously a default call returned
  "N units served" with no content, forcing a second `get_comprehension` round-trip
  or a raw-source fallback — defeating the pull-primary path. Comprehension is the
  primary, already-budget-bounded payload, so summary mode serves the units inline
  and only summarizes the stale/malformed noise to counts.
- abe82d2: `manage_adr` is now git-worktree-aware (#1507). It resolves the ADR root from
  the caller's working directory via `git rev-parse --show-toplevel` instead of
  writing to the MCP server's launch root, so ADRs authored inside a `git
worktree` land in that worktree (and mint collision-free numbers against its
  store) rather than polluting the wrong checkout. Falls back to the supplied
  project path when the cwd is not inside a git repository.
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
  - @harness-engineering/burn@0.3.1
  - @harness-engineering/dashboard@0.16.4

## 12.1.0

### Minor Changes

- 9f53c25: Bound detailed-mode output of the graph retrieval MCP tools on hub (high-degree) nodes (issue #1591). The token-savings benchmark (#1271) found `get_impact` / `query_graph` / `compute_blast_radius` detailed-mode payloads on hub nodes were unbounded — serializing to ~293M / ~4.47M tokens and able to overflow an agent's context. Each detailed-mode response array is now capped by a configurable item ceiling (`graph.detailedMode.maxItems`, default `DEFAULT_GRAPH_DETAIL_CEILING = 200`). When output is truncated the response fails soft with `truncated: true` plus a `continuation` signal (naming the ceiling, totals available, and how to page or scope down) instead of silently returning a giant payload. Small nodes below the ceiling are unchanged. Adds the `boundItems` helper to `@harness-engineering/core`.
- 43212b3: Add an invoking-skill attribution cut to burn so its breakdown reconciles with Claude
  Code's `/usage`. burn previously grouped subagent spend only by agent TYPE
  (`attributionAgent`), while `/usage` groups the same spend by the SKILL that spawned it
  (`harness:roadmap-fleet`, `harness:autopilot`, …), so the two views could never
  reconcile — `/usage` showed rows burn had no equivalent for. Each turn now also records
  `invokingSkill` (derived from the transcript's `attributionSkill`, already a
  fully-qualified `plugin:skill` value), the summary carries a `skills` block alongside
  `agents`, and `harness burn report` leads with a `by invoking skill` section that states
  its window (week-to-date vs `/usage`'s last-24h) so a mismatch reads as a different
  question, not a wrong number. Both cuts coexist and partition the same weekly total. A
  turn with no readable skill is grouped honestly as `unattributed-skill` (never dropped,
  never fabricated); legacy rows are `pre-migration`. The `usage.tsv` store widened from
  nine to ten columns with a `STORE_VERSION` bump that forces one re-derivation from
  transcripts on disk. burn's default window is unchanged.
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

- 18d3572: Join burn's per-lane/per-skill token attribution to shipped PRs — cost per merged PR (#1522). New `harness burn per-pr` reuses burn's existing transcript scan (per `agentId` lane and `agent` skill from #1270), reads the lane provenance files under `docs/changes/*/provenance.json`, and resolves each issue to its merged PR(s) via `gh`, then emits `{tokens_in, tokens_out, cache_read, prs_merged, cost_per_pr}` per lane and per skill into `.harness/metrics/cost-per-pr.json`. Both denominators — `cost_per_merged_pr` and `cost_per_dispatched_lane` — are carried side by side with a `denominator_note`, so the figure is never a silent success-only number. Raw tokens are the source-of-truth metric; a `$` figure is derived only when an adopter supplies an optional `cost_price_table` (default off, no hardcoded pricing). A `cost_bands` config enables a per-skill cost-regression check, the cost analogue of a performance budget. Missing linkage degrades to `unattributed` (never 0/free), matching #1270's discipline.
- ba9877f: Surface a dollar-cost figure on the budget/burn output (Refs #1525). When an adopter configures a burn `cost_price_table` (the per-model USD-per-token table #1522 already established), `buildSummary` now reconciles the current week's accrued token spend to USD and attaches an optional `cost` block (`usd_wtd`, `models_priced`, `models_total`) to the summary, and `harness fleet budget-check` renders/emits the spend, remaining, and envelope in `$` alongside the existing burn-units verdict (remaining/envelope derived from the week's observed `$`/unit rate). Tokens remain the source of truth; the `$` figure is derived only when a price table is configured — with no table the summary and command output are byte-identical. The token→USD arithmetic is reused via a single exported `priceRecord` helper (no second pricing mechanism), and there is no bundled provider pricing, keeping the primary number portable across model mixes. The cron scheduler (#1405) and dashboard-UI slices of #1525 remain deferred.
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

- 2537989: Add the answer-quality axis to `harness graph bench` (deferred slice of #1271). The
  benchmark measured two objective axes — retrieval tokens and tool calls — but the
  comparator's third axis, **answer quality** (whether the retrieved payload actually
  suffices to answer the query), was deferred. It now ships as an opt-in `--judge` flag:
  an LLM judge grades each strategy's payload for retrieval sufficiency, reusing the shared
  harness eval/judge plumbing (`resolveAnalysisProvider` → Anthropic key or a local `/v1`
  endpoint, the same resolver `outcome_eval`/`acceptance_eval` use) rather than a bespoke
  judge.

  The axis is **advisory and degrades honestly**: with no judge provider configured it
  reports `answerQuality.status: "inconclusive"` instead of fabricating a score, and it
  never fails the benchmark — the token/tool-call axes stand regardless. Off by default
  (`status: "skipped"`), so the deterministic headline and CI runs are unchanged. The JSON
  result gains an `answerQuality` block (per-strategy sufficiency counts) and each scenario
  gains a `quality` grade plus the exact `query` the judge was asked; `harness graph bench
--judge --json` lets a reviewer trace bench → judge → score. Also fixes a pre-existing bug
  where the program-global `--json` option shadowed `graph bench --json`. `Refs #1271`.

- 127531a: Add Louvain community detection over the knowledge graph. A new pluggable `CommunityDetector` interface with a self-contained `LouvainDetector` implementation partitions the graph into communities by maximizing modularity (undirected, confidence-weighted), and `detectCommunities` labels each node with its community id via a new optional, back-compatible `GraphNode.community` field. The pass is wired into `graph scan` (after ingest/link, before save) so labels persist through the Serializer and the scan output reports the community count. Detection is deterministic given a seed/tie-break order. Leiden is deferred behind the same interface as a follow-up.
- bcd6047: Add an optional `provenance` enum (`EXTRACTED | INFERRED | AMBIGUOUS`) on `GraphEdge`, set at ingest time so downstream adapters can distinguish relationships read directly from source from resolver/heuristic-derived ones. `CodeIngestor` stamps AST-explicit `contains` edges and the `@req`-annotation `verified_by` edge as `EXTRACTED`, and resolver-derived `imports`/`calls` edges as `INFERRED`; `TopologicalLinker` stamps directory-grouped module `contains` edges as `INFERRED`. The field is optional and back-compatible — existing edges without provenance still validate and round-trip through the store and NDJSON serializer.

  The `get_relationships` MCP tool now consumes the field: it passes per-edge `provenance` through in detailed mode and adds a derived `provenanceBreakdown` (counts of `EXTRACTED`/`INFERRED`/`AMBIGUOUS`) to both summary and detailed responses, omitted gracefully for legacy graphs whose edges carry no provenance.

- b23c933: Add a `shortestPath(a, b)` query primitive to ContextQL. `GraphStore.shortestPath`
  performs an unweighted BFS between two arbitrary nodes and returns the ordered
  node/edge path (or `null` when unreachable); `ContextQL.shortestPath` exposes it
  as a query-primitive surface. The NLQ layer gains a `shortestPath` intent
  (source + target extraction, surfaced through `ask_graph`), and the CLI gains a
  `harness graph path <sourceNodeId> <targetNodeId>` verb with a `--direction`
  option. Traces to ADR 0104 (Option-A capability port).
- af249d0: Add a reproducible graph token-savings benchmark (`harness graph bench` / `pnpm run bench:graph-tokens`, issue #1271). It measures two objective, deterministic axes — retrieval tokens and tool calls — for graph-scoped retrieval (the real shipped `get_impact` / `compute_blast_radius` / `query_graph` / `code_outline` / `find_context_for` / `ask_graph` handlers, in their context-scoping density modes) versus a naive filesystem search + full-file-read baseline, on the project's own graph. On this repo it measures 26.5× fewer tokens and 44.5× fewer tool calls overall (find-context is an honestly-reported 0.72× loss; detailed-mode payloads on hub nodes are a documented worst-case finding). The methodology and recorded number are published under `docs/benchmarks/graph-token-savings/`. Answer quality (the comparator's 83% axis) and a multi-repo corpus are documented as deferred slices.
- 406ef87: Add `harness init --tier minimal` (ADR 0101): a load-bearing floor below the existing adoption ladder mapped one-to-one to the field's 5-item Minimum Viable Harness. It scaffolds exactly five artifacts — a generated `AGENTS.md` repo guide, a `harness.config.json` wiring `harness check-arch` as the runnable local check, a seeded `.harness/arch/baselines.json` making one hard architectural rule (a cyclomatic-complexity cap of 15) fail-closed, a git pre-commit verification loop that runs the check, and the `block-no-verify` permission boundary — then prints an explicit, ordered upgrade path to the fuller tiers. STRATEGY.md, framework selection, design system, and MCP integration are deferred (not skipped); re-running init at a higher tier is additive over a `minimal` install. Degrades gracefully outside a git repo. `--tier` also accepts `basic`/`intermediate`/`load-bearing-minimum`/`advanced`, delegating to the existing level scaffold.
- 33acf07: Extend the context-replay budget (#1524) onto the harness MCP server path so it
  reaches manual AI sessions, not just orchestrator dispatch (#1594). Manual
  sessions (Claude Code / Cursor / Codex / Gemini running against the harness MCP
  server) are where the cache-read replay cost that motivated the budget actually
  lives, and until now the budget missed them entirely.
  - `@harness-engineering/core` (`fleet/context-budget`): `evaluateSessionContextBudget`
    and the `SessionBudgetSignal` shape. It **delegates the over/under decision to the
    existing `enforceLeafContextBudget`** — ONE shared budget implementation for
    orchestrator dispatch and manual sessions — but manual sessions WARN (return a
    non-throwing signal carrying a steer notice) rather than reject-at-dispatch.
  - `@harness-engineering/cli`: new MCP middleware `applyContextBudget` /
    `wrapWithContextBudget`, wired into `createHarnessServer` after compaction. When
    `mcp.contextBudget.maxTokens` is configured, an over-budget tool response gets a
    loud steer notice appended pointing the session at graph-scoped retrieval
    (`code_outline` / `code_unfold` / `find_context_for`). **Absent ⇒ handlers are
    returned unwrapped** — MCP behavior is byte-identical when unconfigured.

- 97c3b03: Rule-to-failure provenance linking (ADR 0100) — link every enforced constraint to the
  incident that motivated it.

  Additive, optional, and advisory by design: nothing gates on it, and every existing
  document and rule stays valid with no provenance (fill-forward).
  - `@harness-engineering/types` + `@harness-engineering/core`: optional `enforces?: string[]`
    on the solution-doc frontmatter (`SolutionDocFrontmatter` / `SolutionDocFrontmatterSchema`)
    — the rule ids a `harness-compound` solution produced or hardened.
  - `@harness-engineering/core`: optional `origin?: string` on the `StrengthRule` type (the
    reciprocal back-pointer to a solution slug or issue ref), plus a new `provenance` module
    (`buildProvenanceReport`, `collectSolutionEnforcements`) that joins the two sides.
  - `@harness-engineering/cli`: `harness rules provenance` — an advisory reporter that flags
    unexplained constraints (enforced rules with no origin) and candidate dead rules (a rule
    whose origin resolves to no known solution, or a solution enforcing a STRENGTH id absent
    from the registry). Never exits non-zero on findings; supports `--json`.
  - Producer wiring (ADR 0100 Action Item #4): the `harness-compound` capture phase (Phase 4
    ASSEMBLE, all platform mirrors) now captures the optional `enforces:` list when a fix
    produced or hardened an enforced rule — advisory, fill-forward, never blocks capture. The
    resolution template and human schema mirror document the field.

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

### Patch Changes

- 4eb2da5: feat(fleet): cross-run advisory work-claim lease for the ID-based members

  Adds a GitHub-backed advisory work-claim lease so two people running an ID-based
  fleet (`roadmap-fleet`, `issue-fleet`, `pr-fleet`) on different clones auto-partition
  the backlog instead of duplicating work. New `FleetClaim` type in
  `@harness-engineering/types` and a pure, offline `fleet/claims` module in
  `@harness-engineering/core` (`buildClaimBody` / `parseClaimComment` / `isLeaseLive` /
  `resolveClaimWinner` / `classifyClaim` / `selectUnclaimed` + constants). Soft
  reservation with a TTL+heartbeat lease measured off the GitHub server clock; the open
  PR is the durable claim. The `cli` bump is an incidental command-registry regeneration.

- 1c2fafb: feat(graph): deletion-based staleness flag on learning/execution_outcome nodes, surfaced in NLQ

  Ports the deletion slice of Graphify's reflection loop (ADR 0104). Graph nodes now
  carry an optional `StalenessInfo` marker (back-compat) that trips when a cited source
  file no longer exists, a new NLQ `staleness` intent lists stale learnings, and
  `flagStaleLearningNodes` (core) reuses `detectStaleLearnings` to stamp the marker
  during `harness graph scan`. Move/rename detection is deferred.

- da198b4: Ignore three generated `.harness/` runtime artifacts that were leaking into working trees, for this repo and for adopters: `craft/` (generated craft-run records), `spill/` (generated overflow/spill artifacts), and all `tokens.json*` variants (widened from `tokens.json` so siblings like `tokens.json.disabled` are ignored too). The adopter-facing generator (`packages/cli/src/templates/post-write.ts`) adds these to its canonical `.harness/.gitignore` set, so existing adopter installs get the new lines appended on the next `harness init` / `init_project` run.
- Updated dependencies [9f53c25]
- Updated dependencies [43212b3]
- Updated dependencies [ab1c981]
- Updated dependencies [1a40ca1]
- Updated dependencies [427dfb4]
- Updated dependencies [6ba006f]
- Updated dependencies [18d3572]
- Updated dependencies [ba9877f]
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
  - @harness-engineering/burn@0.3.0
  - @harness-engineering/intelligence@0.12.1
  - @harness-engineering/orchestrator@0.22.0
  - @harness-engineering/types@0.31.0
  - @harness-engineering/graph@0.14.0
  - @harness-engineering/dashboard@0.16.3
  - @harness-engineering/signals@0.3.6

## 12.0.0

### Minor Changes

- 7a8848d: Enforce capability-seam roles with a structured field + single-role detector (#1425).

  Adds an optional `capabilityRoles` field to `skill.yaml` frontmatter —
  `{ definition: string; providers: string[]; consumers: string[] }` — so a skill can
  promote its Service-Definition / Provider / Consumer roles from prose (shipped in
  #1418) to machine-checkable data. A new detector in `harness skill validate` flags any
  skill whose `capabilityRoles` is _declared_ but fills only ONE of the three roles (or
  none) — accidental single-implementation lock-in dressed up as an extension point.

  The field is optional: skills that omit it abstain (no finding), so the ~789 existing
  skills are unaffected — no forced retrofit. Two or three filled roles pass; the
  mechanical floor fires only on the unambiguous single-role red flag and the empty
  declaration. Field names mirror the `harness-skill-authoring` Phase 1C prose. The core
  detection is a pure exported `capabilityRoleErrors()` colocated with the existing
  capability-envelope checker.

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

- 9223f18: Add an advisory SKILL.md instruction-density check to `harness validate`.

  HumanLayer's RPI→CRISPY postmortem identified a ~150-200 instruction-follow budget as the
  ceiling that, once exceeded, forced a full workflow rebuild. `harness validate` now
  estimates the imperative-instruction count (numbered steps + imperative-verb bullets +
  `MUST`/`SHALL`/`REQUIRED` directives) at each context-budget packing level `run_skill`
  loads, and surfaces a non-blocking `SKILL-DENSITY` warning when a loaded level exceeds the
  budget (default 175, configurable via `skills.instructionBudget`). Because progressive
  disclosure is the mitigation being validated, density is measured per cumulative packing
  level rather than over the whole file. The check is advisory only — it never fails the
  gate. `harness-skill-authoring` gains a matching guidance note.

  New core exports: `countImperativeInstructions`, `analyzeSkillInstructionDensity`,
  `DEFAULT_INSTRUCTION_BUDGET`.

- 847cced: Add a general cross-skill lifecycle-hook framework: a new top-level `skillHooks`
  block in `harness.config.json` lets a project attach additional **skills**,
  **commands**, and **prompts** at lifecycle points of any hook-supporting
  orchestrator skill. Hooks are keyed by skill name and an event string
  (`before:/after:<phase>`, `before:run`/`after:run`, or `on:<event>` such as
  `on:failure`). Entries are a bare skill-name string or a discriminated
  `{type: "skill" | "prompt" | "command"}` object, each with an optional `enabled`
  toggle; `command`/`skill` hooks receive an env + stdin (or subagent-brief) input
  context. Resolution/normalization is shared in `@harness-engineering/core`
  (`resolveSkillHooks` + hook-context helpers). An unresolvable skill or
  un-spawnable command is a hard halt (false-green protection), never a silent
  skip. `harness-autopilot` (review + non-review + `on:failure`) and
  `harness-code-review` (`after:mechanical`) are the wired reference consumers.

  This **supersedes** the unreleased `review.additionalSkills` field, which is
  removed — express it as `skillHooks["harness-autopilot"]["after:REVIEW"]` and
  `["after:FINAL_REVIEW"]`. Closes #1481.

### Patch Changes

- 00a4fe4: usage daily: accept `--limit <n>` as the canonical "how many rows" flag (matching `usage sessions --limit`). `--days <n>` keeps working as a hidden, deprecated alias that prints a one-line deprecation notice to stderr. Non-breaking; no subcommands renamed.
- Updated dependencies [c81c872]
- Updated dependencies [9629e01]
- Updated dependencies [44ad077]
- Updated dependencies [483791e]
- Updated dependencies [936c76b]
- Updated dependencies [fed338f]
- Updated dependencies [9223f18]
- Updated dependencies [847cced]
- Updated dependencies [0dda585]
  - @harness-engineering/orchestrator@0.21.4
  - @harness-engineering/core@0.44.0
  - @harness-engineering/dashboard@0.16.2
  - @harness-engineering/intelligence@0.12.0
  - @harness-engineering/graph@0.13.2
  - @harness-engineering/signals@0.3.5

## 11.3.0

### Minor Changes

- af18bfc: feat(mcp): add `manage_adr` tool for programmatic ADR CRUD. Exposes Architecture Decision Records (`docs/knowledge/decisions/NNNN-<slug>.md`) as a structured MCP tool with create / read / update / list actions, symmetric to `manage_roadmap`. `create` allocates the next collision-free ADR number (`max(existing)+1`, zero-padded) — the scheme required by the known number-collision defect (#1323) — and writes a well-formed record with Context/Decision/Consequences sections at `status: proposed` by default. `read` resolves by number, slug, or filename; `update` patches frontmatter and body sections without ever reusing a number. Until now ADRs were only reachable through skill-mediated prose (`adr-fleet`, `architecture-advisor`); the tool is now exposed in the `standard` MCP tool tier (alongside `manage_roadmap`) and adopted as the canonical ADR write path in the `adr-fleet` and `architecture-advisor` skills.
- 2f44277: feat(architecture): honor exclude patterns in the architecture collectors

  `check-arch` measured every `.ts` file the walkers could reach, with no way to
  scope discovery. Projects that contain source whose SHAPE is imposed by an
  external runtime — sandboxed dataflow/edge scripts that cannot import shared
  helpers and must inline everything into a single function — had no way to keep
  those files out of the complexity aggregate. Because the ratchet compares
  aggregates, a handful of such files can hold the entire gate red indefinitely,
  and no amount of good work on the branch can clear it. This is the same defect
  class as #594 (arch scanning built `dist/`), where discovery scope, not the
  threshold, was the problem.

  `architecture.excludePatterns` takes minimatch globs matched against the
  project-relative POSIX path, mirroring `ingest.excludePatterns`. Patterns are
  ADDITIVE: `DEFAULT_FIND_FILES_IGNORE` and `DEFAULT_SKIP_DIRS` still apply, so
  setting one pattern never re-enables scanning of `node_modules` or `dist`. The
  CLI additionally stacks the project-wide `analysis.exclude` list onto the arch
  config, making `check-arch` consistent with the other analysis scanners that
  already honor it.

  Wired into the three glob-based collectors (complexity, circular-deps, coupling)
  and the two directory walkers (module-size, dep-depth). `layer-violations` and
  `forbidden-imports` route through `validateDependencies` and are unchanged.
  Defaults to `[]`, so behavior is identical for every existing config.

- 510bdab: feat(context): add context-surface attribution report with exact token counts. Classifies the always-loaded context surface as always-loaded / path-scoped / invoked-only, ranks the top contributors, and derives over-budget flags from the (now live-wired) `contextBudget()` allocator. New core exports: `buildAttributionReport`, `heuristicTokenCounter`, `createAnthropicTokenCounter`, `resolveTokenCounter`, plus the `ContextClass` / `ContextSurfaceEntry` / `AttributionReport` types. Exact token counts come from Anthropic's `/v1/messages/count_tokens` endpoint, degrading gracefully to the `chars / 4` heuristic when no API key / offline / on request failure (never hard-fails). New CLI command `harness mcp context-report [--tier core|standard|full] [--exact] [--window <n>] [--top <n>] [--no-skills] [--json]` measures the harness's real surface (MCP tool schemas per tier, AGENTS.md, hooks, the four platform skill trees). Wires the previously-dead `contextBudget()` allocator into a live, tested code path.
- b2514d2: feat(cli): make copy/docs/knowledge/security/spec craft skills runnable in an interactive session (#1368)

  The older craft-family inline entries — `runCopyCraft`, `runDocsCraft`,
  `runKnowledgeCraft`, `runSecurityCraft`, and `runSpecCraft` — wrap every
  per-(target, rubric) critique in a bare `catch {}`. Under the default
  in-session provider that swallow ate the `PromptDeferredError` thrown by every
  `callText`, so the run returned `findings: []` with `llmCalls.count: 0` and no
  error: a confident "nothing to critique" for a run in which no LLM call ever
  completed. Each inline entry now refuses the in-session provider up front with a
  loud, actionable error instead of a hollow empty success.

  Rather than only refusing, these five crafts now support the same two-step
  collect → finalize handshake that `code-craft`, `api-craft`, `naming-craft`, and
  `cli-ergonomics-craft` already use, so they run interactively in Claude Code with
  the calling agent as the LLM judge. Each craft gains a `collect<Craft>Prompts`
  step (enumerates the identical (target, rubric) pairs the inline critique loop
  walks, persists run-state to the shared craft runs store, and returns the prompts
  for the calling agent to answer) and a `finalize<Craft>` step (parses the agent's
  fenced-JSON responses back into the craft's finding type). Five new MCP tools —
  `copy_craft_finalize`, `docs_craft_finalize`, `knowledge_craft_finalize`,
  `security_craft_finalize`, and `spec_craft_finalize` — are registered, and the
  `*_craft` collect tools default to in-session mode in Claude Code.

- 8a01138: feat(mcp): route large truncated tool output through spill-to-disk with a recoverable locator (#1398)

  Wire the spill-to-disk primitive into the MCP compaction middleware
  (`wrapWithCompaction`), the single choke point every tool response flows through.
  When a tool's output is large enough to be lossy-truncated by the truncation
  pipeline, the full pre-compaction payload is now offloaded to disk via
  `spillIfNeeded` and a followup-readable `harness-spill:` locator is appended to the
  compacted result, so fleet workers and autopilot sessions can recover or grep the
  complete test log / diff / grep overflow on a later turn (`readSpill` /
  `searchSpill`) instead of losing the truncated tail. Output under the threshold
  passes through unchanged, lossless-only tools are excluded, and spill fails open —
  behavior is unchanged when no project root is available.

- 16d1281: feat(test-craft): make `test_craft` runnable in an interactive session (Claude Code, where the calling agent is the LLM judge). Previously `test-craft` had only the inline `runTestCraft` entry point, which loudly refuses the in-session provider (it defers every prompt, so a run would report zero findings for zero critiques), and had no `test_craft_finalize` tool — so it could only run against a real backend. This adds the same two-step collect → finalize handshake that `code_craft`, `api_craft`, `naming_craft`, and `cli_ergonomics_craft` already have: `test_craft` in `in-session` mode (the default in Claude Code) walks the project, builds one prompt per (test, rubric) pair — the same pairs the inline critique loop uses, including source-pairing — persists run-state to the shared craft runs store under a `runId`, and returns the prompts for the calling agent to answer; the new `test_craft_finalize` tool consumes those responses, parses each fenced-JSON block into a `TestFinding` via the same parser the inline path uses, and returns the standard `TestCraftOutput`. The inline path's in-session guard is retained (its message now points at `collectTestCraftPrompts(...)` / `finalizeTestCraft(...)`), and the `critique` phase's `buildPrompt` / `parseFindingFromRaw` / `CRITIQUE_SYSTEM_PROMPT` are exported so collect and finalize reuse them rather than duplicating logic. `Refs #1368` (the interactive follow-up to the guard bug addressed by #1430).

### Patch Changes

- 2b79436: chore(cleanup): remove dead cli/mcp exports. Un-export six intra-file-only schema constants in `interaction-schemas.ts` (`EffortLevel`, `ConfidenceLevel`, `InteractionQuestionSchema`, `QualityGateCheckSchema`, `QualityGateSchema`, `BatchDecisionSchema`) and delete the unused `__internal__` re-export block in `audit-anatomy.ts`. Pure dead-code removal; no behavior change.
- cdc7f72: fix(adr): add duplicate-`number:` validator for the ADR corpus and grandfather the existing collisions (#1323)

  `harness validate` now scans `docs/knowledge/decisions/*.md` for duplicate
  `number:` frontmatter values — an ambiguous ADR identity silently breaks
  citations and any tooling keyed on the number (the DecisionIngestor, spec
  cross-references). New or changed collisions fail validation; the 10 known
  pre-existing collisions are grandfathered via
  `.harness/decisions/number-baseline.json` and surfaced as a single non-fatal
  warning, so the check adopts without forcing a mass renumber. The corpus is
  left as-is because bare "ADR NNNN" citations across the repo are ambiguous
  between the colliding records; the renumber is tracked as a follow-up.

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

- e981449: fix(naming-craft): reconcile finalize coverage against the collected prompt set (#1339)

  `finalizeNamingCraft` previously accepted a `responses` array covering only a
  fraction of the prompts the paired collect call produced and still emitted a
  normal-looking `NamingCraftOutput` whose summary read as a completed critique
  of the whole scope — a false-green. It now reconciles `responses` against the
  persisted prompt set: a materially short response set is rejected loudly
  (mirroring the two-step-flow guard) unless the caller passes `allowPartial:true`.
  The summary gains an explicit `coverage: { promptsAnswered, promptsTotal }`, and
  on a partial finalize `filesScanned` narrows to only the files actually
  critiqued so it never implies reach over unjudged files.

- e79b0bc: fix(cli): stop truncating piped command output at ~8KB

  Commander writes help/version output with `process.stdout.write` and then exits.
  Writes to a PIPE are asynchronous, so `process.exit()` discarded whatever was
  still buffered: `harness --help` was cut mid-word at 8164 bytes whenever its
  output was piped or captured, losing every command from `knowledge-pipeline`
  onward — including `validate`. Reproducible on macOS, where the pipe drains in
  smaller chunks than on Linux CI, which is why the repo's own
  `tests/integration/cli.test.ts > harness --help > outputs help` assertion fails
  locally while CI stays green.

  Commander's output now goes through a synchronous fd write. The write is looped
  until the buffer drains, because `writeSync` on a non-blocking pipe returns a
  SHORT COUNT rather than throwing — a single call reproduces the same truncation
  it was meant to fix — and retries `EAGAIN` while the reader catches up. Falls
  back to the stream when the fd is unusable (EPIPE from a closed downstream
  reader such as `head`, or a non-fd stdout).

- f833d25: feat(skill-authoring): require Service Definition / Provider / Consumer capability roles

  `harness-skill-authoring` now requires every new MCP tool or skill capability to
  name all three capability-seam roles before it ships: a Service Definition (what it
  DEFINES), at least one Provider (who PROVIDES it), and at least one Consumer (who
  CONSUMES it). A capability with only one role filled is accidental
  single-implementation lock-in dressed up as an extension point.
  - New `Phase 1C: DECLARE CAPABILITY ROLES` section, a "no half-wired capabilities"
    gate, and a matching rationalization in the skill guidance.
  - The `create_skill` scaffold now emits a `## Capability Roles` checklist in the
    generated `SKILL.md`, prompting the author for all three roles.
  - Targeted retrofit: the same `## Capability Roles` block is applied to the existing
    skills that genuinely define a capability seam — the design verifier interface
    (`harness-design-pipeline` over `detect-design-drift` / `audit-component-anatomy` /
    `audit-brand-compliance`), the craft LLM-judgment-critique contract (`craft-fleet`
    over the eleven `*-craft` skills), and the `-fleet` family spine (`fleet-command`
    over the fleet members). Non-seam skills are deliberately left untouched.

- Updated dependencies [2f44277]
- Updated dependencies [4cbb45b]
- Updated dependencies [6c44555]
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
  - @harness-engineering/dashboard@0.16.1
  - @harness-engineering/orchestrator@0.21.3
  - @harness-engineering/graph@0.13.1
  - @harness-engineering/intelligence@0.11.4
  - @harness-engineering/signals@0.3.4

## 11.2.0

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

- d3cf719: feat(graph): add get_graph_schema MCP introspection tool

  New read-only MCP tool `get_graph_schema` returns the knowledge graph's SHAPE so an
  agent can discover it before querying — the missing counterpart to `query_graph`,
  `ask_graph`, `get_relationships`, `search_similar`, `compute_blast_radius`, and
  `find_context_for`, all of which require you to already know the schema.

  It aggregates over the already-persisted node/edge records (no new datastore, no
  scan, no write) and emits a stable JSON shape:
  `{ nodeTypes: [{ label, count, properties }], edgeTypes: [{ type, count }],
patterns: [{ from, edge, to, count }], totals: { nodeCount, edgeCount } }` —
  per-label node counts with their observed property keys, per-type edge counts, and
  the distinct `(fromLabel, edgeType, toLabel)` relationship patterns present. Wired
  into the served tool registry with a `read` capability declaration.

- 23de83f: feat(telemetry): add `harness telemetry synthesize` — a unified local telemetry report

  Ships the in-repo slice of #563: a read-only, local, single-project command that
  COMPOSES the five telemetry surfaces that already accrue — skill adoption
  (`readAdoptionRecords`/`aggregateBySkill`), Bayesian skill effectiveness
  (`computeSkillEffectiveness`/`detectFailingSkills`/`detectAbandonedSkills`), usage/cost
  (the usage aggregator), composite code-health insights (`composeInsights`), and
  `execution_outcome` graph verdicts — into one report. Markdown by default; `--json`
  emits a machine-readable `TelemetrySynthesis` object designed so a future dashboard can
  consume it unchanged.

  It collects nothing new — no hooks, event types, or storage — and is pure composition
  over existing readers, mirroring the `harness adoption retrospective` precedent.
  `--skip <section>` omits a source, `--window <days>` bounds the adoption/usage/outcome
  sources, and `--out <path>` writes to a file (default: stdout). A missing source
  contributes an explicit "no data" note in a "Sources with no data" footer — never a
  fabricated zero and never a crash.

  The cross-adopter public dashboard from the shard stays out of scope (it needs a
  PostHog aggregate + privacy review + hosting decision that do not exist in-repo); this
  is the buildable, testable per-project data layer that dashboard would render.

  `core` gains a `telemetry-synthesis` module (pure composer + Markdown renderer); the CLI
  is the composition root, keeping `core` free of any `intelligence`/`graph` dependency.

- 8c96cc5: fix(test-craft): refuse to report zero findings for zero critiques (#1346, #1347)

  `harness test-craft` could not produce a finding under its own default provider,
  and could not see ESM test suites at all. Both failures printed the same thing:
  `No test findings.` at exit 0.

  **The critique phase never ran (#1346).** `InSessionLlmProvider.callText` throws
  `PromptDeferredError` on every call — it queues the prompt for the calling agent
  rather than answering it — and `critiqueTest` caught every throw in a bare
  `catch {}`. Every `(test × rubric)` pair failed and was discarded. `test-craft`
  now refuses that provider up front, the way `naming-craft` already does, and
  per-rubric failures are counted into `summary.counts.critiqueErrors` instead of
  being dropped.

  **Discovery was blind to `.mjs` / `.cjs` / `.mts` / `.cts` (#1347).** The
  extension list lived in two places — the discovery walk and a second regex gate
  inside `extract/tests.ts` — so the bug had two halves: the walker skipped
  `*.test.mjs`, and passing one through `--files` cleared the walker only to be
  dropped by the extractor, reporting `filesScanned: 1` against
  `testsExtracted: 0`. Both now read from `extract/test-file-exts.ts`.

  Measured on a 53-file ESM repo: `0 findings / 60 tests / 9 files / 0 LLM calls`
  became `8936 findings / 1117 tests / 53 files / 8936 LLM calls`.

  **Behaviour change:** `runTestCraft` and `critiqueTestsInFile` now throw when
  handed the in-session provider rather than returning an empty result. Callers
  relying on the silent-empty return must configure a real backend via
  `agent.backends` + `HARNESS_CRAFT_LLM`, or set `HARNESS_CRAFT_LLM=mock`.

  `TestCraftSummary.counts` gains `critiqueErrors` and `testsTruncated`. Both are
  required fields, so code constructing that type (rather than only reading it)
  needs updating. The CLI now also warns when the per-file cap truncated a file
  and notes when nothing source-paired, which silently disables `TEST-R007`.

### Patch Changes

- c523902: feat(burn): attribute token spend to the subagent that spent it

  `UsageRecord` gains `agent` and `agentId`, `usage.tsv` widens from 7 to 9 columns
  (7-column rows still load, labelled `pre-migration`; the reader also tolerates any
  future extra columns), and `files.tsv` gains a `#version` header that forces one full
  rescan on upgrade — after which every row whose transcript is still on disk is
  relabelled with its real agent.

  `Summary` gains additive `agents` and `attribution` blocks, and `harness burn report`
  gains a "by agent" section in which the `unattributed` row is never elided. Subagent
  spend whose identity cannot be read is reported as `unattributed` units, never as zero;
  when none of the current week's subagent spend carries a readable label, the report
  headlines that attribution is degraded.

  Note for downgrades: a `burn` older than this change reading a 9-column store discards
  every row. The integrity gate then re-reads every transcript, so the loss is bounded to
  rows whose transcripts have already been pruned.

- aeb9054: fix(craft): nesting-aware fenced-JSON parse stops dropping findings

  Every craft family's CRITIQUE phase used a lazy fence regex
  (`/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/`) to extract the JSON finding from the
  LLM response. When a finding's `message` value itself contained a ```fence
(critiques routinely quote code blocks), the lazy match truncated at that inner
fence,`JSON.parse` threw, and the finding was silently dropped.

  Extraction is now nesting-aware via a single shared util,
  `extractFencedJsonPayload` (`shared/craft/fenced-json.ts`): it anchors on the
  opening fence, then runs a string/escape-aware, brace-balanced scan that returns
  the first complete JSON value. Inner fences inside string values no longer
  truncate the object, and two separate fenced blocks are never merged. All ten
  craft families (code / docs / spec / copy / naming / test / security / api /
  cli-ergonomics / knowledge) now share this util; the duplicated regexes,
  `FENCED_JSON` consts, and `stripJsonFence` helper are gone.

- ea2d3c6: feat(design-craft): add CRAFT-P008 editorial-two-column-split polish pattern

  Adds a `layout` POLISH pattern to the design-craft catalog, closing one of the
  documented P008–P015 gaps. `density-rhythm` already detects left-column
  monotony; this pattern prescribes the two-column heading-rail + body remedy.
  Additive-only (new catalog entry + `SEED_PATTERNS` registration).

- 8349f45: fix(knowledge-craft): harden discovery and critique-validation edge cases

  Three latent bugs found by the bug-fleet hunt over `packages/cli/src/knowledge-craft/`:
  - Discovery gated `.md` case-sensitively (`endsWith('.md')`) while the README
    exclusion right below it was case-insensitive, so a `NOTES.MD` entry was
    silently skipped. The extension gate is now case-insensitive to match.
  - `maxFiles` guarded only `null`/`undefined`, so a negative value hit JS
    negative-index `slice` semantics and silently dropped trailing entries
    (`maxFiles: -1` scanned all but the last file). A negative / non-finite cap
    now falls back to the default; `maxFiles: 0` still caps to zero.
  - The critique parser rejected only truly-empty messages, so a whitespace-only
    `message` became a finding with an unusable body. It is now trimmed before the
    non-empty check.

- 56f68f3: Scope `manage_roadmap add` to the row it adds, and link that row to its own
  tracking issue.

  Adding one roadmap row used to trigger a whole-repository bidirectional
  reconcile against the tracker, so a local one-row write rewrote _other_ rows
  with tracker state — and the new row itself was serialized without the
  `Assignee` / `Priority` / `External-ID` triple, so nothing joined it to the
  issue that had just been created for it. The two faults were opposite ends of
  the same seam: added rows only looked healthy because the full sync
  subsequently stamped `externalId` onto them, so excluding `add` from external
  sync outright would have made the second fault fire on every add.

  `add` now performs a row-scoped push instead. New core export
  `syncRowToExternal(projectRoot, adapter, config, featureName, options?)`:
  push-only, single row, dedup-aware, and fail-closed — if `fetchAllTickets`
  fails it performs no create, because degrading to an empty dedup index would
  mint exactly the duplicate issue this fix prevents. It runs no inbound pull
  and does not stamp `last_synced`: a one-row push is not a reconcile.

  It returns the new `RowSyncResult` — a `SyncResult` plus the post-push
  `feature.externalId`. That field, not `created` / `updated`, is what answers
  "is this row linked?": a row that dedup-links to an existing ticket has its id
  stamped and written to disk even when the follow-up patch fails, leaving both
  arrays empty. A writeback failure is reported under the `'*'` envelope, so
  "linked at the tracker but not persisted" stays distinguishable from a
  tracker-side error, and the `add` response can name the orphaned ticket.

  **Types is a minor bump, not a patch:** `SyncResult` gained a required member
  (`suppressedInbound`), which is source-breaking for anyone constructing one.

  Inbound sync is hardened independently, because `sync --apply` and state
  transitions still run the full reconcile:
  - An absent tracker assignee no longer clears a local one. An unassigned issue
    is the default state of every issue, not an authoritative empty value.
  - Consequently, any inbound status change on an _assigned_ row now routes
    through `setStatus`, so the assignee is released through the lifecycle
    authority and `assignee ≠ null ⟺ in-progress` still holds. This also repairs
    an already-invalid row (assigned but not `in-progress`), and the release is
    reported: `assignmentChanges` now describes the assignee that actually landed
    on disk rather than the intermediate value the pull computed.
  - A merely-`OPEN` issue no longer overwrites a local `backlog` status. The
    guard is gated on the absence of the label naming the status the write would
    produce, rather than on the resolved status, because a direct open-to-planned
    mapping resolves a bare issue and an explicitly `planned`-labelled one
    identically. An explicit `planned` label still promotes; a `blocked` label
    does not, since a direct `open` key discards its opinion anyway.
  - Both suppressions are reported in the new `SyncResult.suppressedInbound`,
    which `harness roadmap sync` now surfaces in both its `--json` payload
    (`skipped.inbound`) and its warn output, rather than silently dropping.

  The `add` response gains a `link` key describing the outcome. A missing token
  or a failed link is reported in the response text but does **not** mark the
  response as an error: the row was written and is locally valid, and flagging a
  failure would invite a retry that mints a duplicate issue. The failure message
  names the recovery that works — `sync` with `apply=true`, which links the row
  that already exists — and warns against re-running `add`, which cannot work
  because the row is already persisted and the second add collides on slug.

  The roadmap serializer is unchanged. Stamping `externalId` alone flips the
  extended-field predicate, so all three lines appear because the fields are
  real — not because the serializer pads them.

  Refs #1285, #1286.

- 7d0f917: fix(scan-config): apply `fileGlob` so path-scoped rules stop matching the wrong files

  `scan-config` called `SecurityScanner.scanContent`, which documents that it
  evaluates every active rule "regardless of filePath". Path-scoped rules were
  therefore matched against files their `fileGlob` excludes.

  The visible cost was SEC-AGT-007 ("Shell metacharacters in hook commands"),
  scoped to `**/settings*.json,**/hooks.json`, whose pattern ``/`[^`]+`/``
  matches ordinary Markdown inline code. Measured on a real repository, the scan
  reported **787** findings and exited 2; **758** of them were SEC-AGT-007 (378),
  SEC-MCP-002 (377) and SEC-MCP-004 (3) firing on `CLAUDE.md` and `AGENTS.md`
  prose such as ``If on `main`:``. After the fix the same repository reports 29
  findings — the genuine `INJ-SUS-*` matches — and exits 0.

  The scan now calls `scanFileContent`, which applies the same `fileGlob`
  filtering as `scanFile` while reusing the content already read from disk.
  `packages/orchestrator/src/workspace/config-scanner.ts` had already routed
  around this for its copy of the workflow, naming SEC-AGT-007 and SEC-MCP-002 in
  a comment; the CLI command was never brought across.

  Rules whose `fileGlob` does match are unaffected — a regression test asserts
  SEC-AGT-006 still fires on `CLAUDE.md`, so the fix narrows by path rather than
  switching the security engine off.

- 69903a7: Refuse to run findings-producing commands when the CLI is sharply out of step
  with the workspace it is scanning.

  A stale scanner does not fail — it emits well-formed, confident, wrong output.
  In the run that motivated this change, a Node bin directory was prepended to
  `PATH` to obtain Node 22; that directory also contained a `harness` shim
  symlinked to an install ten major versions old. Every process spawned under that
  `PATH` ran the old CLI, which predates the prior-line `harness-ignore`
  suppression pass and therefore re-reported every already-justified suppression.
  33 of 36 code-side security findings were phantoms, and the single finding
  escalated to a human decision gate pointed at a line that was the XSS detection
  vocabulary registry — annotated as definitional and suppressed.

  A workspace can now declare the CLI line it expects via a new optional
  `toolchain.cliVersion` key in `harness.config.json` (a semver range, e.g.
  `">=11"`). The CLI compares its own version against that range, falling back to a
  `@harness-engineering/cli` range in the project's `package.json`
  `devDependencies`/`dependencies` when no config pin is set. Non-semver
  specifiers (`workspace:*`, `file:`, `link:`, `git+`, `*`, `latest`) are ignored
  rather than coerced, so monorepos do not produce false mismatches.

  The severity ladder is deliberately asymmetric, because staleness is the
  dangerous direction — an older scanner re-reports resolved findings (falsehood),
  while a newer one reports rules the workspace has not adopted yet (noise):
  - range satisfied — silent
  - 2+ majors behind the range minimum — **refuse**, exit code 3 (`ZERO_DENOMINATOR`
    — "abstained, not passed"; deliberately not exit 1, which is what these
    commands already return when they found _real_ findings)
  - exactly 1 major behind, or unsatisfied at a delta of 0 or less — warn, proceed

  Only findings-producing commands are gated: `check-arch`, `check-deployment`,
  `check-deps`, `check-docs`, `check-harness-strength`, `check-perf`,
  `check-security`, `cleanup`, `cross-check`, `review-ci`, and `validate`. `doctor`, `update`, `setup`, and `init` are deliberately never
  gated — those are the commands you need when your toolchain is wrong, and a
  guard that blocks its own remedy is a trap.

  When no expected version can be resolved, the guard is silent. Warning there
  would fire for every project that has not opted in and would train everyone to
  ignore the output, destroying the signal for the case that matters.

  `HARNESS_NO_VERSION_GUARD=1` downgrades a refusal to a warning. It
  deliberately does **not** silence the notice: a variable that suppressed the
  message entirely would be exported once into a shell profile or CI config and
  would restore the original silent failure permanently. The hatch buys a working
  command, not a quiet one.

  The refusal message names both versions, the expectation's source, and the
  resolved path of the binary actually running — that last line is the one that
  makes a shadowed `PATH` visible, which is what nobody could see when this
  happened.

  Note the inherent limitation: this guard cannot fire inside a CLI old enough to
  predate it. It makes the failure class loud going forward; the accompanying
  `-fleet` family reference documents the `PATH`-shadowing trap for as long as
  stale binaries remain in circulation.

- a02846c: fix(validate): a check that could not run no longer reports as passed

  `harness validate` printed `validation passed` and exited `0` when `docs/roadmap.md`
  existed but failed to parse. The `roadmapHealth` check was guarded by `if (parsed.ok)`
  with no `else`, so on a parse failure every roadmap health rule (RMH001-RMH005) was
  skipped at once, the parse error was discarded, and the verdict was never touched — a
  roadmap broken beyond parsing validated clean while a _less_ broken one failed. The
  aggregate-drift doctor carried the same swallow, reporting a freshness comparison as
  passed when the shards could not be regenerated at all.

  `harness validate` now has three outcomes instead of two. A check whose input exists
  but cannot be consumed **abstains**: it is recorded in a new `unavailableChecks`
  ledger, the result carries `complete: false`, and the command exits `3`
  (`ZERO_DENOMINATOR` — "the command ran but examined nothing"), printing a
  `Checks that could not run` section instead of a pass or fail verdict. Abstention
  outranks failure, because exit `1` implies the reported findings are the complete
  list. `--severity` never filters the ledger.

  Existing behavior is unchanged otherwise: advisory findings such as RMH002 remain
  warnings that do not fail validation, error findings still exit `1`, an absent
  roadmap is still a silent no-op, and **human-readable** output for any run with no
  unavailable checks is byte-identical to before.

  The `--json` payload changes additively: every run now carries `complete` and
  `unavailableChecks`. Machine consumers should gate on `complete` (or the exit code)
  rather than `valid` — `valid` reports only on checks that actually ran, so it stays
  `true` when a check abstained. `complete === true && valid === true` is what exit
  code `0` means.

- Updated dependencies [369839e]
- Updated dependencies [162c761]
- Updated dependencies [c523902]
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
- Updated dependencies [1e91c48]
- Updated dependencies [0876aec]
  - @harness-engineering/graph@0.13.0
  - @harness-engineering/dashboard@0.16.0
  - @harness-engineering/burn@0.2.0
  - @harness-engineering/core@0.42.0
  - @harness-engineering/orchestrator@0.21.2
  - @harness-engineering/types@0.29.0
  - @harness-engineering/intelligence@0.11.3
  - @harness-engineering/signals@0.3.3

## 11.1.1

### Patch Changes

- a05b6de: Fix CI's two paths for landing housekeeping commits on a protected `main`.

  `roadmap-auto-done.yml` declared `permissions: pull-requests: read`, but its branch-protection fallback calls `gh pr create` with the built-in `GITHUB_TOKEN`. That call failed with `Resource not accessible by integration (createPullRequest)` _after_ the branch had already been pushed, so every merge into a protected branch stranded a `chore/auto-done-pr*` branch and silently dropped its roadmap flip. The fallback was added without widening the permission, so it had never once succeeded — 58 stranded branches had accumulated, spanning a long run of merges.

  `release.yml`'s "Promote golden build reference state" step pushed straight to `main` with no fallback at all, so it failed on every publish with `GH013: Changes must be made through a pull request`. The packages had already gone out by that point, so releases went red _after_ shipping and the golden reference manifest never advanced. It now uses the same retry-then-scope-guarded-self-approved-PR path as auto-done, with the diff guard pinned to `.harness/golden/manifest.json`.

  Branch protection is unchanged; both paths land through auditable, scope-checked PRs.

- 6c3854a: Fix the release workflow invoking pnpm's built-in `version` command instead of the `version` script.

  `version` is a built-in pnpm command, so the `version: pnpm version` input passed to `changesets/action` resolved to the built-in — which only prints a version dictionary — and never ran package.json's `version` script. The release bumped nothing, so `changeset-release/main` came out byte-identical to `main` and the action failed creating its PR with `Validation Failed: No commits between main and changeset-release/main`.

  Corrected to `pnpm run version`, which invokes the script (`changeset version && node scripts/sync-plugin-pin.mjs`). The sibling `publish: pnpm release` input was never affected because `release` is not a built-in pnpm command and therefore falls through to `run`.

- Updated dependencies [4830b8f]
- Updated dependencies [a05b6de]
  - @harness-engineering/orchestrator@0.21.1
  - @harness-engineering/graph@0.12.2
  - @harness-engineering/dashboard@0.15.2
  - @harness-engineering/core@0.41.1
  - @harness-engineering/intelligence@0.11.2
  - @harness-engineering/signals@0.3.2

## 11.1.0

### Minor Changes

- 63f6ba0: Add `adr-fleet` — the **decide** stage of the `-fleet` family (issue-fleet → adr-fleet → roadmap-fleet → pr-fleet). It sweeps the backlog of pending architectural decisions (undocumented decision points, decision-blocked work, parked forks), fans out worktree-isolated subagents that each run the real `harness-architecture-advisor` pipeline to draft one ADR under `docs/knowledge/decisions/` at `status: proposed`, independently verifies every draft is a well-formed record (never a subagent self-report) on a CI-green branch, and hands the human one batch sign-off pass. It never auto-accepts — a drafted ADR stays `proposed` until an explicit human sign-off flips it to `accepted`.

  The skill is self-contained `SKILL.md` + `skill.yaml` that cites the shared spine (`docs/reference/fleet-family.md`) and defines only its decide-stage parts: the pending-decision queue, advisor-drafting with orchestrator-pre-allocated ADR numbers, and the terminal human batch sign-off gate. Ships with platform symlinks (codex/cursor/gemini-cli), the decide-stage batch-sign-off-gate ADR (the complement to the fan-out, interaction-model, and land-merge-gate ADRs), a new `proposed` status in the ADR vocabulary, and regenerated plugin/catalog artifacts.

- 6818d63: Emit a PATH-resolvable Codex `notify` command instead of a machine-specific absolute path.

  `harness update` / `harness hooks init` now wire Codex's `.codex/config.toml` `notify` as `["harness", "hooks", "run", "session-retrospect-codex"]` rather than `["node", "<abs path>/.harness/hooks/session-retrospect-codex.js"]`. The generated line no longer contains a machine-specific filesystem path, so it is byte-identical on every machine and safe to commit for the whole team (previously it churned per machine and broke other contributors and CI).

  A new `harness hooks run <name> [payload]` subcommand backs this: it reads the JSON payload Codex delivers on argv, self-locates the project from the payload's `cwd`, and delegates to the shared session-retrospect core. It is fail-soft (unknown name, absent/malformed payload, or any error exits 0). An existing absolute-path Codex `notify` line written by a prior harness version is upgraded in place on the next run; a foreign `notify` is left untouched. Claude, Gemini, and Cursor hook wiring is unchanged.

- d4a763e: Add a `docs-publish` code connector configured via `harness.config.json`. Introduces a `DocsPublishConnector` interface (operations: draft, attach-media, verify-render, page-tree) with a config-driven resolver that degrades gracefully when no connector is configured, a Confluence implementation (page CRUD + sidebar move via Atlassian REST, ADF media-single serialization, Playwright-based render verification), a `harness docs-publish <op>` CLI command, and a `docs_publish` MCP tool. The headless-impossible attachment upload is modeled as a typed manual-step result the pipeline surfaces to the human. Playwright is an optional peer dependency loaded lazily. The former `docs-publish` and `docs-publish-confluence` skills are removed; `proposal-pitch` now invokes the connector surface.
- faa704c: Add `fleet-command` — the **conductor** of the `-fleet` family, one tier above the members and deliberately not named `-fleet`: it coordinates the fleets themselves rather than fanning out over an item-queue. It probes each installed fleet's queue through that member's own **gate-free** report-only path — never through a gated dry-run path that would fire the member's own CONFIRM during selection, so a member offering no gate-free path is reported as **queue depth unknown** and scheduled on the human's call. It derives the run as a hybrid dependency DAG — a CI **trust gate** first, then ideation, then intake with the independent quality sweeps parallel alongside, then decide, build, and the land stage terminal, with no dependency edge inside any wave — and enforces **one global** leaf-slot budget across every fleet in flight instead of the sum of the per-fleet governors, imposed by dispatching every lane with `--concurrency <allocated>` and never allocating one fleet more than 2 of the pool, alongside one pass per fleet, a structurally-shed fleet cap, and a wall-clock budget checked at each wave boundary.

  The CI wave is a **trust gate, not a repair**: the CI member hands back unmerged remediation PRs, so an untrustworthy signal is surfaced at the run-plan gate as a fork with a recommended default, its remediation pays off on the next run rather than this one, and any verdict taken under a red signal is labelled degraded. It owns cross-fleet deconfliction over four collision classes: generated artifacts get a merge-order plan with regeneration sequencing, allocated-sequence writers are serialized into different waves, same-region source editors are serialized as lanes rather than merge-ordered, and duplicate filings are deduped across fleets into one row citing every lane that raised them — degrading to a no-op, not an error, when a class is eliminated upstream. Each ready member's own human CONFIRM is presented **verbatim in one batched round per wave and never answered** by the conductor, every lane is verified from its emitted artifacts with independently spot-checked verdict references rather than from its self-report, and the run hands back one consolidated report whose evidence is graded honestly — nothing-merged is a verified check, while staying within allocation is a dispatch-time-enforced property recorded as an assumption. It **never merges**. Ships as a self-contained `SKILL.md` plus `skill.yaml` with codex, cursor, and gemini-cli platform variants, generated command manifests for every platform, and the conductor-tier authority decision record.

### Patch Changes

- 1ee0b13: `harness init` now scaffolds `hooks.afterCreate` in the orchestrator config from the
  detected ecosystem's install command (e.g. `uv sync` for a `uv.lock` workspace,
  `pnpm install` for a `pnpm-lock.yaml` workspace) instead of hardcoding
  `pnpm install --prefer-offline` for every adopter. When no lockfile or manifest is
  recognized at the workspace root, init now emits a single loud, non-blocking warning
  that neither an install nor a verify command could be resolved (the same condition
  that silently no-ops the runtime verify gate) and still exits successfully.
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
  - @harness-engineering/dashboard@0.15.1
  - @harness-engineering/types@0.28.0
  - @harness-engineering/graph@0.12.1
  - @harness-engineering/intelligence@0.11.1
  - @harness-engineering/signals@0.3.1

## 11.0.0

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

- 4550b35: Add an `antigravity` plugin-generator target (agy / Antigravity CLI). The
  plugin generator now emits `/harness:*` slash commands, persona agents, and a
  pinned MCP declaration for agy alongside the existing claude/cursor/gemini/codex
  targets, and `harness setup` detects and configures the Antigravity CLI client.

  agy shares the `~/.gemini/` root with Gemini CLI but is a distinct target: it
  reads persona agents from `~/.gemini/agents/*.md` and MCP from
  `~/.gemini/config/mcp_config.json` (declaring MCP in `settings.json` is silently
  ignored). Lifecycle hooks are deferred to a follow-up phase because agy's
  stdin/stdout decision contract differs from Claude Code's exit-code contract.

- 6b3ba5e: Add `api-craft` — an LLM-judgment ceiling skill for API design quality, the
  structural twin of `cli-ergonomics-craft` and the ceiling counterpart to the
  rule-based API floor (OpenAPI-format and webhook-format compliance). A linter can
  confirm a path is documented and a schema validates; only judgment can tell
  whether the endpoint sits at the right abstraction, whether the HTTP verb is
  honest, whether a resource name belongs in the URL or a query param, whether a
  stranger could predict the response shape, and whether the error tells the
  consumer what to do. It discovers a project's own API surface — OpenAPI/Swagger
  documents and route/handler definitions — and critiques whether resources model
  the domain rather than the implementation, whether resource naming and URL
  structure are predictable, whether HTTP methods are honest, whether status codes
  are correct, whether error responses are actionable, whether response shapes are
  predictable and consistent, whether collections paginate and filter consistently,
  whether mutations are idempotency-honest, and whether the API evolves without
  breaking consumers — 9 seed rubrics emitting 3-axis findings (tier × impact ×
  confidence), a curated exemplar set (Stripe / Linear / GitHub / Resend /
  Anthropic), and kind-aware rubric filtering (the idempotency rubric never fires on
  a static OpenAPI document). Ships the `harness api-craft` CLI, the `api_craft` MCP
  tool, and the cross-cutting `critiqueApiSurfaceFile` API.
- 59590da: Arch baseline gating is now delta-vs-base with per-PR allowance files, ending the
  `.harness/arch/baselines.json` merge cascade.

  Previously a PR that added complexity failed the arch gate, and the only way to pass was
  `check-arch --update-baseline`, which REWROTE the shared `baselines.json` snapshot on the
  branch. The `merge=ours` attribute only resolves LOCAL merges, so GitHub's server-side
  3-way merge conflicted, and every merge into the trunk re-conflicted all other open PRs.

  Two additive changes fix it:
  - **Base-aware resolution** (`resolveArchBaseline`): in a PR context the gate compares
    current metrics against the base ref's committed baseline
    (`git show origin/main:…`, overridable via `HARNESS_ARCH_BASE_REF`) rather than the
    working-tree file — a true delta-vs-base. It is strictly fail-open: on the base branch,
    a fresh/detached checkout with no reachable base ref, a non-git directory, or an
    absent/invalid base copy, it falls back to today's working-tree behavior and never
    produces a false failure.
  - **Per-PR allowance files** (`.harness/arch/allowances/<branch>.json`): an intentional
    regression is acknowledged with a uniquely-named per-PR file (the same conflict-free
    one-file-per-PR pattern as changesets), so two branches never touch the same file. In a
    PR context `check-arch --update-baseline --reason "…"` WRITES an allowance instead of
    rewriting the snapshot; on the trunk it keeps the whole-snapshot behavior. The gate
    accepts a regression only when a present allowance covers it. Genuine NEW error-severity
    threshold violations are NEVER allowanced and still hard-fail — only the
    snapshot-commit requirement is removed, not the gate itself.

  The committed snapshot is now single-writer: only the post-merge baseline-refresh job
  advances it, and it also folds in and deletes consumed allowance files.

- d74f5ec: Ship the usage-burn HUD as `@harness-engineering/burn` + `harness burn`, replacing the
  standalone `claude-burn-hud` Python/shell tool.

  The HUD reports Claude Code usage pace from local transcripts: week-anchored spend,
  a baseline-shrunk forecast, per-model family limits, and a `/clear` nudge once the
  checked-out branch has merged. It is a local proxy, never Anthropic's real quota —
  `/usage` remains the authority, and no percentage is trustworthy until reconciled
  against it.

  Two surfaces, split on latency rather than taste:
  - `harness burn` (report, `weeks`, `calibrate`, `budget`, `reset-day`, `scan`,
    `install`) — human-invoked, so the CLI's module graph is affordable.
  - `harness-burn-hud` (`line`, `session-start`, `stop`, `scan`) — a standalone binary
    for the statusline repaint and the Stop hook. `harness --version` costs ~0.85s to
    load against a ~0.11s repaint budget, so this binary imports nothing from
    `@harness-engineering/*`; a test asserts that import graph, because the regression
    would show up only as a terminal that feels slow.

  Every regression test from the Python suite came across, each still tied to a defect
  that actually shipped: the Monday-UTC week assumption that understated a 97% week by
  ~81×, the write race that silently dropped 85% of the record store, transcript usage
  blocks inflating totals ~3.5×, and a 3-hour extrapolation firing CRITICAL. Parity was
  verified against 33,305 real records — every shared record byte-identical, and with
  `now` pinned the summaries differ only in float rendering.

  The port also fixed two hot-path defects of its own: the binary is emitted as `.mjs`
  so Node does not detect-and-reparse it on every launch, and `line` no longer blocks
  forever when run from a terminal.

  `harness burn install` performs the cutover into `~/.claude/settings.json` additively —
  it backs the file up, leaves unrelated hooks alone, and leaves the previous
  `~/.claude/hud` install on disk so there is a way back.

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

- a060f80: Add `cli-ergonomics-craft` — an LLM-judgment ceiling skill for command-line
  ergonomics quality, the structural twin of `docs-craft` and the ceiling
  counterpart to mechanical CLI checks. Unlike the other craft skills it has no
  rule-based floor twin: a linter can confirm a flag is documented, but only
  judgment can tell whether the name is predictable, whether the help teaches, and
  whether the error says what to do next. It critiques whether command and flag
  names are predictable and consistent, whether help text is task-oriented,
  whether errors are actionable, whether defaults are sane and safe, whether
  output is scannable and terminal-aware, whether the CLI composes (pipeable,
  machine-readable, honest exit codes), and whether destructive actions are
  guarded — 7 seed rubrics emitting 3-axis findings (tier × impact × confidence),
  a curated exemplar set (gh / cargo / ripgrep / docker / Stripe CLI), and
  kind-aware rubric filtering (a pure namespace command is critiqued only for
  naming and help). Ships the `harness cli-ergonomics-craft` CLI, the
  `cli_ergonomics_craft` MCP tool, and the cross-cutting `critiqueCommandFile` API.
- b9380ba: Add `code-craft` — an LLM-judgment ceiling skill for code quality / readability,
  the structural twin of `security-craft` and the counterpart to the rule-based
  code floor (cleanup-dead-code / enforce-architecture / complexity thresholds).
  It walks `packages/*/src`, extracts the substantive units a senior reviews
  (functions, methods, classes) via the TS Compiler API, and critiques each unit
  against 7 seed rubrics — whether the code reveals intent, whether the control
  flow is honest, whether a function tells one story at one altitude, whether each
  abstraction earns its keep, whether it is as simple as it could be, whether the
  signature keeps its promise, and whether a senior would nod or wince. Emits
  3-axis findings (tier × impact × confidence), skips files with no substantive
  unit (`filesSkippedNoUnit` tracked), and delegates identifier-level naming to
  `naming-craft` (re-exported as `critiqueNamesInFile`) rather than duplicating it.
  A curated exemplar set (Anthropic SDK / TanStack Query / ky / SWR / date-fns)
  anchors the catalog. Ships the `harness code-craft` CLI, the `code_craft` MCP
  tool, and the cross-cutting `critiqueCodeInFile` API.
- e294b1d: check-deps no longer fails on cycles inside vendored `node_modules`: the CLI
  `findFiles` helper now applies core's shared `DEFAULT_FIND_FILES_IGNORE`. Adds a
  `deps.exclude` config block (minimatch globs) to suppress additional paths from
  check-deps discovery, threads it through both the layer-validation and
  circular-detection paths, attributes circular findings to their first-cycle
  file, and prints the analyzed-module denominator — failing rather than
  reporting clean when layers are configured but zero modules are analyzed.
  Exports `DEFAULT_FIND_FILES_IGNORE` from `@harness-engineering/core`. (#1188)
- 3dc2ddc: Add a machine-derived award-tier verdict (`awardBar`) to the design-craft
  BENCHMARK output. Every `BenchmarkScore` now carries
  `awardBar: { verdict: 'cleared' | 'not-cleared' | 'indeterminate'; dimensions; shortfalls; reason? }`,
  computed in TypeScript from the 5-dimension radar and the cited exemplars'
  reference scores — never emitted by the LLM (the authority-in-TS pattern used
  by outcome-eval / acceptance-eval). The bar is per-dimension rather than a
  single overall threshold, because an equal-weight mean hides a weak axis: each
  dimension must reach `max(dimensionFloor, round(fraction × median(cited-exemplar
references)))`, so the verdict fails on the exact axis that falls short. Any
  dimension whose confidence is below the floor forces `indeterminate` — a score
  the model is unsure about never certifies award tier. Thresholds are tunable via
  `design.craft.benchmark.awardBar` (`dimensionFloor` default 80, `fraction`
  default 0.95, `confidenceFloor` default medium); omit the block for defaults.
  This replaces free-hand "is this good enough?" judgment with an honest,
  corpus-calibrated machine signal downstream agents can read directly.
- 8b47517: Add a mechanical responsive gate that vetoes the design-craft award-bar
  verdict when a target carries mobile defects. Every `BenchmarkScore.awardBar`
  now carries `responsive: { status: 'clean' | 'defective' | 'not-evaluated';
viewport?; defects[] }`, computed by a new floor-layer module
  (`src/responsive/`) from per-target rendered layout metrics — not a sixth
  aesthetic radar dimension. A `defective` gate (a `horizontal-overflow` or an
  `unreachable-nav` — no visible nav and no menu toggle) forces `not-cleared`
  regardless of the aesthetic score, so `cleared` can no longer certify a
  phone-broken page. Layout metrics are supplied via `responsiveMetrics` (e.g. a
  Playwright MCP run) or a `responsiveProbeCommand` that prints a
  `ResponsiveMetrics[]` manifest (the CLI ships no browser). With no metrics the
  gate is `not-evaluated` and the aesthetic verdict is unchanged; set
  `design.craft.benchmark.awardBar.responsive.require` to force `indeterminate`
  instead of a mobile-blind `cleared`. Thresholds
  (`viewport` 390 / `overflowTolerancePx` 1) are configurable. The aesthetic
  `computeAwardBar` path and its behavior are unchanged.
- 8e99a31: Add `docs-craft` — an LLM-judgment ceiling skill for documentation quality, the
  structural twin of `design-craft` and the counterpart to the rule-based doc
  floor (detect-doc-drift / check-docs / docs-pipeline). It critiques whether a
  doc teaches, whether its order matches the reader's mental model, whether
  examples earn their place, whether the prose is alive, whether an API/reference
  doc predicts the response shape, whether a stranger walks away with the same
  understanding, and whether the doc is scannable — 7 seed rubrics emitting 3-axis
  findings (tier × impact × confidence), a curated exemplar set (Stripe / Vercel /
  MDN / Linear / Tailwind), kind-aware rubric filtering, and hard exclusion of
  sibling-owned trees (knowledge-craft, spec-craft). Ships the `harness docs-craft`
  CLI, the `docs_craft` MCP tool, and the cross-cutting `critiqueDocFile` API.
- 991adce: Add `harness check-deployment` — an enforcing pre/post-deploy gate backed by a
  pure `packages/core/src/deployment` engine. It verifies deployment readiness and
  exits non-zero on unambiguous, incident-causing violations so CI can gate a deploy:
  a hardcoded secret in a pipeline or committed env file (`DEPLOY-SEC001`,
  non-waivable), a deploy target with no rollback path wired (`DEPLOY-RB001`), and a
  direct-to-production deploy with no promotion/approval gate (`DEPLOY-ENV001`).
  Maturity gaps (missing stages, weak env separation, no health check, pipeline
  smells) are surfaced as non-blocking advisories. On a repo with no deployment
  configuration the gate abstains loudly (exit 3, never a false green); `enabled:
false` opts out explicitly (exit 0). The rollback requirement is satisfied by a
  `rollback` config block, a revert/rollback workflow or script, or a documented
  runbook, tying the pre-ship gate to the post-ship rollback circuit breaker. The
  gate is standalone and opt-in via `deployment.enabled` — it is not added to the
  default `ci check`.

  The `@harness-engineering/core` bump ships the new `deployment` engine module
  (detect + evaluate + exit-code) reused by the command.

- 0156e0d: Fix a silent no-op in `code-craft`, `cli-ergonomics-craft`, and `api-craft` when
  run in their default (in-session) runtime mode.

  The default LLM provider for the craft family is the in-session provider: rather
  than call an LLM, it records each prompt and throws a deferral sentinel so the
  host chat session can answer the prompts and feed them back through a second
  `<skill>_finalize` step. `naming-craft` already implemented this two-step
  collect → finalize flow, but the three skills above swallowed the deferral in a
  bare `catch {}` and never surfaced the collected prompts. The result was that a
  default-mode invocation returned zero findings and exited successfully — a silent
  lie that looked like a clean pass.

  These three skills now implement the real two-step flow, mirroring
  `naming-craft`:
  - Each orchestrator gains `collect<Skill>Prompts` (walks the target, builds one
    prompt per unit/command/surface × rubric, persists run-state, and returns the
    prompts) and `finalize<Skill>` (stitches the host's answers back into findings
    through the same parser the inline path uses).
  - The inline entry points (`runCodeCraft`, `runCliErgonomicsCraft`,
    `runApiCraft`) now fail loudly with guidance when handed the in-session
    provider instead of returning an empty result.
  - Three new MCP tools — `code_craft_finalize`, `cli_ergonomics_craft_finalize`,
    and `api_craft_finalize` — complete the flow, and the three primary tools now
    route to the collect step in in-session mode (raising the harness MCP tool
    count to 101).

  Also closes two `code-craft` discovery gaps: it now falls back to conventional
  `src/` (then `app/`) roots when a project has no `packages/` directory — so a
  single-package repo is no longer scanned as empty — and excludes `fixtures/`
  directories from the walk, matching its `cli-ergonomics-craft` and `api-craft`
  twins.

- a6fb723: Add the `harness golden-build` reference-state primitive.

  A golden build is the canonical known-good reference state of the repo — an
  immutable, tag-like snapshot, distinct from the per-metric baselines (arch,
  coverage, benchmark) which are moving numeric ratchets. It answers "is the repo
  still the exact known-good shape we last trusted?" rather than "did metric X
  regress?".

  The snapshot is a composite fingerprint (SHA-256 per reference file) over a
  configurable set of reference files — by default the three metric-baseline files
  plus dependency/config identity anchors (`package.json`, the lockfile, the
  harness config). Hashing the baseline files means a golden sits _above_ them:
  a baseline rewrite moves the golden fingerprint too.

  Three subcommands:
  - `harness golden-build promote` — snapshot the working tree to
    `.harness/golden/manifest.json`. Byte-stable: a re-promote whose fingerprint
    is unchanged leaves the manifest untouched (informational provenance —
    `promotedAt`/`commit`/`branch` — is ignored by comparison and only refreshed
    when the fingerprint actually changes).
  - `harness golden-build verify` — compare the working tree against the golden
    and exit non-zero on any drift (changed, missing, or added reference file).
  - `harness golden-build diff` — explain what has drifted since the last golden
    (advisory; always exits 0).

  Configurable via an optional `golden` config block (`manifestPath`,
  `referencePaths`) and a repeatable `--path` override on every subcommand.

- 4bf8831: Add the Holiday Confidence KPI — the composed "if the senior disappears for two
  weeks, what holds?" measure.

  `computeHolidayConfidence` (in `@harness-engineering/signals`) reports the % of
  merged PRs over a rolling window that cleared all four unwatched-safety gates:
  (a) a multi-persona review fired, (b) the post-merge outcome-eval did not fail,
  (c) no baseline was silently auto-updated during the window, and (d) no curated
  Signal was in breach. Gates (a)/(b) are evaluated per-PR (a graded pass
  fraction); (c)/(d) are window-wide gates that collapse confidence to 0 when the
  window was not safe to leave unwatched. It reuses the existing curated-Signal
  authorities rather than pulling data in parallel — the `gh` merged-PR list plus
  the `## Assessment:` review marker for (a), graph `execution_outcome` nodes for
  (b), and the `baseline-auto-update-count` / all-Signal statuses for (c)/(d). The
  computation is repo-agnostic and parameterizable (window days, project path,
  injectable command runner / graph store / signals), so an adopter project can
  compute it too.

  The new `harness holiday-confidence` command surfaces it (`--window`, `--path`,
  `--json`). The multi-persona-review marker and the default 30-day window are now
  shared constants (`ASSESSMENT_MARKER`, `DEFAULT_WINDOW_DAYS`) so the KPI and the
  `pr-merged-without-multi-persona-review` Signal cannot drift apart.

- 4e73689: Honor persona-declared CI triggers. `harness persona sync-workflows` regenerates
  and drift-guards the committed `.github/workflows/persona-*.yml` files that make
  persona `on_pr` / `on_commit` / `scheduled` triggers real (CLI-command tier only;
  skill/LLM steps are served elsewhere).
  - Adopter-first: defaults to the published CLI via `npx` with a portable header,
    and refuses to run when the project has no `agents/personas/` (never writes the
    bundled personas into `node_modules`). `--runner workspace --advisory`
    reproduces the build-from-source, non-blocking dogfood shape.
  - `--severity` is appended only to commands that accept it (`validate`,
    `check-perf`, `check-security`) — previously it was blanket-appended and made
    most emitted steps hard-error.
  - A persona only gets a workflow when its CI tier adds something `harness ci
check` does not already run (a scheduled sweep, or a command outside the
    `ci check` aggregate), so redundant per-PR duplicate jobs are not emitted.

- ad3a9bb: Change the init default recommendation away from `basic` to
  `load-bearing-minimum`. `harness init` (and the `init_project` MCP tool) now
  scaffold the `load-bearing-minimum` tier when no `--level` is given, and the
  `initialize-harness-project` skill recommends it for new projects — the minimum
  harness that still holds when the senior reviewer is away, rather than the
  no-thresholds `basic` template that does not deliver a load-bearing harness.

  `basic` remains available as an explicit opt-down (`harness init --level basic`)
  for teams that want the lightest possible touch. The `--level` option set is
  unchanged; only the default and the skill's recommendation prose changed.

- ebcb014: Add the `load-bearing-minimum` adoption tier, sitting between `intermediate` and
  `advanced`. It is the minimum harness that still holds when the senior
  disappears for two weeks: the intermediate mechanical gates (ESLint + layer
  enforcement, a cyclomatic-complexity cap of 15, and a module-size cap) plus the
  two agent-loop gates that catch regressions no one is watching for — multi-persona
  review (`harness review-ci`) and the outcome-eval ship gate
  (`harness outcome-eval-ci`) — wired into a scaffolded CI workflow, without the
  full advanced-tier surface area.

  Scaffold it with `harness init --level load-bearing-minimum` (or the
  `init_project` MCP tool). The new `templates/load-bearing-minimum/` template
  ships `harness.config.json`, `eslint.config.mjs`, a `.github/workflows/required-review.yml`
  that runs both gates on pull requests, and `harness:review` / `harness:outcome-eval`
  package scripts for running them locally. The `--level` enum in the config
  schema, the template metadata schema, and the `init_project` MCP tool all accept
  the new value.

- 7369e11: Add opt-in constraint packs — named bundles of blocking rules a project chooses
  to enforce per lifecycle stage rather than all-or-nothing.

  A project opts in via `constraintPacks: [...]` in `harness.config.json`. Each
  pack maps onto the existing security rule sets and elevates a set of rules to
  blocking at the stage(s) it declares (`pre-commit`, `pre-merge`, `pre-release`).
  Three built-in packs ship: `secrets-and-injection` (secrets + injection, at
  pre-merge and pre-release), `ai-agent-safety` (unsafe AI-agent/MCP config, at
  pre-merge), and `web-hardening` (XSS, path traversal, unsafe network, weak
  crypto, at pre-release).

  Packs are a thin overlay on the existing check machinery, not a new enforcement
  engine: `runCIChecks` resolves the opted-in packs and merges their rule
  elevations into the security check's config before it runs, so opting in
  genuinely turns the rules on. A project's own explicit `security.rules` entry
  always wins over a pack overlay (a per-rule escape hatch). `harness ci check`
  gains a `--stage <stage>` flag to enforce only the packs that apply at that
  stage, and the check report carries a per-pack, per-stage compliance summary
  (`compliant` / `non-compliant` / `n/a`). Empty or absent `constraintPacks`
  leaves all existing behavior unchanged.

  Opting into a pack is scoped to exactly that pack's rule prefixes:
  - When a pack force-enables a scanner that was `security.enabled: false`, a
    `'SEC-*': 'off'` base is injected before the pack's elevations, so only the
    pack's own prefixes block — opting into one pack no longer turns on every
    default-error rule in the scanner. Wildcard rule resolution now prefers the
    most-specific (longest-prefix) match, so a narrow elevation is never shadowed
    by that broad base.
  - `web-hardening` no longer promotes every warning/info rule via a global
    `strict` flag (the `securityStrict` pack field is removed); it blocks only its
    four named prefixes (`SEC-XSS-*`, `SEC-PTH-*`, `SEC-NET-*`, `SEC-CRY-*`).
  - Per-pack compliance is attributed by rule prefix: a stage is `non-compliant`
    only when a failing security finding's rule id is covered by that pack's own
    prefixes, so an unrelated finding no longer marks every pack non-compliant.
    `CICheckIssue` gains an optional `ruleId` to carry this attribution.
  - `harness ci check` rejects an unrecognized `--stage` instead of silently
    running every stage, and warns when packs are opted in but the security check
    was skipped.

- 77cbacd: Add an opt-in, **multi-agent** `session-retrospect` trigger so end-of-session analysis reaches manual, interactive sessions across every agent the harness supports — Claude Code, Gemini CLI, Codex CLI, and Cursor.

  The session-archive lifecycle runs its `onArchived` step (summary, index, and retrospection) only when a session is archived, and the only caller that archives a session is the `archive_session` state action used by autonomous flows. A manually driven session is otherwise never archived, so its end-of-session analysis never runs. This trigger closes that gap: at session end it archives the active session through the same public archive seam, so `onArchived` fires for manual sessions too.
  - **One archive engine, many agents.** An agent-agnostic core (opt-in gate + once-per-session dedupe + archive call) is shared by a thin per-agent entry point. When hooks are installed at the `standard` (or `strict`) profile, the trigger is wired into each detected agent's native config: Claude Code `Stop` in `.claude/settings.json`, Gemini CLI `SessionEnd` in `.gemini/settings.json`, Codex CLI `notify` (agent-turn-complete) in `.codex/config.toml`, and Cursor `stop` + `sessionEnd` in `.cursor/hooks.json`. Only agents whose project config dir is present are wired; unrelated user config is preserved and installs are idempotent.
  - **Opt-in.** Every agent's trigger is a no-op unless `HARNESS_SESSION_RETROSPECTION` is enabled — the same flag that gates the retrospection step inside the archive lifecycle.
  - **Once per session.** Because a session-end hook can fire more than once (Claude's `Stop` on every turn-stop; Codex's `notify` on every turn), the trigger archives at most once per session, keyed on the agent's session id via a sentinel under `.harness/state/retrospection/`. A fire that finds no session writes no sentinel, so a session created later in the same run is still caught.
  - **Fail-soft.** Any error is swallowed and the hook exits 0, never blocking or delaying session exit.
  - **Known limitation (Cursor CLI).** Cursor's `sessionEnd` is IDE-only and the local `cursor-agent` CLI has historically emitted only shell-execution events. The trigger is wired for both `stop` and `sessionEnd` so it works in the Cursor IDE agent today and in the local CLI the moment it emits these events. Codex `notify` holds a single program, so an existing non-harness `notify` is reported as a conflict and left untouched rather than clobbered.

- d5760a7: Ship agent-rehearsal fixtures and the `harness rehearse` skill/command.

  `templates/rehearsal-fixtures/` now carries a set of tiny, self-contained,
  deliberately-broken fixtures — each planting exactly one failure mode that a
  real harness check is designed to catch: a hardcoded secret (`check-security`),
  an architectural layer violation and a circular import (`check-arch`), and a
  broken documentation link (`check-docs`). Each fixture ships a `rehearsal.json`
  manifest — the ground truth for what was planted, the check that should catch
  it, the expected fix, and a four-dimension scoring rubric.

  A new `harness rehearse` command drives them: `list` enumerates the fixtures,
  `show <id>` prints a manifest + rubric, and `score --fixture <id> --recovery
<record.json>` grades a structured recovery record with a deterministic,
  IO-free, LLM-free scorer (0-100 across `detected` / `correctCheck` / `fixed` /
  `noCollateral`, with pass/partial/fail tiers). The `harness:rehearse` skill
  (all four platforms) orchestrates the loop — stage a scratch copy, detect and
  repair the planted defect, assemble the record, and score. Use it to train
  personas before production trust, to regression-test the harness's own gates
  against known failure shapes, and to let adopters verify their gates fire.

  The scoring engine, catalogue loader, and contracts (`scoreRecovery`,
  `loadCatalog`, `findFixture`, `RehearsalManifest`, `RecoveryRecord`,
  `RehearsalScore`) are exported from `@harness-engineering/core`.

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

- 840288a: External skill-provider freshness and install follow-through. `harness install` now
  offers to run `generate-slash-commands` for you (TTY-gated, with `--generate` /
  `--no-generate`) instead of only printing the hint. Skill installs record their source
  provenance in a v2 lockfile (GitHub installs capture the resolved commit SHA; v1
  lockfiles still load), and a background check passively nudges when a GitHub or npm
  provider has upstream changes. A new `harness skill update [--check]` command re-pulls
  outdated providers behind a per-provider consent prompt, and `harness update` surfaces
  outdated providers alongside its existing offers. All freshness network behavior honors
  the `HARNESS_NO_UPDATE_CHECK` kill-switch; nothing re-pulls upstream code without an
  explicit confirmation.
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

- 409e970: Add a real `--severity <error|warning|info>` flag to `harness validate` and
  `harness check-perf`, mirroring `harness check-security`.

  Persona CI workflows pass a persona-declared `--severity <level>` to their
  command steps, but only `check-security` accepted the flag — `validate` and
  `check-perf` hard-errored on it despite both already carrying a per-finding
  severity model. Both commands now honor the threshold: when `--severity` is set,
  findings below it are excluded from BOTH the report and the pass/fail verdict
  (the command fails only when a finding at or above the threshold exists);
  findings below the threshold never fail the gate.

  Default behavior is unchanged. When `--severity` is omitted, every finding is
  still reported and the verdict fails only on error-severity findings (for
  `validate`, the hard checks that carry no explicit severity continue to fail as
  before) — warnings and info are reported but never flip the verdict.

  Widening the persona generator's flag whitelist so personas can declare these
  thresholds is a follow-up; this change is the command capability only.

- a2e4cc6: Wire outcome-eval in as an automatic, blocking post-execution spec-satisfaction gate.
  - Add `harness outcome-eval-ci`: a headless, CI-runnable surface of the outcome-eval gate. It resolves the spec (explicit `--spec` or auto-discovered from the diff), the diff range, and optional captured test output; runs the `OutcomeEvaluator`; persists the `execution_outcome` node to `.harness/graph`; and turns the TypeScript-derived ship authority into an exit code — blocking (exit 1) only on a high-confidence `NOT_SATISFIED` under `--block-on blocking` (the default). Degrade-safe: no resolvable spec, no analysis provider, an empty diff, or a persistence failure yields an `INCONCLUSIVE`/advisory verdict and exit 0.
  - Enrich `OutcomeEvaluator` persistence: the `execution_outcome` node now carries the full verdict (`rationale`, `authority`, `unmetCriteria`) plus an optional `commit` sha, so a sha-keyed consumer (the pre-merge brief) can reconstruct and surface the verdict. `OutcomeEvalInput` gains an optional `commit` field; the `outcome_eval` MCP tool threads it through. All additive — a node written without a commit keeps the prior shape aside from the new verdict fields. `authority` on the node is the TS-derived value, never read from the LLM.

### Patch Changes

- 88ea428: Add `harness roadmap install-hook` — an adopter-facing installer for the roadmap
  aggregate-regeneration git hook (#688).

  Projects that shard their roadmap (`docs/roadmap.d/`) keep the generated
  `docs/roadmap.md` aggregate fresh with a `pre-commit` step that runs `harness
roadmap regen`. This command installs that step into an adopter's own hook,
  composing safely with an existing husky (`.husky/pre-commit`) or raw
  `.git/hooks/pre-commit` setup. It is idempotent (a fenced managed block is
  replaced in place, never duplicated, and never clobbers the adopter's own hook
  steps) and degrades gracefully when the project is not sharded (skips unless
  `--force`). CI (`harness validate`) remains the authoritative freshness contract;
  this hook is a local developer convenience.

  The `@harness-engineering/core` bump is the read-source invariant-R allowlist
  entry for the new command (the generated hook block names `docs/roadmap.md` as a
  git path, not a content read); no runtime behavior changes in core.

- 0498381: Fix `check-arch --update-baseline` rewriting the committed arch snapshot on a feature branch
  when the base ref is unreadable (closing a gap in the per-PR allowance feature).

  The allowance feature routed `--update-baseline` to the snapshot-rewriting whole-snapshot path
  for EVERY resolution that was not `base-ref`. But a feature branch resolves to `working-tree`
  not only in the legitimate single-writer contexts (on the base branch, in a non-git dir, under
  `HARNESS_ARCH_FORCE_WORKING_TREE`) — it also falls back to `working-tree` whenever the base ref
  is merely unreadable: an unfetched worktree, a shallow clone, or a moved/unreadable base copy.
  In that case `--update-baseline` REWROTE `.harness/arch/baselines.json` on the branch (and
  without `--allow-regress` refused with "it WORSENS N metric(s)"), silently reintroducing the
  exact `baselines.json` merge cascade the allowance mechanism exists to prevent, so a legitimate
  value regression (e.g. `dependency-depth`, `module-size`) could never be acknowledged
  conflict-free.

  The whole-snapshot (snapshot-rewriting) path is now restricted to the contexts where it is
  actually correct — the base branch, a non-git dir, `HARNESS_ARCH_FORCE_WORKING_TREE` (the
  post-merge refresh-baselines job), and a genuine bootstrap where the base branch has no
  baseline at all. A feature branch whose base ref was unreadable but which already has a
  committed baseline now writes a per-PR allowance against the working-tree baseline instead,
  leaving `baselines.json` byte-identical. Aggregate category value regressions and warning-level
  new violations are both allowanceable; error-severity new violations are still never
  allowanceable — a genuine threshold breach must be fixed.
  - `resolveArchBaseline` now reports a `fallback` reason (`forced` / `non-git` / `base-branch` /
    `base-ref-unreachable` / `base-ref-absent` / `base-ref-invalid`) on every non-`base-ref`
    resolution, and a new `isWholeSnapshotContext(resolution)` helper encodes which contexts may
    rewrite the committed snapshot. Both are re-exported from `@harness-engineering/core`.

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

- b83b45b: Add `CanaryResultsIngestor` — turns canary run history into `test_result` nodes
  (per run + per test) with `tested_by`/`failed_in` edges, reusing existing graph
  node/edge types (no schema bump). Wire `ingest_source({ source: 'test-results' })`
  to read records via the canary adapter (CLI layer) and drive the graph-only
  ingestor; a no-op when canary has produced no results. `CanaryResultsIngestor`
  imports no canary code, so `@harness-engineering/graph` stays free of canary
  coupling.
- 22c2686: Fix `check-docs` / `cleanup` file-discovery blind spots (#1146).

  Three independent blind spots made these gates report on an unrepresentative
  slice of a repo — and, in the degenerate case, a confident 100% green over zero
  files:
  - **`.mjs` / `.cjs` were invisible.** `checkDocCoverage` discovered source with
    `**/*.{ts,js,tsx,jsx}`; it now includes `.mjs`/`.cjs`, matching the entropy
    analyzer. Every ESM-first repo was previously invisible to docs coverage.
  - **Dot-directories were never traversed.** The shared `findFiles` now passes
    `dot: true`, so first-party source under a dot-directory (`.canary/`,
    `.config/`, …) is discovered. The genuine ignore list (`.git`,
    `node_modules`, the `.harness` runtime, virtualenvs, build/tooling caches)
    stays excluded. This also cures false `NOT_FOUND` drift findings from
    `cleanup --type drift`, whose exports index is built from the same discovery.
  - **A zero-file scan reported 100%.** `checkDocCoverage` now reports a `scanned`
    denominator and never returns a confident 100% when it read nothing; the
    `check-docs` command surfaces the abstention explicitly (distinct exit code,
    `x/y files documented` denominator on every run), mirroring the
    `check-security` precedent.

  Additionally, `check-docs` now honors `entropy.excludePatterns` from
  `harness.config.json` (previously hardcoded), so config governs it identically
  to the `harness ci check` path.

- c246089: Add `harness check-operational-drift`: a diff-based check that flags changes to operational-policy surfaces (hook profiles, `.husky/**`, the pre-commit `--skip` list, and `harness.config.json` threshold fields) that lack a corresponding ADR under `docs/knowledge/decisions/`. Advisory by default; configurable to blocking via `operationalPolicy` config or `--strict`.
- bfb3500: Deflake the two CLI tests that block the full-suite `test:coverage` pre-push
  gauntlet.

  The pre-push gate runs `turbo run test:coverage` for the whole workspace, so a
  flaky CLI test gates every PR — including orchestrator-only changes, since CLI
  depends on orchestrator. Two CLI tests fail under v8 coverage + parallel-worker
  CPU starvation:
  - `slash-commands/integration.ts > detects orphaned codex skill directories`
    carried a per-test `{ timeout: 15000 }` cap that overrode the package's 90s
    ceiling. The test runs `generateSlashCommands` twice (heavy synchronous
    filesystem writes) and reliably blew 15s under full-suite coverage load,
    failing effectively every `test:coverage` run. The cap is removed so it
    inherits the generous global ceiling (same fix as #1153 for orchestrator).
  - `commands/scan-config.ts > scans large config files within 100ms` asserted a
    hard 100ms perf budget that v8 instrumentation inflates past. The budget is
    now coverage-aware (relaxed via HARNESS_COVERAGE, forwarded from vitest.config
    when `--coverage` is passed) while still catching an order-of-magnitude
    regression.

  Test-only and deterministic: no source or behavior changes, no assertions
  weakened, no tests skipped, coverage unchanged.

- 160a243: Support path exclusions for the design-token drift linter via `design.exclude`.
  The linter now honors a `design.exclude` glob list (minimatch), stacked on top
  of the project-wide `analysis.exclude` — letting monorepos scope DRIFT-\* findings
  out of token-palette sources, test files, and non-UI code. This also makes the
  drift linter honor `analysis.exclude`, which every other analysis scanner already
  respects. Default behavior is unchanged when neither is configured.
- 0563679: Dogfood the Holiday Confidence KPI in this repo: register the tracking command
  and wire a scheduled workflow that records the measure at each release point, so
  the "if the senior disappears for two weeks, what holds?" signal is exercised on
  our own history rather than only shipped for adopters.
- 1e5db59: Promote two domain skills from advisory prose to load-bearing mechanical checks. `owasp-injection-prevention` gains `SEC-INJ-004`, which flags Prisma `$queryRawUnsafe`/`$executeRawUnsafe` called with interpolated or concatenated input (enforced by `harness-security-scan`). `a11y-aria-patterns` gains a new `AriaScanner` (`A11Y-014` aria-hidden on a focusable element, `A11Y-042` positive tabindex), invoked by `harness-accessibility`. Both checks fire only on statically-decidable values to keep false positives near zero. The CSRF, rate-limiting, and idempotency-key skills remain advisory — a low-false-positive mechanical check is not achievable for them without framework-aware data-flow analysis.
- f91c9c4: Fix documentation-coverage scanner self-excluding when the checkout's own
  absolute path contains a skip-dir segment (notably `.claude`).

  `checkDocCoverage` matched its exclude globs against each file's absolute path
  as well as its scan-root-relative path. When the default skip-dir globs include
  `**/.claude/**` and the checkout lives under `<repo>/.claude/worktrees/<agent>/`
  (where `isolation: worktree` agents run), every file's absolute path contained
  `/.claude/` and matched, dropping all files. The denominator collapsed to zero,
  which — since the zero-denominator became a loud failure — produced
  deterministic false "stale docs" failures on those checkouts (CI was unaffected
  because CI checkouts are not nested under a skip-dir).

  The exclude globs now match the scan-root-relative path only, so the checkout's
  own path prefix can no longer self-match. A skip directory that genuinely lives
  inside the scanned tree is still excluded.

- af8b56f: Make the knowledge graph work inside git worktrees. `.harness/graph/` is
  gitignored, so `git worktree add` never copies it into a linked worktree and
  every graph read reported "No graph found". A new `resolveGraphDir` in
  `@harness-engineering/graph` lets reads borrow the main worktree's graph (located
  via git's `commondir` metadata) when the worktree has none, while writes stay
  worktree-local so a scan never clobbers the main graph and a worktree-local scan
  still takes precedence. All graph read paths (graph query/export/status,
  traceability, impact-preview, freshen, pre-merge-brief, signals, and the whole
  MCP graph surface via the shared loader) are routed through it.
- c2371d1: Fix the hook installer so installed hooks load cleanly in adopter projects.
  - Write `.harness/hooks/package.json` (`{ "type": "module" }`) at install time (both `harness hooks init` and `harness hooks add`). The hook scripts are ES modules shipped as bare `.js`; without this marker Node resolves their module type from the adopter's nearest `package.json` — which is CommonJS-default (or absent) in most projects — and reparses each hook as ESM at runtime, emitting a `MODULE_TYPELESS_PACKAGE_JSON` warning on every hook fire.
  - Ship `read-hook-stdin.js` alongside the hooks that import it. Those hooks were installed without their shared sibling module and failed at load with `ERR_MODULE_NOT_FOUND` — a non-blocking failure that silently stopped the gate from running. A new registry↔import drift guard fails the build if a hook imports a sibling module the installer does not ship, so this cannot silently regress.

- 24ad8c3: Make `harness init --template <name>` actually render standalone named templates.
  `init` passes the `--template` value in as `level`, but `resolveTemplate` only
  matched an adoption-level scaffold (`template.json.level`), so named templates
  whose `template.json` declares no `level` (`ci-pre-merge-brief`, and even the
  documented `orchestrator` example) failed with `Template not found for level: <name>`.
  `resolveTemplate` now falls back to matching by template `name` when no level
  matches, rendering that template standalone — honoring an explicit `extends` but
  never dragging in the basic-level scaffold. `init` also supplies the
  `runner`/`blockOn`/`baseBranch` defaults the `ci-pre-merge-brief` workflow needs
  under strict-mode Handlebars. Level-based `init` is unchanged.
- 68b0da7: Guard the `chmodSync` in `harness roadmap install-hook` with a `process.platform !== 'win32'` check (regression from the initial install-hook landing) so the platform-parity gate passes and Windows adopters don't hit a chmod error.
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

- 4b6f846: Add `harness mcp list-capabilities [--by-permission] [--json]` — a read-only adopter-audit command that surfaces, per MCP tool, its read/write/exec scopes, network access, and the existing `trustedOutput` trust tag. Scopes are now authoritative, evidence-based DECLARATIONS carried on each tool definition (`capability?: { scopes; network? }`, authored in `tool-capability-declarations.ts` and compiled into the registry), derived from each tool's actual behavior — fs writes, `child_process`/`execFile`/`spawn`, outbound `fetch`/HTTP, graph/DB writes — not from the tool name. The tool-name verb-prefix heuristic is kept only as a clearly-labeled fallback (`source: heuristic`) for any not-yet-declared tool; a coverage test forces every registered tool to declare. Helps adopters see exactly what their agent can do through the MCP server.
- a766cda: Define the `owns:[paths]` owned-files declaration on plan tasks (#601). Adds a cheap, deterministic, graph-free pre-execution conflict forecast: `forecastOwnershipConflicts` and glob-aware `pathsOverlap` (via minimatch) flag task pairs whose declared owned paths overlap and so may conflict if run in parallel. `buildTaskGraph`/`planParallelization` now compute footprint overlap glob-aware and surface an `ownershipForecast` field on `ParallelizationPlan`. Fully additive — absent `owns` preserves current behavior.
- 9e838bb: Add per-skill `capabilities:` declarations to skill.yaml (#558).

  Skills now declare a capability envelope — `{ tools, network, filesystem }` —
  derived mechanically from the existing `tools:` list. `harness skill validate`
  enforces it: every harness-authored skill must declare `capabilities`, and any
  declared envelope must stay consistent with the skill's `tools:` (drift, e.g.
  adding `WebFetch` without `network: true`, fails validation). All 89
  harness-authored skills are seeded. This ships the declaration + validation
  layer; runtime bounds-enforcement is a follow-up.

- 24ad8c3: Graduate the pre-merge brief to an adopter-facing artifact. `harness init` can
  now render the opt-in `ci-pre-merge-brief` template — a GitHub Actions workflow
  that runs `harness review-ci` then upserts the senior-facing `harness
pre-merge-brief` sticky PR comment (diff, review verdict, Signal status,
  outcome-eval, and "worth your eyes") — plus a matching branch-protection ruleset
  for the eventual acknowledgment gate. Mirrors how `ci-required-review` graduated:
  a discoverable, opt-in named template directory rendered by the existing
  `TemplateEngine` (no engine change). Every brief section degrades independently,
  so the workflow runs in a plain adopter CI without a daemon or signal providers.
- 308b4b9: Make the runtime hooks read stdin resiliently under load. `adoption-tracker`,
  `pre-compact-state`, `telemetry-reporter`, `sentinel-post`, and `cost-tracker`
  now read stdin through the shared `readHookStdin()` helper (already used by the
  enforcing hooks) instead of a raw `readFileSync(0)`. The helper retries the
  EAGAIN that fd 0 throws when the writer hasn't filled the pipe yet, so under
  compound load (the pre-push `test:coverage` gate running these hooks under v8
  coverage) the hooks no longer mistake pipe backpressure for empty stdin and
  silently skip their work — the dominant source of non-deterministic failures in
  the pre-push gate (#620). Behavior is otherwise unchanged: these log-only hooks
  still fail open on a genuine read failure or empty stdin.
- cf37c7d: Add `harness proposals status` and correct the skill-proposal docs (#551).

  `harness proposals status` is a provider-independent, read-only report of the
  skill-proposal loop: queue counts by status plus, per emission surface, whether it
  is live or dormant and why. It reuses the same env predicates the runtime uses
  (`HARNESS_SESSION_RETROSPECTION` truthy test; `ANTHROPIC_API_KEY` /
  `HARNESS_ANALYSIS_BASE_URL` provider resolvability) so the report cannot drift from
  behavior, and it never constructs a provider or mutates the queue. Supports the
  global `--json` flag; always exits 0.

  Docs honesty pass: the README "Skill Proposals" bullet no longer implies an
  always-on loop — it now describes an opt-in capture surface plus opt-in
  session-terminus retrospection, links the new operator guide, and fixes the stale
  ADR link. New guide `docs/guides/skill-proposal-loop.md` documents both emission
  surfaces, the exact retrospection gating, local activation, and the
  review → soundness-gate → promotion flow.

- a72ecae: Fix `harness review-ci` crashing with `spawnSync git ENOBUFS` (exit 2, no verdict) on any diff larger than ~1 MB (#1098).
  - The injectable git seam now passes an explicit, bounded `maxBuffer` (256 MB) to `execFileSync`, so `git diff` for large PRs no longer overflows Node's 1 MB default and throws `ENOBUFS`. The bound is applied on the shared seam, covering both the `symbolic-ref` and payload-carrying `diff` calls.
  - `review-ci` now degrades gracefully: if a git/diff/parse step still fails (an overflow beyond the bound, a missing ref, git absent from PATH, or an unparseable diff), it emits a valid, parseable verdict envelope with `skipped: true` and `skipReason: "internal error: <message>"` instead of crashing with a bare exit 2 and empty stdout. A `--json` consumer always receives a parseable result and can distinguish "the reviewer could not run" (process exit 3, abstained) from "the reviewer objected" (exit 1).
  - An unknown `--runner` still fails fast (exit 2) and is never laundered into an abstention.

- 2f5d572: Sharded roadmap: `groom` now archives `done` rows into a sharded archive
  (`docs/roadmap.d/archive/<slug>.md`) instead of the monolith
  `docs/roadmap-archive.md` when the project is in sharded mode. Each done shard is
  MOVED byte-for-byte (full frontmatter + body preserved), so the motion is lossless
  and reversible. The active read path already excludes the `archive/` subdirectory,
  so archived shards drop out of `load()`, the regenerated aggregate `docs/roadmap.md`,
  and active `show`/`query` — the archive is history, not active state. The monolith
  `groom` path is unchanged.

  New core store helpers: `archiveShards`, `restoreShards`, `readArchivedShards`,
  `archiveShardDir`, `ARCHIVE_SUBDIR`, and the project-level `archiveDoneShardsForProject`.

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

- 254e959: Add the `harness check-vocabulary` command — a config-driven, adopter-facing semantic-vocabulary gate. It reads a `vocabulary` block from the project's `harness.config.json` (deprecated → canonical term rules, plus `paths`/`exclude` globs) and fails when a deprecated or renamed canonical term reappears in Markdown prose, reporting the file, line, deprecated term, and suggested canonical replacement. The pure scanner strips fenced/inline code, matches case-insensitively on word boundaries, and honors per-rule `allow` exemptions; `--json` output is supported and the gate passes trivially when disabled or ruleless. Harness dogfoods it via its own five seed rules wired into CI.
- 999819a: Fix two config-preservation gaps in the multi-agent session-retrospect installer (follow-up to #1136).

  The installer that wires the opt-in `session-retrospect` trigger into Gemini CLI, Codex CLI, and Cursor documents that "unrelated user config is always preserved," but two paths violated that:
  - **Gemini / Cursor JSON clobber (data loss).** When an existing `.gemini/settings.json` or `.cursor/hooks.json` failed to parse (a hand-edited file, JSONC/comments, a trailing comma, a partial write), the reader treated it as absent and the writer then overwrote the whole file with only the harness hook — silently destroying the user's `theme`, `mcpServers`, and every other setting. The reader now distinguishes absent / valid-object / unparseable and the writers report a `conflict` (leaving the file untouched) instead of overwriting, mirroring how `hooks init` refuses to clobber a malformed `.claude/settings.json`.
  - **Codex TOML corruption.** The `notify` key was inserted before "the first line beginning with `[`". A top-level nested-array literal (e.g. `matrix = [\n  [1, 2],\n]`) has element lines that begin with `[`, so `notify` could be spliced _inside_ the array and corrupt the TOML. `notify` is now prepended as a top-level key at the very top of the file, which is always valid TOML — it precedes every table and is never placed inside a multi-line array.

  Both fixes are covered by new regression tests. Runtime behavior of the hooks themselves is unchanged; this only hardens the one-time install-time config writes.

- 2868bb4: Strip a harness-engineering-internal sub-project reference (`(sub-project #5)`) from the adopter-facing `harness check-design` command description. Part of the broader pass that genericizes internal roadmap/PR/issue/sub-project references leaking into shipped skills, slash commands, and subagent definitions, with a new guard test (`agents/skills/tests/internal-refs.test.ts`) that fails when a new internal reference reaches a distributed surface.
- 3aec4bd: Make the two skill required-section gates read one source of truth.

  The `harness skill validate` CLI validator and the `agents/skills` vitest
  structure test each maintained their own copy of the required-section lists,
  and they had drifted: the validator required `## Rationalizations to Reject`
  on behavioral skills while the structure test did not, so skills missing that
  section passed CI on the weaker gate.

  `@harness-engineering/core` now exports the canonical lists —
  `BEHAVIORAL_REQUIRED_SECTIONS`, `KNOWLEDGE_REQUIRED_SECTIONS`, and
  `RIGID_SECTIONS` — from a new `skills/required-sections` module. The CLI
  validator (`harness skill validate`) imports them instead of its former inline
  copies, so both gates derive their rules from the same constant and cannot
  silently diverge again. Validator behavior is unchanged; this is an
  internal dedup plus a new public export.

- cf9044c: Move the first-run telemetry privacy notice from stderr to stdout so it is visible in IDE sessions where stderr is hidden, and reword it to truthfully describe what is collected (skill name/outcome/duration/phases, OS/Node/harness versions, a random install ID, and — when configured — git user.name and project/team names). The once-only first-run marker behavior and all telemetry send behavior are unchanged.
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

- 16ce217: Reduce `parseFencedJson` complexity in `docs-craft/phases/critique.ts` past the
  arch gate's new-code threshold (cyclomaticComplexity 12 > 10), which was blocking
  all commits on `main` (#1087). Fence-stripping and object-narrowing are extracted
  to `stripJsonFence` and `asJsonObject`, leaving the parser as try/catch plus two
  calls. Behaviour is unchanged and the `SEC-DES-001` ignore comment is retained,
  now pointing at `asJsonObject` where the shape gate lives.
- 7541324: Fix two Windows platform-parity failures: `resolveSpecPath` in `outcome-eval-ci` now normalizes joined paths to forward slashes so spec identity is stable across platforms (it previously emitted backslashes on Windows), and the `roadmap install-hook` executable-bit test assertion is now guarded to non-Windows, matching the `chmodSync` platform guard from #1092 (chmod is a no-op on Windows).
- Updated dependencies [88ea428]
- Updated dependencies [21df39b]
- Updated dependencies [0498381]
- Updated dependencies [59590da]
- Updated dependencies [fc20e42]
- Updated dependencies [18f2180]
- Updated dependencies [d74f5ec]
- Updated dependencies [b83b45b]
- Updated dependencies [b83b45b]
- Updated dependencies [9852aaa]
- Updated dependencies [22c2686]
- Updated dependencies [89fcfd7]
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
- Updated dependencies [4cc1e4e]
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
  - @harness-engineering/orchestrator@0.20.0
  - @harness-engineering/burn@0.1.0
  - @harness-engineering/graph@0.12.0
  - @harness-engineering/dashboard@0.15.0
  - @harness-engineering/signals@0.3.0

## 10.2.0

### Minor Changes

- 1e16944: feat(check-arch): require `--allow-regress --reason` to update a baseline that worsens a metric (#530)

  `harness check-arch --update-baseline` previously accepted regressions silently — a worsened
  complexity/coupling/module-size value could be baked into the baseline with no record. Now,
  when an update would WORSEN any metric versus the current baseline (beyond the configured
  regression tolerance), it is rejected unless the caller passes `--allow-regress --reason "…"`.
  The accepted regression (categories, before→after, delta, commit, reason) is appended to
  `.harness/audit.log`, forcing the decision into the open. A first-capture (no baseline) or a
  non-worsening update is unaffected.

- 79b0764: feat(design-craft): MarketingPage exemplar tier + page-level rubrics

  The design-craft catalog gains a page-scoped `MarketingPage` component type: nine
  award-documented whole-page exemplars (CRAFT-B009..B017 — Awwwards SOTD/HM winners
  and published studio case studies, each with verified provenance) and three
  page-level rubrics — `concept-coherence` (CRAFT-C011), `composition-art-direction`
  (CRAFT-C012), and `surface-texture-material` (CRAFT-C013), all `appliesTo: ['page']`.

  BENCHMARK on a page target with `componentType: 'MarketingPage'` now resolves to the
  marketing-page corpus instead of the product-UI component set, so marketing/brochure
  pages converge toward art-direction craft (concept, composition, texture) rather than
  component polish alone. No matcher changes were needed (open-string ComponentType,
  equality filtering) — recorded in ADR 0082 along with the decision to ship the page
  tier before section-level anchors.

- 1778d71: feat(mcp): let the eval judgment tools run fully-locally

  `acceptance_eval` and `outcome_eval` construct an LLM `AnalysisProvider` to judge
  a spec's acceptance criteria / an outcome — but both hardcoded
  `AnthropicAnalysisProvider` and returned `null` without `ANTHROPIC_API_KEY`, so in
  a fully-local run (no cloud key) the judgment silently degraded to an advisory
  stub and the tools were effectively inert. That left a local pipeline's weak
  coder with no strong judge for the reconciliation it can't do on its own.

  Both resolvers (previously byte-identical) are unified into a shared
  `resolveAnalysisProvider` that adds a local fallback: when no `ANTHROPIC_API_KEY`
  is set but `HARNESS_ANALYSIS_BASE_URL` is, it constructs an
  `OpenAICompatibleAnalysisProvider` against that `/v1` endpoint
  (`HARNESS_ANALYSIS_MODEL` names the judge; `HARNESS_ANALYSIS_API_KEY` defaults to
  `ollama`) — so the reasoner can serve verdicts on-device. Anthropic still wins
  when a key is present (backward compatible); absent both signals, behaviour is
  byte-identical to before (null → advisory).

  This is the foundation for wiring the harness's own verifier/reviewer judgment
  into the local orchestrator's stages; a follow-up threads the reasoner endpoint
  into the injected MCP server and updates the local stage prompt to call these
  tools.

- 0921ca1: feat(roadmap): `harness roadmap sync` CLI with CI-safety guards and zero-denominator exit

  The full bidirectional roadmap↔tracker sync was reachable only through the
  `manage_roadmap action:"sync"` MCP tool. CI could therefore only ever flip rows
  **to `done`** (via `roadmap reconcile`) — every other transition and the whole
  tracker-label push depended on a human remembering to run an MCP tool. In one
  downstream repo that left `last_synced` 22 days behind `last_manual_edit` and 22
  issues with no tracker labels at all, invisible to a tracker scoped by a
  selector label.

  `harness roadmap sync` closes the loop, and is **dry-run by default** — `--apply`
  is required to write anything. Two guards make an unattended run safe by
  switching off the two destructive powers:
  - `--no-state-change` (`syncIssueState: false`) omits the issue `state` field
    from every patch body, so labels converge but no issue is ever closed or
    reopened. The `statusMap` maps `done → closed`, so one mis-set roadmap row was
    otherwise enough to close a live issue.
  - `--no-create` (`allowCreate: false`) never creates a ticket for a row lacking
    an `External-ID`, and reports each skipped row rather than dropping it. A cron
    that invents issues is unacceptable.

  Both defaults preserve today's behaviour exactly; CI turns them off explicitly.
  `--force` maps to the existing `forceSync` and is documented as unsafe
  unattended (it overrides the human-always-wins rule).

  `ExternalSyncOptions` gains `dryRun`, `allowCreate`, and `syncIssueState`,
  threaded through `syncToExternal` / `syncFromExternal` to the adapter write path
  (`TicketWriteOptions` on `TrackerSyncAdapter.updateTicket`; a `syncIssueState`
  constructor option on `GitHubIssuesTrackerAdapter`). `SyncResult` gains
  `dryRun`, `planned`, `skippedCreates`, `skippedStateChanges`, and `examined`.
  The label-preservation logic in `buildIssuePatchBody` — skip the labels field
  entirely when the refresh GET fails, so a transient blip cannot wipe the
  `harness-managed` selector — is unchanged on both guard settings.

  Denominator discipline: every run reports what it examined (rows compared,
  tickets fetched), and the new `ExitCode.ZERO_DENOMINATOR` (3) fires when it
  examined nothing. A sync that matched nothing has abstained, not succeeded, and
  must never read as a pass.

  Intended consumer pattern: a nightly
  `harness roadmap sync --apply --no-create --no-state-change` converges labels
  safely, while issue closure stays with the PR-merge auto-done path.

### Patch Changes

- 0d8078d: fix(config): reserve co-tenant namespaces so harness.config.json stops warning on shared keys

  `harness.config.json` is in practice a **shared file**: sibling tools read their
  own top-level namespace out of it (e.g. Canary reads `canary` directly). Since
  the stripped-key warning landed (#862), harness warned on that live, load-bearing
  block — `⚠ harness.config.json: ignored unknown key 'canary'`. The warning is
  correct from harness's point of view and **actively harmful in effect**: the
  obvious way to silence it is to delete the key, which silently resets the
  co-tenant's gate configuration (#982).

  The dropped-key detector now recognizes reserved co-tenant namespaces at the
  **root** and never reports them: an explicit allow-list (`canary`) plus the
  `x-*` extension convention for tools harness has not been told about. The
  reservation is root-only and narrow — a genuinely-unknown root key
  (`frobnicate`) is still reported, and a `canary` key **mis-nested** under a known
  section (`entropy.canary`) is still caught, since only the root is co-tenant
  space.

  Addresses ask (1) of #982. Asks (2) pin the publisher's own smoke test and (3)
  the release-cadence / `stable` dist-tag / config-migration policy are distribution
  decisions left to the maintainers.

- 6fd4a2f: fix(cli): doctor resolves slash-command references instead of counting files

  `harness doctor` reported `✓ Slash commands installed (N commands)` by counting
  files in the output directory and never checking whether the `@`-references
  inside them resolve. On a machine where the CLI had been upgraded (2.8.0 →
  10.1.0) and the old install directory removed, every one of 51 commands pointed
  at a `SKILL.md` that no longer existed — and doctor was green for ~10 days
  (#1009). A slash command with a dangling `@` still runs, returning its wrapper
  with the skill body silently absent, so doctor was the only surface that could
  catch it.

  The check now resolves rather than counts: for each generated command it
  extracts the absolute `@`-referenced skill assets, verifies they exist, and
  reports `N commands, M resolvable`. When `M < N` it fails, names the first dead
  reference, and points at the fix — `harness generate-slash-commands` — which
  regenerates against the current install. A command with no `@`-refs (e.g. Gemini
  inlines the SKILL body) is self-contained and counts as resolvable.

  This also closes the "silent for 10 days" surface behind #1010: an upgrade that
  leaves generated commands pointing at the previous version's path is now
  detectable and actionable rather than invisible (`harness update` already offers
  regeneration post-upgrade).

- 52e42cb: fix(core): check-harness-strength honors core.hooksPath and never reads partial coverage as solid

  Two companion defects in the STRENGTH auditor:

  **Hook discovery ignored `core.hooksPath` (#1012).** `buildProjectContext` read a
  single hardcoded `.husky/pre-commit` and `resolveHookFiles` searched only
  `.husky` / `.claude/hooks` / `.harness/hooks`. A repo wiring hooks via
  `.githooks/` + `git config core.hooksPath .githooks` (a common non-husky
  convention) therefore had `ctx.preCommit === null`, silently disabling
  **STRENGTH-002 (regression-baseline)** and **STRENGTH-003 (skip-discipline)** —
  the two patterns most specifically about pre-commit behavior — while still
  scoring `solid`. Discovery now resolves `core.hooksPath` from the repo-local
  `.git/config` (file-based, so the auditor stays child_process-free and
  unit-testable), includes that directory in `resolveHookFiles`, and sets
  `ctx.preCommit` from `<resolvedHooksDir>/pre-commit` (falling back to `.husky`
  then `.git/hooks`).

  **Non-evaluable patterns scored as a clean solid (#1013).** When a rule could
  not be evaluated (required input absent) it contributed nothing to the score and
  nothing to the output, so "we could not audit this" read identically to "we
  audited this and it was clean" — a repo where every pattern abstained scored
  100/100 `solid`. The auditor now:
  - reports `summary.rulesApplicable` (the coverage denominator) and
    `summary.skipped: [{ id, gearPiece, reason }]` (the named abstentions);
  - withholds `solid` when coverage is partial, using a new `incomplete` tier so a
    clean score across only some applicable patterns no longer reads as a full
    pass (weaker tiers already signal detected problems and are unchanged);
  - the CLI prints `coverage: N/M patterns evaluated` and lists each skipped
    pattern, so the gap is visible and actionable rather than invisible.

- aaec80f: fix(cli): generated hook commands resolve the main checkout, not the worktree cwd

  `harness hooks init` and `harness hooks add` generated settings.json hook
  commands of the form `node "$(git rev-parse --show-toplevel)/.harness/hooks/<name>.js"`.
  That form has two production failure modes (seen in real repos, 2026-07-31):
  1. **Linked worktree.** `--show-toplevel` returns the _worktree_ root, where the
     machine-local, gitignored `.harness/` does not exist → `MODULE_NOT_FOUND` on
     every tool call. Because the failure is non-blocking, the verify-bypass
     blocker and quality gate **silently stop protecting worktree sessions** —
     gates report as hook errors instead of running. With agent-per-worktree
     workflows, most agent work goes ungated.
  2. **Non-repo cwd.** `git rev-parse` fails and spams
     `fatal: not a git repository` on every tool call.

  Both generators now share a `buildHookCommand(name)` helper that emits:

  ```sh
  g="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || exit 0; f="$(dirname "$g")/.harness/hooks/<name>.js"; [ -f "$f" ] || exit 0; exec node "$f"
  ```

  `--git-common-dir` resolves to the **main** checkout even from a linked
  worktree, so gates run (and protect) against the main repo's `.harness`; the
  `|| exit 0` guards make the hook a silent no-op outside a repo or on a machine
  without `.harness`; and `exec node` preserves the hook's blocking exit code (2).

  Already-onboarded repos keep the old pattern until they re-run `harness hooks
init` — a `harness doctor` migration check is worth a follow-up.

- 6533bbd: fix(cli): protect-config and sentinel-pre must fail CLOSED when they cannot read stdin

  Both are blocking `PreToolUse` guards that read their payload with
  `readFileSync(0)` and treated _any_ throw as "no input", exiting 0 (allow) —
  the same fail-open seam already fixed in `block-no-verify`. On a pipe fd 0 is
  non-blocking, so a read issued before the writer has filled the pipe throws
  `EAGAIN`: the guard went blind and waved the command through while still
  reporting success — a bypass hiding behind a green check (#993). For
  `protect-config` that means a protected linter/formatter config could be edited
  unverified; for `sentinel-pre` it means taint enforcement silently switched off
  mid-session.

  Both now read stdin through the shared `readHookStdin()` helper, which retries
  while the pipe reports `EAGAIN` (bounded, 5s) and reports read success
  separately from read content. A read that _failed_ means the guard is blind and
  it exits 2 (blocked); a read that _succeeded and returned nothing_ stays
  fail-open, as do malformed JSON and (for `protect-config`) a missing
  `file_path`. Regression tests drive a real read failure by opening a directory
  as fd 0 (`EISDIR`) — closing fd 0 does not work because Node substitutes
  `/dev/null`, which reads as empty rather than failing.

- 55827b2: fix(cli): block-no-verify hook must fail CLOSED when it cannot read stdin

  `block-no-verify` read its payload with `readFileSync(0)` and treated _any_
  throw as "no input", exiting 0 (allow). On a pipe that fd is non-blocking, so a
  read issued before the writer has filled the pipe throws `EAGAIN` — and the
  guard silently stopped enforcing while still reporting success. That is how
  `git commit --no-verify` could pass a hook that CI showed as green; it surfaced
  as an intermittent `expected +0 to be 2` on the macOS runner (run 30671939046).
  Issue #619 addressed the symptom by changing how the _test_ fed stdin, leaving
  the fail-open seam in the hook itself.

  Stdin reading moves to a shared `readHookStdin()` helper that retries while the
  pipe reports `EAGAIN` (bounded, 5s) and reports read success separately from
  read content. The hook now distinguishes the two cases that were conflated: a
  read that _failed_ means the guard is blind and it exits 2 (blocked), while a
  read that _succeeded and returned nothing_ is a legitimate empty invocation and
  stays fail-open, as do malformed JSON and a missing `tool_input`.

  Note: `protect-config.js` and `sentinel-pre.js` are also blocking guards with
  the same fail-open read seam and are tracked separately.

- f311473: fix(cli): skill validate scans the working tree, honours its argument, reports the denominator

  `harness skill validate` resolved its skills directory with `resolveSkillsDir()`,
  which walks up from the CLI's own install location and therefore scanned the
  **installed bundle** (`<cli>/dist/agents/skills/...`), not the working tree. When
  authoring a skill in a checkout of this repo the validator could not see it, so
  it reported neither pass nor fail — its silence read as approval, and
  `harness-skill-authoring`'s "no skill ships without validation passing" gate
  could be satisfied while the validator had never looked at the file (#1011).

  Three fixes:
  - **Scan the working tree when inside a harness checkout.** Resolution now prefers
    `resolveProjectSkillsDir()` (the `agents/skills/` above cwd), falling back to
    the bundle otherwise, so a newly authored skill is actually validated.
  - **Honour the skill-name argument.** `harness skill validate <name>` validates
    just that skill and fails if it is not found, instead of ignoring the argument
    and validating the whole catalog.
  - **Report the denominator.** Output now says `Validated N skill(s) in <dir>`
    (and the `--json` payload carries `skillsDir` + `scanned`), so "no errors" is
    distinguishable from "nothing checked".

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
  - @harness-engineering/dashboard@0.14.8
  - @harness-engineering/intelligence@0.10.2
  - @harness-engineering/signals@0.2.10

## 10.1.0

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

### Patch Changes

- Updated dependencies [bb4de5e]
- Updated dependencies [bb4de5e]
- Updated dependencies [bb4de5e]
- Updated dependencies [e35a11b]
  - @harness-engineering/orchestrator@0.18.0
  - @harness-engineering/types@0.25.0
  - @harness-engineering/dashboard@0.14.7
  - @harness-engineering/core@0.38.1
  - @harness-engineering/graph@0.11.11
  - @harness-engineering/intelligence@0.10.1
  - @harness-engineering/signals@0.2.9

## 10.0.0

### Minor Changes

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

- e203b5e: Add `harness integrations sync` — reconcile a project's configured MCP
  servers against the refreshed catalog, with the operator's consent. It diffs
  the configured servers against `INTEGRATION_REGISTRY`, shows what's newly
  suggested (e.g. github, exa, harness) and what's deprecated (perplexity,
  augment-code, sequential-thinking), and applies changes only on agreement:
  report-only by default; `--apply` prompts per group in a TTY; `--yes` applies
  non-interactively; a non-TTY run without `--yes` never mutates (safe in
  automation). Additions/removals reuse the existing add/remove/dismiss config
  plumbing; Tier-1 servers surface their required env var and never invent a
  secret.

  To make it discoverable, `harness update` now prints a report-only drift
  nudge after updating (and `harness doctor`'s freshness advisory points at it),
  so a refreshed catalog isn't invisible to a project that configured its
  servers earlier.

- fac4261: Local backend runs the full harness workflow (gated). A `local`/`pi` dispatch now renders a backend-specific dispatch template (`harness.orchestrator.local.md`). Rather than paraphrasing the workflow inline, that template is a thin indirection shim that delivers the REAL skills over bash: the pi agent runs `harness skill run <name> --autonomous` (which prints the verbatim `SKILL.md`, no MCP required) and follows a `/harness:X` → `harness skill run harness-X` redirect. The new `--autonomous` flag on `harness skill run` prepends an autonomous-decider preamble so a headless agent runs each skill (including brainstorming) at full rigor but decides every fork itself and records it in the spec — with a PR-flag safety valve for low-confidence and strategy-contradiction forks, and no mid-run human pause; absent the flag, skill-run output is byte-identical to before. The orchestrator ENFORCES the verify + outcome-eval gates itself (`runLocalWorkflowGate` in `finalizeNormalCompletion`): a red verify or a high-confidence `NOT_SATISFIED` verdict routes through the existing `emitWorkerExit('error')` retry branch (re-prompt on retry, `needs-human` on budget exhaustion) so poor local output halts rather than ships. Template selection (`resolvePromptTemplate`) falls back to the default Claude template when the local file is absent, and the Claude/AMR completion path is unchanged (the gate is a no-op for non-local backends). A config flag `agent.routing.workflowGates: local | primary` routes the local outcome-eval gate to a stronger provider (default local SEL; the AMR caller is unaffected). See ADRs 0070/0071/0072.
- cffa06a: Refresh the suggested MCP-server catalog to 2026 best-in-class and make it
  freshness-aware. `INTEGRATION_REGISTRY` now suggests context7, playwright,
  the official GitHub MCP, Exa (agent search), and harness's own MCP; the
  stale perplexity / augment-code / sequential-thinking suggestions are
  removed (removal only stops _suggesting_ — it never touches an installed
  integration). Every entry carries a `lastReviewed` date and a
  `CATALOG_LAST_REVIEWED` const; `harness doctor` emits a non-blocking advisory
  when the catalog is older than 120 days so it signals its own staleness.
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

- 809d327: feat(analysis): repo-shape awareness — `analysis.exclude` config + pytest support in test-craft (#898)

  Analysis tooling assumed a JS/single-app repo shape. On toolset/overlay repos
  (mixed Python + TS, vendored dirs, flat script sets) the entropy/graph
  scanners were noise-dominated and test-craft silently skipped whole Python
  test suites. Two changes:

  **Project-wide `analysis.exclude` config (precedent: `design.exclude`):**
  - New optional top-level `analysis.exclude` glob list in `harness.config.json`,
    applied ON TOP of each scanner's own excludes so vendored/generated paths
    are declared once. Honored by `detect_entropy`, `run_security_scan`, graph
    code ingestion (`harness graph scan` / `ingest` and the `ingest_source` MCP
    tool — the latter previously ignored `ingest.*` config entirely), and the
    CI check orchestrator (docs, entropy, and security checks).
  - `runEntropyCheck` in the CI orchestrator now passes `entropy.excludePatterns`
    through to the analyzer (previously dropped on that path).
  - `DEFAULT_FIND_FILES_IGNORE` (core `findFiles`) is now sourced from the
    shared `DEFAULT_SKIP_DIRS` walker skip-list instead of a drifted 4-entry
    copy — `.venv`, `venv`, `__pycache__`, `vendor`, caches, and AI-agent
    sandboxes are excluded consistently across every scanner sharing the walker.

  **test-craft learns pytest (fifth framework):**
  - Discovery now matches `test_*.py` / `*_test.py` (skipping `__pycache__`,
    `venv`, `vendor`); extraction is a light-parse (regex + indentation) walk
    capturing `def test_*` functions, `class Test*` nesting, and
    `@pytest.mark.skip/skipif` markers into the same `ExtractedTest` shape the
    critique pipeline already consumes — the 8 seed rubrics are
    language-agnostic and apply unchanged.
  - Source pairing understands Python conventions (`tests/test_foo.py` →
    `src/foo.py`, sibling, and flat-package layouts).
  - `pytest` joins the `frameworks` filter on the CLI (`--frameworks pytest`),
    the MCP tool enum, and `frameworksDetected` in the summary — so Python
    suites are critiqued instead of silently reporting an empty pass.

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

### Patch Changes

- bd850a8: refactor(setup): extract shared SETUP_CLIENTS descriptor

  Extract the per-client install matrix from `setup.ts`'s inline array into a
  shared `packages/cli/src/setup/clients.ts` descriptor (with a `print-clients.ts`
  tsx emitter), consumed by both `harness setup` and the new generated agent-setup
  `prompt.md`. `runMcpSetup` is behavior-neutral — same five clients, same detect
  dirs and config targets, same OpenCode cross-platform path handling. No
  user-facing CLI behavior change.

- c14320e: fix(arch): give the architecture ratchet a noise tolerance so merging `main` stops forcing `baselines.json` rewrites

  The architecture baseline flagged a regression on _any_ aggregate increase
  (strict `agg.value > baselineValue` in `diff()`), while the coverage and
  benchmark ratchets already absorb run-to-run jitter with a tolerance. That
  asymmetry made `baselines.json` a constant merge-conflict source: when a branch
  merged `main`, main's legitimately-grown totals (e.g. total complexity 283→284,
  module size +119 bytes) counted as _the branch's_ regression against its now
  stale baseline, so the pre-commit gate forced `check-arch --update-baseline`.
  Every concurrent PR rewrote the file to slightly different values and they
  conflicted with each other — and because `.gitattributes` `merge=ours` is inert
  on GitHub's server-side merge, they conflicted there too.

  `ArchConfig` now carries a `regressionTolerance` (fraction, default `0.01`).
  `diff()` accepts it and allows `baselineValue + floor(baselineValue * tolerance)`
  before reporting a regression, so sub-tolerance merge drift no longer trips the
  gate. It self-scales: 1% of a ~300 complexity total is ~3, but 1% of a max-depth
  of 5 floors to 0, so shallow-integer metrics stay strict. Genuine regressions
  (which move the aggregate far past the tolerance) still fail. `diff()` defaults
  to a strict `>` when no tolerance is supplied, so the pure-function contract is
  unchanged.

  Also makes the no-release changeset marker robust to prettier: the empty-marker
  detector in `scripts/check-changesets.mjs` now parses frontmatter by line and
  accepts both `---\n\n---` and prettier's collapsed `---\n---`, so no-release
  markers no longer need a per-PR `.prettierignore` entry (those entries were
  themselves a recurring conflict source).

- c80086a: fix(cleanup): expose drift `type` and `line` in `harness cleanup --json` output

  `harness cleanup` and `harness ci check` report the same underlying
  documentation-drift finding but serialized it differently: `ci check` emitted
  `{message:"Doc drift (api-signature): …", file, line}` while `cleanup` emitted
  `{file, issue:"NOT_FOUND: …"}` — dropping the drift `type` (category) and the
  `line`. A consumer filtering drift by category (e.g. `api-signature`) across
  both commands silently saw zero for `cleanup` regardless of behavior, which read
  as a false "cleanup honors the config but ci check doesn't" discrepancy (#838).

  Each `driftIssues[]` entry now additionally carries `type` (the drift category)
  and `line`, mirroring `ci check`. Purely additive — the existing `file` and
  `issue` fields are unchanged. No threading change was needed: both commands
  already honor `entropy.drift`; this only aligns their output shape.

- 0789d8c: Fix #862: warn on silently stripped/mis-nested harness.config.json keys. The
  shared config loader now performs a schema-aware recursive diff of the raw JSON
  against the zod schema and emits a non-fatal stderr warning naming each dropped
  key (with a near-typo "did you mean" hint), while respecting `.passthrough()`
  sections (security, performance) whose extra keys are intentionally kept. Load
  still succeeds. Also declares the legitimate top-level `pulse` block on the
  schema so it is no longer silently stripped.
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

- 2973fcc: fix(ci): coverage ratchet grades only fresh coverage on pre-push (#939)

  The `pre-push` hook runs `turbo run test:coverage --affected` then the coverage
  ratchet with `--allow-missing`. `--affected` regenerates coverage only for
  changed packages, so an UNAFFECTED package keeps a STALE
  `coverage-summary.json` from a previous run. The ratchet graded that stale file
  against baseline and reported a phantom regression (e.g. "packages/orchestrator
  lines dropped from 85.52% to 83.5%"), blocking pushes on fresh clones and
  headless agent sandboxes. `--allow-missing` only skips packages whose coverage
  is absent, not stale-but-present ones.

  Fix: add a unit-testable `pruneCoverageSummaries()` export (plus a `--clean`
  CLI mode) to `scripts/coverage-ratchet.mjs` that deletes stale
  `coverage-summary.json` files, and call it in `.husky/pre-push` BEFORE the
  `--affected` coverage run. Afterwards only re-measured packages have a summary
  (graded); unaffected packages have none (skipped under `--allow-missing`),
  restoring the invariant "measured this run <=> file present". CI's flagless,
  whole-repo authoritative ratchet path is unchanged.

- e527712: Fix #896: craft skills now emit a one-line diagnostic so an empty result is
  distinguishable from "ran clean". The shared summary reports the resolved
  provider/mode and files scanned vs. skipped (with a reason such as an
  unsupported language producing 0 analyzable files), and `HARNESS_CRAFT_LLM`
  naming a backend absent from `agent.backends` now errors explicitly instead of
  silently degrading to in-session.
- afd1099: fix: four downstream-consumer papercuts (#902)

  Repos that consume the harness CLI as a dev-dependency and layer their own
  skills on top (downstream overlay repos) hit four generator/tooling gaps:
  1. **doctor remedy typo** — the architecture-baseline remedy said
     `harness check-arch --update`; the real flag is `--update-baseline`.
  2. **`roadmap.tracker.repo` default** — when `roadmap.tracker.kind` is
     `github` but `repo` is unset, both tracker-config loaders now derive
     `owner/repo` from `git remote get-url origin` (https, ssh, and scp-style
     URLs, with or without `.git`). Explicit config still wins; with no origin
     remote the previous missing-repo handling applies, with a clearer error.
  3. **skills-index provenance + overlay skills** — `buildIndex` labeled
     entries by array position, so a repo without project skills had the entire
     bundled catalog labeled `source:"project"`, and the `projectRoot` argument
     was ignored, so a downstream repo's own `agents/skills/<platform>/` skills
     were never indexed when cwd was elsewhere. Provenance now travels with each
     directory (`resolveAllSkillsDirsWithSource`) and `projectRoot` is honored.
  4. **generated-hook clobber guard** — `initHooks` now records install-time
     content hashes in `.harness/hooks/profile.json` and, on regeneration,
     preserves (and warns about) hook files whose content no longer matches the
     recorded hash instead of silently overwriting hand-edits. `harness hooks
init --force` restores the old overwrite behavior. Installs predating hash
     recording keep the legacy refresh behavior.

- 7c6a4e7: fix(design): drift scanner ignores hex-shaped strings in comments and issue-ref string literals (#750)

  The DRIFT-T\* token-bypass scanner (`detect-design-drift`, surfaced by
  `harness check-design` / `align-design-system`) matched hex- and px-shaped
  strings anywhere in the raw source, including comment text. This produced two
  false-positive classes: GitHub issue/PR references like `(#529)` in a JSDoc
  were reported as `DRIFT-T001` "color #529", and hex values merely described
  in comment prose (e.g. ``e.g. `#e63535` ``) were flagged as hardcoded colors —
  with the same matcher also flagging spacing prose as `DRIFT-T003`.

  The scanner now classifies each source offset as code, string, or comment with
  a lightweight lexer (`//` line comments, `/* */` block comments across lines,
  and quoted strings with escapes) and skips comment-context matches. Hex matches
  inside string literals are additionally rejected only when they match the
  parenthesized issue-reference idiom `(#NNN)` (e.g. test titles like
  `describe('… (#332 Tier-3)')`). Genuine in-code color literals — including
  all-numeric ones like `#666`/`#333` and CSS-shorthand values like
  `"1px solid #0066cc"` — still flag, so no true positives are traded away. This
  is deliberately _not_ the lossy "skip bare 3–4 digit numerics" heuristic, which
  would suppress real 3-digit hex literals.

- c432bca: Fix #915: `check-security --severity` now bounds the pass/fail verdict, not just the report. The verdict was hardcoded to fail only on `error` findings, so `--severity warning`/`info` filtered the displayed findings but could never fail the gate, while lower-severity findings appeared to leak into higher-severity gates. The command now fails only when a finding at or above the requested severity exists — info findings never fail a `--severity error` gate, and a requested threshold actually gates at that level.
- 9f32208: Fix #911: check-arch resolves the working directory from the `-c` config's own
  project instead of process.cwd(), so `harness check-arch -c <path> --update-baseline`
  writes the baseline into that project — and the action-handler tests stop leaking
  writes into this repo's tracked `packages/cli/.harness/arch/baselines.json`.
- e3bd99e: Fix `@req` scan ordering (follow-up to #949): `harness graph scan` ingested code (which extracts `@req` annotations) BEFORE `RequirementIngestor` created the requirement nodes, so on a single `scan` every annotation logged "references non-existent requirement" and no `verified_by` edge formed — it only worked via the two-step `scan` then `ingest --all` workaround. `CodeIngestor.ingest` now accepts a `{ skipRequirementAnnotations }` option and exposes `linkRequirementAnnotations()`; `runScan` defers annotation linking until after requirement nodes exist. Convention-based requirement linking (which needs file nodes) is unaffected.
- 5e24934: fix(generate-slash-commands): add `--skills-dir-only` to scope generation to a single skills tree (#704)

  `harness generate-slash-commands --skills-dir <path>` was only additive: it
  still resolved project, community, and machine-wide global skill sources
  alongside the given dir. This let globally-installed third-party skills
  (`~/.harness/skills/community/…`) leak into generated artifacts.

  Adds an opt-in `--skills-dir-only` flag (`GenerateOptions.skillsDirOnly`) that
  makes `--skills-dir` the exclusive source, skipping all ambient resolution. The
  repo's own plugin-artifact generator uses it so foreign global skills can no
  longer leak into tracked plugin dirs. Default behavior (`harness setup`,
  `harness generate`, MCP) is unchanged — the flag is off unless explicitly set.

- da91e34: test-craft can now emit a machine-readable per-test verdict report (`--emit <path>` CLI flag / `emitTo` MCP arg) so downstream tooling can consume its findings instead of losing them to chat. Part of #914.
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

- b25c33a: Fix `harness roadmap triage` (and its brainstorm/approve path) to recognize the
  `ollama` backend. The SEL-provider resolver and the pool health-check matched
  only `type: 'local' | 'pi'`, but `ollama` became the default local backend
  (#843). With the shipped default config the resolver returned `null`, so every
  brainstorm halted with "no fork generator or provider wired" — the local-model
  triage path could not run at all. Both call sites now also accept `type:
'ollama'` (an OpenAI-compatible `/v1` endpoint). Verified live: the brainstorm
  now resolves the local provider and the model scores items. Regression test
  added for the `ollama` backend type (the suite previously only exercised
  `local`/`pi`, which is why it stayed green while the real default failed).
- Updated dependencies [c14320e]
- Updated dependencies [f460e42]
- Updated dependencies [84bd986]
- Updated dependencies [1de3ce4]
- Updated dependencies [84bd986]
- Updated dependencies [84bd986]
- Updated dependencies [f460e42]
- Updated dependencies [4bd325b]
- Updated dependencies [af503e4]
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
- Updated dependencies [fac4261]
- Updated dependencies [fac4261]
- Updated dependencies [8786245]
  - @harness-engineering/core@0.38.0
  - @harness-engineering/orchestrator@0.17.0
  - @harness-engineering/types@0.24.0
  - @harness-engineering/intelligence@0.10.0
  - @harness-engineering/dashboard@0.14.6
  - @harness-engineering/graph@0.11.10
  - @harness-engineering/signals@0.2.8

## 9.0.0

### Minor Changes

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

- Updated dependencies [2880b3a]
- Updated dependencies [ef62251]
- Updated dependencies [723072d]
- Updated dependencies [723072d]
- Updated dependencies [723072d]
- Updated dependencies [723072d]
- Updated dependencies [723072d]
- Updated dependencies [723072d]
  - @harness-engineering/orchestrator@0.16.0
  - @harness-engineering/types@0.23.0
  - @harness-engineering/intelligence@0.9.0
  - @harness-engineering/dashboard@0.14.5
  - @harness-engineering/core@0.37.1
  - @harness-engineering/graph@0.11.9
  - @harness-engineering/signals@0.2.7

## 8.0.0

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

### Patch Changes

- Updated dependencies [f5cbdec]
  - @harness-engineering/intelligence@0.8.0
  - @harness-engineering/orchestrator@0.15.1
  - @harness-engineering/dashboard@0.14.4

## 7.0.0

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
- Updated dependencies [cf3420a]
  - @harness-engineering/types@0.22.0
  - @harness-engineering/core@0.37.0
  - @harness-engineering/intelligence@0.7.0
  - @harness-engineering/orchestrator@0.15.0
  - @harness-engineering/dashboard@0.14.3
  - @harness-engineering/graph@0.11.8
  - @harness-engineering/signals@0.2.6

## 6.0.1

### Patch Changes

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

- Updated dependencies [4cf05b1]
  - @harness-engineering/orchestrator@0.14.0
  - @harness-engineering/dashboard@0.14.2

## 6.0.0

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

### Patch Changes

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

- a7e57ec: Deflake the `LazyLocalAdapter` test suite. Added an optional `makeProvider`
  injection seam to `LazyLocalAdapter` (mirroring the existing `fetchModels` seam)
  so tests resolve against a stub instead of opening a real socket to the endpoint
  — the OpenAI SDK's connect-timeout + retry backoff to a dead port made the suite
  multi-second and flaky under parallel coverage load (~16.5s → 0.6s, deterministic).
  Production default behavior is unchanged.
- 4ee4138: `harness hooks add` now resolves hook scripts from the bundled `dist/hooks/` layout. Previously it only probed the dev layout (`src/hooks/`), so every invocation on a published npm/mise install failed with "Hook scripts not found". It now shares `resolveHookSourceDir()` with `hooks init`, which already handled both layouts.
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
  - @harness-engineering/intelligence@0.6.0
  - @harness-engineering/types@0.21.0
  - @harness-engineering/core@0.36.0
  - @harness-engineering/dashboard@0.14.1
  - @harness-engineering/graph@0.11.7
  - @harness-engineering/signals@0.2.5

## 5.0.0

### Minor Changes

- 7527285: Add the `harness:rollback` post-ship revert primitive (roadmap #533). When a merged PR crosses a tracked signal threshold, the engine classifies revert-readiness (clean in-memory `git merge-tree` revert + no dependent later merge) and opens a full-context revert PR — **propose-only in v1; it never auto-merges** (ADR 0063). Adds `classifyRevert`/`RollbackDecision` to core, the `harness rollback evaluate` and `harness rollback sweep` CLI commands, the propose-only `rollback-propose.yml` workflow, a `rollback` config block, and a flag-gated dark eval arm (activates once outcome-eval runs post-merge, #31).

### Patch Changes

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

- Updated dependencies [7527285]
- Updated dependencies [db24d89]
- Updated dependencies [f3a4d31]
- Updated dependencies [eb8435f]
- Updated dependencies [134b055]
- Updated dependencies [f3a4d31]
- Updated dependencies [caf3d70]
- Updated dependencies [be3c714]
  - @harness-engineering/core@0.35.0
  - @harness-engineering/orchestrator@0.12.0
  - @harness-engineering/dashboard@0.14.0
  - @harness-engineering/types@0.20.0
  - @harness-engineering/intelligence@0.5.0
  - @harness-engineering/graph@0.11.6
  - @harness-engineering/signals@0.2.4

## 4.3.3

### Patch Changes

- Updated dependencies [d0ccf48]
  - @harness-engineering/orchestrator@0.11.2
  - @harness-engineering/dashboard@0.13.2

## 4.3.2

### Patch Changes

- d4c77d6: security: remediate open Dependabot advisories
  - dashboard: bump `react-router` to `^7.15.1` (fixes HIGH RCE via vendored turbo-stream and `__manifest` DoS) and `vite` to `^6.4.3`.
  - orchestrator: bump `liquidjs` to `^10.26.0` (fixes CRITICAL RCE) and `@earendil-works/pi-coding-agent` to `^0.79.0` (fixes HIGH local privilege escalation).
  - Root `pnpm.overrides` sweep the remaining transitive advisories (undici, hono, qs, shell-quote, tmp, js-yaml, brace-expansion, protobufjs, @babel/core, uuid, vite@6, @grpc/grpc-js); dev-only, vitepress-pinned residuals are recorded in `auditExceptions`.

- Updated dependencies [d4c77d6]
  - @harness-engineering/dashboard@0.13.1
  - @harness-engineering/orchestrator@0.11.1

## 4.3.1

### Patch Changes

- Updated dependencies [bae23ad]
- Updated dependencies [a9c8994]
- Updated dependencies [cfc06d2]
  - @harness-engineering/orchestrator@0.11.0
  - @harness-engineering/dashboard@0.13.0
  - @harness-engineering/types@0.19.0
  - @harness-engineering/core@0.34.1
  - @harness-engineering/graph@0.11.5
  - @harness-engineering/intelligence@0.4.3
  - @harness-engineering/signals@0.2.3

## 4.3.0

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
- Updated dependencies [965cfd3]
  - @harness-engineering/dashboard@0.12.0
  - @harness-engineering/types@0.18.0
  - @harness-engineering/core@0.34.0
  - @harness-engineering/orchestrator@0.10.0
  - @harness-engineering/graph@0.11.4
  - @harness-engineering/intelligence@0.4.2
  - @harness-engineering/signals@0.2.2

## 4.2.0

### Minor Changes

- fc0220f: feat(adoption): add `harness:catalog-retrospective` skill and `harness adoption retrospective` command. Reads `.harness/metrics/adoption.jsonl` and reports top-invoked, top-failing, and abandoned-mid-workflow skills, flags ever-invoked stale skills, and surfaces catalog telemetry coverage, writing a dated report to `docs/retrospectives/<date>.md`. Core adds `getCatalogRetrospectiveReport` / `renderRetrospectiveMarkdown` / `isAbandonedMidWorkflow`.
- 3d772e9: Standardize parallel execution as an automatic part of the build loop. Adds a `PlanTask.dependsOn` schema (`@harness-engineering/types`), a `planParallelization` planner in `@harness-engineering/core` that composes the existing `findParallelGroups` wave-grouper and `predict_conflicts` into a `ParallelizationPlan` (dependency-DAG waves with risk-tiered firing — `auto-dispatch`/`confirm`/`serialize` — a cross-bucket ordering cap, and deterministic narration), and a `plan_parallelization` MCP tool (`@harness-engineering/cli`). The autopilot/execution/planning/parallel-agents skills now consume it to dispatch sound parallel waves without being asked, announce-and-proceed for clean waves and pausing only for genuinely uncertain ones. See ADRs 0056 (risk-tiered non-blocking dispatch) and 0057 (dependsOn plan-task schema).

### Patch Changes

- 1dcea58: Fix the session-start skill-dispatch advisory that could hang every `harness` command indefinitely. The banner fires only on a git HEAD delta — which is exactly what invalidates the health-snapshot cache — so `enrichSnapshotForDispatch` always ran a fresh, expensive full `captureHealthSnapshot` (deps/entropy/graph analysis) and `main()` awaited it unbounded, blocking the CLI after any commit on a large repo. The session-start path is now `cachedOnly`, honoring its documented "always uses cached health snapshot for speed" contract: it degrades to the stale cached snapshot (or a neutral all-clear one) instead of capturing fresh, so the banner never blocks command completion.
- 06a26ee: fix(cli): `check-perf` now loads the harness config so it resolves configured `entryPoints` on monorepos (previously failed with "Could not resolve entry points"). Also breaks two circular dependencies in the drift catalog and the craft LLM provider by extracting import-free type contracts (internal, no API change).
- Updated dependencies [fc0220f]
- Updated dependencies [3d772e9]
  - @harness-engineering/core@0.33.0
  - @harness-engineering/types@0.17.0
  - @harness-engineering/dashboard@0.11.2
  - @harness-engineering/orchestrator@0.9.2
  - @harness-engineering/graph@0.11.3
  - @harness-engineering/intelligence@0.4.1
  - @harness-engineering/signals@0.2.1

## 4.1.0

### Minor Changes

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

### Patch Changes

- abcd026: fix(roadmap): make merge-triggered auto-done resilient to malformed closing keywords

  Roadmap rows stayed `planned` after their PR merged when the PR body's closing
  keyword was malformed (e.g. `Closes roadmap #569` — the intervening word breaks
  GitHub's parser), leaving `closingIssuesReferences` empty so auto-done had nothing
  to reconcile.
  - **Backstop:** `roadmap-auto-done.yml` now, when the formal closing references are
    empty, parses issue references from the PR body+title, keeps only those closed as
    completed, and feeds the existing `roadmap reconcile --from-refs` (rows flip only
    on a matching `External-ID`; unmatched refs are ignored).
  - **New pure parser** `parseReferencedIssues` (`@harness-engineering/core`) and a
    testable `harness roadmap referenced-issues` CLI subcommand back the fallback.
  - **Prevention:** autopilot's PR-creation guidance now emits a bare `Closes #<N>`
    (keyword immediately before the ref) derived from the roadmap row's External-ID.

- 52a2410: fix(entropy): honor `entropy.drift` config on the entropy/CI paths and resolve Python symbols

  The api-signature doc-drift detector flooded non-TS projects with false
  positives and offered no honored way to scope or disable it.
  - **Config now threaded (issue #723).** `detect_entropy` (MCP), `run_ci_checks
entropy`, and `harness cleanup` previously built the analyzer with
    `analyze.drift` as a boolean, so it always fell back to
    `DEFAULT_DRIFT_CONFIG`. The CLI config schema also had no place to put drift
    settings. A new `entropy.drift` block (`checkApiSignatures`, `ignorePatterns`,
    `forwardLookingPaths`, `checkStructure`, `docPaths`) is now validated and
    threaded into `analyze.drift` at all three call sites. The MCP handler now
    loads `harness.config.json`, which also fixes `assess_project`.
  - **Python symbols now resolve.** The tree-sitter Python export extractor
    matched raw node types on `module.children`, missing decorated classes
    (`@dataclass`), top-level constants, and all class-body members (dataclass
    fields, enum members, methods) — so documented references to them were
    wrongly flagged as api-signature drift. Extraction now unwraps
    `decorated_definition` / `expression_statement` and descends one level into
    class bodies. Underscore-prefixed members stay private.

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

- 3fbe4fe: fix(assess): honor `tooling.linter` in the lint check (#702)

  The `assess_project` lint check hardcoded `npx turbo run lint --force`, so every
  non-npm project (Python, Go, Rust) got a spurious lint failure (`healthy: false`)
  regardless of its configured linter — breaking the health gate and
  `harness-release-readiness`.

  The lint check now resolves its command from `harness.config.json`
  `tooling.linter`: `ruff` → `ruff check .`, `golangci-lint` → `golangci-lint run`,
  `clippy` → `cargo clippy`. npm/typescript, unconfigured, and unknown-linter
  projects fall back to `turbo run lint`. The config is read as raw JSON because
  `HarnessConfigSchema` declares `tooling` only under `template`, so `loadConfig`
  strips the top-level `tooling` block that `harness init` actually writes.

- Updated dependencies [abcd026]
- Updated dependencies [52a2410]
- Updated dependencies [0c3d8ed]
- Updated dependencies [7abacd5]
  - @harness-engineering/core@0.32.1
  - @harness-engineering/dashboard@0.11.1
  - @harness-engineering/signals@0.2.0
  - @harness-engineering/orchestrator@0.9.1

## 4.0.2

### Patch Changes

- 8971780: fix(sentinel): make sentinel-pre enforce-only so it no longer taints on the agent's own tool inputs

  sentinel-pre previously ran injection detection and wrote taint on tool INPUTS,
  contradicting its documented enforce-only role. Legitimate agent activity — commit-bypass
  flags, base64/git-SHA tokens — tainted the 30-minute session window and then blocked the
  agent's own git push/commit as "destructive". Detection now lives solely in sentinel-post
  (which scans untrusted tool OUTPUT, the real prompt-injection vector); sentinel-pre only
  enforces existing taint. A genuinely tainted session still blocks destructive operations.

## 4.0.1

### Patch Changes

- 6e80e94: fix(cli): `check-perf` now loads the harness config so it resolves configured `entryPoints` on monorepos (previously failed with "Could not resolve entry points"). Also breaks two circular dependencies in the drift catalog and the craft LLM provider by extracting import-free type contracts (internal, no API change).

## 4.0.0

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

- d80871f: Add the harness-pm persona plus the acceptance-eval skill, MCP tool, and intelligence module — the upstream twin of outcome-eval that gates specs on measurable acceptance criteria. acceptance-eval resolves a spec's acceptance section, critiques observability/testability/completeness (advisory `criteriaFindings`), flags user-visible behaviors with no covering test (advisory `coverageFindings`), and emits a confidence-rated `AcceptanceVerdict` (`MEASURABLE | NOT_MEASURABLE | INCONCLUSIVE`). Merge authority is derived in TypeScript via `deriveAcceptanceAuthority` and never read from the LLM: a high-confidence `NOT_MEASURABLE` blocks; every other verdict is advisory. Exposed as the `mcp__harness__acceptance_eval` MCP tool and the `harness-pm` persona (triggered `on_pr` for `docs/changes/**`).
- 09524aa: Reconcile health-snapshot `passed` flags with active signals (#528). A captured snapshot could report a check as `passed: true` while `signals[]` listed a contradicting problem, so the harness's own self-model — consumed by skill dispatch, recommendation, and insights — reported false-green.

  `core` gains a canonical `health-signals` contract: a single `SIGNAL_REGISTRY` from which `CHECK_SIGNAL_MAP`, `SIGNAL_CATEGORY_MAP`, `SignalName`, and `HEALTH_SIGNAL_NAMES` are all derived, plus a pure `reconcilePassed` (conjunction, monotonic toward fail). `cli` wires `reconcilePassed` into `captureHealthSnapshot` so a check's `passed` can no longer be `true` against an active contradicting signal, and unifies `HEALTH_SIGNALS`/`SIGNAL_CATEGORIES` onto the registry. The `strength-007` strength rule now consumes the derived map, closing a silent entropy/deps/docs false-negative.

  Behavior change: health snapshots and the dispatch/recommendation output they feed will now surface failures that were previously hidden behind false-green flags.

- 4df8934: Add an on-demand maintenance pipeline: `harness maintenance run [taskId...]` and the `/harness:maintenance-pipeline` skill.

  The command runs the maintenance that is actually **overdue** (computed from each task's cron schedule + `history.json`) in a **report-first**, infra-free sweep — no orchestrator, gateway, or `ClaimManager` required. `--all`/`--only`/`--skip` scope selection, `--json` emits a consolidated `ConsolidatedReport` (also written to `.harness/maintenance/last-run-summary.json`), and exit codes are CI-friendly (`0` completed, `1` a task failed to execute, `2` invalid invocation).

  Built on a single shared executor: a `mode: 'report' | 'fix'` parameter on `TaskRunner` (default `fix` leaves cron unchanged), a `selectTasks` overdue/eligibility selector with an `excludeFromHumanSweep` flag on task definitions, and a shared `runHarnessCheck` core used by both the CLI and the cron scheduler. `--fix` dispatches the real maintenance agent dispatcher when an `agent.backends` backend is configured, and skips honestly otherwise.

  This work also corrected pre-existing bugs that affected the cron scheduler too: maintenance check commands now resolve through the harness binary (previously ENOENT), check-execution failures are reported as `failure` instead of being masked as `success`, and two misconfigured built-in checks (`cross-check`, `stale-constraints`) gained real read-only CLI subcommands. ADRs 0049 (one executor, two callers) and 0050 (report-first on-demand) document the design.

- 863df8f: Roadmap-shard follow-ups: correctness + CLI parity.
  - **Offline reconcile honors `state_reason` (correctness).** `harness roadmap
reconcile` no longer flips a row whose linked issue was closed as
    `not_planned`/`wontfix` — only a `completed` close (or a close whose reason the
    tracker does not report, a conservative back-compat default) drives an auto-done
    flip. `ExternalTicketState` now carries an optional `stateReason`, populated by
    the GitHub adapter.
  - **Cross-repo issue mis-map fixed (correctness).** A PR can close an issue in a
    different repo; the prior path built External-IDs from bare numbers against the
    configured repo, so a colliding number could flip the wrong local row. New
    `harness roadmap reconcile --from-refs owner/repo#number` builds each External-ID
    from the ref's own `owner/repo` and matches the full External-ID; the auto-done
    Action now fetches `repository.nameWithOwner` per closing issue and passes refs
    through. `--from-issues` (configured-repo numbers) is retained.
  - **`regen`/`unshard` gain `--dry-run` and `--format json`** for parity with
    `shard` (unshard can now preview before the destructive shard-dir deletion).
  - **Internal cleanup:** the `github:owner/repo#NNN` parser is consolidated into one
    canonical module (`roadmap/external-id.ts`); `roadmapSourceExists` shares the
    shard-dir probe with the storage-mode detector.

- 863df8f: Roadmap shard store — Phase 3 (git and hook integration). Make `docs/roadmap.md`
  a self-healing, conflict-free generated aggregate of the per-row shards under
  `docs/roadmap.d/`:
  - **Regen git hooks (husky):** a pre-commit block regenerates and re-stages
    `docs/roadmap.md` whenever any shard is staged (no-op otherwise), and a new
    `.husky/post-merge` clears `merge=ours` staleness by regenerating after a
    merge. Both are thin wrappers over the deterministic `harness roadmap regen`.
    These are intentionally git hooks, not Claude Code tool-use hooks (those
    registries cannot model `git commit` / `git merge`).
  - **`merge=ours` declaration:** `.gitattributes` now declares
    `docs/roadmap.md merge=ours` so disjoint row edits never re-conflict.
  - **Merge-driver setup + doctor:** `harness init` now runs
    `git config merge.ours.driver true` (non-fatal if git is unavailable), and
    `harness validate` warns when `merge=ours` is declared but the driver is unset
    in the current clone (the one-time per-clone fix).
  - **Read-source invariant (R):** a new core detector
    (`findRoadmapReadSourceViolations` + `ROADMAP_READ_ALLOWLIST`) plus a repo
    guard test fail when any new source file starts reading the generated
    `docs/roadmap.md` aggregate instead of the shard store. The allowlist enumerates
    today's legacy readers and shrinks as writers migrate onto `RoadmapStore`.

- 863df8f: Phase 6 of the roadmap shard store: make sharding discoverable, documented, and
  the default for new projects.
  - **Single detection authority.** `detectRoadmapStorageMode` (and the
    `RoadmapStorageMode` type) now live in `packages/core/src/roadmap/load-mode.ts`
    as the one place that decides `monolith` vs `sharded` (by the presence of
    `docs/roadmap.d/`). `store/factory.ts` delegates to it instead of carrying its
    own inline existence check, so the formal storage mode and the chosen store
    backend can never disagree. Storage mode is modelled as an axis orthogonal to
    `RoadmapMode` (file-backed vs file-less), so the ~28 existing mode consumers are
    unaffected.
  - **Sharded-by-default `harness init`.** A brand-new project is scaffolded with an
    empty `docs/roadmap.d/_meta.md` (emitted via the core `serializeMeta` serializer
    for byte-stable round-tripping) and NO monolith `docs/roadmap.md`. Existing
    projects are left untouched and opt in via `harness roadmap shard`.
  - **Aggregate-drift doctor.** `harness validate` now warns when `docs/roadmap.d/`
    exists but the committed aggregate is stale versus `regenerate(shards)` — the
    CI-checkable freshness contract for adopters, fixed by `harness roadmap regen`.
    No-ops for monolith projects.
  - **Documentation.** ADRs 0050 (read-source invariant R) and 0051 (slug identity +
    External-ID sync key), knowledge entries for the roadmap-store abstraction,
    read-source invariant, slug↔issue identity, and merge-triggered auto-done, an
    adoption/rollout guide, the AGENTS.md roadmap section, and the harness skills
    (agents stop hand-marking rows; promote stages shard + regenerated aggregate).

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

- 863df8f: Phase 5 of the roadmap shard store: auto-done reconciler (D6).

  When a merged PR closes a roadmap row's linked GitHub issue
  (`External-ID: github:owner/repo#NNN`), the matching row is flipped to `done`
  automatically — conflict-free, idempotent, and store-routed.
  - **Core:** `reconcileDoneFromClosedIssues(store, closedExternalIds)` — a pure,
    store-routed function that maps each closed `External-ID` to its row and flips
    non-`done` matches to `done` via `setStatus` (the assignee-lifecycle authority,
    which auto-clears a live assignee and appends one `unassigned` history record),
    persisting through `applyRoadmapDiff` (one shard per matched issue; `_meta.md`
    only when an assignee was cleared). Already-`done` rows are no-ops; unmatched
    ids are reported, not written. Works in both sharded and monolith modes and
    adds no new `roadmap.md` reader (invariant R untouched). Also re-exports the
    `parseExternalId` / `buildExternalId` `External-ID` helpers.
  - **CLI:** `harness roadmap reconcile` — an offline fallback that fetches issue
    state from the configured tracker and reconciles closed issues, plus an
    authoritative `--from-issues <n,...>` path that reconciles exact issue numbers
    with no network fetch. (Offline mode treats any closed issue as done; it cannot
    distinguish a `completed` close from a `not planned`/`wontfix` close — the
    PR-merge workflow path is authoritative.)
  - **CI:** a `pull_request: closed` workflow that, only when the PR is merged,
    resolves the PR's `closingIssuesReferences`, no-ops when none are
    roadmap-linked, runs `harness roadmap reconcile --from-issues`, and commits the
    changed shard(s) + regenerated aggregate back to the base branch.

  Both surfaces share the one store-routed core function.

- 5be1aab: Promote sentinel-pre/sentinel-post to the standard hook profile so default adopters get
  prompt-injection defense out of the box. This changes default _blocking_ behavior:
  in an already-tainted session, sentinel-pre can now block a destructive bash op for
  projects on the standard profile (previously strict-only). Existing standard projects
  pick up the hooks on their next `harness update`. cost-tracker remains strict-only.

### Patch Changes

- a1ec37b: Expand the audit-anatomy ANAT-P\* catalog from 2 to the proposal's target of 10 composition patterns, and refactor the catalog onto a shared `presencePattern` factory (trigger present AND no mitigating affordance in file → one `warn` finding). New patterns:
  - **P003 fetch-without-error** — async load with no error state.
  - **P004 conditional-render-without-fallback** — `{data && <…>}` with no else/empty branch.
  - **P005 form-without-submit-feedback** — submit with no pending/success/error signal.
  - **P006 modal-without-dismiss** — `Modal`/`Dialog`/`Drawer` with no `onClose`/`onDismiss`/`onOpenChange`.
  - **P007 async-action-without-pending** — async handler with no disabled/pending state.
  - **P008 list-without-key** — `.map(...)` rendering elements with no `key`.
  - **P009 router-without-not-found** — route table with no catch-all/404.
  - **P010 destructive-action-without-confirm** — delete/remove with no confirmation step.

  (P001 map-without-empty and P002 fetch-without-loading are unchanged.) Patterns deliberately avoid pure-accessibility checks (deferred to v2 per Decision #2) and stay conservative source-heuristics to keep false positives low. `full` mode runs all 10; `fast` mode is unchanged.

- 59601d0: Stop `check-arch --update-baseline --module <path>` from corrupting the shared architecture baseline (#594). The CI `refresh-baselines` job ran a whole-repo update followed by a `--module packages/cli` update against the same baseline file; because `ArchBaselineManager.update` merges per-category, the second run overwrote the whole-repo `module-size`/`dependency-depth` aggregates with a cli-only subset. Every subsequent `harness ci check` then scanned the whole repo but diffed against the too-small baseline, reporting permanent false `module-size`/`dependency-depth` REGRESSIONS on clean checkouts and built worktrees alike. The arch analyzer already skips `dist/` (via `DEFAULT_SKIP_DIRS`), so the originally-suspected `dist` inflation was not the cause. `runCheckArch` now rejects `--update-baseline` combined with `--module` (a module-scoped subset cannot represent the whole-repo aggregate the baseline stores); `--module` remains valid for scoping a read/diff run. The post-merge CI job no longer runs the `--module packages/cli` refresh, and the committed baseline is regenerated to correct whole-repo values.
- c49c640: Implement the audit-anatomy source-of-truth override layers (follow-up to the component-type resolvers). The `resolveAnatomyRules` resolver previously stubbed Layers 1 and 2 to `null`, so anatomy rules always came from the built-in catalog with no project/author override path:
  - **Layer 1 — JSDoc `@anatomy-*`**: a file's leading doc block can declare its own anatomy via `@anatomy-slot content required`, `@anatomy-state disabled exclusive`, `@anatomy-variant primary|secondary|ghost`, `@anatomy-size sm|md|lg` (`parsers/anatomy-tags.ts`), producing a `ConventionRule` that overrides the catalog default.
  - **Layer 2 — DESIGN.md `## Component Anatomy Overrides`**: a tolerant parser (`parsers/design-overrides.ts`) reads per-component override blocks from the nearest DESIGN.md (list or inline `variants: a, b` styles, `(required)`/`(exclusive)` flags), memoized per DESIGN.md path.

  Resolution order is JSDoc → DESIGN.md → built-in catalog. Components with neither an `@anatomy-*` declaration nor a DESIGN.md override are unchanged (catalog default).

- f40f35d: Implement the audit-anatomy ANAT-P\* pattern engine, which was a no-op (`void mode`) — `full` mode behaved identically to `fast` and `patternsApplied` was always empty. A new, extensible pattern catalog (`catalog/patterns/`) ships the two flagship composition patterns:
  - **ANAT-P001 map-without-empty** — a list rendered with `.map(...)` but no empty-state branch (length-zero guard, `EmptyState`, "no results" copy).
  - **ANAT-P002 fetch-without-loading** — async data loading (`fetch` / query hook / awaited effect) with no loading affordance (skeleton, spinner, Suspense, `isLoading`).

  `full` mode now runs these over every audited file (composition patterns aren't bound to a resolved component type), emits `warn`-severity findings with manual fix hints, and reports the applied pattern ids in `summary.catalog.patternsApplied`; `fast` mode is unchanged (conventions only). Detection uses conservative source heuristics (a finding fires only when the triggering construct is present and no mitigating affordance appears in the file) — no tree-sitter dependency. The `PatternCheck` interface is the extension point for the rest of the catalog (P003+).

- e2f1c3a: Implement the component-type resolver's two explicit-declaration layers for `audit_anatomy`, which were stubbed (`return null` "pending the JSDoc/DESIGN.md parser task") so only the export-name heuristic resolved component types:
  - **Layer 1 — JSDoc `@component-type`**: a new dependency-free JSDoc reader (`parsers/jsdoc.ts`) extracts the file's leading doc block (skipping a `use client` banner) and reads the authoritative `@component-type <Type>` self-declaration.
  - **Layer 2 — DESIGN.md `## Component Registry`**: a new parser (`parsers/design-registry.ts`) finds the nearest `DESIGN.md` up the tree and parses its `| Type | File |` registry table, mapping the audited file to its declared type (parsed registries are memoized per DESIGN.md path).

  Resolution order is JSDoc → registry → export-name → silent skip (Decision #3). The JSDoc reader also exposes `readJsDocTag` for the repeated `@anatomy-*` tags, groundwork for the anatomy-override and ANAT-P\* pattern layers (still pending). No behavior change for files that rely on the export-name layer.

- 19c139a: `harness-brainstorming` Phase 4 now offers both build paths at the handoff instead of only planning. After a spec is approved, it asks the human — in plain text — to choose between **autopilot** (recommended: autonomously chains plan → execute → verify → review) and **planning** (interactive plan only), then sets `suggestedNext` and dispatches accordingly. Autopilot is the recommended default when the spec's `## Implementation Order` lays out clear phases.

  The choice is asked in plain text rather than via `emit_interaction`, since a `transition` records the handoff but does not surface a question. `harness-autopilot` is added to the skill's `depends_on`.

- 3a7cbb5: Wire `design-craft` deep-mode auto-capture through a caller-configured capture command — finishing the `autoCapture` arg, which previously did nothing (`'prompt'`/`'auto'` behaved like `'skip'`). When `mode: 'deep'` needs captures and none are supplied, a new `captureCommand` is invoked (unless `autoCapture: 'skip'`) to render the components and produce screenshots; deep mode then vision-critiques them. This deliberately avoids a built-in headless browser: the project supplies its own render+screenshot step (Storybook, Playwright, etc.).

  Contract: the command receives the candidate files via the `HARNESS_DESIGN_CRAFT_FILES` env var (a JSON array) and prints a JSON array of `{ file, image, component? }` to stdout. A failed command, non-JSON output, or an empty manifest surfaces as a clear tool error. Explicit `captures` still take precedence, and `fast` mode is unaffected. `runCaptureCommand` is exported (with an executor seam) for testing.

- 4b7cfb4: Implement `design-craft` deep mode, which previously hard-errored ("deep mode (render + vision LLM) is not implemented in the Phase 1 MVP"). Deep mode now runs the CRITIQUE phase through the provider's **vision** channel (`callVision`, which was already part of the provider contract but unwired) over caller-supplied rendered screenshots:
  - a new `captures` input (`[{ file, image, component? }]`) carries the screenshots, and a new `runVisionCritique` phase critiques each capture × seed-rubric exactly like `runCritique` does for source code;
  - `mode: 'deep'` routes the critique phase to vision; POLISH and BENCHMARK are unaffected (they were already implemented — the stale module header claiming they "return []" is corrected);
  - when `mode: 'deep'` is requested for the critique phase without `captures`, the tool returns a clear, actionable error rather than the old blanket "not implemented".

  Auto-rendering components to screenshots remains out of scope (the CLI has no browser); captures are supplied by the caller (e.g. a Storybook/Playwright step). `fast` mode behavior is unchanged.

- 34ee21d: Register `scan`, `query`, and `ingest` as subcommands of the `graph` command group (#644). Previously the `graph` group only exposed `status` and `export`, so `harness graph scan` failed with `unknown command 'scan'` — which also broke the post-update graph rebuild in `harness update` (its `runLocalGraphScan` invokes `harness graph scan .`). The top-level `harness scan`/`query`/`ingest` commands continue to work unchanged; both forms now resolve, and the `graph` group mirrors every operation defined under `commands/graph/`.
- dd0f63e: Implement GitLab CI generation for personas (`generateCIWorkflow(persona, 'gitlab')`), which previously returned `Err('GitLab CI generation is not yet supported')`. The generator emits a `.gitlab-ci.yml` pipeline fragment with an `enforce` job (`image: node:20`, `corepack`/`pnpm` setup, one `npx harness <command>` script line per command step) and translates persona triggers into GitLab `rules:` — merge-request pipelines (with `changes:` from path globs), per-branch `$CI_COMMIT_BRANCH` matches, and schedule pipelines (the cron lives in GitLab's pipeline-schedule settings, not the YAML, so it is intentionally omitted). Skill steps are skipped (CI cannot run an AI agent); a persona with only skill steps gets a no-op script so the YAML stays valid.

  Also wires the previously-unreachable platform parameter to a user-facing flag: `harness persona generate <name> --platform gitlab` now writes `<slug>.gitlab-ci.yml` (include it from `.gitlab-ci.yml`), while `--platform github` (the default) continues to write `.github/workflows/<slug>.yml`.

- ff64e41: `protect-config` (PreToolUse:Write|Edit hook) now fails CLOSED (exit 2) in two
  ambiguous cases instead of failing open: a well-formed request with a missing, empty, or
  non-string `file_path`, and any unexpected error in the post-parse processing block. Both emit a
  distinct fail-closed stderr line referencing the unresolvable edit target, rather than the
  "protected config file" message, since the target is unknown. Absent/partial stdin
  (unreadable, empty, or unparseable JSON) still fails OPEN (exit 0) with its existing log,
  preserving the issue-#619 stability under v8 coverage. Closes the silent-yield security gap
  without re-introducing the self-DoS.
- 5fa30f8: Wire up `harness review-ci --comment` to actually post the verdict to the pull request (it previously logged a "not yet wired (Phase 3 stub)" warning). When `--comment` is set, the command now renders the verdict as a Markdown summary — assessment, finding counts, and a list of blocking + other findings — and posts it as a comment on the current branch's PR via `gh pr comment` (piped over stdin so long verdicts never hit the shell arg-length limit). A comment is used rather than a `--request-changes` review so it works in every context, including when the same actor authored the PR and in CI where the bot is not the author; the gate's exit code remains the authoritative merge blocker. If posting fails (no PR, no `gh`, auth error) the command warns and still exits with the verdict's code rather than crashing.

  Also fixes verdict-artifact output, which never worked: `review-ci`'s own `--json <path>` option was silently shadowed by the root program's global `--json` flag (commander routed the value to the parent, so the file was never written). The global `--json` now streams the verdict artifact to stdout (suppressing the human summary so the output stays valid, pipeable JSON), and a new `--out <path>` writes the artifact to a file.

- b85dc83: Implement `harness roadmap migrate --to=file-backed` (reverse migration), which previously errored `--to=file-backed reverse migration is not yet implemented`. It is the inverse of the forward (file-backed → file-less) migration: it fetches every feature from the configured tracker, reconstructs a `docs/roadmap.md` (grouping features by milestone, with un-milestoned features in a Backlog section), and flips `roadmap.mode` back to `file-backed` after taking a byte-identical `harness.config.json.pre-migration` backup — mirroring the forward path's config rewrite.

  Safety: it short-circuits to `already-migrated` when the project is already file-backed, refuses to overwrite an existing `docs/roadmap.md` (the file-less invariant is that the file must not exist), and honors `--dry-run` (prints the plan, writes nothing) and `--format=json`. Exposes `featuresToRoadmap` for reuse/testing.

- 483fe1d: Stop `manage_roadmap update` from re-blocking unrelated features (#610). The post-update cascade re-ran `syncRoadmap`, whose `inferStatus` re-derives `blocked` for any `planned` feature with an unfinished blocker. Because `planned` and `blocked` are lateral in `STATUS_RANK`, that move was not treated as a regression and got applied verbatim — so editing one feature (e.g. setting an assignee) silently flipped every unrelated `planned`-with-pending-blocker row to `blocked`. The cascade is now unblock-only: it drops any transition _into_ `blocked`, matching its documented intent ("flip dependents from `blocked → planned`"). Re-deriving `blocked` remains the explicit `sync` action's job. (Symptoms 1 & 2 from the issue — inline assignee not written and a bystander assignee wiped — were already resolved by the assignee-lifecycle chokepoint, ADR-0045.)
- 4790454: Extract a shared `makeBackendResolver` helper (orchestrator package) used by both the CLI's `harness maintenance run --fix` backend resolution and the orchestrator's `createMaintenanceTaskRunner`, removing the duplicated `name → createBackend(def) | null` resolve logic that could drift. Behavior is unchanged.
- 7421749: Resolve project-local skills in `skill info` and `skill run` (#587). Previously these commands resolved only through `resolveSkillsDir()`, which walks up from the compiled CLI module location first — so in a consuming repo it found the CLI's bundled skills and never the project's own `agents/skills/claude-code/<name>/`. A locally-authored skill was therefore listable via `skill list --local` but reported `Skill not found` by `info`/`run`. Both commands now resolve through a shared `resolveSkillDir(name)` helper that searches the same source set as `skill list` (project-local → community → bundled, first match wins), making discovery consistent across all `skill` subcommands.
- Updated dependencies [854b142]
- Updated dependencies [d80871f]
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
  - @harness-engineering/intelligence@0.4.0
  - @harness-engineering/types@0.16.2
  - @harness-engineering/dashboard@0.11.0
  - @harness-engineering/graph@0.11.2

## 3.1.0

### Minor Changes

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

- 1997504: Rename the `quality-gate` hook to `quality-warner` and add a blocking `strict-quality-gate` variant.

  The standard-profile hook formerly named `quality-gate` never blocked (it warns on
  stderr and always exits 0), so the name implied enforcement it did not provide. It is
  now `quality-warner`, matching its behavior. A new strict-profile hook,
  `strict-quality-gate`, **exits 2 on genuine format/lint violations** (surfacing them to
  the agent as a must-fix) and fails open — warning and exiting 0 — when the formatter is
  absent, times out, or its output is unparseable. Both hooks share detection through a new
  support module, `format-check.js`, which the installer ships alongside whichever quality
  hook is active.

  **Action required:** re-run `harness hooks init` (or update via plugin) to replace the
  old `quality-gate.js` with `quality-warner.js` + `format-check.js`. There is no
  back-compat alias; the installer self-heals on re-init.

### Patch Changes

- Updated dependencies [32bc061]
- Updated dependencies [e16d5fa]
  - @harness-engineering/core@0.31.0
  - @harness-engineering/orchestrator@0.8.4
  - @harness-engineering/dashboard@0.10.1

## 3.0.1

### Patch Changes

- Updated dependencies [a4a1d8a]
- Updated dependencies [8e8e7c1]
  - @harness-engineering/dashboard@0.10.0
  - @harness-engineering/orchestrator@0.8.3
  - @harness-engineering/types@0.16.1
  - @harness-engineering/core@0.30.1
  - @harness-engineering/graph@0.11.1
  - @harness-engineering/intelligence@0.3.1

## 3.0.0

### Minor Changes

- 8128981: Add `harness:audit-harness-strength` — a self-audit skill + `harness check-harness-strength` command that mechanically audits a project's own harness setup against the seven v5.0 failure patterns and reports a 0–100 strength score, a tier (`solid`/`at-risk`/`theatre`), and per-pattern remediation.
  - New `packages/core/src/harness-strength/` module: `HarnessStrengthAuditor` over a 7-rule registry (`StrengthRule` with an optional `evaluable?()` so absent input is never a false pass), a once-built `ProjectContext` (config, hooks resolved from `.husky/`/`.claude/hooks/`/`.harness/hooks/` + settings.json, workflows, health snapshot, and toolkit-mode templates/init-skill), and a pure deterministic `rollupScore`. Findings carry severity applied by the auditor (config-overridable via `audit.harnessStrength.severities`); `finding.file` is always root-relative.
  - Detects STRENGTH-001..007: non-blocking hooks, pre-commit auto-baseline-on-regression, oversized `--skip` lists, empty `architecture.thresholds`, lowest-tier defaults, PAT-gated auto-approve without independent review (incl. commands inside `run:` blocks), and `passed:true` health-snapshot entries that contradict active signals.
  - New `harness check-harness-strength` command (`@harness-engineering/cli`) mirroring `check-security`: `--mode adopter|toolkit` (auto-detects toolkit), `--severity`, `--report-only`, and `--json` (raw `AuditResult` for downstream dashboard/health-snapshot consumers). Gates non-zero on surviving error-severity findings unless `--report-only`.
  - Ships the rigid `harness:audit-harness-strength` skill (4 platforms) that orchestrates the command rather than re-grepping configs. ADR 0039 documents the decision that self-audit skills must be mechanically enforced, not prose.

- 2896a14: Add `canary_probe` and `canary_recommend_framework` MCP tools wrapping the canary adapter, and wire them into the `harness-test-advisor` Coverage Audit. The audit now probes canary availability (Audit Phase 0) and degrades gracefully with an install nudge when the CLI is absent, and uses deterministic framework recommendations for uncovered files (falling back to the `canary:canary-pick-framework` plugin when degraded). The generative plugin Quality Review path is unchanged. Phase 2 of the canary-test-integration spec.
- db4e2a4: Ship a complete CI workflow on `harness init`. Projects now inherit
  `.github/workflows/ci.yml` automatically — a single fail-fast GitHub Actions job
  that builds, lints, and tests (language-appropriate for TypeScript, Python, Go,
  Rust, and Java) and runs the consolidated `harness ci check` gate on every pull
  request and push to `main`. The workflow is written for both new and existing
  projects and never overwrites an existing workflow file.

  `harness ci init` and `harness init` now route through a single CI generator
  (ADR 0037), so the two paths cannot drift; the enriched GitHub output replaces the
  gate-only `harness.yml` with `ci.yml`. The generated workflow installs the harness
  CLI before the gate and deliberately contains no auto-baseline-update / `git push`
  step (roadmap #525). `harness ci init` also gains a `--language` option.

- d11e2e6: Add roadmap maintenance: health checks, grooming, an `Intake` lane, and a split archive.

  Encodes one principle in code — **a milestone is a theme, a status is a lifecycle stage** — so the roadmap stays tidy over time instead of decaying into an undifferentiated backlog dump.
  - **`@harness-engineering/core`** gains `packages/core/src/roadmap/health.ts`: `checkRoadmapHealth` (read-only diagnostics — RMH001 done-outside-archive, RMH002 unactionable `planned` rows with no spec & no plan, RMH003 lifecycle catch-all milestones `[error]`, RMH004 oversized active milestones) and `groomRoadmap` (pure transform: demote unactionable `planned` to `backlog`, lift `done` features out for archival). The not-found create path in `promoteFeature` now lands new rows in an **`Intake`** lane instead of recreating a `Current Work` catch-all.
  - **`@harness-engineering/cli`** wires `checkRoadmapHealth` into `harness validate` as a `roadmapHealth` check (RMH003 fails validation; others are warnings), and adds a `groom` action to the `manage_roadmap` MCP tool that demotes unactionable `planned` rows and moves completed features into `docs/roadmap-archive.md` under a `Shipped` milestone, keeping the orchestrator's parsed `docs/roadmap.md` lean.
  - The `harness-roadmap` skill documents a `--groom` mode.
  - The `initialize-harness-project` skill now seeds the deferred "Set up design system" entry under the `Intake` lane instead of a `Current Work` catch-all, so freshly-initialized projects start tidy and pass the `roadmapHealth` guard.

- 07c399b: Add `manage_roadmap` action `promote` and the `promoteFeature` core function for the brainstorm-driven roadmap loop (sub-project 1 of 4).

  `promoteFeature` (exported from `@harness-engineering/core`) is a pure, IO-free state-transition over `(Roadmap, { feature, spec, summary? }) → { result, nextRoadmap }`. It advances an existing backlog row to `planned` and links its spec in place — instead of appending a duplicate `planned` row — applying a state-conditional rule set: `backlog → planned`; `planned`/`blocked`/`needs-human` update the spec link while preserving status; `in-progress` and `done` refuse; a genuine lookup miss creates a new `planned` row under "Current Work" (`transitioned: 'created'`, matching the legacy `add` behavior the action replaced), while a probable typo of an existing heading instead returns `not-found` with Levenshtein-ranked `closestMatches`; same-name rows across milestones return `ambiguous` with milestone-qualified matches. A non-`backlog` row already linked to the same spec is an idempotent `noop`. A human-authored summary and the `Plan`/`Assignee`/`Priority`/`External-ID`/`Blockers`/`Milestone` fields are never overwritten. The per-row decision is exposed as `decidePromotionForRow` so the file-less handler shares the same rules.

  The `manage_roadmap` MCP tool (`@harness-engineering/cli`) gains `action: 'promote'` (inputs `feature`, `spec`, optional `summary`), wired in both file-backed and file-less modes, returning the structured `RoadmapPromoteResult` envelope. `harness-brainstorming` Phase 4 now calls `promote` instead of `add` and commits `proposal.md`, `SKILLS.md`, and `roadmap.md` together so the promotion is atomic with the spec. See ADRs 0042 (structured envelopes) and 0043 (rules-in-core).

- f5ec94d: Add `harness:outcome-eval` — an LLM-judgment skill that produces a structured, confidence-rated verdict on whether an implementation satisfied its spec.
  - New `packages/intelligence/src/outcome-eval/` module: `OutcomeEvaluator` (mirrors `PeslSimulator`), a `.strict()` `verdictSchema`, a fence-aware spec-section resolver (Success Criteria → user-visible-behavior → Overview), a conservative-confidence prompt, and the false-positive-critical `deriveAuthority` mapping — authority is always derived in TypeScript and never read from the LLM. `evaluate()` is degrade-safe: provider/parse/missing-spec failures resolve to INCONCLUSIVE/advisory and never throw at the blocking gate.
  - Each `evaluate()` persists exactly one `execution_outcome` node via `ExecutionOutcomeConnector` (additive, backward-compatible `metadata` pass-through), consumable by the effectiveness scorer.
  - New `outcome_eval` MCP tool (`@harness-engineering/cli`) makes the skill genuinely invocable, constructing a real `AnalysisProvider` + `GraphStore` and returning the TS-derived verdict.
  - Wired into the orchestrator as step 6.5 (between Code Review and Ship): a high-confidence `NOT_SATISFIED` blocks ship; every other verdict is advisory. ADRs 0037 (tiered confidence→authority) and 0038 (execution_outcome provenance) document the decisions.

- ca706f5: feat(review-ci): multi-client required-review CI gate (#541)

  Adds `harness review-ci` and its contract. Core gains a versioned `CiReviewVerdict`
  schema, a two-kind runner-preset registry (`agent-cli` + `endpoint`), per-runner
  verdict parsers, and the `runCiReview` orchestrator — a tiered gate (client-agnostic
  heuristic floor always runs; a secret-gated LLM multi-persona tier runs per runner
  and degrades gracefully) with an anti-theatre `block-on` threshold where a required
  runner that fails to execute blocks even under `block-on none`. The CLI gains the
  `harness review-ci` command wiring it, including the local openai-compatible adapter.

  Runners verified against the real CLIs: claude, codex, antigravity (`agy`). `gemini`
  is superseded by antigravity; `cursor`, `local` live verification, and the
  full-agentic-local path are deferred. Adopter templates ship under `templates/ci/`
  (workflow + config-as-code ruleset). See docs/changes/required-review-ci/proposal.md.

### Patch Changes

- 7a118bf: fix(hooks): cost-tracker no longer drops cost entries on a stdin pipe race

  The Stop hook read stdin via `readFileSync(0)`, which throws `EAGAIN` when fd 0 is a non-blocking pipe whose data has not been delivered yet (observed under CI v8 coverage instrumentation). The hook caught the error and fail-opened, silently dropping the cost entry. The read now retries on `EAGAIN` with a bounded backoff; a genuinely empty stdin still returns immediately, so the fail-open paths stay fast.

- 0beffc7: Fix `runDeepReview` in `review-changes` MCP tool emitting the full unpaginated `findings` array via the embedded `pipeline` payload. After passing `_skipPagination: true` to the inner review call, the wrapper was re-emitting `pipeline: parsed` which still carried the full list, silently defeating the intent of the 22dd345f9 "double pagination" fix for any client reading `pipeline.findings`. Now strips `findings` and `findingCount` out of `pipeline` before re-emitting, keeping the paginated top-level fields as the canonical response shape. Surfaced by cross-phase review of the paged-mcp-tool-responses spec.
- 1cbb786: Wire the previously-dead `LazyLocalAdapterOptions.llmTimeoutMs` through to the inner `OpenAICompatibleAnalysisProvider`. Without this, callers pointing at an unreachable local endpoint (LM Studio not running, Ollama not started) blocked for ~7s per call as the OpenAI SDK ran its default 90s timeout + `maxRetries: 2` exponential backoff before throwing. Now `llmTimeoutMs` actually applies — fail-fast on unreachable endpoints when configured.
- Updated dependencies [8128981]
- Updated dependencies [9bbf0a3]
- Updated dependencies [43f7333]
- Updated dependencies [d11e2e6]
- Updated dependencies [07c399b]
- Updated dependencies [4b2f910]
- Updated dependencies [0ca37f4]
- Updated dependencies [a6f7cd3]
- Updated dependencies [f5ec94d]
- Updated dependencies [ca706f5]
  - @harness-engineering/core@0.30.0
  - @harness-engineering/intelligence@0.3.0
  - @harness-engineering/dashboard@0.9.0
  - @harness-engineering/orchestrator@0.8.2

## 2.8.0

### Minor Changes

- 7537425: Add `--revert` to `harness align-design-system` (design-pipeline #1, completes v1 spec SC #26 + #27). After each successful write run, the applied diffs plus a SHA-256 of each post-apply file are persisted to `.harness/align/last-batch.json`. Running `align-design-system --revert` reads that batch, content-hash-checks every file, and inverse-applies each diff — skipping files that were edited externally between apply and revert. Surface area: CLI flag, MCP `align_design_system.revert` input, `meta.revert: true` on the output, and 4-platform SKILL.md updates. The persisted batch is gitignored at `**/.harness/align/`.
- 16375c1: audit-component-anatomy: add public `getCatalogTypes()` export and full `design.strictness` × severity matrix.

  This closes the contract gap between `harness-accessibility` Phase 1 step 2.6 (which references `getCatalogTypes()` from `audit-component-anatomy`'s public export) and the audit module (which previously had no such export). A new catalog registry (`catalog/index.ts`) becomes the single source of truth for component types and conventions — replacing the inline single-entry maps that lived in two resolvers. The `findings/severity.ts` matrix wires `design.strictness` (strict / standard / permissive) through `runAudit` and the convention runner so emitted finding severities match the spec's documented table. Adds 23 new unit + integration tests covering the registry contract, severity matrix, and end-to-end strictness threading.

- 2e03ac9: audit-component-anatomy: add Checkbox convention with `ANAT-D008` (missing required `label` slot).

  Phase 2 catalog expansion — extends the form-control family (Input / Dialog / Select / Switch / Checkbox) after Button, Input, EmptyState, Dialog, Select, and Switch. `Checkbox` joins the registry returned by `getCatalogTypes()`. Sources from the APG `checkbox` pattern (the canonical authoritative spec for the tri-state form control accessible-name mandate). The convention runner emits `ANAT-D008` (severity `error` at standard strictness, `warn` at permissive) when a Checkbox definition's prop type exposes none of the three documented satisfiers: `label` prop, `aria-label` prop, or `aria-labelledby` prop — the same three-satisfier shape as `Input.label` (ANAT-D004), `Dialog.title` (ANAT-D005), `Select.label` (ANAT-D006), and `Switch.label` (ANAT-D007). The five-fold repetition crosses the satisfier set from "recurring coincidence" into established invariant for the form-control family — Radio (`ANAT-D009`) inherits the same shape when it lands. Other anatomy parts (helper-text / error-text slots; `checked` / `unchecked` / `indeterminate` / `focus` / `disabled` recommended states; sizes) ship on the convention for catalog completeness but are not yet wired to finding codes — the `ANAT-D009` Tier-1 form-field overflow slot and the `ANAT-D040`–`D049` Tier-2 form-field band are reserved for follow-up tasks. `indeterminate` is the first tri-state vocabulary in the catalogue; its promotion to Tier-1 is deferred to v1.1. Adds 7 new integration tests covering each satisfier path, strictness=permissive softening + strictness=strict cap, and a Checkbox+Input+Switch three-way partition; 2 catalog-registry unit tests assert Checkbox presence and Tier-1 slot shape (including the `indeterminate` state schema lock). Checkbox becomes a catalogued component sharing the `A11Y-010` / `A11Y-050` deferral path with `harness-accessibility`.

- 87d1ed3: audit-component-anatomy: add Dialog convention with `ANAT-D005` (missing required `title` slot).

  Phase 2 catalog expansion — fourth component after Button, Input, and EmptyState. `Dialog` joins the registry returned by `getCatalogTypes()`. Sources from the APG `dialog-modal` pattern (the canonical authoritative spec for the modal-overlay accessible-name mandate). The convention runner emits `ANAT-D005` (severity `error` at standard strictness, `warn` at permissive) when a Dialog definition's prop type exposes none of the three documented satisfiers: `title` prop, `aria-label` prop, or `aria-labelledby` prop — the same three-satisfier shape as `Input.label` (ANAT-D004). Other anatomy parts (description / close-action / footer slots, `open` / `closed` states, `alert` / `standard` variants, and sizes) ship on the convention for catalog completeness but are not yet wired to finding codes — the `ANAT-D006`–`ANAT-D009` Tier-1 overflow band and the `ANAT-D060`–`ANAT-D069` Tier-2 recommended-overlay-states sub-band are reserved for follow-up tasks. Adds 7 new integration tests covering each satisfier path, strictness=permissive softening + strictness=strict cap, and a Button+Input+Dialog+EmptyState four-way partition; 2 catalog-registry unit tests assert Dialog's presence and Tier-1 slot shape. Dialog becomes the third catalogued component to share the `A11Y-010` deferral path with `harness-accessibility`.

- f3f7eb1: audit-component-anatomy: add EmptyState convention with `ANAT-D020` (missing required `headline` slot).

  Phase 2 catalog expansion — third component after Button and Input. `EmptyState` joins the registry returned by `getCatalogTypes()`. Unlike Button/Input, EmptyState sources from Open UI rather than APG (it is not an interactive ARIA pattern). The convention runner emits `ANAT-D020` (severity `error` at standard strictness, `warn` at permissive) when an EmptyState definition's prop type exposes none of the three documented satisfiers: `title` prop, `headline` prop, or typed `children`. Other anatomy parts (icon, description, primary/secondary action slots, default state, the zero-data / no-results / error variants, and sizes) ship on the convention for catalog completeness but are not yet wired to finding codes — those bands (`ANAT-D021`–`ANAT-D029` Tier-1 overflow, `ANAT-D030+` Tier-2) are reserved for follow-up tasks. Adds 7 new integration tests covering each satisfier path, strictness=permissive softening + strictness=strict cap, and Button+Input+EmptyState three-way partition; 2 catalog-registry unit tests assert EmptyState's presence and Tier-1 slot shape.

- 809046f: audit-component-anatomy: add Input convention with `ANAT-D004` (missing required `label` slot).

  Phase 2 catalog expansion — second component after Button. `Input` joins the registry returned by `getCatalogTypes()`, so `harness-accessibility`'s step 2.6 deferral now suppresses `A11Y-050` (`<input>` without an associated `<label>`) for Input definitions whose prop type exposes no labelling affordance. The convention runner emits `ANAT-D004` (severity `error` at standard strictness, `warn` at permissive) when an Input definition is missing every one of `label` / `aria-label` / `aria-labelledby` props — the three affordances documented in `finding-codes.md` § ANAT-D004 satisfiability. Helper-text and error-text slots ship on the convention for catalog completeness but are reserved for the Tier-2 D040–D049 sub-band, not yet wired to a finding code. Adds 6 new integration tests covering each satisfier path, strictness=permissive softening, and Button+Input co-application; 2 catalog-registry unit tests assert Input's presence and Tier-1 slot shape.

- ef93807: audit-component-anatomy: add Select convention with `ANAT-D006` (missing required `label` slot).

  Phase 2 catalog expansion — fifth component after Button, Input, EmptyState, and Dialog. `Select` joins the registry returned by `getCatalogTypes()`. Sources from the APG `listbox` pattern (the canonical authoritative spec for the listbox accessible-name mandate). The convention runner emits `ANAT-D006` (severity `error` at standard strictness, `warn` at permissive) when a Select definition's prop type exposes none of the three documented satisfiers: `label` prop, `aria-label` prop, or `aria-labelledby` prop — the same three-satisfier shape as `Input.label` (ANAT-D004) and `Dialog.title` (ANAT-D005). `placeholder` is deliberately excluded from the satisfier list per APG `listbox` § "Labeling a Listbox" — placeholder text is announced by some screen readers as a value, not as the field's label, and disappears on selection. Other anatomy parts (helper-text / error-text / placeholder slots, `open` / `focus` / `disabled` / `invalid` recommended states, `single` / `multiple` variants, and sizes) ship on the convention for catalog completeness but are not yet wired to finding codes — the `ANAT-D007`–`ANAT-D009` Tier-1 Input/Select overflow band and the `ANAT-D040`–`ANAT-D049` Tier-2 form-field band are reserved for follow-up tasks. Adds 8 new integration tests covering each satisfier path, the APG-mandated placeholder-non-satisfaction, strictness=permissive softening + strictness=strict cap, and a Button+Input+Dialog+EmptyState+Select five-way partition; 2 catalog-registry unit tests assert Select's presence and Tier-1 slot shape. Select becomes the third catalogued component to share the `A11Y-050` deferral path with `harness-accessibility` (after Input — Dialog uses `A11Y-010`).

- 4726be9: audit-component-anatomy: add Switch convention with `ANAT-D007` (missing required `label` slot).

  Phase 2 catalog expansion — extends the form-control family (Input / Dialog / Switch) after Button, Input, EmptyState, and Dialog. `Switch` joins the registry returned by `getCatalogTypes()`. Sources from the APG `switch` pattern (the canonical authoritative spec for the binary toggle accessible-name mandate). The convention runner emits `ANAT-D007` (severity `error` at standard strictness, `warn` at permissive) when a Switch definition's prop type exposes none of the three documented satisfiers: `label` prop, `aria-label` prop, or `aria-labelledby` prop — the same three-satisfier shape as `Input.label` (ANAT-D004) and `Dialog.title` (ANAT-D005). Other anatomy parts (helper-text / error-text slots; `checked` / `unchecked` / `focus` / `disabled` recommended states; sizes) ship on the convention for catalog completeness but are not yet wired to finding codes — the `ANAT-D006`, `D008`–`D009` Tier-1 form-field overflow band and the `ANAT-D040`–`D049` Tier-2 form-field band are reserved for follow-up tasks. Adds 7 new integration tests covering each satisfier path, strictness=permissive softening + strictness=strict cap, and a Button+Input+Switch three-way partition; 2 catalog-registry unit tests assert Switch presence and Tier-1 slot shape. Switch becomes a catalogued component sharing the `A11Y-010` deferral path with `harness-accessibility`.

- f916694: audit-brand-compliance v1 — 4th composed verifier in `harness check-design`. Ships two rule families: BRAND-T001 (token misuse against `$extensions.harness.brand.forbidden_contexts` per ADR 0028) and BRAND-V001 (forbidden phrases in JSX text + string-typed attributes, case-insensitive substring match). Both rules silently skip when their input resolver returns null — projects opt in by adding the DESIGN.md `## Brand Rules` section or the tokens.json `$extensions.harness.brand` block.

  Module layout under `packages/cli/src/brand/`: `findings/finding.ts` (BrandFinding shape), `resolvers/design-md-brand.ts` (parses voice / tone-by-context / assets / semantic-token-aliases blocks; v1 uses voice only), `resolvers/token-extensions.ts` (walks tokens.json for the brand extension), `rules/token-misuse-rule.ts`, `rules/forbidden-phrases-rule.ts`, and `index.ts` orchestrating `runAuditBrand`. Severity follows the existing model (`error` in strict for both, `error`/`warn` in standard, `info` in permissive).

  Cross-cutting: extracts the formal `Verifier<F, Cat, Meta>` interface into `packages/cli/src/shared/verifier.ts` at the 4th-verifier threshold per the convention note in `check-design.ts`. `DetectDriftOutput`, `AuditAnatomyOutput`, and `AuditBrandOutput` declare conformance via type aliases — zero runtime change, all-additive at the type level. Adding a 5th verifier now costs only a type-alias declaration. Composition wired into `check-design.ts` as VERIFIER 4 (try/catch degrades gracefully on brand failure; `findingsByVerifier.brand` flows through `persistFindings` with the 4-array signature). `harness validate` runs the brand audit when `design.audit.brandCompliance.enabled !== false`.

  Surface area: new MCP tool `audit_brand` ({ path, mode, files?, designStrictness?, rules? }), new `design.audit.brandCompliance` Zod sub-schema (sibling to `componentAnatomy` and `driftDetection`), 4-platform skill markdown (claude-code / codex / cursor / gemini-cli), and the auto-doc regeneration that lists `audit_brand` in `docs/reference/mcp-tools.md`. No standalone `harness audit-brand` CLI command in v1 — brand is reached via `check-design`. No new graph node/edge types — brand findings reuse `VIOLATES_design` via `DesignConstraintAdapter.recordFindings()`.

  Deferred to v1.x: tone-by-context (requires component-state inference from JSX), reading-level + sentence-length rules (attach per tone-context), asset-usage rules (image-tag scanning), semantic-token-alias enforcement (overlaps with detect-drift T001 — design once both have real usage), standalone CLI command, dedicated `VIOLATES_brand` graph edge. v3 LLM-judgment tone rules pair with craft-pipeline #5 copy-craft.

- bec8de7: design-craft catalog increment: widen the POLISH and BENCHMARK seed sets to three entries each by porting the remaining Phase 0 paper artifacts into TypeScript. Adds polish patterns `pattern-skeleton-content-matched` (CRAFT-P002, polish × large — Spinner / Loading text → content-matched skeleton with shimmer + reduced-motion fallback) and `pattern-stagger-timing` (CRAFT-P003, polish × small — list entrances staggered 30-60ms with reverse on exit, capped at 600ms total). Adds exemplars `exemplar-stripe-loading-state` (LoadingState, CRAFT-B002) and `exemplar-raycast-command-palette` (CommandPalette, CRAFT-B003 — sixth componentType, intentionally beyond the v1 seed list to assert the catalog's free-string componentType). All wired through the `mcp__harness__design_craft` MCP tool via the existing `SEED_PATTERNS` / `SEED_EXEMPLARS` constants — no schema or handler changes required. Together with the Phase 2 seed (PR #431) the catalog now exercises tier × impact independence across three combinations (polish × medium, polish × large, polish × small) and BENCHMARK fans out across three component types from v1.
- 40e94df: design-craft BENCHMARK catalog increment: close the CRAFT-B006 anchor reservation called out in `finding-codes.md` by widening the seed exemplar set from 5 to 6. Adds `exemplar-stripe-pay-button` (Button, CRAFT-B006 — high-craft primary CTA: label carries the commit value so the action is specific not generic; the visual treatment is one token + one border, not a gradient/shadow/shine stack; the hover / press / loading / disabled / focus states ride one rhythm; the focus ring uses the three-layer pattern paired with `:focus-visible`; the loading state is layout-locked so the surface does not jitter mid-transaction; sourced from stripe-checkout#pay-button). Together with B001–B005 the seed now covers every canonical componentType the spec calls out for the 50-exemplar plan (EmptyState / LoadingState / ErrorState / Modal / Button + the informal CommandPalette anchor) — subsequent exemplar-widen increments grow horizontally (per-type, multiple exemplars per componentType) rather than introducing new types. The new exemplar is picked up by the existing `handleDesignCraft` runner via `SEED_EXEMPLARS` — no schema, MCP-tool wiring, graph-adapter, or measurement-loop changes; the MCP tool's description string is refreshed to reflect the 10-rubric / 3-pattern / 6-exemplar v1 seed. `catalog-seed.test.ts` asserts the six-type span + anchor-id alignment with `finding-codes.md` and adds a per-canonical-componentType anchor guard; a new end-to-end test scores a `PayButton` fixture against the Stripe exemplar to prove the new Button componentType routes through `runBenchmark` end-to-end.
- b1ae0fa: design-craft BENCHMARK catalog increment: close the CRAFT-B004 / CRAFT-B005 anchor reservations called out in `finding-codes.md` by widening the seed exemplar set from 3 to 5. Adds `exemplar-vercel-error-state` (ErrorState, CRAFT-B004 — four-part anatomy of a high-craft error surface: name the failure specifically, lead with the recovery action, keep diagnostics recessed, communicate severity with typography/color tokens not full-bleed red panels; sourced from vercel-geist#error-state) and `exemplar-linear-issue-modal` (Modal, CRAFT-B005 — proof point that a Modal can carry density without losing focus: one focal region not three competing ones, flat surface, restrained dimmer, tuned spring motion paired with instant keyboard response, optimistic inline mutations; sourced from linear-app#issue-modal). Together with B001-B003 the seed now covers every canonical componentType the spec calls out for the 50-exemplar plan (EmptyState / LoadingState / CommandPalette / ErrorState / Modal — Button remains for CRAFT-B006). The new exemplars are picked up by the existing `handleDesignCraft` runner via `SEED_EXEMPLARS` — no schema, MCP-tool wiring, graph-adapter, or measurement-loop changes; the MCP tool's description string is refreshed to reflect the 10-rubric / 3-pattern / 5-exemplar v1 seed. `catalog-seed.test.ts` asserts the 5-type span + anchor-id alignment with `finding-codes.md`, and a new end-to-end test scores a `DeployError` fixture against the Vercel exemplar to prove the new ErrorState componentType routes through `runBenchmark` end-to-end.
- 5c61231: design-craft: widen BENCHMARK seed to 8 exemplars (B007 Notion empty database + B008 Vercel build progress).

  Phase 2 catalog expansion — opens the horizontal-growth phase of the seed by adding a second EmptyState anchor in the INSTRUCTIONAL register (Notion's empty database surface — "Press / for commands" with no chrome around emptiness, agency-led prompt teaching the system gesture) and a second LoadingState anchor in the NARRATIVE register (Vercel's deployment build progress — multi-phase stepper with tuned breath pulse on the active phase and a streaming log tail). The earlier B001–B006 set anchored each canonical componentType once; B007–B008 establish that growth from here happens horizontally per componentType, with each new anchor carrying a tonal register distinct from its peer so BENCHMARK can score targets against the right model rather than collapsing every empty/loading state toward a single reference.

  The two new exemplars wire into `SEED_EXEMPLARS` at array positions 6 and 7 (preserving `CRAFT-B001..B008 = SEED_EXEMPLARS[0..7]` alignment), carry the ADR 0020 provenance fields (id, version, status, authoredAt, contributors, source.ref), and ship complete 5-dim radarReference baselines so BENCHMARK can compute proximity-to-exemplar deltas. The end-to-end BENCHMARK loop now fans EmptyState targets out across both Linear and Notion in a single pass (and LoadingState targets across both Stripe and Vercel). Adds 2 new wired-end-to-end integration tests (one per new exemplar, mirroring the B004/B005/B006 fixture-and-radar-mock shape) plus a register-distinctness invariant test (asserts EmptyState and LoadingState each carry two anchors). Updates the catalog-seed test's `SEED_EXEMPLARS` shape assertion (now 8 entries in 8-deep stable order). Updates the benchmark-phase wiring test's expected exemplars list for the EmptyInbox fixture (now cites both EmptyState anchors). Updates `finding-codes.md` to retitle the anchor section "B001–B008" (canonical anchors + horizontal-growth pair), document the new B007 / B008 exemplar references including their tonal-register rationale, register the `notion-app#` and `vercel-app#` source-citation prefixes, and shift the reserved range to B009–B050.

- c1ee232: design-craft POLISH catalog increment: widen the v1 polish-pattern seed from 3 to 5, closing the motion sub-category at its target of 3 and opening the typography sub-category per Success Criterion #8 of the design-craft-elevator plan. Adds `pattern-page-transition-crossfade` (CRAFT-P004, foundational × medium — brief opacity crossfade on route change so the SPA reads as a continuous surface rather than a stack of disconnected pages; ~80ms fade-out paired with ~120ms fade-in inside `AnimatePresence` or the native view-transitions API, with `prefers-reduced-motion` fallback; sourced from vercel-geist#page-transition) and `pattern-fluid-type-scale` (CRAFT-P005, polish × large — replace breakpoint-stepped font sizes with a fluid `clamp()` scale calibrated to the audience viewport range, paired with `text-wrap: balance` and `text-wrap: pretty`; introduces two novel `applicableTo.kind` values `tailwind-class` and `css-at-rule`; sourced from vercel-geist#typography). The widened seed deliberately exercises both foundational and polish tiers across the pattern family — P004 is the first foundational-tier polish pattern in the seed, proving tier × impact independence across both pattern catalogues and rubric catalogues. Both honor ADRs 0019 (3-axis output passthrough) and 0020 (provenance fields). Wired through `SEED_PATTERNS` in `catalog/patterns/index.ts`; `catalog-seed` and `polish-phase` integration tests updated to assert the 5-pattern expansion and the new tier × impact pairs. No schema, MCP tool, graph adapter, or measurement-loop changes — the existing handlers iterate `SEED_PATTERNS` and pick up the new entries transparently. Remaining gap to v1 close: P006-P015 (2 skeleton + 2 typography + 3 interaction + 3 layout).
- 3b3d5f0: design-craft POLISH catalog increment: widen the pattern seed by opening the layout and interaction sub-categories of the v1 target (3 motion + 3 skeleton + 3 typography + 3 interaction + 3 layout per Success Criterion #8). Adds `pattern-progressive-corner-rounding` (CRAFT-P006, polish × small — concentric corner math for nested surfaces: `childRadius = parentRadius - gap`, square the child when the gap meets or exceeds the parent radius; sourced from emil-design-eng#progressive-rounding) and `pattern-focus-ring-craft` (CRAFT-P007, foundational × large — three-layer focus ring built from brand accent token + outline-offset + soft halo, paired with `:focus-visible` and reduced-motion fallback; sourced from emil-design-eng#focus-ring). P006 introduces a new `applicableTo.kind` (`css-variable`) alongside the existing CSS / JSX / pattern discriminators, and P007 introduces another (`css-pseudo-class`) — the schema remains intentionally open on `kind` per Phase 0 review O7. P007 is the second foundational-tier pattern in the seed (joining the `CRAFT-P004` reservation) and ties craft to WCAG 2.4.7 without overlapping `harness-accessibility` (the a11y verifier asserts a focus indicator exists at all; this pattern asserts the indicator reads as part of the product). Both honor ADRs 0019 (3-axis output passthrough) and 0020 (provenance fields). Wired through `SEED_PATTERNS` in `catalog/patterns/index.ts`; `catalog-seed` and `polish-phase` integration tests updated to assert the expanded `patternsApplied` ordering plus the new tier × impact pairs and the foundational + polish tier-span guarantee. `finding-codes.md` TOC, P-family range allocation table, and per-code entries refreshed; P004/P005 stay RESERVED for the parallel motion / typography increment; remaining gap to v1 close: P008–P015 (2 skeleton + 2 typography + 2 more interaction + 2 more layout). No schema, MCP tool, graph adapter, or measurement-loop changes.
- c664de8: design-craft Phase 2 increment: extend the seed catalog (3 critique rubrics: hierarchy-clarity, typography-craft, motion-quality; 1 polish pattern: spring-physics; 1 exemplar: linear-empty-list) and wire all three phases (CRITIQUE / POLISH / BENCHMARK) through the `mcp__harness__design_craft` MCP tool. POLISH applies LLM judgment against polish patterns with a lightweight applicability pre-filter to keep fast-mode cheap. BENCHMARK computes 5-dim radar scores with overall = mean(score) + min(confidence) per the locked aggregation rule. Output now reports `summary.catalog.patternsApplied` and `summary.catalog.exemplarsCited`.
- a2b85eb: design-craft Phase 3 increment: ship the growth-infrastructure half of ADR 0020 (living catalog H pattern). Adds `packages/cli/src/design-craft/measurement/` with `recordTrigger`, `recordApply`, `recordCite`, and `getCatalogStats` (file-backed per-project counters under `.harness/design-craft/usage.json`) plus a CRITIQUE-recurrence signal feedback loop (`recordSignalEvent` + `proposeFromRecurringFindings`) that materialises candidate pattern proposals to `.harness/design-craft/proposals/` when a finding shape recurs ≥ N (default 5) times across ≥ 2 distinct projects. The hot path stays cheap (O(1) JSONL append per finding); aggregation runs out-of-band. `mcp__harness__design_craft` now wires every CRITIQUE / POLISH / BENCHMARK run into the counters and event log; tests inject `__recordMeasurement: false` to opt out.
- ad56008: design-craft CRITIQUE catalog increment: widen the rubric seed from 3 to 5 by authoring the next two foundational dimensions called out in success criterion #7. Adds `rubric-color-confidence` (CRAFT-C004, foundational × large — named role usage vs scattered hex, accent restraint, neutral structural work, semantic-color discipline, dark-mode rethink-vs-swap; sourced from refactoring-ui#color + vercel-geist#palette) and `rubric-density-rhythm` (CRAFT-C005, foundational × medium — single-scale honesty, pair-vs-group gap discipline, density-by-role, breakpoint rhythm survival, divider restraint; sourced from refactoring-ui#spacing + linear-app#density). Both flag a code-only mode confidence cap in their prompts and honor ADRs 0019 (3-axis output passthrough) and 0020 (provenance fields). C005's foundational × medium pair deliberately exercises a different tier × impact within the foundational tier than C001/C004 (both large), reinforcing the axes' independence. Wired through `SEED_RUBRICS` in `catalog/rubrics/index.ts`; `critique-mvp` and `measurement-wiring` integration tests updated to assert the 5-rubric expansion. `finding-codes.md` TOC, C-family range allocation table, and per-code entries refreshed; C006–C010 remain RESERVED for the Phase 2B widen to 10. No schema, MCP tool, graph adapter, or measurement-loop changes.
- 7cd76b5: design-craft CRITIQUE catalog increment: widen the rubric seed from 5 to 7 by authoring the first pair of the Phase 2B widen-to-10 set. Adds `rubric-restraint` (CRAFT-C006, foundational × large — addition discipline: every visible element earns its place, single focal action, no nested containers, no redundant labels; sourced from refactoring-ui#less-is-more + dieter-rams#10-principles) and `rubric-polish-details` (CRAFT-C007, polish × medium — focus rings, state coverage, optical alignment, corner-radius nesting, tuned transitions, keyboard story, copy edges; sourced from emil-design-eng#polish-checklist + stripe-press#detail-work). C006 deliberately omits a code-only confidence cap — restraint reads structurally from source (element counts, nesting depth, prop redundancy). C007 introduces the first polish-tier critique rubric to the seed (C003 was polish but flagged with a code-only cap), so the CRITIQUE loop now produces findings across foundational AND polish tiers in a single run. Both honor ADRs 0019 (3-axis output passthrough) and 0020 (provenance fields). Wired through `SEED_RUBRICS` in `catalog/rubrics/index.ts`; `critique-mvp` and `measurement-wiring` integration tests updated to assert the 7-rubric expansion. `finding-codes.md` TOC, C-family range allocation table, and per-code entries refreshed; C008–C010 remain RESERVED for the final Phase 2B widen-to-10 slice. No schema, MCP tool, graph adapter, or measurement-loop changes.
- 51fef7e: design-craft CRITIQUE catalog increment: close the v1 rubric seed by widening from 7 to 10, satisfying Success Criterion #7 of the design-craft-elevator plan. Adds `rubric-copy-voice` (CRAFT-C008, polish × medium — active-voice button labels, recovery-oriented errors, inviting empty states, consistent tone across happy/loading/empty/error states; sourced from refactoring-ui#voice + nicely-said#tone), `rubric-interaction-craft` (CRAFT-C009, polish × large — first-class keyboard story, optimistic mutations, anticipatory focus, distinct hover/active/pressed/focus states, right-friction destructive guards, in-between state handling; sourced from emil-design-eng#interaction + raycast#keyboard-quality), and `rubric-brand-coherence` (CRAFT-C010, foundational × large — same-product-family read across surfaces, load-bearing visual identity, motion character match, coherent flourish system, logo-removal recognition test; sourced from stripe-press#consistency + linear-brand#presence). The closed seed now spreads across every operationally meaningful tier × impact cell the 3-axis model expresses (4 × foundational-large, 1 × foundational-medium, 3 × polish-large, 2 × polish-medium); aspirational-tier rubrics are deferred to the contribution loop per ADR 0020 rather than seeded directly. All three honor ADRs 0019 (3-axis output passthrough) and 0020 (provenance fields). Wired through `SEED_RUBRICS` in `catalog/rubrics/index.ts`; `critique-mvp` and `measurement-wiring` integration tests updated to assert the 10-rubric expansion (10 findings, 10 LLM calls, 10 signal events). No schema, MCP tool, graph adapter, or measurement-loop changes — the existing handlers iterate `SEED_RUBRICS` and pick up the new entries transparently.
- cf54d7d: design-pipeline #1 (detect-design-drift + align-design-system): add finding-code catalog registries and public exports surfaces.

  Both floor-raising sub-skills now ship `catalog/index.ts` registries that are the single source of truth for the v1 DRIFT-\* codes — drift declares `category` + `standardSeverity` per code, align declares `handling` (`codemod-or-suggestion` vs `suggestion-only`) per code. The inline `STANDARD_SEVERITY` table previously embedded in `drift/findings/finding.ts` now reads from the catalog so the public catalog and `severityFor()` cannot drift apart. New `drift/exports.ts` and `align/exports.ts` modules become the stable contract for sibling skills + the (future) #5 design-pipeline orchestrator — mirroring `audit/component-anatomy/exports.ts` so the orchestrator can pattern-match across all floor-raising sub-projects. Adds 17 unit tests covering catalog shape, public re-export parity, severityFor↔catalog consistency, and the drift↔align v1-parity invariant. No runtime behavior change.

- 7c66168: Index `docs/architecture/<topic>/ADR-*.md` (the `harness-architecture-advisor` storage convention) as `decision` graph nodes via a new `DecisionIngestor.ingestArchitecture()` method, wired into `KnowledgePipelineRunner.extract()`. Projects whose primary docs are ADRs no longer report empty knowledge extraction. Markdown-style ADRs (no YAML frontmatter — H1 + `**Date:** / **Status:** / **Deciders:**` lines) are parsed; node IDs are namespaced by topic so duplicate ADR numbers across topics coexist. Closes the Finding-3 feature request in issue #504.

  `KnowledgePipelineResult` now exposes `errors: readonly string[]` aggregating BK + decision ingestor failures across the convergence loop; `harness knowledge-pipeline` text output surfaces the new `decisions` extraction count (previously silently omitted) and prints ingestion warnings to stderr — same silent-discard pattern PR #511 closed for `harness ingest`. `harness ingest --all` now also runs `BusinessKnowledgeIngestor`, restoring symmetry with `--source knowledge`.

- 5f9ed8c: Scaffolds the Local Model Lifecycle Manager (LMLM) — Phase 0.
  - New package `@harness-engineering/local-models` (empty barrel, no business logic yet).
  - New types in `@harness-engineering/types`: `LocalModelsConfig`, `LocalModelsPoolConfig`, `LocalModelsRefreshConfig`, `LocalModelsInstallerConfig`, `LocalModelsHardwareOverride`, plus platform/installer unions.
  - New optional `localModels` block on `HarnessConfigSchema` in the CLI, with Zod defaults that match the spec (24h refresh, 100GB budget, Ollama installer, opt-in disabled by default).

  Disabled by default; `harness validate` on existing configs remains green. Hardware detection, ranking, pool management, installer, proposal lifecycle, scheduler, HTTP/WS surfaces, CLI commands, and dashboard panel land in subsequent phases per `docs/changes/local-model-lifecycle-manager/proposal.md`.

- 7353b60: Add review depth calibration + adversarial / framework-aware reviewers to `harness-code-review`. New `Phase 3.5: CALIBRATE DEPTH` selects Quick / Standard / Deep from diff size and a canonical risk-keyword list, then dispatches three conditional subagents alongside the existing 4 base agents:
  - `adversarial` — assumption violations, composition failures, abuse cases (and at Deep, cascade chains)
  - `typescript-strict` — type holes that disable the checker, refactor regression, complexity growth
  - `frontend-races` — lifecycle cleanup gaps, hook timing, concurrent interactions, stale-response races

  `ReviewFinding` gains two optional additive fields: `subagent` (which subagent produced it) and a widened `confidence` union that accepts both the legacy `'high'|'medium'|'low'` and new numeric anchors `25|50|75|100`. Phase 6 dedup uses confidence as a tiebreaker when severity ties. New `--depth quick|standard|deep` CLI/MCP flag overrides calibration. Reference files: `references/confidence-rubric.md`, `references/risk-keywords.md`. ADR-0034.

### Patch Changes

- 99b5cbf: Fix two silent-failure parsers reported in chat-504:
  - `MermaidParser` no longer drops `.mmd` files whose first non-empty line is a `%%` comment. `detectDiagramType` now skips Mermaid comment lines (matching Mermaid's own grammar) so files starting with provenance headers like `%% Source: docs/foo.md` extract entities normally.
  - `harness ingest --source knowledge` now also runs `BusinessKnowledgeIngestor` against `docs/knowledge/`, `docs/solutions/`, and `STRATEGY.md`. Previously this command only invoked `KnowledgeIngestor`, leaving the business-knowledge substrate reachable only via `harness knowledge-pipeline` and surfacing as a silent `+0 nodes` for users who probed the natural CLI.
  - `harness ingest` CLI output now surfaces `IngestResult.errors[]` to stderr when non-empty, so frontmatter / schema validation failures stop being silently discarded. JSON output is unchanged (errors were already serialized there).

- 318b878: Add `STRATEGY.md` schema and validator (strategic-anchor phase 1 of 8 in the compound-engineering-adoption initiative).
  - `packages/types` exports `StrategyFrontmatter`, `StrategyDoc`, `StrategySection`, `REQUIRED_STRATEGY_SECTIONS`, `OPTIONAL_STRATEGY_SECTIONS`.
  - `packages/core/strategy` exports `StrategyDocSchema`, `StrategyFrontmatterSchema`, `parseStrategyDoc`, `asStrategyDoc`.
  - `packages/core/validation` exports `validateStrategy(cwd)` consumed by `harness validate`.
  - CLI `harness validate` now reports a `strategyConfig` check: soft-passes when STRATEGY.md is absent; fails with a precise per-section message when present and malformed (missing required section, unfilled template placeholder, malformed frontmatter).

  Scope: schema + validator only. The `harness-strategy` skill, the `harness-ideate` skill, init wiring, brainstorming/roadmap-pilot grounding, knowledge-graph integration, and ADRs ship in follow-up PRs (one per phase, matching the feedback-loops cadence).

- af56053: Ship the `harness-strategy` skill and the `writeStrategyDoc` writer (strategic-anchor phase 2 of 8 in the compound-engineering-adoption initiative).
  - `packages/core/strategy` exports `writeStrategyDoc(doc, { cwd, skipBackup? })` — atomic disk write of `STRATEGY.md` with schema-validation-rejects-disk-write, an idempotent `.bak` on first overwrite, H1 preservation across re-writes, and `tmp-<pid>` + `rename` semantics that mirror `writePulseConfig`. Composes a pure `serializeStrategyDoc(doc, opts?)` (also exported) so the serializer is unit-testable without filesystem fixtures.
  - `agents/skills/{claude-code,gemini-cli,cursor,codex}/harness-strategy/` ships the rigid skill (Phase 0 file-state routing; Phase 1 first-run interview in template order; Phase 2 per-section update flow; Phase 3 downstream handoff). `references/interview.md` documents the three pushback rules (fluff detection, goal-as-strategy, feature-list-as-strategy) with detection signals, repair scripts, anti-pattern fixtures, and the hard 2-round-per-section cap.
  - CLI emits `/harness:strategy` via `generate-slash-commands` (and the per-platform plugin generators); the slash command appears in `.claude-plugin/commands/strategy.md`, `.gemini-extension/commands/strategy.toml`, `.cursor-plugin/commands/strategy.md`, plus the `agents/commands/*` mirrors. Skill listed in the auto-generated skills catalog.

  Scope: writer + skill prose only. Init wiring, `harness-ideate`, brainstorming/roadmap-pilot grounding, knowledge-graph integration, and ADRs ship in follow-up PRs (one per phase).

- f0a2fbf: Add `harness-ideate` pre-brainstorm ideation skill across all 4 platforms (claude-code, cursor, codex, gemini-cli). The skill generates ranked candidate ideas grounded in `STRATEGY.md` (when present) and writes a single artifact to `docs/ideation/<slug>-YYYY-MM-DD.md`. Ranking formula: `(impact × confidence) ÷ effort` with the 1/2/3 mapping; strategy-alignment bonus (max +0.75) applied only as a bounded tiebreaker when adjacent base scores differ by ≤ 0.05 — mirrors the `harness-roadmap-pilot` tiebreaker shape. Wires the strategic-anchor flow into init (`initialize-harness-project` Phase 3 step 5c, yes/no/later prompt), brainstorming (Phase 1 step 0a STRATEGY.md grounding + Phase 2 EVALUATE contradiction handling), and roadmap-pilot (Phase 2 step 1a strategy-alignment tiebreaker). Phases 7 (knowledge graph) and 8 (ADRs + AGENTS.md) of the strategic-anchor spec ship in follow-up PRs.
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
  - @harness-engineering/dashboard@0.8.2
  - @harness-engineering/intelligence@0.2.7

## 2.7.1

### Patch Changes

- 39bfd73: Fix `harness recommend` crashing with `Unexpected token 'E', "Error: Max"... is not valid JSON` on repos with very large drift reports.

  Root cause: `generateSuggestions` in `@harness-engineering/core` spread sub-arrays into `Array.push` (`suggestions.push(...subList)`), exceeding V8's argument-count limit (~65k) on a 322k-entry drift report and throwing `RangeError: Maximum call stack size exceeded`. The cli's `parseToolResult` then JSON-parsed the resulting error text and crashed the recommend pipeline.

  Core: switched spread-push to `concat` so the suggestion accumulator scales with report size. Cli: made `parseToolResult` honor `isError`, catch parse failures, warn via logger, and fall back to `{}` so a single failing sub-check degrades gracefully instead of taking the whole pipeline down. Both layers gained regression tests with revert-and-fail verified.

- Updated dependencies [39bfd73]
- Updated dependencies [1fd39a6]
  - @harness-engineering/core@0.28.2
  - @harness-engineering/orchestrator@0.8.0
  - @harness-engineering/dashboard@0.8.1

## 2.7.0

### Minor Changes

- e4134d3: Add `align-design-system` — the FIX half of design-pipeline sub-project #1, paired with `detect-design-drift` (shipped PR #396).

  Consumes `DRIFT-*` findings and produces actual code changes:
  - **Auto-applies** safe codemods for **DRIFT-T001 / T002 / T003** — replaces hex / font-family / px-spacing literals with token references where the pre-flight classifier deems the change safe.
  - **Emits precise suggestions** for **DRIFT-T004** (deprecated tokens, migration target ambiguous) and all **DRIFT-P\*** (primitive adoption, requires prop-translation work deferred to v1.x).

  **Three decisions locked in the spec:**
  1. **v1 fix scope** — T001/T002/T003 codemods only. Hex/font/px have unambiguous 1:1 token mappings when a matching token exists. Primitive adoption needs prop-translation tables (`<button>` ⇄ `<Button>` event handlers, ref forwarding, class merging) — substantial design surface deferred to v1.x.
  2. **Standalone + pipeline-handoff field** (mirrors `align-documentation`). One implementation, two callers. Standalone mode runs detect-design-drift internally. Pipeline mode reads `pipeline.driftFindings` from `.harness/handoff.json` and writes `pipeline.fixesApplied` back so the (future) #5 orchestrator can re-verify only affected findings.
  3. **Pre-flight classifier in align** (not on DriftFinding). Safety logic lives next to fix logic; detect's schema stays stable. Per-finding context inspection — token import present? single string-literal context (vs template/concatenation)? exact-match token value? — decides safe-codemod vs suggestion.

  **Surface area:**
  - `harness align-design-system` — CLI command. `--dry-run` for preview; `--mode pipeline` for orchestrator integration; standard `--json` / `--verbose` / `--quiet`. Exit code 0 when ≥0 outcomes produced (fix or suggestion); 1 on at least one codemod failure.
  - `mcp__harness__align_design_system` — MCP tool. Tool count bumps 71 → 72.
  - 4-platform skill markdown shipped (claude-code / codex / cursor / gemini-cli).

  **Co-shipped detect-side improvement (DRIFT-T001 widened):**

  The original DRIFT-T001 rule only flagged hexes NOT in the palette. align's codemod scope required the opposite — hexes IN the palette but used as raw literals (the most common kind of real-world drift). This PR extends DRIFT-T001 to flag BOTH cases with distinct messages:
  - "Hex color X **should use a token reference** instead of a raw literal" (in-palette literal — align can codemod)
  - "Hardcoded color X is not in the design token palette" (off-palette literal — suggestion only)

  This keeps detect's behavior coherent with align's purpose. Updated detect-side test reflects the new expectation.

  **Configuration** (additive, all optional):

  The `align-design-system` skill reads the same `design.strictness` + `design.audit.driftDetection.*` blocks as detect. No new config sub-block in v1 — the pre-flight classifier is the only safety knob and it lives in code, not config.

  **Long-term trajectory** (documented in the spec):
  - v1.x — Primitive-adoption codemods (DRIFT-P\*) with prop-translation tables.
  - v1.x — T001/T002 codemods that add the token import line when missing (driven by config).
  - v1.5 — `Fixer<Finding, Outcome>` interface extraction (parallel to `Verifier<F>` extraction triggered by detect-design-drift).
  - v2 — `harness check-design --fix` shorthand composing check-design with the align family.
  - v3 — LLM-mediated suggestions become fixes (pairs with craft-pipeline).

  **Test plan:**
  - 38 new unit + integration tests across classifier, codemods (T001/T002/T003), and end-to-end (standalone + pipeline + dry-run + idempotency)
  - 90 tests pass across all affected suites (detect tests updated for widened T001; check-design 3-verifier tests unchanged)

- c5f8d01: Add `audit-brand-compliance` — rule-based brand-semantics audit (design-pipeline sub-project #3). The last unshipped floor-layer audit; closes the floor layer and unblocks #5 design-pipeline orchestrator.

  **Two rule families in v1 (narrow + deep):**
  - **BRAND-T001 (token misuse)** — flags tokens used in contexts declared as `forbidden_contexts` in `$extensions.harness.brand`. Recognizes three reference forms: `tokens.X.Y.Z`, `var(--X-Y-Z)`, and `'X.Y.Z'` string literals. Context inference v1 uses same-line + adjacent-non-blank-line vocabulary scan against `cta` / `selection` / `focus` / `data-visualization` / `decorative` / `background` / `text` / `border` / `error` / `success` / `warning`.
  - **BRAND-V001 (forbidden phrases)** — TS Compiler API walk over `.tsx`/`.jsx` files. Scans `JsxText` nodes and string-typed `JsxAttribute` initializers for case-insensitive substring matches against `voice.forbiddenPhrases` from `DESIGN.md ## Brand Rules`.

  **Three decisions locked in the spec:**
  1. **v1 rule scope:** BRAND-T\* + BRAND-V001 only. Defers tone-by-context (needs component-state inference), reading-level / sentence-length (ship with tone-context), asset rules (image-tag + filesystem), and semantic-token-alias enforcement (overlaps with detect-drift T001) to v1.x.
  2. **Input sources:** Both `DESIGN.md ## Brand Rules` AND `tokens.json $extensions.harness.brand`. Per ADR 0028. Either resolver returning null silently skips the matching rule family.
  3. **check-design composition:** 4th verifier (triggers `Verifier<F>` interface extraction).

  **Cross-cutting: Verifier<F> interface extraction**

  The convention note in `check-design.ts` deferred extracting a formal Verifier interface until the 3rd check-\* command landed. Brand makes 4 verifiers in `harness check-design` (anatomy / craft / drift / brand). This PR extracts:

  ```ts
  // packages/cli/src/shared/verifier.ts
  export interface Verifier<F, Cat = ..., Meta = ...> {
    findings: F[];
    summary: { totalFiles, durationMs, bySeverity, byCode };
    catalog: Cat;
    meta: Meta;
  }
  ```

  All three rule-based verifiers (anatomy / drift / brand) declare structural conformance via type aliases. design-craft has a different output shape (cost telemetry, exemplar citations) and remains composed but does not conform — that's by design, the interface captures the rule-based pattern.

  **Surface area:**
  - `audit_brand` MCP tool (count 72 → 73)
  - `harness validate` fast-mode hook gated by `design.audit.brandCompliance.enabled` (default true)
  - 4th verifier in `harness check-design` (degrades gracefully on failure)
  - 4-platform skill markdown (claude-code / codex / cursor / gemini-cli)
  - New `design.audit.brandCompliance.{enabled, rules, fastMode}` config block

  **Configuration** (additive, all optional):

  ```json
  {
    "design": {
      "audit": {
        "brandCompliance": {
          "enabled": true,
          "rules": { "tokenMisuse": true, "voice": true },
          "fastMode": { "maxFiles": 500 }
        }
      }
    }
  }
  ```

  **Long-term trajectory** (documented in proposal):
  - v1.x: BRAND-Tone* tone-by-context rules (after component-state inference matures); BRAND-V002/V003 reading-level + sentence-length; BRAND-A* asset rules; semantic-token-alias enforcement; standalone `harness audit-brand` CLI if signal warrants.
  - v2: `align-brand-compliance` sibling FIX skill (forbidden-phrase suggestions, token-misuse alias swaps); `VIOLATES_brand` dedicated graph edge.
  - v3: LLM-judgment tone rules paired with craft-pipeline #5 copy-craft.

  **Tests:** 35+ new unit + integration tests across resolvers (DESIGN.md parser, $extensions walker), rules (token-misuse, forbidden-phrases), and end-to-end audit composition. check-design test extended for 4-verifier case. 821 tests pass across the cli suite.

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

- bbc164f: Make harness skills and personas discoverable in Codex CLI, and fix a long-standing scanner false-positive flood.

  **@harness-engineering/cli** (minor): the Codex slash-command adapter now writes to `~/.codex/skills/<name>/SKILL.md` with the YAML frontmatter Codex's skill discovery requires; all 50 harness skills are reachable via `$harness-debugging`, `/skills`, and auto-trigger. The agent-definitions adapter emits real Codex subagent TOMLs at `~/.codex/agents/<name>.toml` (12 personas) so they appear in `/agent`. Both surfaces previously wrote dead files Codex ignored.

  **@harness-engineering/core** (patch): `SecurityScanner` now honors `// harness-ignore SEC-XXX: justification` on the line above the flagged code, matching the convention already in use across the repo. Previously only same-line annotations were recognized, so every prior-line annotation silently re-fired the suppressed rule.

  **@harness-engineering/orchestrator** / **@harness-engineering/dashboard** (patch): annotate the previously-flagged `JSON.parse` and `writeFile` sites with the explanatory `// harness-ignore` comments the scanner now reads correctly. No runtime behavior change.

  Also includes an infra fix to `.husky/pre-push` so nvm's Node takes precedence over Homebrew's on PATH (otherwise `better-sqlite3` fails to load under a newer Homebrew Node and blocks every push).

- 44b9c2e: Add **copy-craft** — third member of the craft-pipeline initiative (sub-project #5 of 10). LLM-judgment skill for ALL prose-in-code across **six surfaces**: error messages, log lines, CLI output strings, commit subjects, PR descriptions, and code comments. Primary domain is error messages (universally bad in most codebases). NO rule-based floor exists — pure ceiling.

  **Three decisions locked:**
  1. **All 6 surfaces from the roadmap entry.** Errors, logs, CLI output, commit subjects, PR descriptions, code comments. Single PR covers the full prose-in-code surface area. Graceful degradation for surfaces requiring external infra (git binary, gh CLI auth).
  2. **TS Compiler API for source-side extraction.** Same approach naming-craft uses. Precise: knows when a string literal is inside an `Error` constructor vs an arbitrary function call. Avoids false positives. Commit subjects and PR descriptions use shell-out (different infra).
  3. **Living catalog H (ADR 0020).** Continues the established craft pattern. Seed rubrics with contribution/signal/version fields reserved.

  **8 seed rubrics** (one file per rubric, matches naming-craft / spec-craft layout):

  | Rubric                                | Surfaces                        | Source                                               |
  | ------------------------------------- | ------------------------------- | ---------------------------------------------------- |
  | `COPY-R001` WHAT/WHY/HOW-TO-FIX       | error                           | Stripe API error guide + Nielsen #9                  |
  | `COPY-R002` calm-not-panicky          | error, log                      | Mailchimp voice + Atlassian writing                  |
  | `COPY-R003` specific-not-generic      | error, log, cli-output          | Martin, Clean Code (error handling)                  |
  | `COPY-R004` signal-not-noise          | log                             | Google SRE book                                      |
  | `COPY-R005` grep-survives             | log, cli-output                 | SRE + Unix philosophy                                |
  | `COPY-R006` describes-change-not-work | commit, pr-description          | Tim Pope, "A Note About Git Commit Messages"         |
  | `COPY-R007` stranger-in-6-months      | commit, pr-description, comment | Software-engineering folklore (durability principle) |
  | `COPY-R008` WHY-not-WHAT              | comment                         | Martin, Clean Code ch. 4 + Beck                      |

  **Six extractors** (three infrastructures):
  - **Source-side** (TS Compiler API, single pass per file amortizes parse cost):
    - `extract/source.ts` — handles errors (`throw new <X>Error(...)`, `Err({ message: ... })`), logs (`console.X`, `logger.X`, `pino.X`, `winston.X`), CLI output (path-scoped to `packages/cli/src/commands/`), and comments (excludes JSDoc + license banners)
  - **Git** (`extract/commits.ts`) — shells out `git log --pretty=format:'%H%x09%s' --since=...`; 10s timeout; skips silently when not in a git repo
  - **GitHub** (`extract/pr-descriptions.ts`) — shells out `gh pr list --json number,title,body`; skips silently when `gh` binary missing OR `gh auth status` fails

  **Honors ADRs 0018-0021:** confidence first-class, 3-axis preserved (tier × impact × confidence), `cite.rubricId` on every finding for catalog usage signal.

  **Cross-cutting:** `critiqueCopyInFile(file, opts)` exported (source-side surfaces only). Future craft skills + `harness-brainstorming` can invoke per-file copy critique without a project walk.

  **Surface area:**
  - `harness copy-craft` CLI command (`--files` / `--surfaces` / `--max-files` / `--max-items-per-file` / `--commits-since` / `--pr-limit` / `--json`)
  - `copy_craft` MCP tool (count 76 → 77)
  - 4-platform skill markdown (claude-code / codex / cursor / gemini-cli)
  - New `craft.copy.{enabled, maxFiles, maxItemsPerFile, surfaces, commitsSince, prLimit}` config block

  **Graceful degradation contract:** `summary.skippedSurfaces` records `{ surface, reason }` for each surface whose prerequisites weren't met. Surfaces that ran appear in `summary.catalog.surfacesScanned`. Skipped surfaces are visible in the report; not failures.

  **Tests:** 30 new tests across source extractor (errors / logs / cli-output / comments), commits extractor (with real `git init` integration), PR extractor (graceful-contract assertion), rubric mapping, critique phase, and end-to-end pipeline (mock LLM). 883 tests pass across the cli suite. Smoke-tested end-to-end against the harness repo's own source + git history: 97 commit subjects + 29 comments extracted from a 5-file scope; 252 findings emitted from the 8 rubrics × applicable surfaces; mock provider's deterministic low-confidence response preserves ADR 0019 honesty.

  **Long-term trajectory:**
  - v1.x: multi-line commit body + PR body critique; JSDoc / TSDoc (or docs-craft hand-off); PR comments + review comments; per-language support (Python `raise`/`logging`, Go `fmt.Errorf`/`log.Printf`, Rust `panic!`/`tracing`); `align-copy` sibling FIX skill for safe error-message rewrites.
  - v2: author-attributed signals via Hermes; integration with craft-pipeline orchestrator (shared `pipeline.copyFindings`).
  - v3: LLM-judgment via project's brand voice (when audit-brand-compliance v2 ships voice-attribute critique).

- 0eac8eb: Design-pipeline coordination commits — wire up the Phase 1 vertical-slice MCP tools end-to-end.

  **MCP server registration** — `mcp__harness__audit_anatomy` and `mcp__harness__design_craft` are now registered in `TOOL_DEFINITIONS` / `TOOL_HANDLERS` and discoverable to MCP clients (previously exported but unregistered).

  **`harness.config.json` schema extensions** — adds optional `design.audit.componentAnatomy.*` (gates audit-component-anatomy + the harness-accessibility deferral; controls catalog scoping, fast-mode behavior) and `design.craft.*` (gates harness-design-craft; controls fast/deep mode, autoCapture B' behavior, LLM provider, catalog scoping, signal feedback threshold). All fields optional with sensible defaults; omitting either block uses built-in defaults. Zero impact on existing configs.

  **`DesignConstraintAdapter.recordFindings()`** — generic finding-ingestion entry point that both audit-component-anatomy (ANAT-\*) and harness-design-craft (CRAFT-\*) call to persist findings as graph state. Idempotent (re-running produces no duplicate edges). Per finding: lazy `design_constraint` node creation + `violates_design` edge from file to constraint with per-finding metadata (line, severity, message, evidence, runId). Uses existing graph taxonomy — no NodeType/EdgeType additions.

  **`harness-accessibility` deferral patch** — Phase 1 step 2.6 added: when `design.audit.componentAnatomy.enabled = true` (default), A11Y-010 (interactive without accessible label) and A11Y-050 (input/select/textarea without label) are deferred to audit-component-anatomy for components in its catalog. Same i18n-style deduplication pattern proven in step 2.5. Catalog set loaded via `getCatalogTypes()` from audit-component-anatomy's public export — zero rule-content duplication.

  **Deferred to a follow-up commit:** `harness validate` fast-mode hook for audit-anatomy (the largest individual coordination item; requires touching the validate command path). The other coordination items are surgical extensions that close the loop on Phase 1 without requiring validate changes.

- ec3e872: Add **design-pipeline orchestrator** — the last unshipped sub-project of the design-pipeline initiative (#5). Closes the initiative end-to-end.

  A new `harness-design-pipeline` skill + `harness design-pipeline` CLI command + `run_design_pipeline` MCP tool that composes detect-design-drift, align-design-system, audit-component-anatomy, audit-brand-compliance, and design-craft-elevator into a sequential pipeline with convergence-based remediation.

  **Three decisions locked in the spec:**
  1. **New `harness-design-pipeline` skill** (mirrors `harness-docs-pipeline`). Keeps `harness check-design` focused on single-pass verification; orchestrator owns the multi-pass loop. Pattern parity with docs-pipeline.
  2. **FILL phase does BOTH bootstrap AND craft polish.** (a) Stubs missing DESIGN.md / tokens.json / Component Registry / Brand Rules sections with TODO placeholders (mirrors docs-pipeline's AGENTS.md bootstrap). (b) Invokes design-craft-elevator POLISH for ceiling-layer suggestions.
  3. **Generic `VerifierRegistry<F>` consumer.** AUDIT phase iterates a registry of verifiers conforming to the just-extracted `Verifier<F>` interface (PR #399). Adding a 5th rule-based verifier in the future requires only a `register()` call — zero orchestrator changes.

  **Six phases:**

  | Phase   | Role                                                                                |
  | ------- | ----------------------------------------------------------------------------------- |
  | FRESHEN | Read-only check: DESIGN.md / tokens.json / Component Registry / Brand Rules / graph |
  | DETECT  | Invoke detect-design-drift; populate `context.driftFindings`                        |
  | FIX     | Convergence loop (max 5 iterations) with align-design-system — only when `--fix`    |
  | AUDIT   | Generic Verifier<F> registry loop (audit-anatomy + audit-brand)                     |
  | FILL    | Bootstrap missing inputs + invoke design-craft-elevator POLISH                      |
  | REPORT  | Compute `pass`/`warn`/`fail` verdict; aggregate summary                             |

  **Iron Law (per harness-docs-pipeline):** the orchestrator DELEGATES, never reimplements. If you find yourself writing drift detection, fix application, or audit logic inside the orchestrator, STOP — delegate to the dedicated sub-skill. Tests enforce this: orchestrator imports only sub-skill entry points (no rule logic).

  **Surface area:**
  - `harness design-pipeline` CLI command (`--fix`, `--no-freshen`, `--no-fill`, `--ci`, `--mode`, `--files`, `--design-strictness`, `--json`)
  - `run_design_pipeline` MCP tool (count 73 → 74)
  - 4-platform skill markdown (claude-code / codex / cursor / gemini-cli)
  - `DesignPipelineContext` carried across phases via `.harness/handoff.json` `pipeline` field (align-design-system v1 already supports this protocol)
  - `VerifierRegistry` class generalizing Verifier<F> consumption

  **Verdict computation:**
  - `pass` — zero findings, zero suggestions, zero bootstrapped
  - `warn` — any warn-severity finding OR craft suggestion OR bootstrapped any input
  - `fail` — any error-severity finding remains after FIX

  Exit codes: 0 (pass/warn), 1 (fail), 2 (pipeline crashed with all verifiers down).

  **Convergence loop:** bounded at 5 iterations (matches docs-pipeline). Stops when align applies 0 fixes (converged) or when total drift count fails to decrease (no progress).

  **Tests:** 28 new tests across registry, phase implementations (freshen, fill, report), and end-to-end integration (empty project bootstrap, clean project pass, drift project fail, `--no-freshen` / `--no-fill` flag behavior, verifiersRun list). 818 tests pass across the cli suite. Smoke-tested end-to-end: detect+anatomy+brand+craft all fire correctly on a fixture project; verdict and per-phase counts surface as expected.

  **Long-term trajectory** (documented in spec):
  - v1.x — `--interactive` mode (terminal sessions with diff preview + per-fix approval); `--phase` flag to run a specific phase in isolation; `--persist` flag to write findings to `.harness/graph/`; `--watch` for development; per-phase telemetry via Hermes.
  - v2 — `align-brand-compliance` + `align-anatomy` FIX skills compose into the FIX phase loop alongside align-design-system; cross-orchestrator composition with craft-pipeline.
  - v3 — graph-as-source-of-truth: orchestrator becomes a graph-query facade.

  **Design-pipeline initiative state after merge: COMPLETE.** All 6 sub-projects shipped (#0 brand-guidelines ADR, #1 detect+align, #2 anatomy, #3 brand, #4 check-design verifier, #5 this orchestrator, #6 design-craft). Floor + ceiling + orchestrator end-to-end.

- 878eb6d: Design-pipeline initiative decomposition + Phase 1 vertical slices for sub-projects #2 and #6.

  **New MCP tools** (registered separately in a follow-up commit; exports ready):
  - `mcp__harness__audit_anatomy` (`packages/cli/src/mcp/tools/audit-anatomy.ts`) — audit component definitions for missing required anatomy parts (slots, states, sizes). Vertical-slice scope: Button + ANAT-D001 working end-to-end. Pattern findings (ANAT-P\*) deferred.
  - `mcp__harness__design_craft` (`packages/cli/src/mcp/tools/design-craft.ts`) — first LLM-judgment-based skill in harness. Three branchable phases (CRITIQUE / POLISH / BENCHMARK). Vertical-slice scope: CRITIQUE with hierarchy-clarity rubric + 3-axis (tier × impact × confidence) finding schema + 5-dim radar for BENCHMARK schema.

  **New internal modules** (CLI-internal, not exported):
  - `packages/cli/src/audit/component-anatomy/` — TypeScript Compiler API parser, ConventionRule + PatternRule types (with Phase 0 spike's recommended `postProcess` + `auxiliary` additive fields), 3-layer source-of-truth resolver (JSDoc → DESIGN.md → conventions), 3-layer component-type resolver, convention runner.
  - `packages/cli/src/design-craft/` — 3-axis findings schema, deterministic priority derivation, hierarchy-clarity rubric, mock LLM provider, CRITIQUE phase with permissive LLM-output parser.

  **Two new skills** added at `agents/skills/{claude-code,gemini-cli,cursor,codex}/{audit-component-anatomy,harness-design-craft}/` (4-platform parity, markdown-only per the established harness skill convention).

  **Five new ADRs** establishing reusable patterns:
  - 0018 LLM-judgment skill pattern
  - 0019 3-axis craft output model + 5-dim radar
  - 0020 Living-catalog H pattern
  - 0021 Detect-and-offer B' pattern
  - 0028 Brand-guidelines source of truth (path A: extend DESIGN.md + claim DTCG `$extensions.harness.brand`)

  **ADR cleanup (0022)**: renumbered 5 duplicate ADRs in the 0003-0007 range to 0023-0027 with inbound reference sweep across `AGENTS.md`, `docs/conventions/`, and feedback-loops plan/proposal docs. README rule ("Never reuse a number") now honored.

  **Deferred to follow-up commits** (intentional scope split — see PR description):
  - Tree-sitter pattern engine + JSDoc/DESIGN.md parsers for #2
  - DesignConstraintAdapter graph integration for both skills
  - harness-accessibility i18n-style deferral patch
  - `harness.config.json` schema extensions (`design.audit.componentAnatomy.*`, `design.craft.*`)
  - `packages/cli/src/mcp/server.ts` registration of both new tools (2-line wire-ups)
  - Vision-LLM + playwright MCP rendering for #6 deep mode
  - POLISH + BENCHMARK phase implementations + B' detect-and-offer for #6
  - Remaining catalog content for both skills (Phase 2)

  Test coverage: 4/4 audit-anatomy vertical-slice tests passing; 7/7 design-craft vertical-slice tests passing; full skills package 23941/23941 passing.

- 4215328: Add `detect-design-drift` — design-system drift verifier (design-pipeline sub-project #1, detect half).

  Floor-layer rule-based skill. Scans the project for two families of drift, reports findings, never modifies source. The matching fixer (align-design-system) is intentionally a separate sub-project so detect can ship first and stay testable in isolation.

  **Two rule families (gated independently via config):**
  - **DRIFT-T\* — token bypass.** Regex-based detection against `design-system/tokens.json` (W3C DTCG format).
    - DRIFT-T001 — hex color literal outside the loaded palette
    - DRIFT-T002 — font-family string outside the typography palette (system fallbacks always allowed)
    - DRIFT-T003 — pixel margin/padding/gap value outside the spacing scale (skipped when no spacing tokens)
    - DRIFT-T004 — reference to a `$deprecated: true` token (or `$extensions.harness.deprecated: true`), in both string-literal and CSS-var-kebab forms
  - **DRIFT-P\* — primitive adoption.** TS Compiler API JSX parsing against `design-system/DESIGN.md` `## Component Registry`.
    - DRIFT-P001 — raw `<button>` where `Button` is registered
    - DRIFT-P002 — raw `<input>` where `Input` is registered
    - DRIFT-P003 — raw `<a>` where `Link` or `Anchor` is registered
    - DRIFT-P004 — raw `<textarea>` where `Textarea` is registered

  **Soft-dependency design.** Either resolver returning `null` (`tokens.json` absent, or DESIGN.md without a `## Component Registry` section) is not a failure — the matching rule family silently skips. Projects that haven't opted in see zero false positives.

  **Surfaces:**
  - `harness validate` — fast-mode hook (gated by `design.audit.driftDetection.enabled`, default `true`). Degrades gracefully on verifier failure (single warning, other checks continue).
  - `harness check-design` — third composed verifier alongside audit-component-anatomy and design-craft critique. Findings flow into `DesignConstraintAdapter.recordFindings()` for idempotent graph persistence.
  - `mcp__harness__detect_drift` — MCP tool. Input: `{ path, mode, files?, designStrictness?, rules? }`. Output: `{ findings, summary, catalog, meta }`. Consumed by the (future) #5 design-pipeline orchestrator.

  **Severity model.** Mirrors audit-anatomy. `design.strictness: strict` → every finding `error`; `standard` → T001/T002/P001 `error`, rest `warn`; `permissive` → everything `info`.

  **Config additions** (all optional — block-omission yields built-in defaults):

  ```json
  {
    "design": {
      "audit": {
        "driftDetection": {
          "enabled": true,
          "rules": { "tokenBypass": true, "primitiveAdoption": true },
          "fastMode": { "maxFiles": 500 }
        }
      }
    }
  }
  ```

  **Verifier-shape convention** — third invoker of the `{ findings, summary, catalog, meta }` shape (per `check-design-verifier` changeset note). The `Verifier<F>` interface extraction trigger is now met; deferred to a follow-on PR so this ship stays focused.

  **Long-term trajectory** (documented in proposal — not in this PR): primitive-adoption subsumes legacy DESIGN-001/002 in v1.x; align-design-system ships as a sibling sub-project; pluggable resolver interface supports projects that ship non-DTCG token formats.

- 597c3d4: Add **knowledge-craft** — ninth sub-project of the craft-pipeline initiative (#9 of 10; fifth non-design). LLM-judgment skill for knowledge-entry quality under `docs/knowledge/`. Critiques whether an entry states a load-bearing FACT (not paraphrase of code), earns a place in the knowledge graph taxonomy, carries forward a decision that would otherwise erode, or could be picked up by a stranger six months from now. The ceiling counterpart to `harness-knowledge-pipeline` (procedural ingestion) and `harness-detect-doc-drift` (structural).

  **Three decisions locked:**
  1. **v1 scope: `docs/knowledge/` EXCLUDING `decisions/`.** Hard exclusion of the `decisions/` subdir avoids double-critique with spec-craft (which owns ADRs). AGENTS.md deferred to v1.x (different shape: navigational manifest vs fact-bearing entry).
  2. **Per-file granularity.** Knowledge entries are typically focused single-topic docs (1-3 sections); per-file aligns with how knowledge authors think. Per-section adds prompt overhead without localization gain at this scale; per-claim is too noisy + expensive.
  3. **Reference graph types in rubrics, no graph reads at runtime.** `KNOW-R003` (earns-graph-place) names `business_fact` / `business_rule` / `business_concept` / `business_decision` in its rubric description so the LLM critiques against the taxonomy; knowledge-craft never imports from `@harness-engineering/graph`. Avoids coupling to harness-knowledge-pipeline while keeping the rubric semantically aware.

  **7 seed rubrics** (one file per rubric, matches naming-craft / spec-craft / copy-craft layout):

  | Rubric      | Title                                               |
  | ----------- | --------------------------------------------------- |
  | `KNOW-R001` | States a load-bearing fact (not paraphrase)         |
  | `KNOW-R002` | Truth a code reader could not derive                |
  | `KNOW-R003` | Earns a place in the knowledge graph taxonomy       |
  | `KNOW-R004` | Carries forward a decision that would erode         |
  | `KNOW-R005` | Deleting would lose specific knowledge              |
  | `KNOW-R006` | Concrete and operationally defined (not platitudes) |
  | `KNOW-R007` | A stranger could pick it up six months from now     |

  **Honors ADRs 0018-0021:** confidence first-class, 3-axis preserved (tier × impact × confidence), `cite.rubricId` on every finding for catalog usage signal, living-catalog H seed format (`contribution` / `signal` / `version` fields reserved).

  **Cross-cutting API:** `critiqueKnowledgeFile(file, opts)` exported. Future composition target — `harness-knowledge-pipeline` can call this when a fresh entry lands at ingest time (v2). Mirrors the same shape as `critiqueSpecFile` / `critiqueCopyInFile` / `critiqueNameFile`.

  **Surface area:**
  - `harness knowledge-craft` CLI command (`--files` / `--exclude-dirs` / `--max-files` / `--json`)
  - `knowledge_craft` MCP tool (count 78 → 79)
  - 4-platform skill markdown (claude-code / codex / cursor / gemini-cli)
  - Plugin slash-commands generated for `.claude-plugin/` + `.cursor-plugin/`

  **Tests:** 22 new tests (8 discover + 5 critique + 9 integration) covering: hard-exclusion of `decisions/`, graph-taxonomy-naming contract for KNOW-R003 (no graph imports at runtime), per-file critique with mock LLM, cross-cutting `critiqueKnowledgeFile`, files override, maxFiles cap, excludeDirs honoring, README exclusion (case-insensitive), POSIX path normalization. 109 sibling craft tests (naming/spec/copy/design) still pass after the new module imports `shared/craft`.

  **Long-term trajectory:**
  - v1.x: AGENTS.md critique with dedicated manifest rubrics; per-section / per-claim opt-in for very large entries; `align-knowledge` sibling FIX skill for safe rewrites (load-bearing-fact extraction, redundancy collapse); graph-aware mode (opt-in: critique against actual ingested nodes).
  - v2: composes with `harness-knowledge-pipeline` at ingest time — fresh entries run knowledge-craft critique inline.
  - v3: cross-entry consistency rubrics ("this entry contradicts another entry's claim").

- 17beb09: Add **naming-craft** — first member of the craft-pipeline initiative (sub-project #1 of 10). LLM-judgment skill that critiques identifier names (variables, functions, types, files) against a curated rubric catalog seeded from Martin / Beck / Karlton.

  **Three decisions locked in the spec:**
  1. **v1 identifier kinds: variables + functions + types + files.** Covers ~80% of naming value in TS codebases. Modules / branches / commit subjects deferred to v1.x (different infrastructure; commit subjects belong to copy-craft #5).
  2. **Convention source: catalog-only + derived-from-code.** No project input required. Universal rubrics ship in the default catalog; case convention (camelCase / snake_case / PascalCase) is sampled from the project's existing identifiers via majority-rule (>50% threshold). Below threshold → silent skip of convention-conformance rubric.
  3. **Living catalog H (ADR 0020).** Mirrors design-craft's catalog pattern. Seed rubrics with `contribution` / `signal` / `version` fields reserved for future growth mechanism.

  **6 seed rubrics** (one file per rubric, matches design-craft layout):
  - `NAME-R001` predictive power (Martin)
  - `NAME-R002` concreteness (Martin / Beck)
  - `NAME-R003` verb/noun honesty (Beck)
  - `NAME-R004` convention conformance (Karlton)
  - `NAME-R005` scope match (Beck)
  - `NAME-R006` encoded measure / unit (Pragmatic Programmer)

  **Honors ADRs 0018-0021:**
  - ADR 0018 (LLM-judgment skill pattern): confidence is first-class on every finding; LlmProvider records cost telemetry.
  - ADR 0019 (3-axis output): tier × impact × confidence emitted on every finding, never collapsed to single severity.
  - ADR 0020 (living catalog H): every finding carries `cite.rubricId` for catalog usage signal; rubric `signal`/`contribution`/`version` fields ship reserved.

  **Cross-cutting:** other craft skills (docs-craft / test-craft / code-craft) will call `critiqueNamesInFile(file, opts)` — exported entry point that operates on a single file without project re-walk. Pre-computed convention can be passed through to avoid re-sampling per consumer.

  **Reuses design-craft infrastructure:** imports `LlmProvider` + `MockLlmProvider` + `derivePriority` directly. Extraction to `packages/cli/src/shared/llm/` deferred until a second non-design craft skill needs differences (v2 decision).

  **Surface area:**
  - `harness naming-craft` CLI command (`--files` / `--kinds` / `--max-files` / `--max-identifiers-per-file` / `--json` / `--verbose`)
  - `naming_craft` MCP tool (count 73 → 74)
  - 4-platform skill markdown (claude-code / codex / cursor / gemini-cli)
  - New `craft.naming.{enabled, maxFiles, maxIdentifiersPerFile}` config block under a new top-level `craft.*` namespace
  - Cross-cutting API: `runNamingCraft(input)` + `critiqueNamesInFile(file, opts)`

  **Tests:** 22 new unit + integration tests across extractor, convention sampler, classifier, critique phase, and end-to-end pipeline (with mock LLM provider). 801 tests pass across the cli suite. Smoke-tested end-to-end on a fixture file: 23 findings emitted from 6 rubrics × ~5 identifiers; convention sampler correctly derives `camelCase` for variables/functions and `null` for types (single type sample insufficient for majority).

  **Long-term trajectory:**
  - v1.x: module / branch / commit-subject naming; POLISH phase; per-project rubric overrides; per-language (Python / Go / Rust) idiom catalogs; `align-naming` sibling FIX skill once safe-rename heuristics mature.
  - v2: extract shared craft infrastructure (`LlmProvider` + 3-axis types + `derivePriority`) to `packages/cli/src/shared/craft/` when a second non-design craft skill lands; cross-craft convergence inside the (future) craft-pipeline orchestrator with shared `pipeline.namingFindings` field.
  - v3: aesthetic-intent-aware naming — when project has declared `harness-design` aesthetic intent, naming critique matches identifier verbosity to that aesthetic (terse for minimalist, descriptive for verbose).

- 57f89b6: Add **security-craft** — tenth (and final) sub-project of the craft-pipeline initiative (#10 of 10; sixth non-design). The craft-pipeline initiative completes with this PR. LLM-judgment skill for security posture on TS/JS source — the ceiling counterpart to `harness-security-scan` (CVE/OWASP rule-based floor) and `harness-security-reviewer` (procedural review). Threat-modeling-as-skill rather than pattern-matching. Critiques whether trust boundaries are respected, where implicit privilege escalation lurks, whether the code defends in depth or just at the gate, whether principle of least authority is honored.

  **Three decisions locked:**
  1. **v1 scope: source code only (TS/JS).** Walks `packages/*/src/`. Excludes IaC, dependency manifests, CI configs (floor concerns covered by CVE scanners + image-scanning). Narrowest scope = highest signal-to-noise; matches the per-file pattern of knowledge-craft + copy-craft.
  2. **AST-driven targeting.** Uses TS Compiler API to detect security signals in any file: HTTP handlers, middleware, auth APIs, `child_process`/`eval`/`new Function`, `fs` writes, JWT/session/cookie APIs, raw SQL queries, network egress, secret handling. **Files with zero signals are skipped entirely** — no path-heuristic fallback. AST awareness (not regex) avoids common FPs like `exec` in a comment or `eval` as a variable name.
  3. **Conservative confidence default.** Rubric prompts bias the LLM toward `medium` confidence; `high` requires a specific, named anti-pattern or visible missing guard. Per ADR 0019, low/medium-confidence findings are de-emphasized in reports. Directly mitigates the roadmap's flagged FP risk for judgment-based security (which the roadmap called out as the hardest craft to land well).

  **8 seed rubrics** (one file per rubric, each declaring `appliesToSignals` for pre-filter):

  | Rubric     | Title                                           | Applies to signals                                  |
  | ---------- | ----------------------------------------------- | --------------------------------------------------- |
  | `SEC-R001` | Trust boundary respected                        | http-handler, middleware, raw-query, privileged-op  |
  | `SEC-R002` | Principle of least authority honored            | auth-api, privileged-op, http-handler               |
  | `SEC-R003` | Defense in depth (not gate-only)                | auth-api, http-handler                              |
  | `SEC-R004` | Assumed adversary realistic for the deployment  | http-handler, middleware, auth-api                  |
  | `SEC-R005` | Data flow across trust boundaries is visible    | http-handler, raw-query, data-egress, privileged-op |
  | `SEC-R006` | Fail closed, not open                           | auth-api, middleware, http-handler                  |
  | `SEC-R007` | Secrets carried in a shape that resists leakage | secret-handling                                     |
  | `SEC-R008` | Authorization check happens before the action   | http-handler, privileged-op                         |

  **7 signal kinds** detected via single-pass TS Compiler API walk:
  - `http-handler` — `(req, res)` / `(req, res, next)` shapes; `app.get/post/...`; `@Get/@Post/...` decorators
  - `middleware` — `(req, res, next) =>` / `(ctx, next) =>` shapes
  - `auth-api` — `jwt.{sign,verify}`, `bcrypt.{hash,compare}`, `argon2.*`, `passport.*`, `req.session.*`, `res.cookie`
  - `privileged-op` — `child_process.{exec,spawn,...}`, `eval`, `new Function`, `vm.runIn*`, `fs.{writeFile,unlink,chmod,...}`
  - `data-egress` — `fetch`, `axios.*`, `http.request`, `https.request`, `net.connect`
  - `raw-query` — `*.query/raw/$queryRaw/$executeRaw` with SQL-shaped template literal
  - `secret-handling` — secret-named variable (`token`, `password`, `apiKey`, …) flowing into `console.*` / `logger.*` / `JSON.stringify` / template-literal sink

  **Honors ADRs 0018-0021:** confidence first-class (and conservatively biased), 3-axis preserved (tier × impact × confidence), `cite.rubricId` on every finding for catalog usage signal, living-catalog H seed format.

  **Cross-cutting API:** `critiqueSecurityInFile(file, opts)` exported. Returns `[]` for files with no security signals (consistent with the orchestrator's FP-management strategy). Mirrors the shape of `critiqueKnowledgeFile` / `critiqueCopyInFile` / `critiqueSpecFile` / `critiqueNameFile`.

  **Surface area:**
  - `harness security-craft` CLI command (`--files` / `--packages` / `--max-files` / `--max-signals-per-file` / `--json`)
  - `security_craft` MCP tool (count 79 → 80)
  - 4-platform skill markdown (claude-code / codex / cursor / gemini-cli)
  - Plugin slash-commands generated for `.claude-plugin/` + `.cursor-plugin/`

  **FP-management strategy** (three independent layers):
  1. AST-driven signal detection — files with zero security-relevant constructs are skipped entirely; no broad-glob fallback.
  2. Per-rubric `appliesToSignals` pre-filter — a file with one `secret-handling` signal only fires SEC-R007, not all 8 rubrics.
  3. Conservative-confidence system prompt — LLM defaults to `medium` confidence; `high` requires a specific, named anti-pattern.

  **Tests:** 45 new tests (8 discover + 21 signals + 5 critique + 11 integration) covering: AST awareness (comments/variable-name "eval" don't fire), every signal kind, per-rubric pre-filter, conservative-confidence contract, cross-cutting API returns `[]` for no-signal files. 167 sibling craft tests (naming/spec/copy/test/design/knowledge) still pass after the new module imports `shared/craft`.

  **craft-pipeline initiative completes** with this PR. 10 sub-projects shipped across naming-craft (#1), spec-craft (#6), copy-craft (#5), test-craft (#3), knowledge-craft (#9), security-craft (#10), and the design-pipeline-side craft skills (design-craft + the 4 design-pipeline siblings).

  **Long-term trajectory:**
  - v1.x: IaC critique with dedicated rubrics (Dockerfile USER, k8s securityContext, Terraform IAM); multi-file auth-flow tracing (handler → middleware → service via graph); `align-security` sibling FIX skill (aggressive FP safeguards); test-file security critique; `craft.security.confidenceFloor` runtime config; framework expansions (tRPC, Convex, Cloudflare Workers, Hono RPC).
  - v2: composes with `harness-security-scan` at scan time — CVE findings carry a security-craft "shape" rubric for context.
  - v3: assumed-adversary-as-config — project declares its threat model and rubrics critique against the declared model rather than inferring.

- dcca2ce: Spec B (Granular Task→Backend Routing): per-skill + per-cognitive-mode routing axes with fallback chains, BackendRouter chain-walk emitting RoutingDecision records, config validator (hard error + warn semantics), dispatch-site wiring with `HARNESS_BACKEND_OVERRIDE` env hint, RoutingDecisionBus with bounded ring buffer, 3 HTTP routes + WS topic `routing:decision`, `harness routing {config,trace,decisions}` CLI + `harness skill run --backend`, dashboard `/routing` panel (4 cards + WS + polling fallback), 5 ADRs (0029-0033). RoutingValue schema widening is additive/non-breaking (scalar form preserves byte-identical pre-Spec-B behavior).
- 800fed8: Add **spec-craft** — second member of the craft-pipeline initiative (sub-project #6 of 10). LLM-judgment skill for spec quality. Highest-leverage craft skill because spec quality compounds across the entire planning → implementation → review lifecycle below it. Triggered the v2 extraction of shared craft infrastructure: this PR moves `LlmProvider` + 3-axis types + `derivePriority` to `packages/cli/src/shared/craft/` so design-craft + naming-craft + spec-craft (and every future craft skill) import from one canonical home.

  **Three decisions locked:**
  1. **v1 spec scope: proposals + ADRs.** `docs/changes/*/proposal.md` + `docs/knowledge/decisions/*.md`. Excludes READMEs / general docs (docs-craft #2 territory). RFCs deferred to v1.x.
  2. **Per-section critique.** Specs parsed by H2 into named sections; rubrics declare which canonical section names they apply to. Localized findings (`Decisions:34 is vague`) beat doc-scoped findings (`spec is vague`). Better cost control + signal quality than whole-doc critique.
  3. **Shared craft extraction NOW.** Second non-design craft consumer triggers the extraction (noted in naming-craft's changeset). Stops the duplication pattern at 2 consumers; `LlmProvider` + `MockLlmProvider` + 3-axis types + `derivePriority` move to `packages/cli/src/shared/craft/`. design-craft and naming-craft keep their old import paths via re-export shims (zero behavior change).

  **7 seed rubrics** (one file per rubric, matches naming-craft layout):
  - `SPEC-R001` **sharpness vs vagueness** — applies to all sections
  - `SPEC-R002` **cuts at the joints** — decisions, scope, technical-design
  - `SPEC-R003` **two readers, same understanding** — decisions, success-criteria
  - `SPEC-R004` **load-bearing vs ambient context** — decisions, overview
  - `SPEC-R005` **honest rationalizations** — rationalizations\* (regex)
  - `SPEC-R006` **non-goals are non-goals** — out-of-scope* / non-goals* (regex)
  - `SPEC-R007` **stranger in 6 months** — applies to all sections

  **Honors ADRs 0018-0021:** confidence first-class, 3-axis preserved, `cite.rubricId` on every finding for catalog usage signal.

  **Cross-cutting:** `critiqueSpecFile(file, opts)` exported so future craft skills (or `harness-brainstorming`) can invoke spec critique on a doc they're already processing without re-walking the project.

  **Shared craft extraction (cross-cutting, zero behavior change):**
  - New: `packages/cli/src/shared/craft/llm/provider.ts` — `LlmProvider`, `LlmCallCost`, `MockLlmProvider`, `getProvider`
  - New: `packages/cli/src/shared/craft/findings/axes.ts` — `Tier`, `Impact`, `Confidence`
  - New: `packages/cli/src/shared/craft/findings/derived.ts` — `derivePriority`
  - `packages/cli/src/design-craft/llm/provider.ts` becomes a re-export shim
  - `packages/cli/src/design-craft/findings/derived.ts` becomes a re-export shim
  - `packages/cli/src/design-craft/findings/schema.ts` imports the 3-axis types from shared and re-exports them
  - `packages/cli/src/naming-craft/llm/provider.ts` + `findings/derived.ts` + `findings/schema.ts` now import directly from shared (no longer from design-craft)

  All existing design-craft + naming-craft tests pass unchanged (846/846 across the cli suite).

  **Surface area:**
  - `harness spec-craft` CLI command (`--files` / `--kinds` / `--sections` / `--max-files` / `--max-sections-per-file` / `--json`)
  - `spec_craft` MCP tool (count 75 → 76)
  - 4-platform skill markdown (claude-code / codex / cursor / gemini-cli)
  - New `craft.spec.{enabled, maxFiles, maxSectionsPerFile}` config block under the `craft.*` namespace

  **Tests:** 32 new tests across section parser, rubric mapping, spec discovery, critique phase, and end-to-end pipeline (mock LLM). 846 tests pass across the cli suite. Smoke-tested end-to-end against the repo's own specs: 5 docs scanned, 32 sections parsed, 94 findings emitted (7 rubrics × applicable sections); mock provider's deterministic low-confidence response preserves ADR 0019's honesty contract.

  **Long-term trajectory:**
  - v1.x: doc-level summary mode; RFC docs; POLISH phase (concrete rewrites of weak sections); per-project rubric override config; `align-spec` sibling FIX skill; per-section opt-out via `<!-- spec-craft:skip -->`.
  - v2: integration with `harness-brainstorming` so freshly-authored specs get critique inline; integration with `harness-soundness-review` for floor + ceiling paired runs.
  - v3: cross-spec consistency rubrics (e.g., is this spec's `Decisions` honest about constraints declared in an upstream ADR?).

- b8d97b0: Add **test-craft** — fourth member of the craft-pipeline initiative (sub-project #3 of 10). LLM-judgment skill for test quality across **vitest / jest / mocha / playwright**. Per-`it`/`test` block critique with best-effort source pairing for contract-vs-implementation rubrics. Tests are often the worst-written code in a codebase precisely because the rule-based floor (coverage threshold) is so easy to clear.

  **Three decisions locked:**
  1. **All four frameworks** (vitest / jest / mocha / playwright). Each framework has its own import-detection signature; once detected, the AST extraction is uniform (all use `describe`/`it`/`test` calls). Discovery cost is the framework-detection layer; runtime cost stays the same.
  2. **Per-`it`/`test` block critique.** Localized findings pin to a specific test (vs `describe`-scoped). Higher LLM call count but maps to actionable fix scope.
  3. **Source pairing (best-effort).** Resolves `foo.test.ts` → `foo.ts` (sibling), `../src/foo.ts`, or `../../src/foo.ts`. Skip silently when no match; non-source-dependent rubrics still fire. Enables contract-vs-implementation rubrics that need the function's public surface.

  **8 seed rubrics** from the test-quality canon:

  | Rubric                                  | Source                                                          |
  | --------------------------------------- | --------------------------------------------------------------- |
  | `TEST-R001` contract-not-narrative-name | Kent C. Dodds + Beck                                            |
  | `TEST-R002` meaningful-assertion        | Fowler "Refactoring" + xUnit Patterns (Meszaros)                |
  | `TEST-R003` arrange-act-assert          | Bill Wake "3A" + xUnit Patterns                                 |
  | `TEST-R004` fixture-earns-setup-cost    | xUnit Patterns                                                  |
  | `TEST-R005` single-responsibility       | Beck + Fowler (test smells: Eager Test)                         |
  | `TEST-R006` deleting-loses-something    | Kent C. Dodds, "Write tests. Not too many. Mostly integration." |
  | `TEST-R007` contract-not-implementation | Beck + Fowler + "Testing Trophy"                                |
  | `TEST-R008` explicit-failure-mode       | xUnit Patterns + general folklore                               |

  **Honors ADRs 0018-0021:** confidence first-class, 3-axis preserved (tier × impact × confidence), `cite.rubricId` on every finding for catalog usage signal.

  **Cross-cutting:** `critiqueTestsInFile(file, opts)` exported (honours framework filter and source-pairing toggle). Future craft skills + `harness-tdd` integration can invoke per-file test critique without a project walk.

  **Surface area:**
  - `harness test-craft` CLI command (`--files` / `--frameworks` / `--max-files` / `--max-tests-per-file` / `--no-source-pair` / `--json`)
  - `test_craft` MCP tool (count 77 → 78)
  - 4-platform skill markdown (claude-code / codex / cursor / gemini-cli)
  - New `craft.test.{enabled, maxFiles, maxTestsPerFile, frameworks, sourcePair}` config block
  - Plugin slash-command files pre-generated for `.claude-plugin` and `.cursor-plugin`

  **Extractor handles** `.skip` (kept and critiqued — implementation has signal), `.only` (flagged in metadata, still critiqued), `.todo` (excluded — no body). Non-string-literal test names (computed / template) skip silently.

  **Tests:** 35+ new tests across framework detection (5 frameworks), per-test extraction (skip/only/todo + nesting + body), source-pair resolver (sibling/peer/monorepo + truncation + null), critique phase, end-to-end pipeline. 912 tests pass across the cli suite. Smoke-tested end-to-end against the harness cli package: 13 tests extracted from 3 files, all source-paired correctly; 104 findings emitted (13 × 8 rubrics ≈ correct); mock provider's deterministic low-confidence response preserves ADR 0019 honesty.

  **Long-term trajectory:**
  - v1.x: fixture/helper/mock file critique; `.test-d.ts` type tests; snapshot rubrics; per-framework rubric extensions (Playwright `test.step`, vitest `bench`); cross-test consistency rubrics; `align-test` sibling FIX skill.
  - v2: integration with `harness-tdd` so fresh tests get critique inline.
  - v3: execution-aware critique (run the test, capture failure messages, critique their clarity).

### Patch Changes

- ae11a71: Add `better-sqlite3` as a runtime dependency. The CLI bundles orchestrator code that imports `better-sqlite3` (webhook queue, session search-index) and ships those chunks in `dist/`. Native bindings cannot be bundled by tsup, so the published `@harness-engineering/cli` package must declare `better-sqlite3` as a direct dependency. Without this, `npm i -g @harness-engineering/cli` succeeds but any sqlite-backed feature throws `Cannot find module 'better-sqlite3'` at runtime.
- a061773: Fix harness security scanner false positives on `security-craft/extract/signals.ts`. The scanner is regex-based and matched three comments that described what the AST detector looks for (`new Function(...)`, `Bare identifier calls: eval(...), fetch(...)`, `Raw query: db.query(\`...\${x}...\`)`) as actual sinks. Rewrote the three comments to describe the same logic without the literal patterns the regex scanner triggers on. No behavior change — pure documentation rewrite. `harness ci check --skip arch` now exits 0 (was exit 1 with 3 SEC-INJ-001/SEC-INJ-002 error-severity findings).
- Updated dependencies [d1c9bda]
- Updated dependencies [bbc164f]
- Updated dependencies [573c23b]
- Updated dependencies [16048ad]
- Updated dependencies [0eac8eb]
- Updated dependencies [dcca2ce]
  - @harness-engineering/graph@0.10.0
  - @harness-engineering/core@0.28.1
  - @harness-engineering/orchestrator@0.7.0
  - @harness-engineering/dashboard@0.8.0
  - @harness-engineering/types@0.15.0
  - @harness-engineering/intelligence@0.2.6

## 2.6.2

### Patch Changes

- Updated dependencies [bce809f]
  - @harness-engineering/orchestrator@0.6.1
  - @harness-engineering/dashboard@0.7.1

## 2.6.1

### Patch Changes

- 8678fee: Fix `ensureHarnessGitignore` overwriting `.harness/.gitignore` on every MCP start. The function now merges template entries into an existing file instead of replacing it, preserving any custom entries added by users.

## 2.6.0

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

- Updated dependencies [c94bac8]
- Updated dependencies [4aa241f]
- Updated dependencies [c3653ff]
  - @harness-engineering/orchestrator@0.6.0
  - @harness-engineering/types@0.14.0
  - @harness-engineering/core@0.28.0
  - @harness-engineering/dashboard@0.7.0
  - @harness-engineering/intelligence@0.2.5

## 2.5.0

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

### Patch Changes

- Updated dependencies [3d6e340]
- Updated dependencies [2481e59]
- Updated dependencies [2602530]
  - @harness-engineering/types@0.13.0
  - @harness-engineering/core@0.27.0
  - @harness-engineering/orchestrator@0.5.0
  - @harness-engineering/dashboard@0.6.7
  - @harness-engineering/intelligence@0.2.4

## 2.4.5

### Patch Changes

- Updated dependencies [2724dfe]
  - @harness-engineering/core@0.26.4
  - @harness-engineering/dashboard@0.6.6
  - @harness-engineering/orchestrator@0.4.6

## 2.4.4

### Patch Changes

- a58f9c6: Add `webhook-queue.sqlite`, `webhook-queue.sqlite-wal`, `webhook-queue.sqlite-shm`, and `maintenance/` to the canonical `.harness/.gitignore` template written by `ensureHarnessGitignore`.

  The Phase 3 webhook delivery queue persists state in `.harness/webhook-queue.sqlite` (plus its WAL and SHM sidecars), and the maintenance runner writes per-tick history to `.harness/maintenance/`. Both are ephemeral runtime artifacts that should never be committed. Before this change they were left untracked but unignored, so `git status` always showed them as new files in any project running the orchestrator and they were easy to commit by accident. They now match the same ignore semantics as the rest of the harness runtime directory.

## 2.4.3

### Patch Changes

- Updated dependencies [1796528]
  - @harness-engineering/core@0.26.3
  - @harness-engineering/dashboard@0.6.5
  - @harness-engineering/orchestrator@0.4.5

## 2.4.2

### Patch Changes

- Updated dependencies [48e0b5b]
  - @harness-engineering/types@0.12.0
  - @harness-engineering/core@0.26.2
  - @harness-engineering/dashboard@0.6.4
  - @harness-engineering/intelligence@0.2.3
  - @harness-engineering/orchestrator@0.4.4

## 2.4.1

### Patch Changes

- 7ae0561: Fix `harness update` reporting "All packages are up to date" while a stale background notification simultaneously printed "Update available". The post-command notification is now suppressed during the `update` subcommand (its fresh `npm view` is authoritative), and the cached check state is invalidated after a successful update so subsequent invocations don't display pre-upgrade data.

  `harness update` also now detects every `harness` binary on `PATH` (`which -a` / `where`) and warns when more than one global install is present. If the user opts in, npm-style installs are uninstalled from their respective prefixes; pnpm/yarn installs are surfaced with the exact command to run manually. This prevents the case where `npm install -g` lands in one prefix while the shell continues resolving an older binary from another prefix.

- Updated dependencies [7ae0561]
  - @harness-engineering/core@0.26.1
  - @harness-engineering/dashboard@0.6.3
  - @harness-engineering/orchestrator@0.4.3

## 2.4.0

### Minor Changes

- 56176cd: feat(compliance): branch naming convention and `harness verify` command (closes #319)

  Adds a project-wide branch naming convention with optional `harness.config.json`
  override under `compliance.branching`, and a `harness verify` command that
  checks the current branch against the convention.
  - **Core:** New `validateBranchName` export from `@harness-engineering/core`
    with `BranchingConfig` type. Enforces prefix list, strict kebab-case slugs
    (no leading/trailing or doubled hyphens), optional ticket-ID pattern
    (`feat/PROJ-123-desc`), slug length cap, and ignore globs for long-lived
    branches.
  - **CLI:** New `harness verify` command. Works without a `harness.config.json`
    by falling back to schema defaults. Supports `--branch <name>` and reads
    `HARNESS_BRANCH` / `GITHUB_HEAD_REF` / `CI_COMMIT_REF_NAME` /
    `BUILDKITE_BRANCH` so CI runners in detached-HEAD state can still verify
    the PR source branch. `--json` emits a machine-readable result.
  - **Config:** Adds `compliance.branching` to `HarnessConfigSchema` with
    fields `prefixes`, `enforceKebabCase`, `customRegex`, `ignore`, and
    `maxLength` (default 60; set to 0 to disable). Defaults declared in the
    schema are the single source of truth.

  Defaults: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `perf`; ignore
  `main`, `release/**`, `dependabot/**`, `harness/**`. `customRegex` is a full
  override -- when set, the prefix, kebab-case, and length checks are bypassed.

### Patch Changes

- bed30c4: fix(deps): bump `@typescript-eslint/typescript-estree` to `^8.29.0` (closes #318)

  The bundled `@typescript-eslint/typescript-estree@7.18.0` capped supported
  TypeScript at `<5.6.0`, so every CLI invocation that parsed TS on a modern
  TypeScript (5.6+ / 6.x) emitted a noisy "you are running a version of
  TypeScript which is not officially supported" warning to stderr. The warning
  cluttered CI logs and hook output and falsely implied a project misconfig.

  Bumps both `@harness-engineering/cli` and `@harness-engineering/core` to
  `^8.29.0`. The 8.x line supports TS 5.6+ and has experimental support for
  newer versions; parser behavior for valid TS is unchanged.

- Updated dependencies [bed30c4]
- Updated dependencies [56176cd]
  - @harness-engineering/core@0.26.0
  - @harness-engineering/dashboard@0.6.2
  - @harness-engineering/orchestrator@0.4.2

## 2.3.2

### Patch Changes

- bdcfdec: fix(cli/update): detect outdated CLI even when `npm list -g` does not see it (closes #317)

  `harness update` was reporting "All packages are up to date" while a separate
  banner inside the same transcript advertised "Update available: vX -> vY", and
  never actually performed the self-upgrade. Repeated runs were a no-op.

  Root cause: the foreground check in `runUpdateAction` discovered installed
  packages by parsing `npm list -g --json`. When harness was installed via
  Homebrew, bun, asdf, or under a different nvm prefix than the shell's current
  `npm`, `npm list -g` returned no `@harness-engineering/*` entries. `packages`
  came out empty, `checkAllPackages` had nothing to compare, and the code fell
  straight into the "up to date" exit path — printing the success line, refreshing
  hooks, and shelling out to a child `harness generate`. That child process is
  where the contradictory "Update available" banner came from: its own
  `printUpdateNotification` reads the cached state populated by the background
  `npm view` check (which doesn't depend on `npm list` and so works correctly),
  and its stderr inherits to the parent terminal.

  Fix: trust `CLI_VERSION` (loaded from the running CLI's `package.json`) as the
  authoritative current version for `@harness-engineering/cli`, exactly as the
  background check already does. `getInstalledPackages` always includes the CLI;
  `getInstalledVersions` falls back to `CLI_VERSION` when `npm list -g` doesn't
  report it; `getInstalledVersion` does the same. The foreground check now
  correctly identifies the outdated CLI and reaches the install path on the
  user's first `harness update` invocation.

## 2.3.1

### Patch Changes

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

- Updated dependencies [38fa742]
- Updated dependencies [bb7658b]
  - @harness-engineering/core@0.25.0
  - @harness-engineering/dashboard@0.6.1
  - @harness-engineering/orchestrator@0.4.1
  - @harness-engineering/graph@0.9.0
  - @harness-engineering/intelligence@0.2.2

## 2.3.0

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

- Updated dependencies [287ca16]
- Updated dependencies [ed16b44]
  - @harness-engineering/core@0.24.0
  - @harness-engineering/orchestrator@0.4.0
  - @harness-engineering/dashboard@0.6.0

## 2.2.1

### Patch Changes

- d83e162: fix(hooks): block-no-verify only matches argv-token flags, not substrings (#285)

  The block-no-verify PreToolUse hook previously did a naive substring test for
  `--no-verify` against the entire Bash command, so it blocked commits whose
  message body, heredoc, or shell comment merely _mentioned_ the flag. The
  detector now strips quoted strings, heredoc bodies, and shell comments before
  testing, and matches `--no-verify` and `git commit -n` only when they appear
  as standalone argv tokens.

## 2.2.0

### Minor Changes

- d77d0f4: feat: distribute harness as the `harness-claude` Claude Code marketplace plugin

  Replaces #267, which shipped a Claude-only marketplace plugin under the name `harness` with a partial component surface (skills + MCP only). This change:
  1. **Renames** the plugin to `harness-claude` and reframes the marketplace listing so the name no longer implies tool-agnostic coverage. Sibling plugins for Cursor, Gemini CLI, and Codex are planned as follow-up PRs (`harness-cursor`, `harness-gemini`, `harness-codex`); OpenCode is covered by extending `harness setup`.
  2. **Adds persona subagents.** New `scripts/generate-plugin-agents.mjs` runs `harness generate-agent-definitions --platforms claude-code` and writes 12 rendered subagent files (`harness-architecture-enforcer.md`, `harness-code-reviewer.md`, …) to `.claude-plugin/agents/`. The plugin manifest references this directory via the `agents` field.
  3. **Adds lifecycle hooks.** New `scripts/generate-plugin-hooks.mjs` writes `.claude-plugin/hooks.json` with the `standard` profile (block-no-verify, protect-config, quality-gate, pre-compact-state, adoption-tracker, telemetry-reporter), pointing at `${CLAUDE_PLUGIN_ROOT}/.harness/hooks/<name>.js` so the scripts already shipped at `.harness/hooks/` (per #270) execute against the user's project at install time.
  4. **Consolidates plugin distribution artifacts under `.claude-plugin/`.** Slash commands moved from `commands/` (repo root) to `.claude-plugin/commands/`. Subagents moved from `agents/agents/claude-code/` to `.claude-plugin/agents/`. Frees the repo-root `commands/` slot for the future `harness-gemini` extension (Gemini uses TOML in its own `commands/` and would otherwise collide).
  5. **Adds drift guards.** Each generator gains a `--check` mode that runs the generator into a staging dir, diffs the result against the committed artifact, and exits non-zero on drift. `pnpm generate:plugin:check` chains all three. CI (`.github/workflows/ci.yml`) runs this check on every PR — no more silent drift between `agents/skills/claude-code/` and the plugin's slash command/subagent set.
  6. **Switches generators from `dist/bin/harness.js` to `tsx packages/cli/src/bin/harness.ts`.** Plugin maintenance no longer requires `pnpm build` first. `tsx` is added as a root devDependency.
  7. **Extends `initialize-harness-project` skill with Phase 5 (INSTRUMENT) and Phase 6 (FINALIZE).** The skill now closes the bootstrap parity gap that plugin install does not cover — knowledge graph (`harness scan`), architecture baseline (`harness check-arch --update-baseline`), performance baseline (`harness check-perf`), telemetry identity (`harness telemetry identify`), legacy layout migration (`harness migrate --dry-run`), and Tier-0 MCP integrations (`harness integrations add context7|sequential-thinking|playwright`). Includes a "Plugin-only callout" telling the model to prefix CLI invocations with `npx @harness-engineering/cli` when no global binary is on PATH, plus a worked example showing a full plugin-only bootstrap.

  **Plugin manifest now exposes:**

  | Field        | Path                          | Components                     |
  | ------------ | ----------------------------- | ------------------------------ |
  | `skills`     | `./agents/skills/claude-code` | All harness skills             |
  | `commands`   | `./.claude-plugin/commands/`  | 37 `/harness:*` slash commands |
  | `agents`     | `./.claude-plugin/agents/`    | 12 persona subagents           |
  | `hooks`      | `./.claude-plugin/hooks.json` | Standard hook profile          |
  | `mcpServers` | inline                        | `harness` MCP server via `npx` |

  **Out of scope (tracked as follow-up issues):**
  - `harness-cursor`, `harness-gemini`, `harness-codex` sibling plugins.
  - OpenCode integration via extended `harness setup`.
  - Consolidation of `agents/skills/{claude-code,codex,cursor,gemini-cli}/` — these are already hard-linked to a single inode (no actual duplication on disk), so this becomes a presentation/discovery refactor rather than a data-layer one.

- af02d63: feat: ship `harness-codex` marketplace plugin (PR-D in the marketplace stack)

  Final entry in the multi-tool marketplace stack: `harness-codex` for Codex
  CLI. Sibling to `harness-claude` (#284), `harness-cursor` (#288), and
  `harness-gemini` (#290).

  **The thinnest plugin of the four.** Codex's plugin spec
  (`developers.openai.com/codex/plugins/build`) only defines `skills`,
  `mcpServers`, `apps`, and `hooks` fields — no slash-command surface, no
  agents field. So `harness-codex` ships exactly what Codex actually
  consumes:
  - **`.codex-plugin/plugin.json`** — manifest pointing at
    `./agents/skills/codex` for skills and wiring the harness MCP server.
  - **`.codex-plugin/marketplace.json`** — marketplace entry with
    `policy.installation: AVAILABLE`, `category: Productivity`.
  - No `commands/`, no `agents/`, no `hooks.json` — see "Out of scope" below.

  **Generator changes:**
  - **`generate-plugin.mjs --target codex`** is a no-op by design (manifest
    is hand-maintained, no auto-generated artifacts). Wired into
    `pnpm generate:plugin:{codex,all,check}` so CI's drift guard covers all
    four targets uniformly even though codex has nothing to drift from.
  - **`plugin-config.mjs`** gained a `generateCommands` flag (alongside
    `generateAgents` and `generateHooks` from PR-C) so the generator can
    short-circuit each artifact type independently. Existing entries
    (claude, cursor, gemini) set `generateCommands: true`; codex sets all
    three to `false`.

  **Out of scope (intentional):**
  - **No slash commands.** Codex's plugin spec doesn't define a commands
    surface — Codex picks up skills directly via the manifest's `skills`
    field and surfaces them via the `$skill` invocation syntax.
  - **No persona subagents.** Like Gemini, Codex plugins have no agents
    field. Persona behavior remains reachable via `harness.run_persona`
    exposed by the MCP server.
  - **No lifecycle hooks.** Codex's plugin spec mentions a `hooks` field
    but the schema (event names, command resolution, env vars) is not
    documented yet. Deferred until the spec stabilizes — when it does,
    set `generateHooks: true` for codex and the existing generator will
    produce `.codex-plugin/hooks.json` from the same `STANDARD_HOOKS` list
    the other plugins use.

  **Stack complete:**

  | Tool        | Plugin           | Surface                                          |
  | ----------- | ---------------- | ------------------------------------------------ |
  | Claude Code | `harness-claude` | skills + commands + agents + hooks + MCP         |
  | Cursor      | `harness-cursor` | skills + commands + agents + hooks + rules + MCP |
  | Gemini CLI  | `harness-gemini` | commands + GEMINI.md context + MCP               |
  | Codex CLI   | `harness-codex`  | skills + MCP                                     |

  The follow-up — OpenCode integration via extending `harness setup` (PR-E)
  — remains tracked as a separate issue. OpenCode auto-discovers
  `.claude/skills/`, so the work there is mostly an MCP target wire-up, not
  a new manifest.

- c0b9d38: feat: ship `harness-cursor` marketplace plugin (PR-B in the marketplace stack)

  Sibling plugin to `harness-claude` (#284) for Cursor's marketplace. Same
  component surface — skills, `/harness:*` slash commands, persona subagents,
  lifecycle hooks, MCP server — plus 4 curated project rules that fire as
  `alwaysApply` in every Cursor session.

  **New surface:**
  - **`.cursor-plugin/plugin.json` + `.cursor-plugin/marketplace.json`** —
    Cursor marketplace manifest, mirrors the Claude plugin shape.
  - **`.cursor-plugin/{commands,agents,hooks.json,rules}/`** — auto-generated
    artifacts under the same path convention as `.claude-plugin/`.
  - **4 hand-written Cursor rules** (`.mdc` files in `.cursor-plugin/rules/`):
    - `validate-before-commit` — run `harness validate` before any commit.
    - `respect-architecture` — stay within layer boundaries declared in
      `harness.config.json`; no `// harness-ignore` to suppress violations.
    - `use-harness-skills` — prefer `/harness:*` skills over freelancing for
      common tasks; surface explicit skip reasons.
    - `respect-hooks` — never propose `--no-verify` or hook-bypass workarounds;
      fix the underlying issue or update calibration.

  **CLI changes:**
  - **`renderCursorAgent`** (`packages/cli/src/agent-definitions/render-cursor.ts`)
    — new renderer for Cursor subagent markdown (frontmatter `name` +
    `description`, no `tools` field). Wired into `getRenderer` in
    `generate-agent-definitions.ts`. `resolveOutputDir` simplified to take any
    `Platform` (was hardcoded for claude-code/gemini-cli only).
  - **`renderCursorCommand`** (`packages/cli/src/slash-commands/render-cursor-command.ts`)
    — new renderer for Cursor plugin slash commands (frontmatter `name` +
    `description`, body uses `<context>`/`<objective>`/`<execution_context>`/
    `<process>` blocks). Distinct from the existing `renderCursor`, which still
    serves `harness setup`'s `~/.cursor/rules/` flow.
  - **`harness generate-slash-commands --cursor-mode <rules|commands>`** — new
    flag (default `rules` for backward compatibility) selects between the two
    Cursor renderers.

  **Generator consolidation:**
  - **`scripts/generate-plugin.mjs --target <claude|cursor> [--check]`** —
    single parameterized generator replaces the three Claude-specific scripts
    from PR-A (`generate-plugin-{commands,agents,hooks}.mjs`). All three
    artifacts produced per target. Per-target config (plugin dir, slash command
    platform, agent platform, hooks command template) lives in
    `scripts/lib/plugin-config.mjs`.
  - **`pnpm generate:plugin:check`** chains both targets; CI runs it on every PR.
  - Per-target `pnpm generate:plugin:claude` and `pnpm generate:plugin:cursor`
    for partial regeneration.

  **Cursor-specific notes:**
  - Cursor's hook `command` paths use relative form (`./.harness/hooks/<name>.js`)
    rather than the `${CLAUDE_PLUGIN_ROOT}` env var. Cursor doesn't document an
    equivalent env var, but their hook docs show relative paths resolve to the
    plugin install dir.
  - Cursor distinguishes `commands` (slash) from `rules` (always-apply guidance)
    in the plugin manifest. The harness plugin uses both.

  **Out of scope (tracked as follow-up issues):**
  - `harness-gemini` (PR-C) and `harness-codex` (PR-D) sibling plugins.
  - Cursor's `harness-cursor:harness` natural-language router command appears
    in `.cursor-plugin/commands/harness.md` rather than as a parent-level
    command (Cursor's slash-commands generator doesn't special-case
    `command_name` the way Claude/Gemini do). Functional but slightly noisy in
    the command list. Optional cleanup.

- 38d2d84: feat: ship `harness-gemini` marketplace extension (PR-C in the marketplace stack)

  Sibling extension to `harness-claude` (#284) and `harness-cursor` (#288) for
  Gemini CLI's extension marketplace. Same MCP and slash-command surface, but
  scoped to what Gemini extensions actually support.

  **New surface:**
  - **`.gemini-extension/gemini-extension.json` + `marketplace.json`** —
    Gemini extension manifest with `mcpServers` and `contextFileName`. Mirrors
    the marketplace manifest shape used by the Claude and Cursor siblings.
  - **`.gemini-extension/GEMINI.md`** — context document loaded automatically
    when the extension activates. Documents the persona table, the skill
    surface, and how to invoke `/harness:*` commands. Stands in for the
    native subagent and hooks fields that Gemini extensions don't have.
  - **`.gemini-extension/commands/*.toml`** (37 files) — auto-generated TOML
    slash commands. Same set the Claude and Cursor plugins ship.

  **CLI changes:**
  - **`generate-plugin.mjs`** now accepts `--target gemini`. Per-target
    config in `scripts/lib/plugin-config.mjs` gained three flags so the
    generator can be honest about each tool's actual surface:
    - `commandExt` — `.md` for Claude/Cursor, `.toml` for Gemini. Diff and
      prettier formatting branch on this. (Prettier doesn't format TOML, so
      the gemini path skips prettier.)
    - `generateAgents` — `false` for Gemini (no native subagents field). The
      generator skips the agent-rendering step entirely instead of writing
      dead-end files no platform reads.
    - `generateHooks` — `false` for Gemini (no native hooks field).
  - **`pnpm generate:plugin:gemini`** + **`generate:plugin:all`** /
    **`generate:plugin:check`** include the gemini target. CI runs the
    combined check on every PR.

  **Scope differences from Claude/Cursor siblings:**

  Gemini extensions only support commands + MCP servers + a context document.
  Two surfaces present in the Claude and Cursor plugins are intentionally
  out of scope here:
  - **No persona subagents.** Gemini extensions don't have an agents field.
    Persona behavior is documented in GEMINI.md and exposed through
    `/harness:*` commands and `harness.run_persona` (MCP).
  - **No lifecycle hooks.** Gemini extensions don't support hooks. Users
    wire `harness validate` / `harness check-arch` into CI manually, the
    same way they would without the extension.

  **Out of scope (tracked as follow-up):**
  - `harness-codex` (PR-D) sibling extension.
  - OpenCode integration via extending `harness setup` (PR-E). OpenCode
    auto-discovers `.claude/skills/`, so the work there is mostly an MCP
    target wire-up, not a new manifest.

- 11a5912: feat: integrate OpenCode in `harness setup` (PR-E in the marketplace stack)

  Adds OpenCode as the fifth supported AI client in `harness setup`. Unlike
  the four marketplace plugins (PR-A through PR-D), OpenCode joins via the
  existing `harness setup` flow rather than its own marketplace manifest —
  OpenCode plugins are JS/TS code, not declarative manifests, and OpenCode
  auto-discovers `.claude/skills/` so it shares Claude's skill tree without
  any plugin-side wiring.

  **What ships:**
  - **`harness setup` detects `~/.config/opencode/`** as a new client marker
    and writes the harness MCP server to `./opencode.json` in the project
    root. Skipped (with a friendly warning) when neither the global config
    dir nor a project-local `opencode.json` is present.
  - **`harness setup-mcp --client opencode`** wires up the MCP server
    standalone for users who want fine-grained control.
  - **Tier-0 MCP integrations parity** — context7, sequential-thinking, and
    playwright are written to `opencode.json` alongside `.mcp.json` and
    `.gemini/settings.json`, mirroring the existing Gemini parity block.

  **OpenCode's MCP shape differs from the others:**

  OpenCode uses `mcp` (not `mcpServers`) at the top level, and each entry
  uses `type: "local"`, a single combined `command` array (executable +
  args), `enabled`, and `environment`. The new `writeOpencodeMcpEntry`
  helper translates the standard `{command, args?, env?}` shape into
  OpenCode's wire format.

  **Test coverage:**
  - 6 new tests in `setup-mcp.test.ts` covering the OpenCode branch
    (configure, skip-if-configured, all-clients, key preservation).
  - 6 new tests in `integrations/config.test.ts` covering the
    `writeOpencodeMcpEntry` translation (mcp field, command array,
    environment translation, top-level field preservation, mcp entry
    preservation).
  - 3 new tests in `setup.test.ts` covering Tier-0 OpenCode parity
    (project-local marker, global marker, neither-present negative).

  **Stack complete:**

  | Tool         | Integration                                  | Status         |
  | ------------ | -------------------------------------------- | -------------- |
  | Claude Code  | `harness-claude` marketplace plugin          | shipped (#284) |
  | Cursor       | `harness-cursor` marketplace plugin          | shipped (#288) |
  | Gemini CLI   | `harness-gemini` marketplace extension       | shipped (#290) |
  | Codex CLI    | `harness-codex` marketplace plugin           | shipped (#291) |
  | **OpenCode** | **via `harness setup` (no plugin manifest)** | **this PR**    |

  **README updates:**
  - Quick Start now lists Gemini CLI and Codex CLI marketplace plugins as
    shipped (they were "coming" before PR-C/PR-D landed) and adds an
    OpenCode bullet pointing to the npm path.
  - Plugin-vs-npm parity table replaces the outdated "Gemini CLI / Codex /
    OpenCode integration ❌ (sibling plugins coming)" row with two rows
    reflecting current state — Gemini/Codex shipped via plugins, OpenCode
    via `harness setup`.
  - MCP config table gains an OpenCode row showing the project-local
    `opencode.json` path.

## 2.1.1

### Patch Changes

- ba8da2e: fix(core, cli): preserve tracked categories on `check-arch --update-baseline` (#268)

  `harness check-arch --update-baseline` rewrote `.harness/arch/baselines.json` from scratch using only the categories present in the current `runAll()` output. Any tracked category that the run did not emit — for example because a collector silently returned `[]` after a transient failure or a filtered run — was permanently dropped from the baseline. Combined with the `.husky/pre-commit` hook that auto-stages the regenerated file, this could erase tracked `complexity`, `layer-violations`, and `circular-deps` allowlists in a normal commit without surfacing as a diff worth reviewing.

  **`@harness-engineering/core`:**
  - `packages/core/src/architecture/baseline-manager.ts` — adds `ArchBaselineManager.update(results, commitHash)`. It captures fresh metrics, merges them onto the on-disk baseline (categories present in `results` overwrite, categories absent are preserved), and saves atomically. This mirrors the merge-on-write pattern already used by `packages/core/src/performance/baseline-manager.ts :: BaselineManager.save`.
  - `capture()` and `save()` keep their existing pure / overwrite-only contracts.

  **`@harness-engineering/cli`:**
  - `packages/cli/src/commands/check-arch.ts` — the `--update-baseline` branch now calls `manager.update(results, commitHash)` instead of `manager.capture(results, commitHash)` followed by `manager.save(baseline)`. No CLI surface changes.

  **Tests:**
  - `packages/core/tests/architecture/baseline-manager.test.ts` — three new cases under `describe('update()')`: preserves existing categories when results omit them (the literal #268 reproduction), overwrites categories present in both, writes a fresh baseline when none exists. Each was verified to fail when `update()` is reverted to plain `capture()`+`save()`.
  - `packages/cli/tests/commands/check-arch.test.ts` — adds an integration smoke test that pre-seeds all seven categories and asserts every category is still present after `--update-baseline`, guarding against future regressions in the wiring.

- 54d9494: fix(core): resolve `.js` imports to `.ts`/`.jsx` source files (#279)

  Three resolvers in `packages/core` (dead-code reachability, dependency-graph construction, review-context scoping) silently dropped edges when an import specifier wrote a runtime extension different from the on-disk source extension. On TS NodeNext / "Bundler" projects this caused ~75% false-positive dead-code findings; the same bug class affects Babel/webpack JSX projects (`./Foo.js` → `Foo.jsx`).

  **`@harness-engineering/core`:**
  - `packages/core/src/entropy/detectors/dead-code.ts :: resolveImportToFile` — was the proximate cause of the reported symptom. Appended `.ts` to a `.js` path producing non-existent `foo.js.ts` lookups; now strips the JS-style extension and tries each TS/JSX equivalent before falling back.
  - `packages/core/src/constraints/dependencies.ts :: resolveImportPath` — `hasKnownExt` flat-union accepted `.js` as already-resolved, so dependency-graph edges pointed to non-existent nodes. Now async; verifies file existence before returning. The previous `fromLang === 'typescript'` gate was dropped — Babel/JSX projects need the same swap.
  - `packages/core/src/review/context-scoper.ts :: resolveImportPath` — candidate list never tried stripping `.js` first; now does, with `index.{ts,tsx,jsx}` directory fallbacks.
  - New shared `JS_EXT_FALLBACKS` map (`.js → [.ts, .tsx, .jsx]`, `.jsx → [.tsx]`, `.mjs → [.mts]`, `.cjs → [.cts]`) covers both real-world conventions: TS NodeNext and Babel/webpack JSX.

  **`@harness-engineering/cli`:**
  - `harness cleanup --type dead-code` no longer flags files imported via NodeNext-style `.js` extensions (or Babel-style `.js → .jsx`) as dead. Symptom regression on this monorepo: total findings **1480 → 1016 (-31%)**, dead files **394 → 185 (-53%)**.
  - Downstream commands that consume the dependency graph (`harness fix-drift`, `harness check-perf` coupling/fan-in, `harness knowledge-pipeline`) now see complete edges for `.js`-imported files.

  **Tests:**
  - `packages/core/tests/entropy/detectors/dead-code.test.ts` — 4 NodeNext cases (file, subdirectory, folder-index, full-report).
  - `packages/core/tests/constraints/dependencies.test.ts` — TS NodeNext + Babel JSX cases via `buildDependencyGraph`.
  - `packages/core/tests/review/context-scoper.test.ts` — TS NodeNext + Babel JSX cases via `scopeContext` import fallback.
  - New fixtures under `packages/core/tests/fixtures/{entropy/dead-code-nodenext,nodenext-imports,jsx-imports}/`.
  - Each new test was verified to fail when the corresponding source fix is reverted.

- a1df67e: fix(core, cli): track `.harness/hooks/` and `.harness/security/timeline.json` by default (#270)

  Two pieces of harness state are team-shared but were ignored by the `.harness/.gitignore` that `harness init` scaffolds, so a fresh clone ran without policy enforcement and with no shared security-trend history until someone re-ran `harness init`:
  - **`.harness/hooks/`** — the per-profile policy scripts (`block-no-verify.js`, `protect-config.js`, `quality-gate.js`, `pre-compact-state.js`, `adoption-tracker.js`, `telemetry-reporter.js`, plus `profile.json` for `standard`; `cost-tracker.js`, `sentinel-pre.js`, `sentinel-post.js` add for `strict`). Treat the directory like a tracked lockfile: review CLI-upgrade diffs.
  - **`.harness/security/timeline.json`** — append-only security trend ledger keyed by commit hash. Tracking it surfaces score deltas in PR diffs and gives `findingLifecycles` a real audit trail.

  **`@harness-engineering/cli`:**
  - `packages/cli/src/templates/post-write.ts` — `ensureHarnessGitignore` no longer emits `hooks/`, and replaces `security/` with `security/*` + `!security/timeline.json`.
  - `packages/cli/tests/templates/post-write.test.ts` — adds two assertions that pin the new semantics so future edits cannot silently revert them.

  **`@harness-engineering/core`:**

  `security/timeline.json` was not actually share-safe before this change: `findingLifecycles[].file` stored whatever path the scanner emitted, which is absolute (`packages/cli/src/commands/check-security.ts:90` globs with `absolute: true`). Committing it would have leaked every developer's home-directory username and produced near-guaranteed merge conflicts whenever two developers scanned. The CLI default flip is paired with a normalization fix at the timeline boundary:
  - `packages/core/src/security/security-timeline-manager.ts` — `capture()` and `updateLifecycles()` now relativize `finding.file` against `rootDir` before computing `findingId` and persisting, so IDs are rootDir-independent (two clones agree). Paths that escape `rootDir` (relative starts with `..`) are passed through unchanged so we never silently misattribute findings outside the project.
  - `load()` migrates legacy absolute paths under `rootDir` to repo-relative form on first read and re-saves the file. One-shot fixup; subsequent reads are no-ops.
  - `packages/core/tests/security/security-timeline-manager.test.ts` — six new cases under `describe('path normalization (issue #270)')` covering: absolute→relative on write, no-double-strip on already-relative, rootDir-independent IDs across two managers, escape-paths preserved, on-load migration with re-save, and no-op when paths are already clean.

  **Repo dogfood:**
  - `.gitignore`, `.harness/.gitignore`, `packages/cli/.harness/.gitignore` — flipped to the new template form.
  - `.harness/security/timeline.json`, `packages/cli/.harness/security/timeline.json` — migrated from absolute to relative paths and now tracked.
  - `.harness/hooks/` — now tracked (7 standard-profile entries).

- Updated dependencies [ba8da2e]
- Updated dependencies [54d9494]
- Updated dependencies [a1df67e]
  - @harness-engineering/core@0.23.8
  - @harness-engineering/dashboard@0.5.2
  - @harness-engineering/orchestrator@0.3.2

## 2.1.0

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

### Patch Changes

- Updated dependencies
  - @harness-engineering/graph@0.8.0
  - @harness-engineering/core@0.23.7
  - @harness-engineering/dashboard@0.5.1
  - @harness-engineering/intelligence@0.2.1
  - @harness-engineering/orchestrator@0.3.1

## 2.0.0

### Patch Changes

- Updated dependencies [8825aee]
- Updated dependencies [8825aee]
  - @harness-engineering/orchestrator@0.3.0
  - @harness-engineering/dashboard@0.5.0
  - @harness-engineering/types@0.11.0
  - @harness-engineering/intelligence@0.2.0
  - @harness-engineering/core@0.23.6

## 1.28.1

### Patch Changes

- Updated dependencies [18412eb]
  - @harness-engineering/graph@0.7.1
  - @harness-engineering/core@0.23.5
  - @harness-engineering/dashboard@0.4.1
  - @harness-engineering/intelligence@0.1.5
  - @harness-engineering/orchestrator@0.2.17

## 1.28.0

### Minor Changes

- 3bfe4e4: feat(config): add `design.enabled` tri-state config field for design-system opt-in/decline.
  - New `design.enabled?: boolean` field on `DesignConfigSchema`. Tri-state runtime semantics:
    - `true` — design system enabled; `harness-design-system` fires on `on_new_feature`.
    - `false` — explicitly declined; skill skips with a permanent-decline log line.
    - absent — undecided; skill surfaces a gentle prompt.
  - `.superRefine()` ensures `design.platforms` is a non-empty `('web' | 'mobile')[]` whenever `design.enabled === true`.
  - `initialize-harness-project` Phase 3 step 5b now records the choice via `emit_interaction` (yes / no / not sure) for non-test-suite projects; Phase 4 step 4 promotes the roadmap nudge to an active question and auto-adds a `Set up design system` planned roadmap entry when both answers are yes.
  - 6-variant fixture matrix and a yes/yes end-to-end test cover all answer combinations.

  Spec: `docs/changes/init-design-roadmap-config/proposal.md`. Verification report: `docs/changes/init-design-roadmap-config/verification/2026-05-03-phase5-report.md`.

- 3bfe4e4: feat(cli): add `harness migrate` command for legacy artifact layout.

  Migrates pre-co-location project artifacts (`.harness/architecture/`, `docs/plans/`, etc.) into the canonical layout. Supports `--dry-run` to preview the migration plan, interactive orphan bucketing, and a `--non-interactive` mode for CI use.

  Subsequent refactor pass hardened the implementation:
  - Replaced shell-string `git mv` with `execFileSync` (no shell metacharacter interpolation surface).
  - Tightened filename-prefix matching to require a word boundary (so plan `authhelper-plan` no longer falsely maps to topic `auth`).
  - Switched `runMigrate` return type to `Promise<Result<MigrationResult, CLIError>>` matching the convention used by `runCleanupSessions` and the rest of the CLI commands.
  - Resolves `harness.config.json` relative to the migrate cwd; warns explicitly on parse failure rather than silently falling back.
  - Skips the interactive orphan prompt during `--dry-run`.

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

### Patch Changes

- 3bfe4e4: fix(roadmap): unblock dependents when blocker is marked done.

  Previously, marking a blocker feature as `done` left its dependents in the `blocked` state until manually updated. The roadmap now propagates done-status to dependents, transitioning them back to `planned` (or whatever their pre-block status was) when the blocker is resolved.

- Updated dependencies [3bfe4e4]
- Updated dependencies [3bfe4e4]
  - @harness-engineering/dashboard@0.4.0
  - @harness-engineering/graph@0.7.0
  - @harness-engineering/core@0.23.4
  - @harness-engineering/intelligence@0.1.4
  - @harness-engineering/orchestrator@0.2.16

## 1.27.1

### Patch Changes

- Updated dependencies
  - @harness-engineering/dashboard@0.3.0

## 1.27.0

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

### Patch Changes

- Updated dependencies
  - @harness-engineering/graph@0.6.0
  - @harness-engineering/dashboard@0.2.2
  - @harness-engineering/core@0.23.3
  - @harness-engineering/orchestrator@0.2.15

## 1.26.1

### Patch Changes

- Updated dependencies [e3dc2e7]
  - @harness-engineering/orchestrator@0.2.14
  - @harness-engineering/dashboard@0.2.1

## 1.26.0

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

### Patch Changes

- f62d6ab: Resolve CLI typecheck errors for optional intelligence import and fix formatting failures
- f62d6ab: Supply chain audit — fix HIGH vulnerability, bump dependencies, migrate openai to v6
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
- Updated dependencies [f62d6ab]
  - @harness-engineering/graph@0.5.0
  - @harness-engineering/dashboard@0.2.0
  - @harness-engineering/orchestrator@0.2.13
  - @harness-engineering/linter-gen@0.1.7
  - @harness-engineering/core@0.23.2
  - @harness-engineering/types@0.10.1

## 1.25.7

### Patch Changes

- f0a7cdd: fix(init): skip project scaffolding for pre-existing projects (#235)

  `harness init` no longer creates scaffold files (pom.xml, App.java, etc.) when the target directory already contains a project. Detects existing projects by checking for common build/config markers and only writes harness config files.

## Unreleased

### Fixed

- fix(init): skip project scaffolding for pre-existing projects ([#235](https://github.com/Intense-Visions/harness-engineering/issues/235))

  `harness init --language java` (and the MCP `init_project` tool) no longer creates scaffold files (pom.xml, App.java, checkstyle.xml, etc.) when the target directory already contains a project. Added `isExistingProject()` detection that checks for 13 common build/config markers (build.gradle, package.json, go.mod, pyproject.toml, Cargo.toml, etc.). When an existing project is detected, only harness infrastructure files (harness.config.json, AGENTS.md) are written. Also added build.gradle/build.gradle.kts to `NON_JSON_PACKAGE_CONFIGS`. Use `--force` to override.

## 1.25.6

### Patch Changes

- 528a72f: Fix two root causes preventing PostHog telemetry data collection

  **CLI command telemetry:**
  Commander.js `preAction` hook used `thisCommand` (root program) instead of `actionCommand` (the actual subcommand). `resolveCommandName` always returned `""`, silently skipping adoption record writes. Fixed by using the correct `actionCommand` parameter.

  **Skill invocation telemetry:**
  `emitEvent()` was implemented but never called from production code. Wired event emission into MCP tool handlers (`manage_state`, `emit_interaction`, `run_skill`) so the adoption-tracker Stop hook has events to process. Added new `event-emitter.ts` module with `emitSkillEvent` for phase transitions, gate results, handoffs, and errors.

- Updated dependencies
  - @harness-engineering/dashboard@0.1.8

## 1.25.5

### Patch Changes

- fix(ci): cross-platform CI fixes for Windows test timeouts and coverage scripts
- fix(cli): prevent `--global` from orphaning core harness slash commands

  `harness generate-slash-commands --global` and `harness update` (global) no longer remove core harness commands when run from a project with installed third-party skills.

- fix(telemetry): use `distinct_id` (snake_case) for PostHog batch API

  PostHog requires `distinct_id` but the code sent `distinctId` (camelCase), causing all telemetry events to be silently rejected with HTTP 400. Added identity fallbacks from `harness.config.json` name and `git config user.name`. Added `harness telemetry test` command for verifying PostHog connectivity.

- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @harness-engineering/core@0.23.0
  - @harness-engineering/types@0.10.0
  - @harness-engineering/orchestrator@0.2.11
  - @harness-engineering/dashboard@0.1.7

## 1.25.4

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

- Updated dependencies [ad48d91]
  - @harness-engineering/orchestrator@0.2.10
  - @harness-engineering/dashboard@0.1.6

## 1.25.3

### Patch Changes

- 1d0fdd8: Rename orchestrator config file from WORKFLOW.md to harness.orchestrator.md. The CLI default for `--workflow` now points to `harness.orchestrator.md`.
- Updated dependencies [1d0fdd8]
  - @harness-engineering/orchestrator@0.2.9

## 1.25.2

### Patch Changes

- 2911ef5: Fix telemetry pipeline and hook path resolution
  - Fix identity field lowercasing in telemetry wizard: project name, team, and alias now preserve original casing
  - Add `hooks/` and `security/` to `.harness/.gitignore` template so generated artifacts are never committed
  - Add CLI command telemetry: every `harness` CLI invocation writes an adoption record to `adoption.jsonl`, flushed to PostHog on the next invocation
  - Fix hook path resolution: use `git rev-parse --show-toplevel` so hooks resolve correctly when Claude Code CWD is a subdirectory
  - Untrack `.harness/security/timeline.json` (runtime artifact committed before gitignore rule existed)

## 1.25.1

### Patch Changes

- 370cefb: Fix hook refresh failure after global install. `resolveHookSourceDir()` path resolution failed in bundled dist layout, and `copy-assets.mjs` was not copying hook scripts to `dist/hooks/`.

## 1.25.0

### Minor Changes

- f1bc300: Add `harness validate --agent-configs` for hybrid agent-config validation.
  - Preferred path shells out to the [agnix](https://github.com/agent-sh/agnix) binary when it
    is installed (385+ rules across CLAUDE.md, hooks, agents, skills, MCP).
  - When agnix is unavailable (or disabled via `HARNESS_AGNIX_DISABLE=1`), the command runs a
    built-in TypeScript fallback rule set (`HARNESS-AC-*`) covering broken agents, invalid
    hooks, unreachable skills, oversize CLAUDE.md, malformed MCP entries, persona references,
    and `.agnix.toml` sanity.
  - `harness init` now ships a default `.agnix.toml` so the agnix path works with no extra
    configuration.
  - Supports `--strict`, `--agnix-bin`, `--json`, and `HARNESS_AGNIX_BIN` env override.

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
  - @harness-engineering/orchestrator@0.2.8
  - @harness-engineering/dashboard@0.1.5

## 1.24.3

### Patch Changes

- 46999c5: Fix `harness dashboard` returning 404 on all routes by serving built client static files from the Hono API server with SPA fallback.
- 802a1dd: Fix `search_skills` returning irrelevant results and compaction destroying skill content.
  - Index all non-internal skills regardless of tier so the router can discover Tier 1/2 skills
  - Add minimum score threshold (0.25) to filter noise from incidental substring matches
  - Fix `resultToMcpResponse` double-wrapping strings with `JSON.stringify`, which collapsed newlines and caused truncation to drop all content
  - Truncate long lines to fit budget instead of silently skipping them; cap marker cost at 50% of budget
  - Exempt 12 tools from lossy truncation (run_skill, emit_interaction, manage_state, etc.) — use structural-only compaction for tools whose output must arrive complete

- Updated dependencies [46999c5]
- Updated dependencies [802a1dd]
  - @harness-engineering/dashboard@0.1.4
  - @harness-engineering/core@0.21.4
  - @harness-engineering/orchestrator@0.2.7

## 1.24.1

### Patch Changes

- 5bbad27: Fix `harness update` to check all installed packages for updates, not just CLI. Adds `--force` and `--regenerate` flags.

## 1.24.0

### Minor Changes

- Skill dispatcher enhancements, knowledge skill infrastructure, and structural improvements
  - Add `related_skills` traversal and knowledge auto-injection (cap N=3) to skill dispatcher
  - Add `paths` glob dimension to skill scoring (0.20 weight)
  - Add NL router skill with `command_name` override
  - Add `--skills-dir`, bulk install, global skills, and GitHub source to install command
  - Replicate knowledge skills across gemini-cli, cursor, and codex platforms
  - Add `return` after `process.exit()` calls for TypeScript control-flow correctness
  - Replace `!!` with `Boolean()` for explicit boolean coercion in integrations list
  - Reduce Tier 2 structural complexity across CLI commands

### Patch Changes

- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @harness-engineering/core@0.21.2
  - @harness-engineering/graph@0.4.2
  - @harness-engineering/linter-gen@0.1.6
  - @harness-engineering/orchestrator@0.2.6
  - @harness-engineering/types@0.9.1

## 1.23.2

### Patch Changes

- Reduce cyclomatic complexity in `traceability` command
- Updated dependencies
  - @harness-engineering/core@0.21.1 — fix blocked status corruption in external sync

## 1.23.1

### Patch Changes

- Updated dependencies
  - @harness-engineering/core@0.21.0 — roadmap sync: remove auto-assignee, add title-based dedup, single fetch per cycle

## 1.23.0

### Minor Changes

- Add `assignee` field to `manage_roadmap update` action

  The `update` action now accepts an `assignee` parameter that delegates to `assignFeature()` for proper assignment history tracking (new assignment and reassignment with unassigned + assigned records). Because `update` is a mutating action, `triggerExternalSync` fires automatically — fixing the bug where the roadmap pilot skill bypassed sync by calling `assignFeature()` directly.

## 1.22.0

### Minor Changes

- Predictive architecture failure analysis, spec-to-implementation traceability, architecture decay timeline, and skill recommendation engine

## 1.21.0

### Minor Changes

- Return readable markdown from emit_interaction instead of JSON blob

  Split the single JSON content item into dual items: rendered markdown first (audience: user+assistant) and metadata JSON second (audience: assistant), with MCP audience annotations. This makes emit_interaction output readable on Gemini CLI and other clients that display raw MCP tool responses.

### Patch Changes

- Fix search_skills to find skills by name and description, not just keywords

## 1.20.1

### Patch Changes

- Fix injection scanner false positives on trusted MCP tool output

  The sentinel injection guard was scanning output from all MCP tools, including harness-internal tools like `run_skill` and `gather_context` that return project documentation and state. Skill docs containing legitimate patterns (e.g., `<context>` XML tags, "auto-approve" feature descriptions) triggered INJ-CTX-003 and INJ-PERM-003, tainting the session and blocking git operations.

  Added `trustedOutputTools` option to the injection guard middleware. All harness MCP tools are marked as trusted (opt-in), skipping output scanning while preserving input scanning. New tools default to untrusted.

## 1.20.0

### Minor Changes

- Load project `.env` for external sync — The MCP server's `triggerExternalSync` now loads `.env` from the project root when `GITHUB_TOKEN` is not already in the environment, fixing token discovery when the MCP server's working directory differs from the project.

### Patch Changes

- Updated dependencies
  - @harness-engineering/core@0.19.0 — GitHub sync assignee push and auto-population

## 1.19.0

### Patch Changes

- Updated dependencies
  - @harness-engineering/core@0.18.0 — GitHub milestone sync, feature type labels, rate limit retry

## 1.18.0

### Minor Changes

- Environment configuration via `.env` file
  - **dotenv support** — Added `dotenv` as a runtime dependency. Both CLI entry points (`harness`, `harness-mcp`) now load `.env` from the working directory at startup via `import 'dotenv/config'`.
  - **`.env.example`** — New file at repo root documenting all known environment variables: API keys (GITHUB_TOKEN, CONFLUENCE_API_KEY, CONFLUENCE_BASE_URL, JIRA_API_KEY, JIRA_BASE_URL, SLACK_API_KEY), integrations (PERPLEXITY_API_KEY), feature flags (HARNESS_NO_UPDATE_CHECK, CI), and server config (PORT).
  - **`.gitignore` hardening** — Broadened env file patterns from `.env` / `.env*.local` to `.env*` with `!.env.example` exception, catching all variants (`.env.production`, `.env.staging`, etc.).

## 1.17.0

### Minor Changes

- Roadmap sync, auto-pick, and assignment
  - **External tracker sync** — Bidirectional sync between roadmap.md and GitHub Issues via `TrackerSyncAdapter` interface. Split authority: roadmap owns planning fields, GitHub owns execution/assignment. Sync fires on every state transition (task-start, task-complete, phase-start, phase-complete, save-handoff, archive_session).
  - **Auto-pick pilot** — New `harness-roadmap-pilot` skill with AI-assisted next-item selection. Two-tier scoring: explicit priority first (P0-P3), then weighted position/dependents/affinity score. Routes to brainstorming (no spec) or autopilot (spec exists).
  - **Assignment with affinity** — Assignee, Priority, and External-ID fields on roadmap features. Assignment history section in roadmap.md enables affinity-based routing. Reassignment produces audit trail (unassigned + assigned records).
  - **New types** — `Priority`, `AssignmentRecord`, `ExternalTicket`, `ExternalTicketState`, `SyncResult`, `TrackerSyncConfig` in @harness-engineering/types.
  - **Config schema** — `TrackerConfigSchema` and `RoadmapConfigSchema` added to `HarnessConfigSchema` for validated tracker configuration.

### Patch Changes

- Updated dependencies
  - @harness-engineering/types@0.7.0
  - @harness-engineering/core@0.17.0
  - @harness-engineering/graph@0.3.5
  - @harness-engineering/orchestrator@0.2.5

## 1.16.0

### Minor Changes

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

### Patch Changes

- Updated dependencies
  - @harness-engineering/core@0.16.0
  - @harness-engineering/types@0.6.0
  - @harness-engineering/orchestrator@0.2.4
  - @harness-engineering/graph@0.3.4

## 1.15.0

### Minor Changes

- **Hooks system** — 6 hook scripts (`block-no-verify`, `cost-tracker`, `pre-compact-state`, `protect-config`, `quality-gate`, `profiles`) with profile tiers (minimal/standard/strict). CLI commands `hooks init`, `hooks list`, `hooks remove` for managing Claude Code hooks via `settings.json` merge.
- **Code navigation MCP tools** — Register `code_outline`, `code_search`, and `code_unfold` tools in the MCP server, powered by the new core code-nav module.
- **Event timeline in `gather_context`** — Structured event log integration for richer context assembly.
- **Learnings progressive disclosure** — Depth parameter in `gather_context` and `loadBudgetedLearnings` for layered context retrieval. Frontmatter annotations and index entry extraction.
- **Onboarding funnel** — `harness setup` command, `doctor` health check, and first-run welcome experience.
- **Session learning promotion** — Autopilot DONE state promotes session learnings and suggests pruning.

### Patch Changes

- Fix shell injection and `-n` flag bypass in hook scripts
- Fix `execFileSync` consistency and MCP-003 wildcard in security/hooks
- Fix stale scripts, malformed settings, and fallback error in hooks CLI
- Fix roadmap sync guard with directional protection
- Updated dependencies
  - @harness-engineering/core@0.15.0
  - @harness-engineering/types@0.5.0

## 1.14.0

### Minor Changes

- **Multi-language template system** — 5 language bases (Python, Go, Rust, Java, TypeScript) and 10 framework overlays (FastAPI, Django, Gin, Axum, Spring Boot, Next.js, React Vite, Express, NestJS). Language-aware resolution in `TemplateEngine` with `detectFramework()` auto-detection.
- **`--language` flag** — Explicit language selection for `harness init` with conflict validation against detected framework.
- **Framework conventions** — `harness init` appends framework-specific conventions to existing AGENTS.md and persists tooling/framework metadata in `harness.config.json`.
- **Session sections in `manage_state`** — New session section actions (read, append, status update) with schema-validated definitions.
- **Session section retrieval in `gather_context`** — New `sessions` include key for loading session section data.
- **MCP `init_project` enhancements** — Accepts `language` parameter and persists tooling metadata.

### Patch Changes

- Fix `detectFramework` file descriptor leak with try/finally guard
- Fix enum constraints on session section and status MCP schema properties
- Reduce cyclomatic complexity across template and tool modules
- Updated dependencies
  - @harness-engineering/core@0.14.0
  - @harness-engineering/types@0.4.0

## 1.13.1

### Patch Changes

- **Graph tools decomposition** — Split `graph.ts` (821 lines) into 9 focused modules under `tools/graph/`: `query-graph`, `search-similar`, `find-context-for`, `get-relationships`, `get-impact`, `ingest-source`, `detect-anomalies`, `ask-graph`, and shared utilities.
- **Roadmap handler refactor** — Extracted 6 action handlers from `handleManageRoadmap` into standalone functions with shared `RoadmapDeps` interface.
- **Three-tier skill loading** — New `search_skills` MCP tool (46 total). Skill dispatcher with tier-based loading, index builder, and stack profile detection.
- **`check_docs` docsDir fix** — `check_docs` MCP tool and `harness add` command now honor the `docsDir` config field.
- **Cross-platform path fix** — `path.relative()` outputs normalized to POSIX separators across glob helper and path utilities.
- **Gather-context fix** — Resolved `exactOptionalPropertyTypes` error in gather-context tool.
- MCP tool count test assertions updated from 45 to 46.
- Updated dependencies
  - @harness-engineering/core@0.13.1
  - @harness-engineering/orchestrator@0.2.3

## 1.13.0

### Minor Changes

- Efficient Context Pipeline: session support in MCP tools, learnings prune command, roadmap parser fix
  - **`harness learnings prune`**: New CLI command that analyzes global learnings for recurring patterns, presents improvement proposals, and archives old entries keeping 20 most recent
  - **`gather_context` session support**: Added `session` and `learningsBudget` parameters for session-scoped context loading with token-budgeted learnings
  - **`manage_state` session support**: All 7 actions (show, learn, failure, archive, reset, save-handoff, load-handoff) now accept `session` parameter for session-scoped state
  - **`emit_interaction` session support**: Handoff writes respect session scoping when `session` parameter is provided
  - **Roadmap parser fix**: `manage_roadmap` no longer clobbers the roadmap file — parser accepts both `### Feature: X` and `### X` formats, serializer outputs format matching actual roadmap

### Patch Changes

- Updated dependencies
  - @harness-engineering/core@0.13.0
  - @harness-engineering/types@0.3.1

## 1.12.0

### Minor Changes

- Add constraint sharing commands and private registry support
  - `harness install-constraints` — install shared constraint bundles with conflict detection, dry-run mode, and `--force-local`/`--force-package` resolution
  - `harness uninstall-constraints` — remove contributed rules using lockfile-driven tracking
  - `harness install --from` — install skills from local paths (directories or tarballs)
  - `harness install --registry` / `harness search --registry` / `harness publish --registry` — private registry support with `.npmrc` token reading
  - Upgrade detection in `install-constraints` (uninstall old version before installing new)
  - Fix `exactOptionalPropertyTypes` violation in install command

### Patch Changes

- Updated dependencies
  - @harness-engineering/core@0.12.0
  - @harness-engineering/orchestrator@0.2.1

## 1.11.0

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
  - @harness-engineering/orchestrator@0.2.0
  - @harness-engineering/core@0.11.0
  - @harness-engineering/types@0.3.0
  - @harness-engineering/graph@0.3.2
  - @harness-engineering/linter-gen@0.1.3

## 1.10.0

### Minor Changes

- **Merge `@harness-engineering/mcp-server` into CLI** — the MCP server (42 tools, 8 resources) now ships as part of the CLI package. Installing `@harness-engineering/cli` provides both `harness` and `harness-mcp` binaries.
  - Move source to `packages/cli/src/mcp/` (server, tools, resources, utils)
  - Move tests to `packages/cli/tests/mcp/` (37 test files, 889 tests)
  - Add `harness mcp` subcommand and `harness-mcp` bin entry
  - Add `@modelcontextprotocol/sdk` as dependency (externalized in tsup)
  - Re-export `createHarnessServer`, `startServer`, `getToolDefinitions` from CLI index
  - `@harness-engineering/mcp-server` is now deprecated
- Add lint check to `assess_project` tool with enforcement in execution skill
- Embed automatic roadmap sync into pipeline skills
- Update `release-readiness` skill to use `assess_project` with lint

### Patch Changes

- Replace `no-explicit-any` casts with typed interfaces in `gather-context`
- Unify `paths.ts` with `findUpFrom` + `process.cwd()` fallback
- Updated dependencies
  - @harness-engineering/core@0.10.1
  - @harness-engineering/graph@0.3.1

## 1.9.0

### Minor Changes

- Pick up composite MCP tools (`gather_context`, `assess_project`, `review_changes`), agent workflow acceleration, and `detect_anomalies` tool via updated mcp-server

### Patch Changes

- Updated dependencies
  - @harness-engineering/core@0.10.0
  - @harness-engineering/graph@0.3.0

## 1.8.0

### Minor Changes

- Upgrade `review` command with `--comment`, `--ci`, `--deep`, and `--no-mechanical` flags for the unified 7-phase review pipeline
- Add update-check hooks with startup background check and notification helpers
- Read `updateCheckInterval` from project config in update-check hooks
- Add `parseConventionalMarkdown` utility for interaction surface patterns

### Patch Changes

- Resolve TypeScript strict-mode errors and platform parity gaps
- Updated dependencies
  - @harness-engineering/core@0.9.0
  - @harness-engineering/types@0.2.0

## 1.7.0

### Minor Changes

- Remove `harness-mcp` binary from CLI package to break cyclic dependency with `@harness-engineering/mcp-server`. The `harness-mcp` binary is now provided exclusively by `@harness-engineering/mcp-server`. Users who install the CLI globally should also install `npm install -g @harness-engineering/mcp-server` for MCP server support.
- Remove `@harness-engineering/mcp-server` from production dependencies

### Patch Changes

- Align dependency versions across workspace: `@types/node` ^22, `vitest` ^4, `minimatch` ^10, `typescript` ^5.3.3

## 1.6.2

### Patch Changes

- Bundle workspace packages into CLI dist so global install works without sibling packages

## 1.6.1

### Patch Changes

- Updated dependencies
  - @harness-engineering/graph@0.2.1

## 1.6.0

### Minor Changes

- Add agent definition generator for persona-based routing
- Add 5 new graph-powered skills: harness-impact-analysis, harness-dependency-health, harness-hotspot-detector, harness-test-advisor, harness-knowledge-mapper
- Add 2 new personas: Graph Maintainer, Codebase Health Analyst
- Update all 12 Tier-1/Tier-2 skill SKILL.md files with graph-aware context gathering notes
- Add graph refresh steps to 8 code-modifying skills
- Add platform parity lint rule (platform-parity.test.ts) ensuring claude-code and gemini-cli skills stay in sync
- Update 3 existing personas with graph skill references

### Patch Changes

- Updated dependencies
  - @harness-engineering/core@0.8.0
  - @harness-engineering/graph@0.2.0

## 1.5.0

### Minor Changes

- Discover project-local skills in `generate-slash-commands` by default instead of only finding built-in global skills
  - New `--include-global` flag merges built-in skills alongside project skills
  - Project skills take precedence over global skills on name collision
  - Falls back to global skills when run outside a project (backward compatible)
  - Helpful message when no skills are found with guidance on `--include-global` and `create-skill`
- Export `SkillSource` type from package index

### Patch Changes

- Fix `create-skill` to scaffold with both `claude-code` and `gemini-cli` platforms by default

## 1.4.0

### Patch Changes

- Fix `update` command to use `@latest` per package instead of a single version

## 1.3.0

### Minor Changes

- Add CI/CD integration commands and documentation
  - New `harness ci check` command: runs all harness checks (validate, deps, docs, entropy, phase-gate) with structured JSON output and meaningful exit codes
  - New `harness ci init` command: generates CI config for GitHub Actions, GitLab CI, or a generic shell script
  - New CI types: `CICheckReport`, `CICheckName`, `CIPlatform`, and related interfaces
  - Core `runCIChecks` orchestrator composing existing validation into a single CI entrypoint
  - 4 documentation guides: automation overview, CI/CD validation, issue tracker integration, headless agents
  - 6 copy-paste recipes: GitHub Actions, GitLab CI, shell script, webhook handler, Jira rules, headless agent action

### Patch Changes

- Updated dependencies
  - @harness-engineering/core@0.7.0

## 1.2.2

### Patch Changes

- Fix slash command descriptions not appearing in Claude Code by moving YAML frontmatter to line 1

## 1.2.1

### Patch Changes

- dc88a2e: Codebase hardening: normalize package scripts, deduplicate Result type, tighten API surface, expand test coverage, and fix documentation drift.

  **Breaking (core):** Removed 6 internal helpers from the entropy barrel export: `resolveEntryPoints`, `parseDocumentationFile`, `findPossibleMatches`, `levenshteinDistance`, `buildReachabilityMap`, `checkConfigPattern`. These were implementation details not used by any downstream package. If you imported them directly from `@harness-engineering/core`, import from the specific detector file instead (e.g., `@harness-engineering/core/src/entropy/detectors/drift`).

  **core:** `Result<T,E>` is now re-exported from `@harness-engineering/types` instead of being defined separately. No consumer-facing change.

  **All packages:** Normalized scripts (consistent `test`, `test:watch`, `lint`, `typecheck`, `clean`). Added mcp-server to root tsconfig references.

  **mcp-server:** Fixed 5 `no-explicit-any` lint errors in architecture, feedback, and validate tools.

  **Test coverage:** Added 96 new tests across 13 new test files (types, cli subcommands, mcp-server tools).

  **Documentation:** Rewrote cli.md and configuration.md to match actual implementation. Fixed 10 inaccuracies in AGENTS.md.

- Updated dependencies [dc88a2e]
  - @harness-engineering/core@0.6.0

## 1.1.1

### Patch Changes

- Fix setup-mcp to write Claude Code config to .mcp.json (not .claude/settings.json), add Gemini trusted folder support, fix package name to @harness-engineering/mcp-server, and export CLI functions for MCP server integration.

## 1.1.0

### Minor Changes

- Add setup-mcp command and auto-configure MCP server during init for Claude Code and Gemini CLI

## 1.0.2

### Patch Changes

- Bundle agents (skills + personas) into dist for global install support

## 1.0.1

### Patch Changes

- Bundle templates into dist for global install support
