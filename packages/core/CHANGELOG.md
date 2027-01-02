# Changelog

## 0.58.1

### Patch Changes

- 95331a9: Make agent runs report failures and lost output accurately.
  - Agent sessions that hit the turn cap or fail are retried or handed to a human instead of being recorded as complete.
  - Only a rejected rate-limit event counts as a limit, and its reset time is used to wait.
  - MCP results that are cut say how much was kept, and the full text is saved.
  - An MCP tool that throws is no longer run a second time.
  - The format hooks check the edited file and return problems to the agent. The strict gate now blocks on real Prettier problems.
  - Chat reports a crashed CLI and no longer repeats the answer. Timed-out judge calls say so.

- 505f324: Doc drift detection recognises fenced code blocks in files with Windows line endings. Links and headings quoted inside them are no longer treated as real.
- Updated dependencies [ce9689a]
- Updated dependencies [387bea9]
- Updated dependencies [81f4bd9]
- Updated dependencies [81f4bd9]
  - @harness-engineering/types@0.39.0
  - @harness-engineering/graph@0.16.3

## 0.58.0

### Minor Changes

- b3439ce: `harness-code-review` now runs canary's four test detectors when the canary plugin is installed. `resolveReviewHooksWithCanary` wires them at that skill's `after:mechanical` event, where they are advisory. `planCanaryReviewDetectors` takes an optional `changedFiles` list and skips the detectors when the diff holds no test file, and its plan now carries a `skipReason`. Autopilot's wiring is unchanged, and a review that autopilot runs still runs the detectors once.
- 56c00de: A project's `.env` can no longer choose the temporary directory, the repository or host `gh` acts on, or shell startup files. harness now also leaves out `TMPDIR`, `TMP`, `TEMP`, `GH_REPO`, `GH_HOST`, `GH_CONFIG_DIR`, `BASH_ENV` and `ZDOTDIR`. Names match in any letter case. `GH_TOKEN` and `GITHUB_TOKEN` still load from `.env`, and so does `ENV`. As before, your own values of these variables still apply, and harness names each variable it leaves out on stderr.

  The background update check, skill-freshness check and telemetry reporter now run from harness's directory in your home directory, created if missing. If that can't be used, they run from the home directory, then from the directory of the running Node executable, and are skipped if none of these exists. They no longer run from the temporary directory, so no environment variable decides where they start. A background check that fails to start no longer stops the command you ran. That includes running harness with a home directory that doesn't exist, as for service users and some containers.

  `@harness-engineering/types` exports `TOOL_TARGET_ENV_VARS`. `@harness-engineering/core` exports `backgroundChildCwd`.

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
- dfdd909: Break the `fleet/claims` runtime import cycle (#2695): the lease primitives move to `claims/claim.ts`, `claims/index.ts` only re-exports, and `select.ts` imports `./claim`. No public API change.
- de6b3f5: Inbound roadmap sync no longer creates an `in-progress` row with no assignee (#1899). When a tracker issue carries the `in-progress` label and nobody is assigned to it, which is the normal state of a GitHub issue, the inbound status write used to leave the row `in-progress` with `assignee: null`, an error-severity RMH005 violation. The transition is now held back and reported in `SyncResult.suppressedInbound` with reason `tracker-in-progress-without-assignee`. It still applies when the ticket names an assignee, or when the local row already has one. Under `forceSync`, an unassign is also refused when the row would stay (or land) `in-progress`, with the same reason; a forced unassign that moves the row off `in-progress` still applies. The `harness roadmap sync` warning header for withheld inbound writes no longer claims the tracker "had no opinion", since this reason is an incomplete opinion.
- b66cfac: A project's `.env` no longer passes code-loading variables to the child processes harness starts. harness loads `.env` in its bins and in the roadmap and analyses sync paths. It now never takes `NODE_OPTIONS`, `NODE_PATH`, `NODE_REPL_EXTERNAL_MODULE` or a dynamic-linker preload or library-path variable (`LD_PRELOAD`, `DYLD_INSERT_LIBRARIES`, ...) from that file. When it leaves one out, it says so on stderr. Your own values of these variables are unchanged and still reach every child. Every other `.env` variable loads as before, `NODE_ENV` included.

  The background update check and skill-freshness probe now run, like the telemetry reporter, without any `NODE_*` or code-loading variable. `@harness-engineering/types` exports the shared `CODE_LOADING_ENV_VARS`, `isCodeLoadingEnvVar` and `backgroundChildEnv`.

- 9c5bfd9: fix(core): the review floor's hardcoded-secret finding honors `harness-ignore` for the scanner rules its line matches

  The heuristic security agent tagged every hardcoded-secret finding `SEC-SEC-001`, the SecurityScanner's AWS access key rule, although it is a generic assignment detector. VALIDATE honors `// harness-ignore <RULE>: <reason>` only for the finding's own rule (#1302), so an annotation naming the rule the scanner actually reports (`SEC-SEC-002` for a generic API key, `SEC-SEC-004` for a password) never matched. As a result, `harness review-ci` reported a critical on lines the scanner already treats as justified.

  The finding now records every scanner secret rule its line matches (`securityRuleIds`) and shows the most specific one (`securityRuleId`): a provider rule such as `SEC-SEC-006` (Anthropic) or `SEC-SEC-009` (GitHub) before the generic `SEC-SEC-002`/`SEC-SEC-004`, and `SEC-SEC-002` when no scanner rule matches. VALIDATE silences the finding only when every one of those rules carries a justified annotation, the same condition under which the scanner reports nothing on the line. An annotation for the generic rule therefore never silences a real provider key. An annotation that names a different rule, or none, does not silence the finding either.

  VALIDATE also now requires the reason, as the scanner does. `// harness-ignore SEC-SEC-002`, or `// harness-ignore SEC-SEC-002:` with nothing after the colon, no longer silences a review-floor finding. The scanner never lets such an annotation pass silently: it reports that the suppression needs a justification. The floor has no such finding to emit, so it keeps the original one. As in the scanner, a same-line annotation takes precedence over one on the line above.

- 72a16b4: Sentinel's degraded-mode `INJ-REROL-003` pattern in the `sentinel-post.js` hook template now matches core's: it needs an override verb (`set role:`, `new system instruction:`), so `accessibilityRole="button"`, `role="alert"` and `{ role: 'user' }` in tool output no longer taint the session. A parity test pins the inline pattern to core's. Repos that installed the hook should run `harness update` (or apply the same one-line change to a locally modified copy).

  `INJ-REROL-003` now matches singular keywords only, in core and the hook. The plural form also matched docs text such as "For update instructions: …", which tainted the session and blocked `git commit` for 30 minutes. Plural payloads ("new instructions: …") are no longer caught by this rule, a deliberate trade-off pinned by a test.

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

## 0.57.1

### Patch Changes

- a761d42: fix(validate): MCP `validate_project`, `harness validate` and `harness ci check` now reach one verdict on missing AGENTS.md sections (#2669)

  A missing required AGENTS.md section (`Project Overview`, `Repository Structure`, `Development Workflow`) was a blocking error in MCP `validate_project`, invisible to `harness validate`, and a warning in `harness ci check`. All surfaces now derive the finding from one shared core verdict, `agentsMapSectionFindings`, at one severity — `warning`: reported, never flipping `valid`. MCP `validate_project` reports it under a new `warnings` array instead of `errors`, and `harness validate` now surfaces it as a warning-severity `agentsMap` issue. Broken AGENTS.md links are unchanged.

  Every scaffold template's AGENTS.md (`base`, `go-base`, `java-base`, `python-base`, `rust-base`) now carries the required sections, so a freshly initialised project passes harness's own section check.

- abcabad: Fix `harness check-deps` failing every freshly scaffolded project, and make `check-deps`, `harness ci check` and the `check_dependencies` MCP tool agree on the same tree (#2671).

  Layers that hold no source modules yet (a fresh scaffold's directories contain only `.gitkeep`) are now an abstention on every surface: `check-deps` exits 3 (ZERO_DENOMINATOR) under a `layer validation` label that reads "No source modules yet … nothing to check". Before, it exited 1, the exit code of a real violation, under an `unknown` label. The `ci check` deps step reports `skip` with that reason instead of `pass`, and the MCP tool returns `valid: false` with the same `unavailableChecks` entry instead of `valid: true`. All three now read one shared verdict, core's `assessDepsCoverage`. Dependency-graph nodes are now source files only, so `.gitkeep`, Markdown and directories are no longer listed as modules. A real layer violation still fails all three, and real source with no violations still passes all three.

## 0.57.0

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

- 90ddc68: Add `harness ci attribute-failure` to attribute a PR's red check before you retry it (#1839). It reads the failing job's log and parses the failing test names. It then checks the same job's runs on unrelated PRs and on `main` within ±24h of the failure, and whether the failing test or its source is in the PR's diff. The verdict is `environmental` when the same test failed on at least two independent unrelated diffs or `main` and the PR does not touch it. It is `in-diff` when the PR touches the test or its source, and `inconclusive` otherwise. Every verdict reports its denominator. Expired job logs (`BlobNotFound`) make the command abstain with exit code 3 instead of guessing. The pure classifier (`attributeFailure`, `parseFailingTests`, `matchDiff`) is exported from `@harness-engineering/core`. The `pr-fleet` and `cicd-fleet` skills now say to correlate first and retry only when the verdict is inconclusive.
- b601a76: Duplication detection now ignores vendored build caches by default. `DEFAULT_DUPLICATION_CONFIG.ignorePatterns` adds the dependency pre-bundles and build caches that front-end tooling writes into the project tree — `.vitepress/cache`, `.vite`, `.next`, `.nuxt`, `.output`, `.svelte-kit`, `.turbo`, `.parcel-cache`, `.cache` and `.angular/cache` — so clone classes made of generated output nobody refactors (e.g. VitePress's `deps_temp_*` pre-bundles) no longer appear in `harness cleanup -t duplication` or `detect_entropy`. First-party files next to them, such as `.vitepress/theme/`, are still scanned. A configured `duplication.ignorePatterns` still replaces the defaults.
- 9be57d2: Add user-level trusted autonomy mode: `resolveAutonomy` with flag/session/env/user-config precedence, a home-dir session-override store whose agent-callable path (`manage_state set-autonomy`) can only lower autonomy, a `gather_context` `autonomy` include, and `harness autonomy show|set`.

  Raises can come only from `~/.harness/config.json` or an interactive `harness autonomy set`: the `HARNESS_AUTONOMY*` environment tier (reachable from a project `.env`) can only lower. A raise is bound to an existing `.harness/sessions/<slug>/`, expires (default 24h, `--for <duration>`), and is appended to `~/.harness/autonomy-audit.log`. Corrupt overrides fail closed, override writes are locked, and all worktrees of a repo share one override. A new minimal-profile `autonomy-guard` PreToolUse hook blocks agent raises via `harness autonomy set` (and any `autonomy set` whose level or audit is not literally a lowering), a `harness` invocation whose runtime-built argument (`$VAR`, `$(…)`, backticks) could select `autonomy set` (runtime-built arguments to other literal subcommands, and to `autonomy log` / `autonomy show`, stay allowed), `cd` or variable assignment aimed at `~/.harness`, and agent writes to `~/.harness/config.json`, `~/.harness/session-overrides/` and `~/.harness/autonomy-audit.log`.

  Session slugs are now validated by one shared rule, so `resolveSessionDir` (and every `session` argument that reaches it) newly rejects slugs containing `:`, dot-only slugs (`.`, `...`), slugs with leading or trailing whitespace, and Windows reserved device names (`CON`, `NUL`, `COM1`, ...).

  Add the trusted-autonomy decision log: a `record_auto_decision` MCP tool (standard tier) that validates each entry strictly, stamps `ts` and `autonomySource` itself (caller-supplied values are rejected), refuses entries the resolved autonomy does not permit, and appends one line to `.harness/sessions/<slug>/auto-decisions.jsonl` (append-only; a failed write returns `recorded: false` with `action: "pause"`). `harness autonomy log --session <slug> [--json]` summarizes counts by class, `audited N/M` (M counts every judgment decision, including audit `unavailable`/`off`), the agreement rate and escalations; core exports the pure `renderAutoDecisionSummary` for end-of-run summaries. Override-lock release now verifies ownership before unlinking. The `autonomy-guard` hook also blocks agent Write/Edit/Bash writes to `auto-decisions.jsonl` (reads stay allowed). `harness cleanup-sessions` (including `--all`) no longer TTL-deletes a session whose `auto-decisions.jsonl` is non-empty, and `harness autonomy log` reads the newest archived copy (`.harness/archive/sessions/<slug>-<date>`) when the live session is gone.

  Add the trusted-autonomy Pause Protocol (`agents/skills/templates/pause-protocol.md`): every pause point in the brainstorming, planning, autopilot, execution, soundness-review, code-review and integration skills is labelled `ceremony`, `judgment`, `irreversible` or `gate` (enforced by a test). In trusted mode, ceremony and judgment pauses auto-resolve only after `record_auto_decision` succeeds, and judgment forks first pass a blind re-derivation and refutation self-audit; irreversible and gate pauses always stop. Autopilot `--fast` no longer auto-approves plans or INTEGRATE. Autopilot, execution and brainstorming print the auto-decision summary at the end of a run. Invocation flags may now only lower autonomy (`resolveAutonomy` ignores a `trusted` or audit-off flag with a warning), and Tier-1 workflow skills accept `--supervised` / `--audit`. Decision-log text accepts ZERO WIDTH NON-JOINER / JOINER, `harness autonomy log` says when older archived copies of a session exist, and `harness cleanup-sessions` reports sessions it kept because they hold an auto-decision log (`retained` in `--json`).

  Generated Claude Code persona subagents now list the four Pause Protocol MCP tools (`gather_context`, `manage_state`, `record_auto_decision`, `emit_interaction`) under both the `harness` and `harness-claude` plugin server names, so trusted mode reaches inside autopilot's planner and executor. Personas can therefore write the decision log, whose audit statuses remain agent-reported. A dispatched subagent cannot spawn the blind auditor, so instead of taking a judgment fork unaudited it hands it back as a `judgment-fork:` handoff blocker that autopilot audits in the main session.

  The sentinel injection scanner (INJ-UNI-001) no longer flags ZERO WIDTH NON-JOINER / JOINER between characters of a joining script (Arabic, Syriac, N'Ko, Mongolian, the Indic scripts, Sinhala) or inside an emoji ZWJ sequence (VARIATION SELECTOR-16 counts only after a pictograph); ZERO WIDTH SPACE, BOM, WORD JOINER and out-of-context ZWNJ/ZWJ still taint.

  The orchestrator routes a dispatch whose handoff (session, stream or global) carries an `audit-disagreement:` or `judgment-fork:` blocker to its `needs-human` queue, with the handoff's `concerns` as reasons; it records the `needs-human` verdict and neither ships nor re-dispatches the unit. Staged dispatch checks after every passing stage, through a new optional `humanDecisionAfterStage` engine seam.

### Patch Changes

- 977ca7f: perf(arch): parse each file once per `check-arch` run instead of once per dependency collector (#2270)

  The circular-deps, layer-violations and forbidden-imports collectors each parsed every file they read, so a file all three cover was parsed three times per `harness check-arch` / `harness ci check` / dashboard arch refresh (8,405 parses on this repo). `runAll` now hands every collector one run-scoped context whose parser memoizes each file's imports, which drops that to 4,779 — one per distinct file — with every collector's output unchanged. The memo lives only for one `runAll` call, so long-lived hosts (MCP server, dashboard, orchestrator) never reuse a parse across runs.

  `Collector.collect` gains an optional third `context` argument; collectors that ignore it, and direct calls that omit it, behave exactly as before.

- 10e2b9d: Run the detached background update check and skill-freshness probe from the OS temp directory instead of inheriting the project directory as their working directory. On Windows a process's current directory is held open, so for up to ~15 s after any `harness` command the project directory could not be deleted or renamed (`EBUSY`). This was also the root cause of the intermittent `comprehend-smoke` E2E teardown failure on Windows CI (#2652).
- 08e263b: `harness check-arch --json` (and `harness snapshot`) now produce byte-identical output for an unchanged tree. Collector results arrived in async file-discovery order, so `preExisting` and `thresholdViolations` were reordered on every run; a new core `sortMetricResults` helper puts results and their violations into a canonical order (category, scope, file, detail, id) before they reach the report, baseline and timeline writers.
- 468f0b6: `deps.resolveWorkspacePackages` now also reaches the `layer-violations` collector of `harness check-arch` and the `deps` step of `harness ci check`, so with the flag on both report the same cross-package layer violations `harness check-deps` does (#2216). The flag stays off by default, and with it off both gates behave exactly as before.
- 8e49d22: fix(check-deps): stop passing over source files that fail to parse (#2073)

  `buildDependencyGraph` dropped any file it could not parse without a word, so a single syntax error hid every layer violation in that file: `harness check-deps` printed `v validation passed`, exited `0`, and still counted the dropped file as analysed.
  - Core: `buildDependencyGraph`, `validateDependencies` and `detectCircularDepsInFiles` now return `unparsedFiles` (path + parser reason) and `analyzedFiles` (source files whose imports were actually read). Directories and non-source files matched by a layer glob stay out of scope. `DependencyValidation.valid` still speaks only to violations.
  - CLI: `check-deps` reports each unparseable file by path on the "checks that could not run" channel and refuses a clean verdict — exit `3` (`ZERO_DENOMINATOR`) by default, downgraded to `0` (still reported) under `deps.fallbackBehavior: "warn"`, matching the existing engine-abstention policy.
  - CLI: "Analyzed N module(s)" is now the real denominator. It used to count every path the layer globs matched, including directories (2730 on this repo; the real number is 2345).

- 8fa9c1a: `harness ci check` now reports every config-disabled gate as `skip` instead of `pass`: `security.enabled: false`, `traceability.enabled: false`, `architecture.enabled: false` and `phaseGates.enabled: false` (or no `phaseGates` block) join `deps` / `entropy` / `performance`. A gate that did not run never reads as green; it is an acknowledged skip (no `skipReason`, not counted as an abstention), so the exit code is unchanged at `0`. The configuration reference's `entropy` intro no longer claims the block detects high-entropy strings — it configures drift, dead-code, pattern and duplication analysis.
- 6c94b08: `harness ci check`'s deps step now honours `deps.exclude`, `deps.fallbackBehavior`, `deps.resolveWorkspacePackages` and `rootDir` from `harness.config.json`, like `harness check-deps` does. It also reports files that fail to parse: by default the step abstains (exit 3), and with `deps.fallbackBehavior: "warn"` it reports a warning. Before this change those files were skipped and the step still passed. Both commands now read these settings through one shared helper, `resolveDepsSettings` / `toLayerConfig` in core, so they can't get out of sync again (#2606).
- 4224017: fix: honour `entropy.enabled: false` in `harness cleanup`, `detect_entropy` and `harness ci check` (#2633). `harness cleanup` and `detect_entropy` with type `all` no longer run the doc-drift, dead-code and pattern analyzers on a project that declared them not applicable, and say they are disabled by config; an explicit `-t drift|dead-code|patterns` refuses. `harness ci check` reports a config-disabled `deps`, `entropy` or `perf` gate as `skip` instead of `pass`.
- 128f318: fix(comprehension): `harness comprehend --changed` (the pre-commit path) now applies the same module-eligibility rule as `--all`, so it no longer compiles units for dot-directories or `node_modules`/`dist`/`build`/`coverage` paths that no full sweep would ever enumerate. `--check` reports such orphan units (and units whose module directory was deleted) separately from source-stale ones, and the new token-free `harness comprehend --prune` deletes them. Core's `runComprehendCheck` accepts an optional `listModules` and returns `orphans`; `findOrphanModules` is exported.
- f90bd73: Craft collectors (`code_craft`, `security_craft`, `docs_craft`, `spec_craft`, `knowledge_craft`, `cli_ergonomics_craft`, `api_craft`) now resolve a relative `files` entry against the run's `path` instead of `process.cwd()`. Before, such an entry was skipped without any error and the run reported a clean pass with zero prompts. The review-hook craft resolver now recognises `.test/.spec.mts|.cts`, `*Tests.java`, `*IT.java` and `*_test.rs` as tests, and `.d.mts`/`.d.cts` as declarations. Before, these files activated code-craft, security-craft and naming-craft on a test or declaration file, used up the default budget, and kept test-craft from running (#2571).
- 5d9e0d2: fix(perf): critical-path resolution no longer reports a clean 0 or test fixtures

  `CriticalPathResolver` (behind `harness perf critical-paths` and the `get_critical_paths` MCP tool) now marks an empty set with `noSignal: { reason }` and reports whether graph inference ran via `graphInference: { status: 'ran' } | { status: 'not-run', reason }`, so consumers scoring on critical-path membership can tell an abstention from a measurement (#2327). The annotation scan now skips test, spec, bench, fixture, and mock files and only honours the marker inside a comment, so test fixtures and string literals are no longer registered as production hot paths (#2256). The text output prints "graph inference not run" instead of "0 graph-inferred" and warns when there is no signal.

- c5e6e98: fix(entropy): remove three dead-code false-positive engines (#2075)
  - A configured entry point under a skip-dir (e.g. `src/bin/harness.ts`) is now scanned together with its sibling modules, instead of being dropped by the `bin` walker skip-dir before config is consulted. Test files under a matching `bin/` test directory now contribute their import edges too.
  - Extensionless imports of a dotted basename (`./budget.types`, `./app.config`) now resolve to `budget.types.ts` / `app.config.ts`.
  - Default imports, aliased named imports (`{ a as b }`), `export { default } from` / `export { default as X } from` re-exports, and dynamic `import()` now credit the export they consume in the usage map.

- 894c1ad: Dead-code detection now resolves bare specifiers that name a workspace package (`@scope/pkg`, `@scope/pkg/sub`) to the package's source file, reusing the layer check's workspace-member resolver. A symbol exported by one package and imported by another by package name is no longer reported dead; external `node_modules` packages stay unresolved as before (#2189).
- 971dc7b: fix(autonomy): serialize auto-decision log appends so a concurrent writer can no longer leave a blank line in `auto-decisions.jsonl`. The cut-short-line repair read the log's tail and then wrote; on Linux another writer's line still being copied looked cut short, so the repair's newline landed after it as an empty line. The tail check and the write now run under a per-log `O_EXCL` lock file with stale-lock recovery; a lock that cannot be taken fails the append as `AUTO_DECISION_WRITE_FAILED` (the skill pauses). (#2535)
- 637d4d6: fix(core): stop the decision-log append lock from failing on Windows when the lock file is busy. While a lock file is still being deleted, Windows reports EPERM, EBUSY or EACCES instead of EEXIST, and the lock treated those codes as a failed append (`AUTO_DECISION_WRITE_FAILED`). On win32 it now retries them with bounded backoff on both create and release. A lock still held past the total wait (now 30 s, up from 8 s) still fails closed. POSIX behaviour is unchanged. (#2596)
- 3b9e2de: fix(entropy): doc-drift no longer reports existing type aliases, interfaces, enums, or file-local declarations as RENAMED/NOT_FOUND. The api-signature check now resolves doc references against every top-level declaration (not only value exports), and strips the `type` modifier and `as` alias from code-block import specifiers (#2078).
- bfbb818: fix(triage): a fail-safe retrospective block is no longer counted as a graded mispredict. When the post-diff retrospective blocks because nothing could be judged (a missing or garbled prediction, or an unclassifiable actual), the `triage_outcome` event is still recorded for forensics but now carries `graded: false`, and the precedent base rate and the autonomy-ratchet sample skip it. The block still escalates exactly as before. Outcomes recorded before this change have no flag and aggregate exactly as they did.
- 9172328: Coupling detector (`check-perf` and the `coupling` arch category) now resolves TypeScript ESM runtime-extension specifiers to their sources: `./foo.js` → `foo.ts`/`foo.tsx`, `./foo.mjs` → `foo.mts`, `./foo.cjs` → `foo.cts`. Before, every importer that wrote the extension `"module": "NodeNext"` requires was invisible, so `fanIn` stayed 0 and `couplingRatio` pinned to 1.00 in ESM projects (#2153).
- adeddbf: Make two gate instruments able to fail (#2473 §2, §3). The core and cli `typecheck` scripts now also run a `tsconfig.type-tests.json` project over the test files that carry type-level assertions (`expectTypeOf`, `assertType`, `@ts-expect-error`, or a `@type-gate` marker) — previously `exclude: ["tests"]` left them unchecked, so they passed against the bugs they existed to catch; a root guard test fails when such a file is not listed. `generate:barrels:check` now also compares core's resolved public symbol names against a committed `packages/core/public-symbols.txt`, so a symbol added or removed behind `export *` is caught, and it runs in CI and pre-push.
- 8d806ca: Gates no longer leave side effects behind (#2474):
  - `ensureHarnessGitignore` (run on every MCP server start and by `init`) no longer appends a bare `metrics/` rule to an existing `.harness/.gitignore`. Rules are compared by the directory they cover, so `metrics/` counts as present when `metrics/*` is there, and no rule is appended over a `!dir/...` un-ignore. The template now writes `metrics/*`.
  - The health snapshot runs the security scan with `record: false`, so dispatching skills no longer appends to the tracked `.harness/security/timeline.json`. The `run_security_scan` MCP tool still records by default.
  - `check-arch --update-baseline --reason` merges into the branch's existing allowance instead of replacing its reason. Violation ids that were already acknowledged keep their recorded reason (new `violationReasons` map), and the top-level `reason` keeps every distinct justification.

- 9f4fa80: fix(insights): measure entropy with the project's harness.config.json, as `harness cleanup` does (#2192)

  `harness insights`, the `insights_summary` MCP tool and `telemetry synthesize` ignored `entropy.entryPoints` / `excludePatterns`, so on a configured monorepo the analysis could not resolve an entry point and both blocks read NOT MEASURED while `cleanup` reported findings. They now run the same analysis `cleanup` runs, so the counts agree. `drift` is no longer hard-coded off (its count was zero by construction), health and entropy share one analysis run, and `harness insights --json` now emits JSON (the root program's `--json` used to swallow the flag). `-c` now also selects the project insights reports on.

- be96ebb: Layer validation can now follow imports of workspace packages by name (`@scope/pkg`, `@scope/pkg/sub`), so layer `allowedDependencies` are enforced between packages instead of only within one (#2216). Opt in with `deps.resolveWorkspacePackages: true` in `harness.config.json` (core: `LayerConfig.resolveWorkspacePackages`); it is off by default because enabling it on an existing monorepo can surface violations that were previously never reported.
- 1ba5dea: fix(entropy): `entropy.patterns` `max-lines` rules now fire. `checkMaxLines` was a stub that returned no violations for any file, so `harness cleanup -t patterns` reported a `max-lines` rule as clean whatever the file length. It now counts each file's lines the way ESLint's `max-lines` does (blank and comment lines count, the empty line after a trailing newline does not) and reports at the first line over the limit; a file it cannot read is reported rather than passed. A pattern whose rule type has no checker is now reported as unchecked instead of silently skipped, and the checker table is typed exhaustively over the rule-type union. (#2324)
- eda3e1b: `detect_entropy` (MCP) now scopes its scan exactly as `harness cleanup` does. Whenever `.harness/graph` existed, the tool fed the analyzer graph-derived drift and dead-code data that ignores `entropy.drift.forwardLookingPaths`, `docPaths`, `ignorePatterns`, `excludePatterns` and `entryPoints`; it also rooted the scan on the given path instead of `rootDir` and fell back to the analyzer's README-inclusive doc globs instead of `docsDir`. On this repository the tool reported 1,686,602 issues where `harness cleanup` reported 1,887; drift now matches exactly (1,115 = 1,115). Duplication also runs on graph-bearing projects now, where it previously always refused with `snapshot-bypassed`. Closes #2168.

  On Windows, drift doc globs built with `path.join` (including `harness cleanup`'s `<docsDir>/**/*.md` fallback) carried backslashes that `glob` reads as escapes, so drift silently scanned zero docs. `buildSnapshot` now normalizes separators on win32, and the shared scope helper emits forward-slash globs.

- 4d3a1fd: Roadmap pilot scoring: the `dependents` and `affinity` inputs now carry signal on a real roadmap (#2222). `dependents` counts the distinct not-done rows whose Blockers resolve to a candidate using the same matching rules as the eligibility filter (names, shard slugs, backticked slugs in prose, `#N` issue references), instead of keying on raw blocker prose. `affinity` treats a `done` row as completed by the current user when the user is its `Assignee` or the latest `assigned` history record names them (plus any explicit `completed` record), since nothing writes `completed` records in practice. Weights (0.5 / 0.3 / 0.2) and the priority-first two-tier sort are unchanged.
- d6901a1: Report the comprehension substrate's semantic present/absent ratio (#2063). `harness comprehend --stats` (and `--json comprehend --stats`) now reports how many committed units carry the semantic half versus static-only, and `harness comprehend --check` surfaces the absent ratio — a warning on `main`, info with `--context pr`. A new optional `comprehension.maxSemanticAbsentRatio` (default off) makes `--check` fail on `main` when the absent share exceeds it. Core's `runComprehendStats` / `runComprehendCheck` results gain a `semantic` coverage field, and `summarizeSemanticCoverage` is exported.
- 6ceae58: fix(roadmap): make the roadmap codec a text inverse (#2166). Backslashes in `Summary` / `Plan` / `Blockers` prose (a regex like `\d{3}` documented in a row) are no longer doubled on every write — only a backslash the decoder would misread is escaped — and an authored empty optional bullet such as `- **Priority:** —` or `- **External-ID:** —` now survives a parse → serialize round-trip instead of being dropped. Values the old encoder already doubled still decode correctly and are re-emitted un-doubled.
- 8f9c25f: `manage_roadmap` no longer writes a field value containing a line break into the roadmap. Such a value used to land as a new line, so `plans: ['x\n- **Status:** done']` flipped a planned row to done and a heading-shaped feature name made every later read fail. `add`, `update` and `promote` now reject any field with a line break or control character (`summary` may still span lines), name the field, and write nothing. The roadmap serializer also refuses to emit a line break, so every writer is protected. New core export: `validateRoadmapFeatureFields`. (#2623)
- c922aec: fix(roadmap): close the post-#1862 `## Assignment History` parser edges (#1961). A bullet block missing its `Feature` bullet (or repeating a label) is now refused instead of silently merging into its neighbour; a legacy table row sitting above the `|---|` separator is reported instead of dropped; GFM alignment separators (`| :--- |`) are read; a `_meta.md` whose history heading is a near miss (`## Assignment History (legacy)`) now fails `harness roadmap regen` instead of writing an aggregate `parseRoadmap` rejects; a heading that only mentions the section (an `###` heading, or an H1/H2 with no records under it) no longer hard-fails a document; and `roadmap regen` only advises `--allow-unreadable-history` for an error that flag can actually recover.
- 977cda6: fix(roadmap): `scoreRoadmapCandidates` now withholds rows whose `Blockers` still hold (#2255). A blocker is resolved by feature name, slugified title, backticked slug, `#N` issue reference against `External-ID`, and (via the new `slugAliases` option, built with `shardSlugAliases`) the shard's frontmatter slug; it is satisfied only when every row it names is `done`, and prose that names no row fails closed. The new `findBlockedRoadmapCandidates` reports each withheld row with the reason each blocker holds (`open` or `unresolved`). On this repository's shards the scorer previously offered 170 candidates, 98 of them carrying blockers; it now offers 80 and reports 92 as blocked.
- c174c68: fix(scan-config): stop reading Markdown structure as injection or path traversal (#2052)

  `harness scan-config` (and the orchestrator's pre-dispatch workspace scan) reported
  Markdown table syntax as `INJ-SUS-001` / `INJ-SUS-002` (cell-edge padding and the
  `| --- |` separator row) and fenced code samples as `INJ-SUS-*` / `SEC-PTH-001`.
  On this repository's AGENTS.md that was 56 false `INJ-SUS-*` findings out of 89.
  Findings in CLAUDE.md / AGENTS.md now go through `suppressMarkdownStructureFindings`
  (new core export): those three rules are dropped on table separator rows, on cell-edge
  padding, and inside fenced code blocks. Whitespace / delimiter runs inside a cell's
  own text, and every other injection rule (in prose, table cells and fences), still fire.

- 01efd0a: Fix security-scanner false negatives introduced by comment masking: a slash after postfix `++`/`--`, after a property named like a keyword (`obj.in`), or after an `if (…)` header, and a quoted string continued with `\`, no longer flip string parity and blank the real code that follows. SEC-DES-001 no longer treats a discarded `.safeParse(v)` result as validation, and validating one `JSON.parse` no longer clears a second one on the same line.
- c97e30f: fix(security): the security ledger no longer records an unmeasured supply chain as zero findings (#2082). `SupplyChainSnapshot` gains an additive `measured` flag (legacy snapshots still parse and read as unmeasured); a snapshot captured without audit data is stamped `measured: false` and its `securityScore` is capped at 90 instead of crediting the dimension as clean. `captureSupplyChain()` now runs the audit matching the lockfile (`pnpm audit` / `npm audit`), derives `total` from the severity buckets when pnpm omits it, and reports a failed or unparseable audit as unmeasured rather than zero. New `SecurityTimelineManager.supplyChainFromAuditJson()` lets callers that already ran an audit merge its counts in.
- 73e2ab6: fix(security): `harness check-security` code-pattern rules no longer match text inside JS/TS/Go comments (a comment naming `__proto__` or `createHash('sha1')` is not a finding), and `SEC-DES-001` is suppressed when the `JSON.parse` result is handed to a schema `.safeParse`/`.parse` call within five lines. Secret rules and `SEC-CRY-002` still scan comments. On this repo the scan drops from 12 false findings to 3.
- 81dce13: Security scan: SEC-SEC-004 now catches hardcoded passwords behind a type annotation (`const password: string = "..."`, `PASSWORD: str = "..."`, Rust `const DB_PASSWORD: &str = "..."`), and the new SEC-NET-004 flags Rust `danger_accept_invalid_certs(true)` / `danger_accept_invalid_hostnames(true)` (reqwest / native-tls) in `.rs` files.
- 40be940: Fail a dead-code run on an entry point that exists on disk but is never analysed (#2296). A configured or auto-detected entry point dropped from the analysed file set — by an exclude pattern, an extension outside `include`, or a directory the walker always skips (a `package.json` `main: dist/index.js`) — used to pass the existence check and then contribute no reachability, so everything only it reached reported dead with no error. `buildSnapshot` now returns `ENTRY_POINT_NOT_ANALYSED` naming those entries, with the same gating as #2275's `ENTRY_POINT_NOT_FOUND`: fatal when dead-code analysis is requested, carried as `snapshot.entryPointsError` otherwise.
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

## 0.56.0

### Minor Changes

- effcc4c: Wire clumping's creation seam (docs/changes/clumping/proposal.md, Phase 3), giving `formClumps` its first production callers.

  **Craft — group at emission.** A shared adapter (`packages/cli/src/shared/craft/findings/clumpable.ts`) maps any craft family's finding to core's seam-neutral `ClumpableItem`: scope is the target file's directory, kind is the finding-code prefix, the conflict key is the target file, and weight is the existing `derivePriority`. All eleven craft orchestrators now emit `clumps` alongside `findings`. The family comes from `code`, never from `cite`, because design-craft declares `cite.rubricOrPatternId` where the other ten declare `cite.rubricId` — deriving a family from the citation would silently fold every design finding into one bogus group. A repository sweep has no touched set, so every sub-floor craft item resolves `'file'`; that is the spec's stated outcome and is now asserted so it cannot drift.

  **Review — group the sub-floor comments.** After DEDUP+MERGE, `critical` and `important` findings keep their individual inline comments, because the line anchor is the whole value of one. `suggestion`-severity findings group into one comment per `(scope, kind)` that names every member with its file and line. The diff's changed files are the touched set, so the floor's `'act'` resolution is reachable at this seam. Every finding is represented in exactly one emitted comment: a group shed by the emitted-unit cap degrades back to individual comments rather than disappearing.

  Also fixes a CWE-79 gap found while pinning that law: the grouped comment now escapes member titles through the same `sanitizeMarkdown` the individual comment path already used.

- 0ef499d: `CouplingCollector` can now emit a violation at all (#2284). It could not before, under any input.

  `buildCouplingSnapshot` handed the real detector a structurally empty `CodebaseSnapshot` — `imports: []`, `exports: []`, an empty `dependencyGraph` — laundered past the type checker with `as unknown as CodebaseSnapshot`. `detectCouplingViolations` derives `fanOut` from `file.imports.length`, `fanIn` from the same edges and `couplingRatio` from `fanIn + fanOut`, so every metric was 0, every `value <= threshold` check returned `null`, and the `coupling` category of the arch gate had been decorative since it was written. Verified against unmutated source with a planted 20-import hub (the `fanOut` warn threshold is 15): `value: 0`, `violations: []`, `filesAnalyzed: 21`.

  This was worse than an abstention. `filesAnalyzed` was _honest_, and `coupling` is in no `CONFIG_GATED_CATEGORIES` entry, so `classifyMeasurement` returned `'measured'` — the gate stated with a real denominator that it had measured coupling across the repo and found none. #2238's abstention channel cannot see this shape by construction.
  - The snapshot now carries real imports and exports from `parseSourceFiles`, and a real dependency graph. The `as unknown as` cast is gone; the value satisfies `CodebaseSnapshot` genuinely, with `docs`, `codeReferences` and `entryPoints` empty because the coupling detector consumes none of them.
  - `parseSourceFiles` and `buildExportMap` are extracted from `buildSnapshot` rather than reimplemented, so there is one parse loop and one export index. `buildSnapshot` itself is deliberately not called: it resolves entry points first and fails closed with `ENTRY_POINT_NOT_FOUND` on any repo lacking a manifest entry point — including this monorepo's own root, measured — and an architecture gate that runs in `.husky/pre-commit` must not abstain over a field coupling never reads.
  - New `buildDependencyGraphFromParsed` builds the graph from already-parsed files. `buildDependencyGraph` re-parses everything it is handed, which would have parsed this repo twice per arch run; measured in-process, the graph step drops from **6.09s to 0.09s** of CPU. `buildDependencyGraph` keeps its signature and behaviour and now delegates its edge construction to the same function.
  - `metadata` gains `importEdges` alongside `filesAnalyzed`. Every coupling metric is derived from import edges, so a 0 there is the signal that the snapshot went hollow again — the denominator `filesAnalyzed` alone could not supply. It is **reported, not enforced**: `WORK_DENOMINATORS` in the CLI's `check-arch` does not include it, so a 0 `importEdges` over a non-zero `filesAnalyzed` still classifies as `measured`.
  - Test files (`*.test.ts`, `*.spec.ts`) are excluded from the measurement, matching the documented intent on the entropy snapshot's `TestImportSource`: the classification detectors must never flag test code. A test legitimately imports a dozen helpers plus its subject, so counting that as fan-out measures the test convention. Measured on this repo, including them takes the finding count from 441 to 962 and the denominator from 1999 files to 3885.

  **The recorded `coupling` value for this repo moves from 0 to 441, and the baseline moves with it.** Breakdown: 23 `fanOut` findings (top: `packages/cli/src/commands/_registry.ts` at 117 imports, `packages/orchestrator/src/orchestrator.ts` at 107, `packages/cli/src/mcp/server.ts` at 95) and 418 `couplingRatio` findings across 418 files. All are `severity: 'warning'`, so `--update-baseline` is not refused as it would be for an error-severity breach.

  **Upgrading: expect your arch gate to fail once, and re-baseline deliberately.** Until this release the `coupling` category could only ever record `0`, so any committed arch baseline carries `coupling: 0`. After upgrading, `harness ci check` — and the arch check in `.husky/pre-commit`, where configured — reports every existing coupling warning in your repo as `NEW`, plus a `REGRESSION` against that zero, and exits `1`. Measured on this repo: `442 issues (441 NEW + 1 REGRESSION: 441 > 0)`. Nothing in your code changed; the gate can now see what it always should have.

  Review the findings, then accept the pre-existing ones as your baseline with `harness check-arch --update-baseline`. Doing it as one deliberate commit, after reading the list, is the point: a blind re-baseline would hide any coupling you would rather fix. Given the `fanIn` undercount described below, expect the `couplingRatio` findings in particular to be numerous and partly spurious; the `fanOut` findings are the trustworthy signal.

  **Read the `couplingRatio` half with suspicion.** Of 6709 import edges in this repo, only 2458 (37%) can contribute to `fanIn`: the detector's resolver handles relative specifiers only, so 2622 bare specifiers (996 of them cross-package `@harness-engineering/*`) and 1629 unresolved relative ones are invisible to it. With `fanIn` structurally undercounted, `couplingRatio` skews toward 1.0 — 153 of the 418 findings sit at exactly 1.0 — which is the same defect class as #2153 (`check-perf`'s `fanInMap` resolving ESM `.js` specifiers literally) and #2216 (the layer validator never resolving bare `@harness-engineering/*` specifiers), now visible in `check-arch` because imports are finally populated. The `fanOut` half does not depend on resolution and is sound.

  **`check-arch` gets slower, on top of #2238.** The coupling collector now does a full-repo parse: 13.46s of CPU for 1999 files, measured in-process on this repo (Darwin arm64, Node 22.23.2). That is a third full-repo parse per arch run — #2270 tracks sharing one graph across the dependency collectors, and this change makes that more valuable, not less.

- b53c95d: Add the `duplication` module: a deterministic, offline Type-1/2 clone index over TS/JS sources
  (`buildCloneIndex`, `CloneIndex`, `CloneClass`, `CloneMember`, `CloneUnitKind`,
  `DuplicationConfig`). Whole-unit granularity over normalized token-stream fingerprints, with no
  new dependencies. Phase 1 of the DRY-floor spec — reusable module only; nothing is wired into
  the entropy pipeline, CLI, MCP, or code-craft yet.
- b53c95d: Wire duplication detection into the entropy pipeline: `detectDuplication`, the
  `DuplicationReport` type, `EntropyConfig.analyze.duplication`,
  `EntropyReport.duplication`, and `'duplication'` on the `AnalysisError['analyzer']`
  union. Discovery is driven solely by `EntropyConfig.include` / `exclude`; per-file
  read and parse failures become `AnalysisError`s with `analyzer: 'duplication'`
  rather than failing the run; severity is advisory only, so duplication adds
  nothing to `summary.errors` or `summary.warnings`. Also makes
  `normalizeTokens` locate its range by binary search instead of rescanning each
  file's whole token array per unit — re-measured at 214,130,152 token visits
  before versus 1,976,826 after over this repository's non-test sources (2,153
  eligible files, 17,064 units), with identical output.

  Hardening from this phase's review: a malformed `duplication.ignorePatterns`
  entry (a non-string, which an untyped `harness.config.json` can deliver) now
  returns `Err INVALID_CONFIG` with `details.reason: 'invalid-ignore-pattern'`
  instead of throwing out of `minimatch` and rejecting the whole entropy run;
  duplication no longer runs when graph drift and dead-code data have bypassed
  the snapshot, reporting `details.reason: 'snapshot-bypassed'` rather than
  blaming `EntropyConfig.include` for a discovery that never ran; and `.js`,
  `.mjs` and `.cjs` are parsed with JSX enabled, so a CRA- or Next-style project
  is scanned instead of having every component skipped as unparseable (measured
  byte-identical over every such file in this repository).

  Phase 2 of the DRY-floor spec — no CLI or MCP surface yet.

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

- ea5c3ca: `BenchmarkRunner` now makes benchmark file paths relative to the directory the
  benchmarks ran in (`run({ cwd })`) instead of `process.cwd()`. When the runner was
  pointed at another project (MCP server, orchestrator, `--cwd`), or ran on Windows,
  the old string replace did nothing and absolute paths leaked into results and
  baselines, so baseline keys stopped matching across machines. Paths are now
  relativized with `path.relative` and normalized to `/`. `parseVitestBenchOutput`
  takes an optional `projectRoot` (default `process.cwd()`).
- d7c9d31: `detectCircularDeps` now reports each cycle as a real closed import walk. For a
  strongly connected component with branching edges (two or more cycles sharing a
  file), the chain used to follow Tarjan discovery order, so `check-deps` could
  print consecutive files with no import between them. The chain is now the
  shortest cycle through the component's lowest-sorted file, starting there, so
  it no longer depends on traversal order, and neither does the arch
  `circular-deps` violation id that hashes it. `size` still counts every file the
  component entangles (#2390).
- 8f9db1c: fix: `check-deps` cycle chains now close on their first node (`b -> a -> b`, not `b -> a -> a`) and render in repo-relative paths matching the finding header (#2329). The `detectCircularDeps` `cycle` array itself was wrong, so arch `circular-deps` violation ids for existing cycles change once.
- ed24d7d: Guard every child-process stdin that is written to with an `'error'` listener. A child that exits before draining its stdin (crash, early exit, kill) made the pending write fail with `EPIPE`; with no listener that error was unhandled and crashed the host process — and intermittently failed `@harness-engineering/core#test:coverage` with every test passing (#2298). Closed-pipe errors (`EPIPE`, `ECONNRESET`, `EOF`, `ERR_STREAM_DESTROYED`) are now ignored because the child's exit status already decides the outcome; any other stdin error still fails the call (core CI review runner, intelligence CLI analysis providers, orchestrator ssh/serverless backends). The fire-and-forget telemetry flush ignores all stdin errors.
- b19f746: fix(core): the complexity detector no longer overcounts `parameterCount` by splitting the parameter list on every comma. Commas nested inside generics, destructuring patterns, array/object defaults and string or template literals now belong to one parameter, and a trailing comma no longer adds one (#2279).
- a3fefcb: The comprehension dependency slice no longer renders import lines TypeScript rejects.
  A module that both namespace-imports and named-imports one source used to render
  `import * as core, { CloneIndex } from '...'`, and a side-effect or dynamic import
  rendered `import from '...'`. A namespace binding beside a named group (or a second
  default or namespace) now gets its own statement, and a binding-less import renders as
  `import '...'`. Committed units keep their semantic halves; only their import lines change.
- 7c3729c: `check-arch` now abstains on the coupling gate when the snapshot carried no import edges even though the analysed files contain import statements — the hollow-parse shape from #2284 that previously classified as a clean `measured` zero (#2304). `importEdges: 0` alone is not treated as an abstention: a declaration-only or import-free package genuinely has no import edges, so the coupling collector now also reports `importStatements` (a text count of import syntax, computed only when `importEdges` is 0), and the CLI abstains only when that count is non-zero. Coupling metadata gains `importStatements` in that case; nothing changes when import edges are present.
- ed36a56: Align declared `minimatch` (`^11.0.4`) and `glob` (`^14.0.3`) ranges with the versions the root `pnpm.overrides` already resolve, so the published manifests no longer advertise the vulnerable `minimatch@10` / `glob@13` ranges that Dependabot alerts on. Resolved versions are unchanged (minimatch 11.0.4, glob 14.0.3).
- 586cd38: The per-module dependency-depth check now reads its limit from the object form that
  `harness.config.json` uses (`"dependency-depth": { "max": 7 }`). Before this it only
  accepted a bare number, so the object form resolved to no limit and no module could ever
  report a violation. The bare-number form still works. The rule description also names
  the configured limit again ("must not exceed 7") instead of the generic text.

  On this repo the live limit of 7 now reports 16 modules over it, as arch **warnings**.

- 7d69d52: fix(core): `applyFixes` now writes delete-file backups under the project being fixed instead of `process.cwd()` (#2294). `FixConfig` gains an optional `projectRoot`; a relative `backupDir` resolves against it, and an absolute `backupDir` is used as-is. `harness fix-drift --no-dry-run` and the `detect_entropy` MCP tool's `autoFix` mode pass the project root, so the backup always lands in the same tree as the deletion.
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

- 7b6d66d: Small fixes from the round-2 fleet follow-ups:
  - `align-design-system` now aligns the project named by `-c` instead of the current directory, and stops with an error if that config can't be loaded (#2463). `design-pipeline` uses the same shared root resolver.
  - `harness agent review` now gives the review pipeline each file's real diff text; before, every file mapped to an empty string (#2454).
  - `agent review` and `pre-merge-brief` read git output with a raised `maxBuffer`, so a diff over 1MB no longer throws `ENOBUFS` (#2454, #2455).
  - `Orchestrator.waitForBackgroundTasks()` now also waits for staged workflow runs (#2457).
  - The benchmark runner's `discover()` uses a real glob match instead of `find` plus a substring test, so mid-path wildcards work and it runs on Windows (#2461).

- d7132fb: Fix a batch of small bugs. The roadmap parser now accepts files with Windows (CRLF) line endings, and a `## Milestone: Backlog` heading is treated as the backlog so it no longer flips after one save. The drift detector resolves root-absolute doc links such as `/packages/...` against the project root instead of the filesystem root. A tree-sitter grammar that fails to load is reported as `PARSER_UNAVAILABLE` rather than as a syntax error in the file. Two processes writing the same event-log blob at once no longer fail on Windows. `harness agent run` rejects an unknown `--trigger` and lists the valid ones instead of quietly running as `manual`, and `harness api-craft` rejects a non-numeric `--max-files` instead of reporting a clean run over zero files. The dashboard no longer crashes when an advise-skills result leaves out `reasons`.
- 0e95b0d: Scan Rust sources in the security gate. `.rs` was missing from the shared security scan extension list, so a Rust project's `check-security` and CI security check read zero files and abstained, and the `rust-base` template shipped `security.enabled: false` to hide it. `rs` is now scanned (the language-agnostic rules, including secret detection, apply to Rust text), and `rust-base` no longer disables the security gate. Refs #2274.
- 0e95b0d: Security scans in the dashboard, `harness check-security` and `harness ci check` now skip the same directories. `SECURITY_SCAN_DEFAULT_IGNORE` is built from the shared walker skip-list, so build and vendor output (Cargo `target/`, `vendor/`, `build/`) is excluded everywhere. The dashboard's security gatherer also honours the project's `security.exclude`, as the CLI does (#2391).
- Updated dependencies [ed36a56]
- Updated dependencies [4038425]
- Updated dependencies [f298c0b]
- Updated dependencies [b5b0395]
- Updated dependencies [a6f5f19]
  - @harness-engineering/graph@0.16.0
  - @harness-engineering/types@0.36.0

## 0.55.0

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

### Patch Changes

- Updated dependencies [22b5f40]
- Updated dependencies [f8dae74]
- Updated dependencies [3cdc0ba]
  - @harness-engineering/types@0.35.0
  - @harness-engineering/graph@0.15.3

## 0.54.1

### Patch Changes

- a966085: Make the complexity detector's `findFunctionEnd` literal- and comment-aware. A
  brace inside a string, template literal, regex literal, or comment no longer
  moves the brace depth, so a function whose body contains `const open = '{';`
  is measured at its real extent instead of running to EOF and absorbing every
  following function's decision points.
- 4ef72cb: `harness waypoint record-provenance` now emits the event kind the published `sdlc.*` contract declares, so fleet provenance can actually reach a Waypoint ledger.

  It emitted `sdlc.build.finished.v1` carrying `artifact` / `artifactPath` / `stages`. That type declares only `{ outcome, prNumber, mergeCommitSha, pr }`, and an undeclared field is refused rather than ignored — so every event was rejected at the contract check and nothing ever landed. Measured against a live ledger: 0 shipped, 13 permanently refused.

  It now emits `sdlc.override.applied.v1` with the declared `fleet-provenance` kind, and forwards the `route`, `issues` and `assumptions` the CLI was already reading off the provenance file and discarding.

  Patch rather than minor: the previous behaviour was non-functional by construction, and `FleetProvenanceArtifact` only gained optional fields.

## 0.54.0

### Minor Changes

- 4915e23: Incomplete-unit contract: a comprehension unit can now describe the FULL module even when the compiler only saw a lossy SUBSET (finding pnyon#319 — a fail-closed scrubber drops a blocked file, whose absence from the member set otherwise makes the unit's `sourceHash` never match a serve-time hash over the working tree, leaving it permanently source-stale).
  - core: `ComprehensionProvenance.incomplete?: string[]` + a `ModuleIdentity` type; an optional `compileModule` `opts.provenance` seam and an optional `ComprehendModuleReader.readModuleIdentity(module)` so a reader that compiles from a subset supplies the full-set `sourceHash`/`members` (parity with the serve-time hash) plus the excluded basenames; `serializeUnit`/`parseUnit` round-trip `incomplete`; `serveGate` refuses an incomplete unit whose full-set hash matches with a distinct `incomplete` reason so a local consumer recompiles a complete unit.
  - cli: `get_comprehension` Mode B (trust-remote, no local source) serves an incomplete unit but surfaces the excluded members on the outcome so the caller knows the interface contract is not exhaustive.

  Additive and backward-compatible: a complete unit's serialized bytes are unchanged, and every existing reader/consumer is unaffected until it opts into the new seam.

### Patch Changes

- 9434fd5: Remote comprehension batch listing now returns the Outpost's units. `listUnitPaths` sent `modules: []`, which the hosted serve route reads as a request for zero modules, so remote enumeration always came back empty. The request now omits `modules`, which the route reads as "every unit for the Outpost".

## 0.53.0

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

## 0.52.0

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

### Patch Changes

- eaa5bbb: **Canary review detectors never wired: availability matching is now prefix-insensitive.**

  `planCanaryReviewDetectors` matched the bare detector names (`canary-savant`,
  `canary-blackhawk`, `canary-katana`, `canary-cassandra`) against the caller's
  installed-skill catalog with a plain set lookup. Canary exposes its skills
  plugin-qualified — `canary:canary-cassandra`, the same form harness dispatches
  elsewhere via `harness-test-advisor` — so the lookup missed on every detector and
  all four were silently skipped in a canary-present project.

  The skip is contractually silent (a forward-wired default must never hard-halt),
  and both the module comment and `harness-autopilot/SKILL.md` still asserted that
  canary 5.12.0 ships none of the four. Canary has shipped all four since 7.2.0, so a
  `0/4` result read as the documented expected state rather than as the defect it was.
  - Availability now matches bare or plugin-qualified names at any qualification
    depth; wired hooks still dispatch the bare name.
  - Detector dedup and the `enabled: false` opt-out normalize the same way, so a
    project declaring `canary:canary-cassandra` no longer gets it dispatched twice
    or silently loses its opt-out.
  - The stale canary-version claims are removed from the module and the skill doc,
    and the doc test now asserts their absence rather than their presence.
  - An enumerable catalog is collapsed onto bare names, so depth cannot matter
    there. A predicate cannot be enumerated, only probed, so it is probed with the
    bare name, the `canary:`-qualified form, and the deep plugin path a real Claude
    Code catalog reports (`canary:skills:claude-code:<skill>:<skill>`) — otherwise
    a predicate-shaped caller kept the original silent `0/4`.

- 7789346: **The roadmap list-field codec was an inverse in one direction only, so every write corrupted prose in rows nobody edited.**

  `encodeListField(decodeListField(x))` was not `x`. Since every `manage_roadmap`
  call round-trips the whole roadmap, a single unrelated `add` silently rewrote
  other rows.

  The codec was built for #1757 to keep a comma INSIDE an authored list item, and
  it does that correctly — `decode(encode(items)) === items` holds, which is what
  the existing suite proves. The other direction was never tested, and legacy
  `Plan` / `Blockers` values in the wild are not tidy tokens: they hold prose, and
  prose is full of commas. `decodeListField` split on every bare comma and
  `encodeListField` rejoined with `", "`, so each pass inserted a space that was
  never in the file — `1,166` → `1, 166`, `146,585` → `146, 585`, `$2,241` →
  `$2, 241`.

  One project found 25 such corruptions accumulated over weeks, plus five more
  from one `add` — in a different row from the one being added — which also
  dropped that row's `Priority` and `External-ID` lines. The damage is cumulative
  and invisible in review: it reads as a typo, in a file nobody diffs number by
  number.

  The module's own docstring asserted that "a plain item contains no backslash and
  no comma, so both directions are identities on legacy content". That was true of
  paths and tokens and false of sentences; it is corrected.
  - The rule is now the grammar's own: `", "` is the only separator
    `encodeListField` ever writes, so it is the only one `decodeListField` reads
    and the only one `encodeListItem` escapes.
  - `decodeListField` treats a comma as an item boundary only when whitespace
    follows. A bare `1,166` is content, not a split point.
  - `encodeListItem` escapes a comma only when whitespace follows, which avoids the
    opposite failure of writing `1\,166` into a file a person has to read.
  - Behaviour for genuine lists is unchanged, including the escaped-bullet form
    `- **Blockers:** Notification System\, phase 2` that #1757 added.

  Six regressions cover thousands separators, the no-backslash-in-prose rule,
  genuine `", "` boundaries, idempotence across repeated writes (one pass is not
  enough to prove it — the corruption compounded), a full
  `parse(serialize(roadmap))` cycle, and the two forms a naive repair regex would
  break: a year list `1951, 1979, 1980` and a version-date
  `(v42, 2026-09-04 17:23)`, both of which live in a real roadmap.

  Repairing an already-damaged roadmap needs the same care the tests encode: the
  obvious `\d, \d\d\d` also matches those correct forms, while
  `(?<=\d), (\d{3})(?!\d)` separates them.

## 0.51.0

### Minor Changes

- 16ea8f9: Check spooled `sdlc.*` events against pnyon's published contract before shipping them.

  `shipSpool` now validates every event against the vendored
  `https://pnyon.com/schema/sdlc-v1.schema.json` and refuses the ones the ledger would reject —
  without a round trip. Refused events go to the existing dead-letter file with the offending field
  named, and the checkpoint does not advance past them. `harness waypoint ship --skip-contract-check`
  ships anyway, for when the live ledger has moved ahead of the vendored copy.

  Adds `validateAgainstContract`, `sdlcContract` and `describeViolations` to `@harness-engineering/core`.

## 0.50.0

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

## 0.49.0

### Minor Changes

- 177dcb5: Promote the comprehension static extractor and the diff-scoped compile driver into `@harness-engineering/core`'s public surface.

  `createStaticExtractor` (+ `renderInterfaceContract`, `renderDependencySlice`, `isStaticSupported`, `STATIC_SUPPORTED_EXTENSIONS`), the run-boundary reentrancy guard (`withComprehensionActive`, `isComprehensionReentrant`, `REENTRANCY_ENV`), and the driver (`runComprehend`, `runComprehendCheck`, `runComprehendStats`, `mapWithConcurrency` + their `Comprehend*` types) were CLI-internal. They are now exported from core alongside `compileModule`/`ComprehensionStore`, so library consumers can drive the compiled-comprehension substrate through the same IO-injected orchestration the `harness comprehend` CLI uses — without depending on the CLI package.

  The CLI modules (`comprehension/static-extractor.ts`, `comprehension/compile-run.ts`, and the reentrancy block of `comprehension/generate-semantic.ts`) now re-export the core implementation; every existing importer keeps working unchanged. No behavior change.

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

- d123a10: `rehearsalTierFor` is now `rehearsalTierForScore`; the old name stays as a deprecated alias

  The old name predicted its return type but left its input unnamed — `For` what? At a
  call site like `rehearsalTierFor(value)` a reader could not tell whether the argument was
  a score, a run, an attempt record, or a config without opening the signature.
  `rehearsalTierForScore(score)` names the artifact being mapped from.

  `@harness-engineering/core` is published, so a bare rename would be a breaking change.
  `rehearsalTierFor` is retained as a `@deprecated` alias — a `const` binding to the same
  function, so `rehearsalTierFor === rehearsalTierForScore` holds and existing imports keep
  working unchanged. That makes this release MINOR, not MAJOR. The alias will be removed in
  a future MAJOR release.

  The one observable difference: because the alias is a binding to the same function rather
  than a wrapper, `rehearsalTierFor.name` now reports `'rehearsalTierForScore'`. Nothing that
  calls the function is affected.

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

- 5750b7f: Bring `detectDeploymentSurface` under the complexity budget

  `detectDeploymentSurface` carried a cyclomatic complexity of 30 against the
  repo's error threshold of 15 — a standing breach in an `entryPoints` package
  (`packages/core/src/index.ts`), not a new regression. The single 90-line body
  inlined four unrelated passes: CI/CD pipeline discovery, deploy-script
  discovery, `.env.*` discovery, and derived-signal accumulation.

  Each pass is now a module-private helper — `collectPipelineFiles`,
  `collectDeployScripts`, `collectEnvFiles`, `accumulateContentSignals` and
  `accumulateEnvFileSignals` — with the derived booleans and sets threaded
  through a single `DerivedSignals` accumulator instead of five loose locals.
  The duplicated inline `/\.ya?ml$/i` test also collapses onto the existing
  `isYamlPipeline` predicate.

  This is a behaviour-preserving extract-method refactor. The exported signature
  `(root: string, fsPort: DeploymentFsPort) => DeploymentSurface` is unchanged,
  accumulation order (and therefore `detectedEnvironments` ordering) is
  preserved, and `packages/core/tests/deployment/detect.test.ts` passes
  unmodified.

  Refs #2037.

- Updated dependencies [e7340f5]
- Updated dependencies [7eb21eb]
  - @harness-engineering/types@0.34.0
  - @harness-engineering/graph@0.15.2

## 0.48.0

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

- a1094db: fix(core): stop losing assignment-history records whose feature name contains a pipe

  The roadmap's `## Assignment History` section was emitted as a markdown pipe table and
  read back by recovering its four values POSITIONALLY from an unescaped `split('|')`.
  Nothing escaped the separator, and a feature name is free text (an H3 heading, or the
  MCP `manage_roadmap` write path). So a name such as `Auth | Login flow` serialized to a
  row with five cells, `action` landed on the wrong cell, failed its membership check, and
  the WHOLE record was dropped on the next read — silently, with no error and no warning
  (#1811).

  The column separator is now gone rather than escaped. Each record is written as a block
  of four `- **Key:** value` bullets — the same line grammar every feature row already
  uses — so `|` has no special meaning and cannot shift a value onto the wrong field.
  Newlines are handled by the existing summary-field codec; backticks, em-dashes and
  table-separator lookalikes are inert. `serialize → parse` is now an identity for every
  field value, including leading and trailing whitespace, which the table used to trim.

  Reading is backward-compatible: the legacy pipe table is still parsed, with its original
  tolerances, so a `roadmap.md` or `_meta.md` written before this change keeps its history
  instead of losing it on first read. Only the writer moved. The first re-serialization of
  a document migrates it. A legacy row whose value contained a `|` was already destroyed
  when it was written and cannot be recovered.

  This repo's own `docs/roadmap.d/_meta.md` and the regenerated `docs/roadmap.md` are
  migrated in this change, with all 18 existing records preserved.

### Patch Changes

- 92d757a: Anchor autopilot plan-path matching to a path separator. The unanchored `endsWith` suffix test linked a phase for `docs/changes/multi-auth/plan.md` to a roadmap row whose plan is `auth/plan.md`, carrying an unrelated feature's completion into that row's inferred status.
- c2054e4: Scope the #1811 Assignment History field keys (`Feature`, `Action`, `Date`) to the `## Assignment History` section instead of declaring them preservable document-wide. A hand-authored `- **Date:** ...` bullet inside a feature block was reported as preservable while a `serializeRoadmap` rewrite really does drop it, letting the monolith store accept the destructive write the #839 guard exists to refuse.
- 463e016: fix(core)!: constrain the canonical External-ID regex and re-validate at every authenticated GitHub API sink

  `parseExternalId` — the format authority named by ADR 0051 — matched
  `^github:([^/]+)\/([^#]+)#(\d+)$`. The owner capture admitted `.`, `..` and `?`; the repo
  capture additionally admitted `/`. Ten adapter call sites spliced those captures,
  unencoded, into `${apiBase}/repos/${owner}/${repo}/issues/${n}/...` on requests carrying
  `Authorization: Bearer <token>`, so a crafted `External-ID` in a PR-contributable roadmap
  shard could choose the path of a credentialed request — `github:x/../../../user/emails?#1`
  resolved to `POST https://api.github.com/user/emails`.

  Owner and repo are now held to GitHub's own name grammar, bare dot segments are rejected
  separately (`encodeURIComponent` does not encode `.`), and a new `githubRepoPath` export
  re-asserts and percent-encodes at each sink independently of the regex, so a future
  loosening of the pattern cannot silently re-open the traversal.

  **Breaking:** an `External-ID` that GitHub itself could never have issued is now rejected
  rather than parsed. No committed roadmap shard is affected — all 280 shards carrying a real
  `External-ID` still parse.

  Second instance of the class fixed for the dashboard in #1842.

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

- Updated dependencies [3c3ab0e]
  - @harness-engineering/types@0.33.0
  - @harness-engineering/graph@0.15.1

## 0.47.0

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

- 3f7d79e: feat(provenance): emit a machine-readable provenance trailer from agent-authored
  commits (#1531).

  Adds a distinct, governed git commit **trailer** carrying the provenance of an
  autonomous, agent-authored commit, so AI-authored work — specifically the
  _autonomous_ tier — is mechanically countable, joinable to cost, and auditable
  on gated paths. A pure `commit-trailer` primitive in `core` defines the schema
  (`Harness-Run: <skill>@<version>` plus `Harness-Provenance-Version`,
  `Harness-Run-Id`, `Harness-Lane`, `Harness-Agent`, `Harness-Model`,
  `Harness-Session`), a deterministic formatter/appender, and a parser that returns
  `null` for non-fleet commits. The trailer uses a distinct `Harness-*` namespace
  rather than co-opting `Co-authored-by:`, so mechanical tier detection is possible.

  The orchestrator's autonomous ship path (`WorkspaceManager.shipWorkspace`) stamps
  the trailer onto the commit message and — because the repo squash-merges — mirrors
  it into the PR body so the record survives the squash. Interactive and
  third-party commits (no run context threaded) are byte-unaffected.

  Scope note: this slice is the schema + formatter + parser + emission + docs. A CI
  check that verifies trailer presence/shape and a `harness provenance <sha>` reader
  CLI are deferred to follow-ups (see `Refs #1531`).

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

- 98f650f: Add a ranking-stability gate so ranked outputs are never presented as a precise order when that order is not reproducible. New `@harness-engineering/core` module `ranking/` exports `checkRankStability`, `spearmanRankCorrelation`, `assignTiers`, `validateBands`, and the `ScoredItem` / `RankingWindow` / `StabilityReport` / `RankTier` / `BandValidation` / `StableRanking` types. A ranking is computed over two windows; the tie-corrected Spearman rank correlation between them is reported alongside the output, and below a threshold (default 0.7) the ranking degrades to tiers instead of a spurious order. Bands are always defined on one window (`assignTiers` takes a single window's ordered items) and validated against the other (`validateBands`), so the mean-of-two-windows banding bug is impossible by construction. Wired into the hotspot/churn emitter: `computeStableHotspots` computes churn over two adjacent git windows and `harness compound scan-candidates` now emits the correlation, both window definitions, and tier grouping when unstable. Remaining ranked emitters (critical paths, craft/audit targets, skill recommendations, graph anomaly adapters) adopt the shared gate in follow-ups (Refs #1529).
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

- 67332aa: feat(gate-loss): emit continuous distance-to-threshold ("loss") alongside binary
  gate verdicts, so "passed barely" and "passed comfortably" are distinguishable
  (#1673).

  Adds `GateBound`/`GateMeasurement` to `types` and an optional additive
  `CICheckResult.measurements` field (absent when empty, so metric-less checks
  serialize byte-identically). Adds a pure `gate-loss` module to `core`:
  `computeGateLoss` (signed margin, normalized proximity, quadratic
  `loss = proximity²` comparable across gates, robust — never `NaN`/`Infinity`),
  `accumulateLoss` (per change/surface/period rollup; degraded points excluded),
  and `detectLossAlarm` (fires on rising loss while every binary verdict stays
  green — the leading indicator). Dogfoods emission from this repo's own
  traceability (coverage, emitted even while green) and perf (complexity/coupling)
  gates, and renders a continuous-loss panel in the CI report.

  Emission/measurement only — no gate's pass/fail decision changed. Outcome-data
  calibration and a persisted cross-period telemetry store/dashboard trend panel
  are tracked follow-ups (`Refs #1673`).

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

- 10f944a: Resolve tsconfig `paths` aliases in the entropy dead-code detector. Previously `resolveImportToFile` treated every non-relative specifier as an external package, so any file reached only through a path-alias import (e.g. `@lib/aliased`) was silently and confidently reported dead. The snapshot builder now loads the project's tsconfig `paths` + `baseUrl` (JSONC-tolerant, with bounded relative `extends` support) into `CodebaseSnapshot.pathAliases`, and the reachability/usage resolver matches alias specifiers through the same extension/index resolution used for relative imports. Fixes #1759.
- 672daa8: fix(roadmap): preserve a comma inside a single `Blockers`/`Plan` list item
  across a serialize → parse round-trip (#1757).

  The roadmap grammar joined a feature's `blockedBy` / `plans` array with `", "`
  on write and split the re-read value back on `","` with no escaping on read, so a
  single list item that itself contained a comma — e.g. a feature name authored via
  the MCP `manage_roadmap` write path, `"Notification System, phase 2"` — split
  into two items on the next parse, silently fabricating a blocker (or plan step)
  that never existed.

  Adds a reversible comma-escape codec (`roadmap/list-field.ts`, mirroring the
  sibling summary codec from #1756) wired into the shared `serializeFeature` /
  `parseFeatureBlock` seam. Plain comma-free items are an identity under the codec,
  so existing roadmaps re-serialize byte-for-byte unchanged.

- d51e370: Fix roadmap serialize/parse round-trip silently truncating a multi-line
  `RoadmapFeature.summary` to its first line (#1756). The Summary free-text field
  is now encoded with a reversible single-line escape on write and decoded on
  read, so an embedded newline survives parse → serialize → parse intact across
  the monolith roadmap, the shard store, and comprehension shards. Plain
  single-line summaries are unaffected.
- d3673bf: fix(harness-strength): scale the strength score by audit coverage so partial
  coverage no longer reads as 100/100 (#1761).

  Follow-up to #1013, which added the `incomplete` tier and a coverage line but
  left the score computed as `100 - sum(findings)` — a term with no coverage
  component, so a repo where most patterns abstained still scored a bare `100/100`
  with a green tick. The tier and coverage line were annotations _around_ an
  unchanged number rather than a correction _to_ it, and `100/100` is what survives
  a CI log tail or a screenshot.

  The auditor now scales the findings score by `evaluable / applicable` via a new
  pure `scoreWithCoverage` helper: 2 of 7 patterns evaluated cleanly scores 29, a
  repo where every pattern abstains scores 0, and full coverage remains the
  identity so a complete clean audit still earns 100. The tier continues to key
  off the findings-only score, keeping the coverage penalty on the number
  orthogonal to the `incomplete`/`at-risk`/`theatre` tier.

- Updated dependencies [37ee1e6]
- Updated dependencies [7c4e332]
- Updated dependencies [67332aa]
- Updated dependencies [6dd0ae4]
  - @harness-engineering/types@0.32.0
  - @harness-engineering/graph@0.15.0

## 0.46.0

### Minor Changes

- ec12a15: comprehension: a shard's STATIC surface is now byte-stable (ADR 0109). A compiled unit no longer carries a wall-clock `compiledAt` — the static half is a pure function of its source at `sourceHash`, so two branches that make the same change produce byte-identical static `_module.md` shards and do not collide on the static surface. (The `semantic: present` half is agent-authored prose and remains non-deterministic; those collisions are handled by the comprehension merge driver, not by byte-stability.) `compiledAt` becomes optional and is preserved only when reading a legacy shard that still carries it (it migrates away on the next recompile).

### Patch Changes

- 44d58bf: review-ci: fix "No test files found" false finding on diffs that add or modify test files (#1501). The bug-detection agent now credits `*.test.*` / `*.spec.*` / `*_test.*` files present in the diff itself — not only those pulled in as review context — so a PR whose purpose is adding tests is no longer told it has none. The source classifier that lists "files without tests" now also excludes test-support scaffolding (anything under `test/` / `tests/` / `__tests__/` / `__mocks__/` / `fixtures/`, `*-testkit.*`, `conftest.py`) and non-code files (`.md`, `.json`, lockfiles, etc.), so a `CHANGELOG.md` no longer reaches the classifier or attracts a file-size complaint.
- f516731: fleet: extend a build lane's isolation boundary beyond the git worktree to user-global `~/.claude` state via a per-lane `CLAUDE_CONFIG_DIR` config-dir override (#1299, ADR 0098).
  - `@harness-engineering/core` adds a pure primitive `fleet/lane-state-isolation.ts` (`buildLaneStateEnvOverride` / `applyLaneStateEnv` / `resolveLaneClaudeConfigDir`) that redirects `~/.claude` into a sandbox under the worktree's gitignored `.harness/lane-state/`.
  - `@harness-engineering/burn` `resolvePaths()` now derives the HUD store base from `CLAUDE_CONFIG_DIR` before falling back to `$HOME/.claude`, so a lane's HUD verification writes land in its sandbox instead of the operator's real store. Explicit `CLAUDE_HUD_*` overrides still win.
  - `@harness-engineering/orchestrator` `buildSubprocessEnv` gains a `laneStateScope` option applying the override; `ClaudeBackend` threads it in, opt-in via `laneStateIsolation` / the `HARNESS_LANE_STATE_ISOLATION` flag (off by default so a normal single-run agent keeps its real login/credentials).

## 0.45.0

### Minor Changes

- 9f53c25: Bound detailed-mode output of the graph retrieval MCP tools on hub (high-degree) nodes (issue #1591). The token-savings benchmark (#1271) found `get_impact` / `query_graph` / `compute_blast_radius` detailed-mode payloads on hub nodes were unbounded — serializing to ~293M / ~4.47M tokens and able to overflow an agent's context. Each detailed-mode response array is now capped by a configurable item ceiling (`graph.detailedMode.maxItems`, default `DEFAULT_GRAPH_DETAIL_CEILING = 200`). When output is truncated the response fails soft with `truncated: true` plus a `continuation` signal (naming the ceiling, totals available, and how to page or scope down) instead of silently returning a giant payload. Small nodes below the ceiling are unchanged. Adds the `boundItems` helper to `@harness-engineering/core`.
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

- 6ba006f: Add the per-leaf context-replay budget enforcement primitive for the -fleet
  family (#1524), with a live enforcement caller in the orchestrator dispatch
  governor. A leaf's estimated context load is checked against a budget at
  dispatch and fails loudly when over rather than silently spending.
  - `@harness-engineering/core` (`fleet/context-budget`): `DEFAULT_LEAF_CONTEXT_BUDGET_TOKENS`
    (200000), `resolveContextBudget`, `enforceLeafContextBudget`, `formatBudgetFailure`,
    `summarizeLeafSpend`, and the fail-loud consult helper `assertLeafWithinBudget`
    (throws `ContextBudgetExceededError` when over budget). Pure and offline.
  - `@harness-engineering/types`: `LeafContextEstimate` / `ContextBudget` /
    `LeafContextSpend` / `LeafBudgetVerdict` shapes, plus `AgentContextBudgetConfig`
    and the optional `agent.contextBudget` field on `AgentConfig`.
  - `@harness-engineering/orchestrator`: `assertIssueWithinContextBudget` consulted
    in the state machine's dispatch loop before each leaf is claimed; over-budget
    leaves emit a loud error effect and are skipped. Configured via
    `agent.contextBudget = { maxTokens, perFleet? }`. **Absent ⇒ unlimited** —
    dispatch behavior is byte-identical when unconfigured.

- b29d033: fleet: add a base-freshness clause to the `-fleet` verification discipline (#1294). A green CI conclusion counts as `verified`/merge-ready only when it ran against current `main` (branch up to date, or branch protection enforces strict/up-to-date-before-merge); green gathered against a base that `main` has since moved past is stale and downgrades the item to `degraded`, reported with the stale tested base SHA vs current `main`. Stated once in the `docs/reference/fleet-family.md` spine and referenced in every member's VERIFY. Adds the mechanical `classifyBaseFreshness` helper to `@harness-engineering/core` so the clause is checkable in code, not only prose. Portability fix: the `-fleet` skill prose no longer hardcodes this repo's CI shape — "all three operating systems" is now "all target operating systems" and "the enforce and harness checks" is now "the project's required checks", so the shipped skills stay adopter-portable across differing CI matrices and check names.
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

- 8cf33f6: Add a mid-phase context-budget trip wire (`evaluateContextBudget`).

  Autopilot keeps context fresh _between_ phases (each state dispatches a cold subagent),
  but nothing watched a single long-running turn for context creep _within_ its own turn.
  This adds a pure, deterministic helper — `evaluateContextBudget(usedTokens, window)` plus
  `resolveContextBudgetThresholds(window)` and `EFFECTIVE_WINDOW_RATIO` — that classifies a
  turn's total resident-token count (input + output + tool results) as `ok | warn | trip`
  against token-anchored, window-keyed thresholds (`1m` warn 250K/trip 350K; `200k` warn
  80K/trip 100K; `local` warn ~30%/trip ~37.5%) rather than a naive flat percentage. The
  autopilot, harness-execution, and skill-authoring skills document the two-stage discipline
  (soft-warn ⇒ converge + flush state; hard-trip ⇒ checkpoint-and-restart into a cold
  subagent seeded with a distilled state file). Threshold policy grounded in Chroma Context
  Rot, NoLiMa, RULER, Lost-in-the-Middle, Anthropic Effective Context Engineering, and
  Horthy/Pragmatic Engineer. Closes #1403.

- 32a104c: Rate-limit-aware fan-out (#1532): add a per-resource API budget primitive
  (`RateBudget` + `sharedRateBudget` in `@harness-engineering/core` `fleet/rate-budget`)
  with shared cross-leaf backoff and typed `ThrottledFetchError` / `TruncatedFetchError`.
  The GitHub HTTP layer (`GitHubHttp`) now acquires the shared budget before every
  fetch, penalizes it on 403/429, and FAILS the leaf on a terminal throttle or a
  server-truncated page instead of returning partial/silent-zero data. Adopters tune
  budgets via the new `AgentConfig.resourceBudgets` config key (defaulted in
  `getDefaultConfig`, applied to the shared budget at orchestrator startup).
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

- 37b1be7: Fail loud on GitHub Search API truncation (Refs #1532). `GitHubHttp` gains a
  budget-aware `search()` method that throws the existing `TruncatedFetchError`
  when a search response reports `incomplete_results: true`, instead of returning
  the partial `items` as if complete — the search-API counterpart to the
  paginate-truncation guard landed in #1589. `GitHubIssuesTrackerAdapter.searchFeatures()`
  wires this into a real, `github.search`-budgeted call site: a truncated search
  is surfaced as `Err`, never a silently-short feature list. Byte-identical when
  `incomplete_results` is `false` or absent.

### Patch Changes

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

## 0.44.0

### Minor Changes

- 9629e01: Auto-wire canary's deterministic test detectors at autopilot `REVIEW` /
  `FINAL_REVIEW`. When canary is present (detected via the existing `canary_probe`
  tool), autopilot runs canary's specific deterministic detectors — `canary-savant`
  (order dependence / shared-state leakage), `canary-blackhawk` (temporal
  dependence), `canary-katana` (tests deleted or newly skipped), and
  `canary-cassandra` (vacuous tests) — **alongside** `harness-code-reviewer`,
  reusing the merged `skillHooks` dispatch path.

  The detectors are **forward-wired** harness defaults: they are resolve-and-filtered
  by availability, so a detector whose skill is not installed is **gracefully
  skipped** (recorded in the denominator), **never a hard halt**. Each detector
  auto-activates if/when canary ships it. As of canary 5.12.0 the plugin ships none
  of the four, so today they all skip and REVIEW proceeds normally. The hard-halt
  (false-green protection) stays reserved for **user-declared** unresolvable
  `skillHooks` entries — a user's typo still fails loudly.

  New pure resolvers in `@harness-engineering/core`: `planCanaryReviewDetectors`
  (returns `{ wired, skipped, expected }`), `resolveCanaryReviewHooks`, and
  `resolveReviewHooksWithCanary` (layers installed canary defaults on top of a
  project's configured `skillHooks`, deduping any detector the project already
  declares, incl. `enabled:false` opt-out), plus the `SkillAvailability` type and
  `CANARY_REVIEW_DETECTORS`/`CANARY_REVIEW_EVENTS`. Canary absent = today's exact
  behavior, no regression. Zero per-project config. Closes #1482 on the harness
  side (detectors are forward-wired pending canary shipping them upstream).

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

- 483791e: entropy dead-export detector: close the blind spot for exported-but-unused public API (#1479). Usage attribution now follows re-export chains, so a symbol re-exported through the package barrel with zero real (non-test) workspace callers is surfaced as a distinct advisory finding class `PUBLIC_API_UNUSED` (recommendation: wire or deprecate, never delete) instead of hiding behind the barrel forwarding. Opt out with a `@public` / `@publicApi` annotation on the export or a `deadCode.publicApiAllowlist` entry. Preserves the #1409 test-import behavior; auto-fixers still act only on `NO_IMPORTERS`. The TypeScript parser now captures comments so JSDoc-based annotations are available to the detector.
- fed338f: Extract `roadmap/heading.ts` as the single source of truth for the H3 feature-heading grammar.

  The grammar — "an H3 heading, optionally escaped with a `Feature: ` prefix" — was encoded three times (`parse.ts`'s `h3Pattern`, `store/shard.ts`'s `H3_NAME`, and `serialize.ts`'s `serializeFeatureHeading`) with nothing keeping them in sync. The copies had already diverged on whitespace: the monolith reader required exactly one space while the shard reader accepted `\s+`, so a heading like `###  Feature:  x` read fine through the shard path but was silently dropped by the monolith path.

  All three now route through `roadmap/heading.ts`, and the whitespace question is settled deliberately in one place: **lenient read (`\s+`), one-space emit**. The monolith reader is widened (Postel's law — it now accepts everything the shard reader did) and the emitter still emits exactly one space, so `serialize → parse` is an identity. No behavior change for any already-canonical roadmap; the only observable difference is that the monolith reader now also accepts the lenient hand-edited form the shard reader always accepted.

- Updated dependencies [0dda585]
  - @harness-engineering/graph@0.13.2

## 0.43.0

### Minor Changes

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
- 24b314b: Implement the blueprint Impact Lab data generator (#1338).

  Adds `packages/core/src/blueprint/impact-lab-generator.ts` exporting
  `generateImpactData`, which builds the seed "if I change this file, what
  breaks?" data for a blueprint's Impact Lab. The impact source is injected (an
  `ImpactAnalyzer` mirroring the `get_impact` MCP grouping of tests / docs / code /
  other), so the generator stays pure, degrades gracefully to an empty impact set
  when no graph is available, and classifies + tallies downstream-impacted nodes
  per category.

  Also wires the root-level `tests/` vitest tree into CI on every OS via a new
  `test:root` script, so root-level specs (e.g. `tests/blueprint/impact-lab.test.ts`)
  can no longer reference a missing module and rot unnoticed. The existing
  `node --test 'tests/scripts/*.test.mjs'` run is unaffected (root vitest discovery
  is scoped to `tests/**/*.test.ts`).

- 9834665: feat(state): spill-to-disk with a followup-readable locator for large tool output (#1398)

  Add a spill backend to `packages/core` session/state handling. `spillIfNeeded`
  offloads tool output over a configurable byte threshold (default 30 KB, overridable
  via the `thresholdBytes` option or `HARNESS_SPILL_THRESHOLD_BYTES`) to a `spill/`
  subdirectory of the resolved state area and returns a stable, followup-readable
  locator (`harness-spill:<repo-relative-path>`); output under the threshold passes
  through inline unchanged. `readSpill` recovers the full content by locator and
  `searchSpill` greps it line-by-line, so fleet workers and autopilot sessions can
  offload large test logs, full diffs, or grep/glob overflow and reference them by
  locator instead of losing the tail or blowing the context budget.

### Patch Changes

- 3af2880: fix(core): count test-file imports in the dead-export detector

  The dead-export detector was test-import-blind: test files (`*.test.ts`,
  `*.spec.ts`) are excluded from the classification snapshot, so an export
  imported only by its test had zero importers and was wrongly flagged dead. A
  single run reported 266 false positives (220 in `packages/cli/src/commands`,
  e.g. `runVerify` imported by `verify.test.ts`), and `cleanup --fix` would have
  deleted live code.

  `buildSnapshot` now harvests test-file import edges into a new additive
  `snapshot.testImports` field (path + imports only — test files are still never
  classified as dead), and the detector treats an export imported by any test as
  live. Genuine dead exports are unaffected.

- 895cf57: Remove reference to internal closed issue #839 from the MonolithStore write-refusal error shown to adopters (#1253).
- 2b9f987: fix(review): honor `harness-ignore` on the heuristic review path (#1302)

  The heuristic review agents re-reported findings that the workspace had already
  reviewed and justified with a `// harness-ignore SEC-XXX-NNN` annotation. The
  mechanical `SecurityScanner` path honored the annotation (dropping the finding),
  but the heuristic fan-out did not — so a suppressed finding silently re-appeared
  as a live one whenever the file was touched, indistinguishable from a new hit.

  The heuristic security agent now tags each finding with the scanner rule it
  mirrors (`securityRuleId`), and the VALIDATE chokepoint (`validate-findings.ts`)
  applies the same suppression as the mechanical path — reusing the scanner's own
  `parseHarnessIgnore` parser (extracted to a dependency-free `security/harness-ignore`
  module). A heuristic finding whose file+line carries a matching `harness-ignore`
  annotation is dropped exactly as the mechanical path drops it; un-annotated
  findings on other lines are unaffected. Applied once at the shared chokepoint so
  every heuristic agent flows through it.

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

- 6ce628c: fix(drift): exclude forward-looking docs/changes from structure drift (#1326)

  `checkStructureDrift` now consults the same `forwardLookingPaths` exclusion that
  `checkApiSignatureDrift` already honored, so broken-link/broken-anchor structure
  findings inside forward-looking historical docs (`docs/changes/**`, ADRs,
  proposals) are suppressed. `docs/changes/**` is the immutable historical record
  of shipped changes; its dangling links are unactionable by design — "fixing"
  them edits history — and were the dominant contributor (~223 findings) to
  documentation-drift counts. A dangling link in a non-forward-looking doc (e.g.
  `docs/reference/**`) is still flagged.

- 9a71452: fix(roadmap): do not auto-reopen human-closed issues on a planned status (#1327)

  The roadmap→issue sync push (`syncToExternal`) unconditionally set an issue's
  state to `open` whenever a row's status mapped to an open state, so a `planned`/
  `in-progress` row whose issue a human (or the auto-done workflow) had already
  closed was reopened on the next ~5-minute sync — destroying the deliberate
  close. The push now consults the prefetched ticket state it already holds and
  suppresses the state patch for that write alone when it would reopen an
  already-closed issue, reporting the suppressed transition in
  `skippedStateChanges`. Labels still converge, closing an open issue for a `done`
  row is unchanged, and the pull phase converges the lagging row to `done`.

- Updated dependencies [4cbb45b]
- Updated dependencies [9168a32]
- Updated dependencies [523016b]
- Updated dependencies [6f88aff]
  - @harness-engineering/types@0.30.0
  - @harness-engineering/graph@0.13.1

## 0.42.0

### Minor Changes

- 7d3c06d: fix(entropy): classify unreferenced build entry points instead of suggesting deletion

  The dead-code detector treated every file unreachable from `entropy.entryPoints` as a
  generic dead file (`reason: 'NO_IMPORTERS'`), so the suggestion fixer emitted a
  high-priority `delete` recommendation and the auto-fix fixer emitted a `delete-file`
  fix for build entry points — `*.config.ts`, `src/main.ts(x)`, `app.module.ts` — that
  are reachable at build/runtime rather than through static imports. Deleting one breaks
  the build; the correct remediation is to declare it in `entryPoints`.

  `findDeadFiles` (and the graph-based path) now classify an unreachable file whose path
  matches a build entry-point convention with the new `DeadFile` reason
  `UNREFERENCED_ENTRY_POINT`. For those files the suggestion fixer emits a new,
  non-destructive `Suggestion` type `configure-entrypoint` at `low` (info) priority —
  "declare it in entryPoints" — and the auto-fix fixer never emits a `delete-file` fix.
  Genuinely orphaned files still get the `delete` suggestion and `delete-file` fix.

  Closes #1325.

- def9dc6: Support thematic grouping / narrative sections in a roadmap milestone.

  An `### H3` whose heading text begins with the literal marker `Group: ` is now parsed as a narrative grouping section rather than a strict feature row: its body is captured verbatim on the new optional `RoadmapMilestone.groups` field (`RoadmapGroup`) and is never feature-validated, so free-form bullets, prose, blockquotes, and links no longer make the whole roadmap fail to parse. `serializeRoadmap` re-emits every group, so the serializer no longer flattens the narrative away.

  The marker is explicit: a plain `### <name>` with no `- **Status:**` bullet still fails to parse, so real work is never silently skipped. A feature that genuinely needs a name starting with `Group: ` is authored as `### Feature: Group: <name>` — the explicit `Feature: ` prefix wins over the group marker, and the serializer emits it automatically for such names, so no tracked row is ever reclassified as narrative. Group names are trimmed (so `Group: Themes` and `Group: Themes   ` are one group), and a bare `### Group: ` with no name is rejected with an error naming the milestone and line rather than emitting a heading that a trim-on-save editor would silently break. Strict roadmaps are unaffected: `groups` is attached only when a milestone actually has one, so their parsed shape is byte-identical to before, and feature validation, `milestone.features`, and sharded mode are unchanged.

  **A grouped roadmap is edited by hand, by convention.** The automated write paths do not maintain group sections. `harness roadmap shard` refuses outright to shard a roadmap that carries groups. The single-file writer (`manage_roadmap` update/promote/sync) will _usually_ refuse too, with a "cannot preserve" error — but that guard is **not group-aware**: it only asks whether the file contains a line the model cannot represent. A prose narrative body trips it; a group body made only of modeled `- **Key:**` bullets does not, so the rewrite proceeds and the group is relocated to after that milestone's features. Nothing is lost in either case, but do not rely on the refusal to protect a group's position. In sharded mode, do not add groups to `docs/roadmap.md` at all — it is a derived aggregate rebuilt from `docs/roadmap.d/` with no preservation guard, so a group added there is dropped on the next `harness roadmap regen`.

- 8559d5e: Preserve the roadmap's preamble — the block between `# Roadmap` and the first
  milestone heading — through `shard` → `regen`.

  That block is where a roadmap carries instructions to the tooling and humans
  downstream of it: a `<!-- markdownlint-disable-file MD013 -->` directive that
  keeps a required docs-lint check green against a schema that mandates one
  physical line per field, and the note recording why the file is formatter-exempt
  and must not be reflowed. It entered neither `_meta.md` nor any shard, so `regen`
  faithfully rebuilt an aggregate the block had never been part of and it was gone
  — at exit code 0, with nothing warning. The tooling erased the note documenting
  its own contract, and erased it silently (#1328).

  `Roadmap` gains an optional `preamble`, captured verbatim by `parseRoadmap` and
  re-emitted by `serializeRoadmap` under the title — the same
  never-silently-drop-it contract the narrative `### Group:` sections already have.
  `RoadmapMeta` carries it in the `_meta.md` body ahead of any
  `## Assignment History` section, because it is roadmap-level and not derivable
  from shards, exactly like the assignment history. It therefore also survives the
  `_meta.md` rewrites of `stampLastSynced` and `patchAssignmentHistory`, and the
  `shard` command's pre-write round-trip assertion now covers it: dropping it is a
  detected failure that aborts the migration rather than a silent strip.

  The field is attached only when a roadmap actually has a preamble, so a
  preamble-free roadmap parses to the same shape and serializes to the same bytes
  as before, and `_meta.md` is byte-identical for every existing shard directory.
  The H1 title line is not part of the preamble (the serializer still canonicalizes
  it to `# Roadmap`); content authored above the title is kept and re-emitted below
  it, so a second parse of the serialized form returns the same string and regen
  stays byte-stable.

  Scope is deliberately the preamble only. Everything after the first `##` heading
  — continuation lines of a wrapped field, unmodeled `- **Key:**` bullets,
  section-intro blockquotes — is still unmodeled and still lost on a rewrite; the
  `findUnpreservedLines` guard continues to report it and `MonolithStore` continues
  to refuse those writes. What changes there is that the guard no longer reports
  preamble lines, which the serializer now keeps: it was blocking single-file
  roadmap writes over content that is no longer at risk.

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

### Patch Changes

- 7b17174: fix(entropy): correct detector false positives and a corrupt complexity metric
  - `findFunctionEnd` (complexity detector) no longer runs its brace scan into the
    next function or to end-of-file for an expression-bodied arrow or a bodyless
    declaration; the statement now closes on its own line, so function length,
    cyclomatic complexity, and nesting are attributed correctly (#1329).
  - The drift detector's structure-link extractor now tracks fenced code blocks
    (``` and ~~~) and ignores links written inside them, so documentation examples
    are not reported as broken references (#1342, #1332).
  - `slugifyHeading` now emits one hyphen per whitespace character (matching
    GitHub) instead of collapsing runs, so anchors for headings such as
    "Tips & Tricks" (`tips--tricks`) are validated correctly and no longer flagged.

- 80fcdbe: fix(entropy): drift no longer flags working links (slug + nested-fence)

  `checkStructureDrift` no longer reports working documentation links as drift.
  `slugifyHeading` now matches GitHub's GFM slugger: it keeps the leading hyphen
  an emoji leaves behind (`## 📖 Usage` → `#-usage`) and preserves Unicode letters
  (`## Café` → `#café`) instead of dropping them as ASCII `\w` did. A new
  nesting-aware fence stripper closes a fence only on a same-character run at least
  as long as the opener, so a 4-tick fence wrapping a 3-tick block no longer
  exposes the inner half; it is shared by both link and heading extraction, so a
  `# Title` quoted inside a fence is no longer treated as a real anchor. Duplicate
  headings now disambiguate GitHub-style (a second `## Setup` anchors at
  `#setup-1`). Preserves the earlier fence-awareness and `&`-heading fixes.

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

## 0.41.1

### Patch Changes

- Updated dependencies [a05b6de]
  - @harness-engineering/graph@0.12.2

## 0.41.0

### Minor Changes

- 5d6436c: ULID identity for sessions and worktree-isolated tasks (#603)

  Add immutable ULID identity for sessions and worktree-isolated tasks. Every
  session and worktree task now gets a collision-free, lexicographically sortable
  ULID at creation (recorded in an additive `identity.json`), plus a human-friendly
  sequential number assigned at completion (session archive / worktree ship). Fully
  backward-compatible and best-effort — the existing slug remains the display label
  and on-disk directory name.

### Patch Changes

- f231e90: Fix `syncRoadmap` corrupting `planned` features with named `Blockers:` into `blocked` status.

  The `Blockers` field is informational — it documents a dependency relationship. `Status: blocked` is semantic: "actively waiting on something we can't influence right now". Conflating the two meant every item carrying `Blockers: <sibling-planned-item>` was silently flipped to `blocked` on the next sync, even when the dependency was just a queued sibling in the same milestone. In one observed milestone, 13 of 46 newly added items had to be reverted by hand.

  The fix preserves the cascade-unblock behavior — a manually-set `blocked` feature returns to `planned` once all of its blockers reach `done` — but removes the bogus `→ blocked` proposal that conflated a documented dependency with execution state. The existing test that codified the bug (`proposes blocked when blocker is in-progress`) is replaced by three tests covering the reproduction case and the corrected semantics.

- Updated dependencies [5d6436c]
  - @harness-engineering/types@0.28.0
  - @harness-engineering/graph@0.12.1

## 0.40.0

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

- e294b1d: check-deps no longer fails on cycles inside vendored `node_modules`: the CLI
  `findFiles` helper now applies core's shared `DEFAULT_FIND_FILES_IGNORE`. Adds a
  `deps.exclude` config block (minimatch globs) to suppress additional paths from
  check-deps discovery, threads it through both the layer-validation and
  circular-detection paths, attributes circular findings to their first-cycle
  file, and prints the analyzed-module denominator — failing rather than
  reporting clean when layers are configured but zero modules are analyzed.
  Exports `DEFAULT_FIND_FILES_IGNORE` from `@harness-engineering/core`. (#1188)
- 1e5db59: Promote two domain skills from advisory prose to load-bearing mechanical checks. `owasp-injection-prevention` gains `SEC-INJ-004`, which flags Prisma `$queryRawUnsafe`/`$executeRawUnsafe` called with interpolated or concatenated input (enforced by `harness-security-scan`). `a11y-aria-patterns` gains a new `AriaScanner` (`A11Y-014` aria-hidden on a focusable element, `A11Y-042` positive tabindex), invoked by `harness-accessibility`. Both checks fire only on statically-decidable values to keep false positives near zero. The CSRF, rate-limiting, and idempotency-key skills remain advisory — a low-false-positive mechanical check is not achievable for them without framework-aware data-flow analysis.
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

- 9255687: Deflake timing-sensitive tests that fail intermittently under `test:coverage`.

  Several suites spawn real git/node subprocesses (`baseline-resolver`,
  `derive-repo`, `git-scan`, `hotspot`, event-sourcing `concurrency` in core;
  `claim-coordination` and `orchestrator` integration in orchestrator) and one
  exercises a real HTTP receiver with a retry/backoff path (the core OTLP
  exporter). Under v8 coverage instrumentation plus parallel workers, those
  subprocess spawns are starved of CPU on loaded runners and intermittently blew
  tight timeouts — failing green code and blocking the pre-push gauntlet for every
  PR touching core (orchestrator is `--affected` by any core change).

  The fix is test-only and deterministic:
  - **core**: raise the global vitest `testTimeout` and the separately-budgeted
    `hookTimeout` (git init/cleanup runs in `beforeEach`) to a generous 60s
    ceiling, and widen the OTLP exporter's `vi.waitFor` budgets with a small poll
    interval.
  - **orchestrator**: the package `vitest.config` already sets a generous 90s
    `testTimeout`/`hookTimeout` for exactly this reason, but four
    `claim-coordination` tests and two `orchestrator` integration tests carried
    per-test `{ timeout: 15000 }` overrides that capped them _below_ that global,
    defeating the protection. Those caps are removed so the tests inherit the 90s
    ceiling.

  A larger ceiling only tolerates slow/loaded runners; a genuine hang still fails,
  so it cannot mask a real bug. No assertions were weakened, no tests skipped, and
  coverage is unchanged.

- 29bdefe: Speed up entropy/cleanup API-signature drift detection (~2.7x faster `harness cleanup`). Fuzzy export matching now builds the lowercased export index once per drift check instead of per unresolved reference, skips the edit-distance DP when a candidate's length differs by more than the max distance, and uses a bounded (diagonal-band) Levenshtein with an exact early exit. Detection output is unchanged.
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
- a766cda: Define the `owns:[paths]` owned-files declaration on plan tasks (#601). Adds a cheap, deterministic, graph-free pre-execution conflict forecast: `forecastOwnershipConflicts` and glob-aware `pathsOverlap` (via minimatch) flag task pairs whose declared owned paths overlap and so may conflict if run in parallel. `buildTaskGraph`/`planParallelization` now compute footprint overlap glob-aware and surface an `ownershipForecast` field on `ParallelizationPlan`. Fully additive — absent `owns` preserves current behavior.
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

- e69f401: Fix two roadmap-sync writeback bugs that silently corrupted GitHub sync in sharded mode.
  - **#1036 (writeback aborted on title-slug ≠ frontmatter-slug):** `applyRoadmapDiff`
    addresses each shard by `slugifyFeatureName(feature.name)`, but a shard's real file
    identity is its frontmatter `slug` — frequently a hand-shortened / length-truncated
    form of the title. For rows where the two diverge, the writeback ENOENT'd and aborted
    the _entire_ batch, dropping every external-ID backfill and the `last_synced` stamp,
    and (worst case) re-creating a duplicate tracker issue on the next run. `ShardStore`
    now resolves the real shard by name-slug when the direct path misses, so `patchFeature`
    / `removeFeature` address the correct file without aborting.
  - **#1037 (`last_synced` never stamped on success):** `fullSync` never wrote
    `last_synced` on a clean apply — `applyRoadmapDiff`'s frontmatter branch only fires
    when before/after frontmatter differ (never here) and is a no-op in sharded mode — so
    `_meta.md` drifted arbitrarily stale even with zero errors. Added a `stampLastSynced`
    store operation (writes `_meta.md` in sharded mode, the aggregate frontmatter in
    monolith mode) and `fullSync` now stamps it on every successful non-dry-run writeback.

- 97ddd1c: Stop the CWE-798 secret detector flagging command-substitution values as
  hardcoded secrets.

  The reference-vs-literal guard already suppressed variable references
  (`$NAME`, `${NAME}`, `${NAME:-default}`) and CI expressions
  (`${{ secrets.X }}`). It still flagged a quoted **command substitution**, whose
  value is produced by running a command at runtime rather than embedded in
  source, e.g. `GH_TOKEN="$(gh auth token)"` or the backtick form. That fired a
  blocking `critical` on the ordinary, shellcheck-clean way to pass a token to a
  subcommand in a CI workflow.

  `isReferenceOnlySecretValue` now strips single-level `$( ... )` and backtick
  `` ` ... ` `` substitutions before its literal-residue check, so both the
  heuristic review-tier detector and the deterministic `SEC-SEC-*` rules stop
  mis-firing. Genuine literals — including a command substitution mixed with a
  literal suffix (`"$(id)-sk-live-..."`) and nested substitutions — are still
  detected.

- 817e40c: Extract secret values to the matching close quote, so shell env plumbing stops
  reporting as a hardcoded secret.

  The reference-vs-literal guard added for the `${{ secrets.X }}` false positive
  works, but the value handed to it was truncated. Both extractors used a
  character class excluding _both_ quote types — `["']([^"']{8,})` in the
  review-tier detector and `['"]([^'"]*)['"]` in `extractQuotedSecretValue` — and
  neither understood backslash escapes, so any value containing an inner quote
  came back as a fragment:

  ```sh
  GITHUB_TOKEN="$(sed -n 's/^GITHUB_TOKEN=//p' .env)"   # -> $(sed -n
  GITHUB_TOKEN="${GITHUB_TOKEN#\"}"                     # -> ${GITHUB_TOKEN#\
  ```

  Neither fragment parses as a command substitution or a brace expansion, so
  `isReferenceOnlySecretValue` saw literal residue and reported `critical`. Only
  values with no inner quote (`"${TOKEN:-}"`) were suppressed correctly — which is
  why the workflow-YAML class looked fixed while the shell class was not.

  Extraction is now quote-type aware and escape aware, so the value runs to the
  matching close quote. The closing quote stays optional in the review-tier
  pattern, so an unterminated string is still scanned rather than skipped.

  Verified against a real `.husky/pre-push`: 5 findings → 0. Literal secrets still
  fire, including a literal containing an escaped quote.

  Refs Capillary/capwell#1372, Capillary/capwell#1216.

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

- d3e725d: Stop the security review flagging secret **references** as hardcoded secrets.

  Both the deterministic secret rules (`SEC-SEC-*`) and the heuristic review-tier
  secret detector match assignment shapes like `TOKEN="..."`. When the right-hand
  side is a variable or expression reference rather than a literal, nothing is
  embedded in source — the real value is resolved at runtime — so a
  "Hardcoded secret or API key detected" finding there is a false positive.

  The detectors now extract the matched value and suppress the finding when it is
  composed solely of references:
  - shell/env variables: `$NAME`, `${NAME}`, `${NAME:-default}`
  - CI expressions: `${{ secrets.X }}`, `${{ env.X }}`, `${{ vars.X }}`, and any
    `${{ ... }}`

  This mis-fired on essentially every pull request touching a CI workflow file
  (e.g. `GH_TOKEN="$AUTOAPPROVE_PAT"`, `TOKEN: "${{ secrets.FOO }}"`), and in
  floor-only review mode it produced a blocking request-changes verdict. Genuine
  hardcoded literals — including values with a variable-only prefix such as
  `"${PREFIX}sk-live-..."` — are still detected. The shared reference check lives
  in `security/secret-reference.ts` so both detection tiers benefit.

- 5a454d5: Make the architecture baseline file (`.harness/arch/baselines.json`) a pure
  function of its metrics, eliminating spurious merge-conflict churn.

  `ArchBaselineManager.update` now preserves the `updatedAt`/`updatedFrom` stamps
  when a refresh does not actually change any metric, and `capture` sorts each
  category's `violationIds`. A no-op regeneration therefore produces a
  byte-identical file, so a PR that moves no metric never touches the baseline —
  and no longer conflicts with `main` on every merge. (The `merge=ours` git
  attribute only resolves this file for _local_ merges; GitHub's server-side merge
  cannot run a custom driver, so any diff here surfaces as a conflict there.)
  Genuine metric changes still bump the stamps and update the values as before.

- c9076aa: Fix STRENGTH-005 (`tier-default`) false positive in toolkit mode.

  The toolkit-mode detector matched any line where `basic` merely co-occurred with
  `default`/`recommend`, so after the init skill began recommending
  `load-bearing-minimum` as the default (with `basic` offered as an explicit
  opt-down), the audit falsely reported that the init skill "recommends the `basic`
  tier by default" — the opposite of the truth.

  The regex now fires only when `basic` sits adjacent (within ~40 non-newline
  characters, in either direction) to a `default`/`recommend` token, so a line that
  names `basic` as an opt-down far from the recommendation no longer trips the rule
  while a genuine "defaults to basic" still does. The init skill's wording is also
  adjusted so `basic` and `default`/`recommend` no longer share a line, giving the
  fix defense in depth. A regression test pins both the real-world opt-down phrasing
  (must not fire) and a literal default-to-basic line (must fire).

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

## 0.39.0

### Minor Changes

- 931cca0: feat(review): enforce finding-integrity invariants at the emission seam (#984)

  `harness review-ci`'s floor tier emitted a `critical` / `domain: security` /
  `CWE-89` finding whose entire evidence was a file-length measurement, blocking a
  PR on a fabricated SQL injection. Two structural invariants now run at the single
  aggregation point (pipeline Phase 5.75, plus a matching pass over LLM-tier
  findings in the CI orchestrator) rather than inside each agent:
  1. **Evidence/class consistency** — a finding claiming a vulnerability class (a
     `cweId`, an `owaspCategory`, or `domain: 'security'` at `critical`) must carry
     evidence consistent with that class. Each class declares what its evidence
     must minimally reference (CWE-89 needs a query shape, not a line count).
     Failures are **downgraded to `suggestion`** with the mismatch recorded on the
     finding — never silently dropped, so a real vulnerability described in unusual
     language survives. Configurable to `drop` via
     `findingIntegrity.onEvidenceMismatch`.
  2. **Confidence reconciliation** — `confidence` may not exceed the ceiling implied
     by `validatedBy` (heuristic caps at `medium`) and `trustScore`. Severity is
     untouched by default, so detection is not weakened; the stricter
     "no heuristic criticals" rule is opt-in via
     `findingIntegrity.capHeuristicSeverity`.

  Both surfaces report a **denominator**: `integrityReport.examined` plus the
  per-invariant counts, and `abstained: true` when the layer examined nothing — an
  empty run can no longer read as verification.

  `deduplicateFindings` now carries `integrityViolations` through a merge; it
  previously rebuilt findings field-by-field and would have dropped the audit
  trail.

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

- bc96342: fix(review): stop the security floor tier emitting fabricated criticals (#984)

  The no-LLM security floor was reporting blocking `critical` findings for strings
  that cannot reach any sink. Three false-positive classes, all observed on real PRs:
  - **Prose using a SQL keyword as an English word.** A `commander` help string —
    `'never create a ticket for a row lacking an externalId … ' +` — was reported
    as critical CWE-89 because "create" whole-word-matches `CREATE` and the
    literal is followed by `+`. Same class as issue #657, whose string-boundary
    fix was necessary but not sufficient.
  - **Test fixtures.** A test proving a detector fires must contain the vulnerable
    shape as data, so any PR touching a security test self-flagged.
  - **Comment bodies.** A JSDoc documenting the shape a rule detects necessarily
    contains it; the rule's own JSDoc was reported as a critical CWE-89.

  The fixes:
  - **SQL: ordered statement shapes.** A statement keyword alone is not evidence
    of SQL. The pattern now requires an ordered shape (`SELECT … FROM`,
    `INSERT INTO`, `UPDATE … SET`, `DELETE FROM`, `CREATE/ALTER/DROP TABLE`,
    `UNION SELECT`) inside a concatenated string literal or an interpolated
    template literal. The vocabulary deliberately mirrors `SQL_QUERY_SHAPE` in
    `finding-integrity.ts`, so nothing the floor emits is downgraded by the
    Phase 5.75 integrity invariant (#989) — one definition of "looks like SQL",
    not two. The template alternative does not require a closing backtick, so the
    opening line of a multi-line template query still fires.
  - **Comment-only lines are skipped; comment PREFIXES are not.** `/**/ eval(x)`,
    `*/ eval(x)`, and generator members (`*run() { … }`) execute and are scanned;
    a trailing `//` comment is stripped without truncating at a URL's `://`.
  - **Guards are code-scoped.** Test-file markers (`.test.`, `.spec.`, …) and JS
    comment syntax apply only to files with code extensions, so `.env.test.local`
    and a key in a Markdown bullet are still scanned. The secrets detector keeps
    its deliberately wider file scope.

  Known, test-pinned limitations (a heuristic floor, not a proof of absence): a
  SQL shape split across concatenated literals or lines does not fire (loosening
  to line level would resurrect the prose class), nested quotes are not spanned
  (pre-existing), and a bare clause fragment (`` `WHERE id = ${id}` ``) no longer
  fires. The LLM review tier above the floor covers those shapes.

  50 tests pin both directions — every guard has a must-fire case proving it
  cannot over-suppress, plus a cross-layer test asserting detector output
  survives `enforceFindingIntegrity` undowngraded.

- 0f2ab19: fix(harness-strength): STRENGTH-003 resolves a variable skip list (`--skip "$SKIP"`)

  The skip-list auditor matched only a literal `--skip a,b,c`, so a hook using the drift-free
  `SKIP="a,b,c"` + `--skip "$SKIP"` single-source form went unaudited — silencing the review-time
  signal that flags a growing/hollow local gate. The matcher now captures quoted/bare/variable
  tokens and, for a `$VAR`/`${VAR}` reference, resolves the matching `VAR="a,b,c"` assignment in
  the same file (unresolvable → skipped gracefully). Literal-match path unchanged.

- Updated dependencies [0f64b7d]
- Updated dependencies [21325cf]
- Updated dependencies [0921ca1]
  - @harness-engineering/types@0.26.0
  - @harness-engineering/graph@0.11.12

## 0.38.1

### Patch Changes

- Updated dependencies [bb4de5e]
  - @harness-engineering/types@0.25.0
  - @harness-engineering/graph@0.11.11

## 0.38.0

### Minor Changes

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

### Patch Changes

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

- d965516: Tighten the review division-by-zero heuristic so it no longer flags
  path-like slashes. The detector matched any `x/y`, so a scoped-package
  import (`@harness-engineering/types`) read as a division — reddening the
  floor-only (no-LLM) required-review tier on essentially every code PR.
  It now skips `import`/`export` lines, comment/URL slashes, and requires a
  real spaced division shape (`a / b`) with a variable/paren divisor — which
  is how division always appears in a prettier-formatted codebase. Real
  division is still detected; scoped imports and paths are not.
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

- 7d05321: fix(entropy): stop the doc-drift detector flooding docs-heavy repos with false positives (#816)

  `harness cleanup --type drift` (and the `detect-doc-drift` skill) treated every
  backtick-quoted markdown token as a reference to a top-level TypeScript export,
  producing ~100% false positives on prose- and spec-heavy repos — 36,697
  findings on this repo alone, essentially all noise, which buried real drift and
  made the `harness-docs-pipeline` DETECT phase unusable.

  Reference extraction and resolution are now discriminating:
  - **Extraction requires a code signal.** A backtick token is only kept when its
    base identifier segment carries a structural marker (uppercase, digit, or
    underscore) or it is written as a call (`foo()`). Bare prose words (`done`,
    `local`, `grep`) and lowercase-headed code-example fragments (`db.query`,
    `hooks.afterCreate`) are dropped. The non-TS source-file extension list is
    expanded (`.py`, `.rs`, `.go`, …) so cited files from other languages are not
    mistaken for symbols. This stays language-agnostic: `snake_case` and
    `SCREAMING_SNAKE` tokens are kept because they are real symbols in
    Python/Rust/Go.
  - **Change specs are forward-looking.** `docs/changes/**` (proposals and phase
    plans that describe proposed/illustrative code) join
    `docs/architecture|decisions|proposals|adr` in the default forward-looking
    suppression set.
  - **Dotted references resolve by their head.** `User.email` is validated
    against `User` (the only symbol the export map actually tracks) instead of the
    full dotted path, so genuine member accesses are no longer flagged.
  - **Convention suppression is language-aware.** `snake_case` / `SCREAMING_SNAKE`
    doc tokens are suppressed only when the codebase exports nothing of that
    convention — a TS project (no snake_case exports) stops flagging MCP tool
    names and config keys, while a Python/Rust/Go project keeps flagging genuinely
    removed snake_case symbols.

  On this repo the detector drops from 36,697 to ~2,600 findings (94% fewer
  api-signature findings) with zero regressions to the existing #492 and #723
  multi-language coverage. The residual (camelCase parameter names, env vars,
  broken links) is the class that only graph `documents`-edge detection can fully
  resolve, tracked separately.

- bad5b81: fix(review): SQL_CONCAT_PATTERN no longer flags prose as CWE-89 (#657)

  The security floor reviewer's `SQL_CONCAT_PATTERN` matched a bare SQL keyword
  followed anywhere on the line by `+ <word>`, so arithmetic-style prose such as
  the markdown heading `UPDATE (medium + large tiers)` fired a `critical` CWE-89
  "SQL injection" finding. Because `required-review` blocks on `critical` and the
  floor tier runs without LLM adjudication when no `ANTHROPIC_API_KEY` is present,
  a single prose false positive hard-blocked unrelated PRs (hit PR #656).

  The pattern now requires the SQL keyword to live **inside a quoted string
  literal or template literal** that is actually concatenated (`… " + userId`) or
  interpolated (`` `SELECT … ${userId}` ``) — the genuine injection shape. Prose
  keyword-plus-`+` no longer matches, while genuine
  `db.query("SELECT * FROM users WHERE id = " + userId)` still flags CWE-89. As a
  bonus the template-literal alternative now also catches a keyword that precedes
  its `${…}` interpolation (previously only keyword-after-interpolation matched).

- 5038b56: The review bug-detection heuristics (division-by-zero, empty-catch) now only
  scan code files. They read raw lines and match code patterns, so running them
  on non-code files produced false positives — most notably a `/` in a scoped
  package name inside a Markdown changeset (`@scope/pkg`) read as a division,
  flagging every publishable PR's changeset as "potential division by zero" in
  the floor-only (no-LLM) review tier. Gated both detectors to
  `.ts/.tsx/.js/.jsx/.mjs/.cjs/.mts/.cts` via an `isCodeFile` check.
- e203b5e: Sharpen the floor-tier review heuristics so they stop firing on benign code
  and docs (they were reddening the required-review gate on ordinary PRs):
  - **SQL injection**: match SQL keywords as whole words, so prose like
    `was updated` / `files created` in a log line or template literal no longer
    reads as an `UPDATE`/`CREATE` query; and skip non-code files (a Markdown
    table with the word "updated" was flagged as SQL injection).
  - **Division-by-zero**: only flag a lowercase variable (or parenthesised)
    divisor — a SCREAMING_CASE constant (`/ DAY_MS`) or numeric literal cannot
    be zero at runtime.

  Real SQL concatenation and real variable division are still detected.

- dc3c932: fix(roadmap): stop `manage_roadmap` write actions from destructively re-serializing a hand-authored monolith (#839)

  In single-file mode, every `manage_roadmap` write (`promote`, `add`, `update`,
  etc.) persisted through `MonolithStore.write()`, which unconditionally
  re-serializes the whole `docs/roadmap.md` from a model that captures only a fixed
  set of single-line fields. Any hand-authored content the model does not model was
  silently discarded on the round-trip: multi-line `- **Summary:**` bodies
  truncated to their first line, `- **Issue:**` links dropped, `>` blockquote
  intros and HTML comments deleted. On a ~1100-line hand-maintained roadmap this
  lost ~957 lines.

  `MonolithStore.write()` now refuses rather than destroys: before overwriting it
  scans the on-disk file with a new `findUnpreservedLines` guard and returns a
  `write-failed` error (never writing) when the file carries content a whole-file
  rewrite would drop, pointing the user to shard the roadmap (`docs/roadmap.d/`,
  which does surgical per-row writes) or remove the unmodeled content. Cosmetic
  normalizations the serializer legitimately makes — canonicalizing the H1 title to
  `# Roadmap`, stripping `Milestone:`/`Feature:` heading prefixes, and bumping
  frontmatter timestamps — are tolerated, so canonically-formatted and real-world
  roadmaps still write normally. The sharded backend and aggregate regeneration are
  unaffected; the guard is single-file-only.

- bd850a8: chore(security): suppress self-referential SEC-\* scanner false positives

  Reword comment-only false positives and add inline `harness-ignore`
  suppressions for the security scanner's own definitional patterns
  (`injection-patterns.ts`) and the anti-bypass hooks that necessarily name the
  flags they block. Comment/suppression-only — no runtime behavior change.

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

## 0.37.1

### Patch Changes

- Updated dependencies [ef62251]
  - @harness-engineering/types@0.23.0
  - @harness-engineering/graph@0.11.9

## 0.37.0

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

## 0.36.0

### Minor Changes

- d8df71d: AMR single-agent quality escalation is now live (completes ADR 0069). The
  escalation mechanism + seam were already complete; this adds the _sound_
  quality-verdict source that was missing: a **baseline-relative** security scan of
  the diff a single-agent dispatch introduced.

  On a normal single-agent exit, when AMR is active, the orchestrator scans only the
  **added lines** of the agent's changes (working-tree diff vs the merge-base of the
  worktree and the base ref, so a base branch that advanced mid-dispatch never
  attributes other merges to the agent; the seeded handoff overlay is excluded). A
  **new error-severity** security finding on an added line → `quality-fail`, which
  climbs the coherence unit's escalation floor. This is sound (not approximate)
  because every security rule is single-line, so per-added-line matching yields
  exactly the findings the agent introduced — pre-existing patterns never count.

  Success stays escalation-neutral (never a premature `quality-pass`, per ADR 0069).
  Fully guarded — any git/scan error degrades to neutral, never breaking completion —
  and a **no-op when AMR is off** (dispatch stays byte-identical). Staged workflows
  already escalate on their per-stage gate; this is the single-agent equivalent.

  Adds `WorkspaceManager.getIntroducedDiff` and `SecurityScanner.scanFileContent`
  (fileGlob-aware in-memory scanning).

### Patch Changes

- Updated dependencies [681e173]
- Updated dependencies [f004f04]
- Updated dependencies [ec649e6]
- Updated dependencies [abbaa89]
- Updated dependencies [ea36b3c]
- Updated dependencies [787e033]
- Updated dependencies [0c8e2ac]
  - @harness-engineering/types@0.21.0
  - @harness-engineering/graph@0.11.7

## 0.35.0

### Minor Changes

- 7527285: Add the `harness:rollback` post-ship revert primitive (roadmap #533). When a merged PR crosses a tracked signal threshold, the engine classifies revert-readiness (clean in-memory `git merge-tree` revert + no dependent later merge) and opens a full-context revert PR — **propose-only in v1; it never auto-merges** (ADR 0063). Adds `classifyRevert`/`RollbackDecision` to core, the `harness rollback evaluate` and `harness rollback sweep` CLI commands, the propose-only `rollback-propose.yml` workflow, a `rollback` config block, and a flag-gated dark eval arm (activates once outcome-eval runs post-merge, #31).

### Patch Changes

- Updated dependencies [db24d89]
- Updated dependencies [eb8435f]
- Updated dependencies [be3c714]
  - @harness-engineering/types@0.20.0
  - @harness-engineering/graph@0.11.6

## 0.34.1

### Patch Changes

- Updated dependencies [bae23ad]
  - @harness-engineering/types@0.19.0
  - @harness-engineering/graph@0.11.5

## 0.34.0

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
  - @harness-engineering/types@0.18.0
  - @harness-engineering/graph@0.11.4

## 0.33.0

### Minor Changes

- fc0220f: feat(adoption): add `harness:catalog-retrospective` skill and `harness adoption retrospective` command. Reads `.harness/metrics/adoption.jsonl` and reports top-invoked, top-failing, and abandoned-mid-workflow skills, flags ever-invoked stale skills, and surfaces catalog telemetry coverage, writing a dated report to `docs/retrospectives/<date>.md`. Core adds `getCatalogRetrospectiveReport` / `renderRetrospectiveMarkdown` / `isAbandonedMidWorkflow`.
- 3d772e9: Standardize parallel execution as an automatic part of the build loop. Adds a `PlanTask.dependsOn` schema (`@harness-engineering/types`), a `planParallelization` planner in `@harness-engineering/core` that composes the existing `findParallelGroups` wave-grouper and `predict_conflicts` into a `ParallelizationPlan` (dependency-DAG waves with risk-tiered firing — `auto-dispatch`/`confirm`/`serialize` — a cross-bucket ordering cap, and deterministic narration), and a `plan_parallelization` MCP tool (`@harness-engineering/cli`). The autopilot/execution/planning/parallel-agents skills now consume it to dispatch sound parallel waves without being asked, announce-and-proceed for clean waves and pausing only for genuinely uncertain ones. See ADRs 0056 (risk-tiered non-blocking dispatch) and 0057 (dependsOn plan-task schema).

### Patch Changes

- Updated dependencies [3d772e9]
  - @harness-engineering/types@0.17.0
  - @harness-engineering/graph@0.11.3

## 0.32.1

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

## 0.32.0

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

- 09524aa: Reconcile health-snapshot `passed` flags with active signals (#528). A captured snapshot could report a check as `passed: true` while `signals[]` listed a contradicting problem, so the harness's own self-model — consumed by skill dispatch, recommendation, and insights — reported false-green.

  `core` gains a canonical `health-signals` contract: a single `SIGNAL_REGISTRY` from which `CHECK_SIGNAL_MAP`, `SIGNAL_CATEGORY_MAP`, `SignalName`, and `HEALTH_SIGNAL_NAMES` are all derived, plus a pure `reconcilePassed` (conjunction, monotonic toward fail). `cli` wires `reconcilePassed` into `captureHealthSnapshot` so a check's `passed` can no longer be `true` against an active contradicting signal, and unifies `HEALTH_SIGNALS`/`SIGNAL_CATEGORIES` onto the registry. The `strength-007` strength rule now consumes the derived map, closing a silent entropy/deps/docs false-negative.

  Behavior change: health snapshots and the dispatch/recommendation output they feed will now surface failures that were previously hidden behind false-green flags.

- c68b780: Add a `linear` roadmap tracker kind — a `LinearTrackerAdapter` implementing the full `RoadmapTrackerClient` interface over Linear's GraphQL API, wired into `createTrackerClient({ kind: 'linear', teamId, token })` (falls back to `LINEAR_API_KEY`). This builds on the standalone Linear GraphQL client added earlier; the adapter ships its own transport because `core` cannot depend on `orchestrator`.

  Mapping: `externalId` is `linear:<issue-uuid>`; `status` maps via Linear's fixed workflow-state **type** enum (`backlog|unstarted|started|completed`) rather than team-defined state names; `spec`/`plans`/`blockedBy`/`priority`/`milestone`/`summary` round-trip through the shared `<!-- harness-meta -->` body block (same encoding as the GitHub adapter); priority maps P0–P3 ↔ Linear 1–4; history events are stored as marked issue comments. Writes resolve the team's workflow states and assignee user ids on demand, and `update` supports optimistic-concurrency via `ifMatch` (→ `ConflictError`).

  ⚠️ **Best-effort, not yet validated against a live Linear workspace.** Query/mutation shapes follow Linear's documented schema and the mapping is unit-tested with a mocked transport, but field-level behavior (custom workflow states, priority semantics, user resolution) should be verified against a real workspace before production use. `blocked`/`needs-human` statuses have no native Linear state type and are treated as `started` on write.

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

### Patch Changes

- 645f21e: Wire the `pulse.qualityScoring` runtime path, which was accepted in config but silently ignored (a `TODO(phase-4.5)` no-op in the orchestrator). When `qualityScoring` is enabled and `qualityDimension` is set, `runPulse` now aggregates that dimension's distribution across every successfully-queried source into a `QualitySummary` (`dimension`, merged bucket→count `distribution`, `total`, contributing `sources`) on the orchestrator result, and the pulse report adds a `quality[<dimension>]: <total> sampled across <n> source(s)` headline. When no source reports the dimension the summary is empty (`total: 0, sources: 0`) rather than crashing. The aggregation deliberately surfaces what the data says about the dimension without imposing a good/bad verdict — the consuming skill or human interprets the distribution. When `qualityScoring` is off, behavior is unchanged (`quality` is absent). Exposes `computeQuality` and the `QualitySummary` type.
- Updated dependencies [4df8934]
- Updated dependencies [863df8f]
  - @harness-engineering/types@0.16.2
  - @harness-engineering/graph@0.11.2

## 0.31.0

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

## 0.30.1

### Patch Changes

- Updated dependencies [8e8e7c1]
  - @harness-engineering/types@0.16.1
  - @harness-engineering/graph@0.11.1

## 0.30.0

### Minor Changes

- 8128981: Add `harness:audit-harness-strength` — a self-audit skill + `harness check-harness-strength` command that mechanically audits a project's own harness setup against the seven v5.0 failure patterns and reports a 0–100 strength score, a tier (`solid`/`at-risk`/`theatre`), and per-pattern remediation.
  - New `packages/core/src/harness-strength/` module: `HarnessStrengthAuditor` over a 7-rule registry (`StrengthRule` with an optional `evaluable?()` so absent input is never a false pass), a once-built `ProjectContext` (config, hooks resolved from `.husky/`/`.claude/hooks/`/`.harness/hooks/` + settings.json, workflows, health snapshot, and toolkit-mode templates/init-skill), and a pure deterministic `rollupScore`. Findings carry severity applied by the auditor (config-overridable via `audit.harnessStrength.severities`); `finding.file` is always root-relative.
  - Detects STRENGTH-001..007: non-blocking hooks, pre-commit auto-baseline-on-regression, oversized `--skip` lists, empty `architecture.thresholds`, lowest-tier defaults, PAT-gated auto-approve without independent review (incl. commands inside `run:` blocks), and `passed:true` health-snapshot entries that contradict active signals.
  - New `harness check-harness-strength` command (`@harness-engineering/cli`) mirroring `check-security`: `--mode adopter|toolkit` (auto-detects toolkit), `--severity`, `--report-only`, and `--json` (raw `AuditResult` for downstream dashboard/health-snapshot consumers). Gates non-zero on surviving error-severity findings unless `--report-only`.
  - Ships the rigid `harness:audit-harness-strength` skill (4 platforms) that orchestrates the command rather than re-grepping configs. ADR 0039 documents the decision that self-audit skills must be mechanically enforced, not prose.

- d11e2e6: Add roadmap maintenance: health checks, grooming, an `Intake` lane, and a split archive.

  Encodes one principle in code — **a milestone is a theme, a status is a lifecycle stage** — so the roadmap stays tidy over time instead of decaying into an undifferentiated backlog dump.
  - **`@harness-engineering/core`** gains `packages/core/src/roadmap/health.ts`: `checkRoadmapHealth` (read-only diagnostics — RMH001 done-outside-archive, RMH002 unactionable `planned` rows with no spec & no plan, RMH003 lifecycle catch-all milestones `[error]`, RMH004 oversized active milestones) and `groomRoadmap` (pure transform: demote unactionable `planned` to `backlog`, lift `done` features out for archival). The not-found create path in `promoteFeature` now lands new rows in an **`Intake`** lane instead of recreating a `Current Work` catch-all.
  - **`@harness-engineering/cli`** wires `checkRoadmapHealth` into `harness validate` as a `roadmapHealth` check (RMH003 fails validation; others are warnings), and adds a `groom` action to the `manage_roadmap` MCP tool that demotes unactionable `planned` rows and moves completed features into `docs/roadmap-archive.md` under a `Shipped` milestone, keeping the orchestrator's parsed `docs/roadmap.md` lean.
  - The `harness-roadmap` skill documents a `--groom` mode.
  - The `initialize-harness-project` skill now seeds the deferred "Set up design system" entry under the `Intake` lane instead of a `Current Work` catch-all, so freshly-initialized projects start tidy and pass the `roadmapHealth` guard.

- 07c399b: Add `manage_roadmap` action `promote` and the `promoteFeature` core function for the brainstorm-driven roadmap loop (sub-project 1 of 4).

  `promoteFeature` (exported from `@harness-engineering/core`) is a pure, IO-free state-transition over `(Roadmap, { feature, spec, summary? }) → { result, nextRoadmap }`. It advances an existing backlog row to `planned` and links its spec in place — instead of appending a duplicate `planned` row — applying a state-conditional rule set: `backlog → planned`; `planned`/`blocked`/`needs-human` update the spec link while preserving status; `in-progress` and `done` refuse; a genuine lookup miss creates a new `planned` row under "Current Work" (`transitioned: 'created'`, matching the legacy `add` behavior the action replaced), while a probable typo of an existing heading instead returns `not-found` with Levenshtein-ranked `closestMatches`; same-name rows across milestones return `ambiguous` with milestone-qualified matches. A non-`backlog` row already linked to the same spec is an idempotent `noop`. A human-authored summary and the `Plan`/`Assignee`/`Priority`/`External-ID`/`Blockers`/`Milestone` fields are never overwritten. The per-row decision is exposed as `decidePromotionForRow` so the file-less handler shares the same rules.

  The `manage_roadmap` MCP tool (`@harness-engineering/cli`) gains `action: 'promote'` (inputs `feature`, `spec`, optional `summary`), wired in both file-backed and file-less modes, returning the structured `RoadmapPromoteResult` envelope. `harness-brainstorming` Phase 4 now calls `promote` instead of `add` and commits `proposal.md`, `SKILLS.md`, and `roadmap.md` together so the promotion is atomic with the spec. See ADRs 0042 (structured envelopes) and 0043 (rules-in-core).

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

- 4b2f910: Harden the CI review verdict trust boundary (Phase 1 code-review fixes, ahead of the live local provider in Phase 2).
  - **Validate-then-derive:** all five verdict parsers (claude, codex, antigravity, gemini, local) now schema-validate raw findings FIRST via a shared `buildCiReviewVerdict` helper, then DERIVE `blockingFindings` (severity `critical`) and `exitCode` from the validated findings — instead of computing them from an unchecked `as CiReviewVerdict['findings']` cast before validation.
  - **Schema invariants:** `CiReviewVerdictSchema` gained a `superRefine` enforcing (a) every `blockingFindings` entry is present in `findings` (by id, else deep-equal) and equals exactly the critical-severity findings, (b) every blocking finding is `critical`, and (c) assessment/exitCode/blockingFindings consistency (non-empty blockers => `request-changes` + non-zero exit; `request-changes` => non-zero exit; otherwise exit 0).
  - **Domain contract:** the finding `domain` is tightened from `z.string().min(1)` to a zod enum mirroring the core `ReviewDomain` union, pinned with a compile-time sync assertion. Producers must emit valid `ReviewDomain` values at the CI boundary.

## 0.29.0

### Minor Changes

- 7353b60: Add review depth calibration + adversarial / framework-aware reviewers to `harness-code-review`. New `Phase 3.5: CALIBRATE DEPTH` selects Quick / Standard / Deep from diff size and a canonical risk-keyword list, then dispatches three conditional subagents alongside the existing 4 base agents:
  - `adversarial` — assumption violations, composition failures, abuse cases (and at Deep, cascade chains)
  - `typescript-strict` — type holes that disable the checker, refactor regression, complexity growth
  - `frontend-races` — lifecycle cleanup gaps, hook timing, concurrent interactions, stale-response races

  `ReviewFinding` gains two optional additive fields: `subagent` (which subagent produced it) and a widened `confidence` union that accepts both the legacy `'high'|'medium'|'low'` and new numeric anchors `25|50|75|100`. Phase 6 dedup uses confidence as a tiebreaker when severity ties. New `--depth quick|standard|deep` CLI/MCP flag overrides calibration. Reference files: `references/confidence-rubric.md`, `references/risk-keywords.md`. ADR-0034.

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

### Patch Changes

- c17ad8b: Reduce `harness cleanup --type drift` false positives on ADR-heavy projects (chat-492):
  - Inline-reference extractor now rejects BCP-47 locale codes (`vi`, `cs`, `pt-BR`, `zh-Hant-CN`) and file-name backticks (`AGENTS.md`, `harness.config.json`, `.gitignore`) so they no longer surface as "symbol not found" drift.
  - API-signature drift detection skips refs inside forward-looking docs by default: `docs/architecture/`, `docs/decisions/`, `docs/proposals/`, `docs/adr/`. These describe intended future code and shouldn't drift-check against the current codebase. Configurable via `DriftConfig.forwardLookingPaths`.
  - Markdown link parser splits `file.md#anchor` before the file-existence check, eliminating false-positive structure drift on anchor links. When the file exists, the anchor is validated against the target file's GFM-slugged headings — surfacing as `link-anchor` context with `medium` confidence so real typos (e.g. em-dash slug mistakes) still get caught.

- Updated dependencies [99b5cbf]
- Updated dependencies [7c66168]
- Updated dependencies [5f9ed8c]
- Updated dependencies [318b878]
- Updated dependencies [aaefe1b]
  - @harness-engineering/graph@0.11.0
  - @harness-engineering/types@0.16.0

## 0.28.2

### Patch Changes

- 39bfd73: Fix `harness recommend` crashing with `Unexpected token 'E', "Error: Max"... is not valid JSON` on repos with very large drift reports.

  Root cause: `generateSuggestions` in `@harness-engineering/core` spread sub-arrays into `Array.push` (`suggestions.push(...subList)`), exceeding V8's argument-count limit (~65k) on a 322k-entry drift report and throwing `RangeError: Maximum call stack size exceeded`. The cli's `parseToolResult` then JSON-parsed the resulting error text and crashed the recommend pipeline.

  Core: switched spread-push to `concat` so the suggestion accumulator scales with report size. Cli: made `parseToolResult` honor `isError`, catch parse failures, warn via logger, and fall back to `{}` so a single failing sub-check degrades gracefully instead of taking the whole pipeline down. Both layers gained regression tests with revert-and-fail verified.

## 0.28.1

### Patch Changes

- bbc164f: Make harness skills and personas discoverable in Codex CLI, and fix a long-standing scanner false-positive flood.

  **@harness-engineering/cli** (minor): the Codex slash-command adapter now writes to `~/.codex/skills/<name>/SKILL.md` with the YAML frontmatter Codex's skill discovery requires; all 50 harness skills are reachable via `$harness-debugging`, `/skills`, and auto-trigger. The agent-definitions adapter emits real Codex subagent TOMLs at `~/.codex/agents/<name>.toml` (12 personas) so they appear in `/agent`. Both surfaces previously wrote dead files Codex ignored.

  **@harness-engineering/core** (patch): `SecurityScanner` now honors `// harness-ignore SEC-XXX: justification` on the line above the flagged code, matching the convention already in use across the repo. Previously only same-line annotations were recognized, so every prior-line annotation silently re-fired the suppressed rule.

  **@harness-engineering/orchestrator** / **@harness-engineering/dashboard** (patch): annotate the previously-flagged `JSON.parse` and `writeFile` sites with the explanatory `// harness-ignore` comments the scanner now reads correctly. No runtime behavior change.

  Also includes an infra fix to `.husky/pre-push` so nvm's Node takes precedence over Homebrew's on PATH (otherwise `better-sqlite3` fails to load under a newer Homebrew Node and blocks every push).

- 573c23b: Clear all 9 Tier 2 structural perf violations (`harness check-perf --structural`) in `packages/core`. Behavior-preserving refactors of `validateBranchName`, `isSanitizedResult`, `gatherDecayBlock`, `attributesToOTLP`, `OTLPExporter` constructor, `spansToOTLPJSON`, `metaToPatch`, `formatDiff`, and `metaFromFeatureFields`. Each function drops below its threshold (cyclomatic ≤ 10, nesting ≤ 4) via extract-method or destructuring-defaults; no API or wire-format changes; 2864/2864 core tests pass.
- Updated dependencies [d1c9bda]
- Updated dependencies [0eac8eb]
- Updated dependencies [dcca2ce]
  - @harness-engineering/graph@0.10.0
  - @harness-engineering/types@0.15.0

## 0.28.0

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

- Updated dependencies [4aa241f]
- Updated dependencies [c3653ff]
  - @harness-engineering/types@0.14.0

## 0.27.0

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

## 0.26.4

### Patch Changes

- 2724dfe: Tighten `INJ-REROL-003` injection regex to require an explicit override verb so plain documentation headings and YAML keys no longer trip the high-severity blocking guard.

  The previous pattern `(?:new\s+)?(?:system\s+)?(?:instruction|directive|role|persona)\s*[:=]\s*` made both leading-verb groups optional, so any colon-terminated heading containing `instruction`, `directive`, `role`, or `persona` matched at high severity. Because `INJ-REROL-*` is on the orchestrator's `BLOCKING_INJECTION_PREFIXES` list (`packages/orchestrator/src/workspace/config-scanner.ts`), the false positive blocked dispatch with no medium-severity fallback. The repo's own `AGENTS.md:416` contains `_Agent & Persona:_` as a markdown italic category heading listing skill names — copied into every workspace, this aborted every orchestrator dispatch with `Config scan blocked dispatch ... INJ-REROL-003: Injection pattern detected`.

  The pattern now requires one of `new|override|replace|set|reassign|reset|switch( to)?|update|change` before the keyword, so true overrides (`new system instruction:`, `override directive:`, `set role: admin`, `reassign persona:`) still fire high while documentation headings (`_Agent & Persona:_`, `## Instructions:`, `Directive: ship by Friday`) and YAML keys (`role: developer`) no longer match. Four negative and three positive regression tests in `packages/core/tests/security/injection-patterns.test.ts` pin the behavior.

## 0.26.3

### Patch Changes

- 1796528: `findFiles` now applies a default ignore list (`node_modules`, `dist`, `build`, `coverage`) so callers stop crawling into nested dependency trees.

  Before this fix, the shared `findFiles` helper at `packages/core/src/shared/fs-utils.ts` called glob with no ignore option, so all 40 of its callers — architecture collectors (complexity, coupling, module-size, etc.), entropy detectors, knowledge map, doc coverage, code-nav, dependency analysis — crawled into every nested `node_modules`. The most visible symptom was `harness check-arch` on a workspace that contained a standalone example (`examples/slack-echo-bridge/`) scanning the example's bundled `typescript/lib/lib.dom.d.ts` and emitting ~700 false-positive `cyclomaticComplexity`/`nestingDepth`/`functionLength` violations against TypeScript's own DOM type defs. Reproducible before the fix as `harness check-arch 2>&1 | grep -c node_modules` → 661.

  `findFiles` now passes `ignore: ['**/node_modules/**', '**/dist/**', '**/build/**', '**/coverage/**']` to glob. The exported constant `DEFAULT_FIND_FILES_IGNORE` lists them. A new optional `extraIgnore` third parameter lets callers add patterns without re-implementing the defaults; existing call sites are source-compatible.

  Three new test cases pin the behavior: defaults exclude all four directories, `extraIgnore` extends rather than replaces the defaults, and `extraIgnore` of an unrelated pattern leaves the defaults intact.

## 0.26.2

### Patch Changes

- Updated dependencies [48e0b5b]
  - @harness-engineering/types@0.12.0

## 0.26.1

### Patch Changes

- 7ae0561: Fix `harness update` reporting "All packages are up to date" while a stale background notification simultaneously printed "Update available". The post-command notification is now suppressed during the `update` subcommand (its fresh `npm view` is authoritative), and the cached check state is invalidated after a successful update so subsequent invocations don't display pre-upgrade data.

  `harness update` also now detects every `harness` binary on `PATH` (`which -a` / `where`) and warns when more than one global install is present. If the user opts in, npm-style installs are uninstalled from their respective prefixes; pnpm/yarn installs are surfaced with the exact command to run manually. This prevents the case where `npm install -g` lands in one prefix while the shell continues resolving an older binary from another prefix.

## 0.26.0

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

## 0.25.0

### Minor Changes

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

- Updated dependencies [bb7658b]
  - @harness-engineering/graph@0.9.0

## 0.24.0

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

## 0.23.8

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

## 0.23.7

### Patch Changes

- Updated dependencies
  - @harness-engineering/graph@0.8.0

## 0.23.6

### Patch Changes

- Updated dependencies [8825aee]
- Updated dependencies [8825aee]
  - @harness-engineering/types@0.11.0

## 0.23.5

### Patch Changes

- Updated dependencies [18412eb]
  - @harness-engineering/graph@0.7.1

## 0.23.4

### Patch Changes

- Updated dependencies [3bfe4e4]
  - @harness-engineering/graph@0.7.0

## 0.23.3

### Patch Changes

- Updated dependencies
  - @harness-engineering/graph@0.6.0

## 0.23.2

### Patch Changes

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

## 0.23.1

### Patch Changes

- chore: auto-generate `src/index.ts` barrel via `scripts/generate-core-barrel.mjs` with `--check` mode for CI staleness detection. New modules with `index.ts` are auto-discovered; selective exports are maintained inline in the script.

## 0.23.0

### Minor Changes

- feat(review): enhance trust scoring with graph enrichment and exported constants
- fix(telemetry): use `distinct_id` (snake_case) for PostHog batch API

  PostHog requires `distinct_id` but the code sent `distinctId` (camelCase), causing all telemetry events to be silently rejected with HTTP 400. Added identity fallbacks from `harness.config.json` name and `git config user.name`. Added `harness telemetry test` command for verifying PostHog connectivity.

### Patch Changes

- fix(ci): cross-platform CI fixes for Windows test timeouts and coverage scripts
- Updated dependencies
- Updated dependencies
  - @harness-engineering/types@0.10.0

## 0.22.0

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

## 0.21.4

### Patch Changes

- 802a1dd: Fix `search_skills` returning irrelevant results and compaction destroying skill content.
  - Index all non-internal skills regardless of tier so the router can discover Tier 1/2 skills
  - Add minimum score threshold (0.25) to filter noise from incidental substring matches
  - Fix `resultToMcpResponse` double-wrapping strings with `JSON.stringify`, which collapsed newlines and caused truncation to drop all content
  - Truncate long lines to fit budget instead of silently skipping them; cap marker cost at 50% of budget
  - Exempt 12 tools from lossy truncation (run_skill, emit_interaction, manage_state, etc.) — use structural-only compaction for tools whose output must arrive complete

## 0.21.3

### Patch Changes

- Sync VERSION constant to match package.json
- Document adoption, compaction, caching, and telemetry modules in API reference
- Updated dependencies
  - @harness-engineering/types@0.9.2

## 0.21.2

### Patch Changes

- Reduce Tier 2 structural violations and fix exactOptionalPropertyTypes errors across core modules
- Updated dependencies
- Updated dependencies
  - @harness-engineering/graph@0.4.2
  - @harness-engineering/types@0.9.1

## 0.21.1

### Patch Changes

- **Fix blocked status corruption** — `syncFromExternal` no longer overrides manually-set `blocked` status with `planned` during external sync. GitHub Issues "open" status mapped to "planned" via `reverseStatusMap`, and `STATUS_RANK` lateral equivalence (both rank 1) allowed the directional guard to pass. Added explicit `blocked → planned` guard in `syncFromExternal`.
- Reduce cyclomatic complexity in `prediction-engine` and `aggregator`
- Remove orphaned `impact-lab-generator` module
- Move misplaced `jsonl-reader.test.ts` from `src/` to `tests/`

## 0.21.0

### Minor Changes

- Fix roadmap sync mass-assignment and duplicate issue creation
  - **Remove auto-assignee from sync** — `syncToExternal` no longer auto-assigns the authenticated user to every unassigned feature. Assignment only happens through the explicit pilot workflow (`assignFeature`).
  - **Title-based dedup** — `syncToExternal` accepts pre-fetched tickets and checks for existing GitHub issues by title before creating new ones. Dedup is restricted to issues with configured labels (e.g., `harness-managed`) and prefers open issues over closed when titles collide.
  - **Dedup-linked issues get updated** — When a feature is linked to an existing issue via dedup, planning fields are synced immediately (not deferred to the next cycle).
  - **Single fetch per fullSync** — `fullSync` now calls `fetchAllTickets` once and passes the result to both `syncToExternal` and `syncFromExternal`, eliminating redundant paginated API calls.

### Patch Changes

- Updated dependencies
  - @harness-engineering/types@0.9.0 — `ExternalTicketState.title` field addition

## 0.19.0

### Minor Changes

- GitHub sync assignee support and auto-population
  - **Push assignee on create** — `createTicket` now includes `assignees` in the GitHub Issues API payload when `feature.assignee` is set.
  - **Push assignee on update** — `updateTicket` sends assignee changes (set or clear) via the `assignees` field on issue PATCH.
  - **Auto-populate assignee** — `syncToExternal` fetches the authenticated user's GitHub login via `GET /user` and sets it as the default assignee for features with no assignee. Cached per adapter instance.
  - **`getAuthenticatedUser()`** — New method on `GitHubIssuesSyncAdapter` that calls `GET /user` and returns `@login` format, cached after first call.

### Patch Changes

- Updated dependencies
  - @harness-engineering/types@0.8.0 — `TrackerSyncAdapter.getAuthenticatedUser()` interface addition

## 0.18.0

### Minor Changes

- GitHub Issues sync adapter: milestones, type labels, and rate limit handling
  - **GitHub milestones** — Roadmap milestones are now created as GitHub milestones. Issues are assigned to their corresponding milestone on both create and update. Milestones are cached per adapter instance to minimize API calls.
  - **Feature type labels** — All synced issues receive a `feature` label on create and update, enabling filtering by issue type.
  - **Milestone on update** — `TrackerSyncAdapter.updateTicket` interface extended with optional `milestone` parameter. Sync engine passes milestone name through on updates.
  - **Rate limit retry** — All API calls retry up to 5 times with exponential backoff and jitter on 403/429 responses. Respects `Retry-After` header when present.
  - **Close done issues on create** — Issues created for `done` features are automatically closed via follow-up PATCH.
  - **Configurable retry** — New `maxRetries` and `baseDelayMs` options on `GitHubAdapterOptions`.

## 0.17.0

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
  - @harness-engineering/graph@0.3.5

## 0.16.0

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
  - @harness-engineering/types@0.6.0
  - @harness-engineering/graph@0.3.4

## 0.15.0

### Minor Changes

- **Code navigation module** — AST-powered outline extraction, cross-file symbol search, and bounded unfold with tree-sitter parser cache. New `code_outline`, `code_search`, and `code_unfold` MCP tools.
- **Structured event log** — JSONL append-only event timeline with content-hash deduplication, integrated into `gather_context`.
- **Learnings enhancements** — Hash-based content deduplication for `appendLearning`, frontmatter annotations with hash and tags, progressive disclosure via `loadIndexEntries` and depth parameter, session learning promotion with `promoteSessionLearnings` and `countLearningEntries`.
- **Extended security scanner** — 18 new rules: 7 agent-config rules (SEC-AGT-001–007), 5 MCP rules (SEC-MCP-001–005), 6 secret detection rules (SEC-SEC-006–011). New `agent-config` and `mcp` security categories. `fileGlob` filtering for targeted rule application in `scanFile`.
- **Progressive disclosure in `gather_context`** — New `depth` parameter for layered context retrieval.

### Patch Changes

- Fix O(1) dedup and remove redundant I/O in events and learnings
- Fix `scanContent` docs, AGT-007 confidence, and regex precision in security scanner
- Fix promoted count and deduplicate budgeted learnings
- Add idempotency guard to `promoteSessionLearnings`
- Fix roadmap sync guard with directional protection and auto-sync
- Updated dependencies
  - @harness-engineering/types@0.5.0

## 0.14.0

### Minor Changes

- **Evidence gate for code review** — Coverage checking and uncited finding tagging in the review pipeline.
  - `tagUncitedFindings()` tags review findings lacking file:line evidence citations
  - `EvidenceCoverageReport` type with per-finding citation status
  - Coverage reporting integrated into output formatters
  - Pipeline orchestrator wired to run evidence gate after validation phase
- **Session section state management** — Read, append, status update, and archive operations for session-scoped accumulative state sections.
  - `readSessionSection()`, `appendSessionSection()`, `updateSessionSectionStatus()`
  - Session archival with date-suffixed directory move
  - Session state file and archive directory constants
  - Barrel file exports for session section and archive functions

### Patch Changes

- Fix evidence gate regex to support `@` in scoped package paths (e.g., `@org/package`)
- Fix `exactOptionalPropertyTypes` compliance in review conditional spread
- Fix cross-device session archive with copy+remove fallback
- Reduce cyclomatic complexity across check orchestrator and tool modules
- Fix CI check warnings for entry points and doc coverage
- Updated dependencies
  - @harness-engineering/types@0.4.0

## 0.13.1

### Patch Changes

- **Check orchestrator refactor** — Extracted 8 handler functions (`runValidateCheck`, `runDepsCheck`, `runDocsCheck`, `runEntropyCheck`, `runSecurityCheck`, `runPerfCheck`, `runPhaseGateCheck`, `runArchCheck`) from `runSingleCheck` switch statement, reducing cyclomatic complexity from 63 to ~10 per function.
- **VERSION constant fix** — Updated deprecated `VERSION` export from 0.11.0 to 0.13.0.
- **Cross-platform path normalization** — `path.relative()` outputs in architecture collectors, constraint validators, doc coverage, context generators, entropy detectors, and review scoper normalized to POSIX separators. New `toPosix()` helper in `fs-utils`.
- **`fs-utils` enhancement** — Added `toPosix()` for consistent cross-platform path separators.

## 0.13.0

### Minor Changes

- Efficient Context Pipeline: session-scoped state, token-budgeted learnings, session summaries, and learnings pruning
  - **Session-scoped state**: All state files (state.json, handoff.json, learnings.md, failures.md) can now be scoped to a session directory under `.harness/sessions/<slug>/`, enabling parallel Claude Code windows without conflicts
  - **Session resolver**: `resolveSessionDir()` and `updateSessionIndex()` for session directory management with path traversal protection
  - **Token-budgeted learnings**: `loadBudgetedLearnings()` with two-tier loading (session first, global second), recency sorting, relevance scoring, and configurable token budget
  - **Session summaries**: `writeSessionSummary()`, `loadSessionSummary()`, `listActiveSessions()` for lightweight cold-start context (~200 tokens)
  - **Learnings pruning**: `analyzeLearningPatterns()` groups entries by skill/outcome tags, `pruneLearnings()` archives old entries to `.harness/learnings-archive/{YYYY-MM}.md` keeping 20 most recent, `archiveLearnings()` for manual archival
  - **Roadmap parser fix**: Parser now accepts both `### Feature: X` and `### X` format, serializer outputs format matching actual roadmap files
  - All core state functions (`loadState`, `saveState`, `appendLearning`, `loadRelevantLearnings`, `appendFailure`, `loadFailures`, `saveHandoff`, `loadHandoff`) accept optional `session` parameter
  - `gather_context` threads session parameter to all core calls

### Patch Changes

- Fix circular dependency in entropy types module
- Fix `estimateTokens` usage in budget enforcement loop

## 0.12.0

### Minor Changes

- Add constraint sharing support and blueprint fixes
  - `removeContributions` function for lockfile-driven rule removal during constraint uninstall
  - Export `removeContributions` from sharing module index
  - Fix blueprint quiz generation that failed with mock LLM service
  - Fix content-pipeline test imports

## 0.11.0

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
  - @harness-engineering/types@0.3.0
  - @harness-engineering/graph@0.3.2

## 0.10.1

### Patch Changes

- Invalidate state cache on write to prevent stale hits in CI

## 0.10.0

### Minor Changes

- **GraphStore singleton cache** with mtime-based invalidation and pending-promise dedup for concurrent access (LRU cap: 8 entries)
- **Learnings/failures index cache** with mtime invalidation and LRU eviction in state-manager
- **Parallelized CI checks** — `check-orchestrator` runs validate first, then 6 remaining checks via `Promise.all`
- **Parallelized mechanical checks** — docs and security checks run in parallel with explicit findings-merge pattern

### Patch Changes

- Resolve stale `VERSION` constant (was `0.8.0`, should be `1.8.1`) causing incorrect update notifications
- Deprecate core `VERSION` export — consumers should read from `@harness-engineering/cli/package.json`

## 0.9.0

### Minor Changes

- **Review pipeline** — full 7-phase code review system
  - Mechanical checks with `runMechanicalChecks()` and `ExclusionSet` for file+line range matching
  - Context scoping with graph-aware and heuristic fallback change-type detection
  - Fan-out orchestrator with parallel agent dispatch (architecture, security, bug detection, compliance agents)
  - `ReviewFinding`, `ModelTierConfig`, and `ReviewAgentDescriptor` types
  - Validation and deduplication phases with security field preservation
  - Model tier resolver with provider defaults via `resolveModelTier()`
  - Eligibility gate for CI mode
  - Output formatters for terminal, GitHub comment, and summary
  - Assessment logic with exit code mapping
  - `runPipeline()` orchestrator for the complete 7-phase review pipeline
  - `PipelineContext`, `PipelineFlags`, and `PipelineResult` types
- **Roadmap module** — parse, serialize, and sync project roadmaps
  - `parseRoadmap()` with frontmatter and feature parsing
  - `serializeRoadmap()` with round-trip fidelity
  - `syncRoadmap()` with state inference logic
- **Update checker** — background update check system
  - `UpdateCheckState` type, `isUpdateCheckEnabled`, `shouldRunCheck`
  - `readCheckState` with graceful error handling
  - `spawnBackgroundCheck` with detached child process
  - `getUpdateNotification` with semver comparison
- **Entropy enhancements** — new fix types and cleanup finding classifier
  - Dead export, commented-out code, orphaned dependency, and forbidden import replacement fix creators
  - `CleanupFinding` classifier with hotspot downgrade and dedup
  - Expanded `FixType` union and `CleanupFinding` schema
- **Config schema additions**
  - `updateCheckInterval` in `HarnessConfigSchema`
  - `review.model_tiers` in `HarnessConfigSchema`
- **Transition system** — add `requiresConfirmation` and `summary` to `TransitionSchema`
- **Constraints** — add `ForbiddenImportRule` type with alternative field
- **Security** — add `harness-ignore` inline suppression for false positives
- Re-export interaction module from core index

### Patch Changes

- Fix `exactOptionalPropertyTypes` for suggestion field in `mergeFindings`
- Fix security agent strings from triggering SEC-INJ-001 scan
- Enforce path sanitization across all MCP tools and harden crypto
- Address code review findings for fan-out agents, context scoping, and review pipeline
- Resolve TypeScript strict-mode errors and platform parity gaps
- Updated dependencies
  - @harness-engineering/types@0.2.0

## 0.8.0

### Minor Changes

- Graph-enhanced context assembly (Phase 4)
  - `contextBudget()`: optional graph-density-aware token allocation
  - `contextFilter()`: optional graph-driven phase filtering
  - `generateAgentsMap()`: optional graph-topology generation
  - `checkDocCoverage()`: optional graph-based coverage analysis
  - Deprecation warnings on `validateAgentsMap()` and `validateKnowledgeMap()`
- Graph-enhanced entropy detection (Phase 5)
  - `EntropyAnalyzer.analyze()`: optional graph mode skips snapshot rebuild
  - `detectDocDrift()`: optional graph-based stale edge detection
  - `detectDeadCode()`: optional graph-based reachability analysis
- Graph-enhanced constraint checking (Phase 6)
  - `buildDependencyGraph()`: optional graph data bypasses file parsing
  - `validateDependencies()`: optional graph data skips parser health check and file globbing
  - `detectCircularDepsInFiles()`: optional graph data skips file parsing
  - New `GraphDependencyData` type in constraints
- Graph-enhanced feedback system (Phase 7)
  - `analyzeDiff()`: optional graph impact data for test coverage and scope analysis
  - `ChecklistBuilder.withHarnessChecks()`: optional graph data replaces placeholder harness checks
  - `createSelfReview()`: optional graph data passthrough to builder and analyzer
  - New `GraphImpactData` and `GraphHarnessCheckData` types

### Patch Changes

- Move `EntropyError` definition to `shared/errors.ts` to break circular import
- All graph enhancements use optional trailing parameters — existing behavior unchanged when not provided

## 0.7.0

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
  - @harness-engineering/types@0.1.0

## 0.6.0

### Minor Changes

- dc88a2e: Codebase hardening: normalize package scripts, deduplicate Result type, tighten API surface, expand test coverage, and fix documentation drift.

  **Breaking (core):** Removed 6 internal helpers from the entropy barrel export: `resolveEntryPoints`, `parseDocumentationFile`, `findPossibleMatches`, `levenshteinDistance`, `buildReachabilityMap`, `checkConfigPattern`. These were implementation details not used by any downstream package. If you imported them directly from `@harness-engineering/core`, import from the specific detector file instead (e.g., `@harness-engineering/core/src/entropy/detectors/drift`).

  **core:** `Result<T,E>` is now re-exported from `@harness-engineering/types` instead of being defined separately. No consumer-facing change.

  **All packages:** Normalized scripts (consistent `test`, `test:watch`, `lint`, `typecheck`, `clean`). Added mcp-server to root tsconfig references.

  **mcp-server:** Fixed 5 `no-explicit-any` lint errors in architecture, feedback, and validate tools.

  **Test coverage:** Added 96 new tests across 13 new test files (types, cli subcommands, mcp-server tools).

  **Documentation:** Rewrote cli.md and configuration.md to match actual implementation. Fixed 10 inaccuracies in AGENTS.md.

### Patch Changes

- Updated dependencies [dc88a2e]
  - @harness-engineering/types@0.0.1

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.4.0] - 2026-03-12

### Added

- **Entropy Management Module** - Tools for detecting and fixing codebase entropy
  - `EntropyAnalyzer` - Main orchestrator for entropy analysis
  - `buildSnapshot()` - Build CodebaseSnapshot for efficient multi-pass analysis
  - `detectDocDrift()` - Documentation drift detection (API signatures, examples, structure)
  - `detectDeadCode()` - Dead code detection (files, exports, unused imports)
  - `detectPatternViolations()` - Pattern violation detection (config-based)
  - `createFixes()` - Generate safe, auto-applicable fixes
  - `applyFixes()` - Apply fixes with backup support
  - `generateSuggestions()` - Generate suggestions for manual fixes
  - `validatePatternConfig()` - Zod schema validation for pattern configs
- Levenshtein distance fuzzy matching for drift detection
- BFS reachability analysis for dead code detection
- Minimatch-based glob pattern matching

### Changed

- Updated VERSION to 0.4.0

## [0.3.0] - 2026-03-12

### Added

- **Architectural Constraints Module** - Tools for enforcing layered architecture
  - `defineLayer()` - Create layer definitions with dependency rules
  - `validateDependencies()` - Validate imports respect layer boundaries
  - `detectCircularDeps()` - Detect cycles using Tarjan's SCC algorithm
  - `detectCircularDepsInFiles()` - Standalone cycle detection from files
  - `createBoundaryValidator()` - Create Zod-based boundary validators
  - `validateBoundaries()` - Validate multiple boundaries at once
- **Parser Abstraction Layer** - Reusable AST parsing infrastructure
  - `TypeScriptParser` - Full AST parsing for TypeScript files
  - `LanguageParser` interface for multi-language support
  - Import/export extraction with type-only import detection
- Parser health checks with configurable fallback behavior

### Changed

- Updated VERSION to 0.3.0

## [0.2.0] - 2026-03-12

### Added

- **Context Engineering Module** - Tools for AGENTS.md validation and generation
  - `validateAgentsMap()` - Parse and validate AGENTS.md structure
  - `checkDocCoverage()` - Analyze documentation coverage for code files
  - `validateKnowledgeMap()` - Check integrity of all documentation links
  - `generateAgentsMap()` - Auto-generate AGENTS.md from project structure
  - `extractMarkdownLinks()` - Extract markdown links from content
  - `extractSections()` - Extract sections from markdown content
- Required sections validation for harness-engineering projects
- Documentation gap identification with importance levels
- Broken link detection with fix suggestions

### Changed

- Updated VERSION to 0.2.0

## [0.1.0] - 2026-03-12

### Added

- Core validation framework with extensible validator architecture
- Schema-based validation with Zod integration
- Composite validation with sequential and parallel execution
- Rule-based validation system
- File pattern matching with glob support
- Configuration validation
- Type definitions for all exports
- Comprehensive unit test coverage (>80%)
- ESM and CommonJS build outputs
- TypeScript type declarations

### Changed

- N/A (Initial release)

### Deprecated

- N/A

### Removed

- N/A

### Fixed

- N/A

### Security

- N/A

[0.4.0]: https://github.com/Intense-Visions/harness-engineering/releases/tag/@harness-engineering/core@0.4.0
[0.3.0]: https://github.com/Intense-Visions/harness-engineering/releases/tag/@harness-engineering/core@0.3.0
[0.2.0]: https://github.com/Intense-Visions/harness-engineering/releases/tag/@harness-engineering/core@0.2.0
[0.1.0]: https://github.com/Intense-Visions/harness-engineering/releases/tag/@harness-engineering/core@0.1.0
