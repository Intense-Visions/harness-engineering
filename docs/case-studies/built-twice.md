# Built Twice: The same product, with and without AI agents

**Case study** · Engineering impact of AI agents · git-history comparison · December 2026

> <a href="/case-studies/built-twice-report.html" target="_blank" rel="noopener">Open interactive charts version</a> (docs site only) · [Read the interactive version on intensevisions.com](https://intensevisions.com/case-studies/built-twice)

A consumer engagement platform in a regulated industry was built in 2024 by a conventional engineering team. In 2026 the same company rebuilt the same product inside a harness-engineered repository, with AI agents writing nearly all of the code. Every figure here comes from the two builds' commit history and the code as it stood at each launch.

- **Conventional build:** 2024 · 9.8 months to launch
- **AI build:** 2026 · 8.4 months to launch

### Attribution & disclosure

> This product was built by an enterprise engineering team using the open-source Harness Engineering toolkit—not by Intense Visions as a client project. Harness Engineering creator Chad Warner participated on the AI-build team and contributed **52%** of its weighted engineering work (63% of code still in use at launch, 57% of pull requests authored, 27% of pull request reviews, and 47% of commits, weighted 40/25/20/15 across those four measures).

## Headline Numbers

| Metric                        | Conventional |   AI build | Result                   |
| ----------------------------- | -----------: | ---------: | ------------------------ |
| Engineer-months               |          209 |         74 | **2.8× fewer**           |
| Product code at launch        |   323k lines | 555k lines | **1.7× more**            |
| Test code at launch           |    43k lines | 660k lines | **15× more**             |
| Commits counted as AI-written |           0% |        95% | 99% in the last 3 months |

## In Short

### Three things the history shows

- **The same product for a third of the effort** — The AI build took 74 engineer-months against the conventional build's 209, with 14 people committing code instead of 53. Both builds took about nine months.
- **More software, and far more of it tested** — At launch the AI build has 1.7× the product code and 15× the test code. Each person merged more than three times as many pull requests a month.
- **AI wrote the code** — 95% of the AI build's commits count as AI-written, and 99% in its last three months: they carry an AI marker, or the lead engineer, who worked only through agents, wrote them. None of the conventional build's commits are.

**Where the conventional build did better:** 72% of its pull requests had a person's review, against 48% for the AI build. Counting the AI build's automatic AI review, which started in its third month and covered about 95% of PRs from its fourth, 93% of its PRs were reviewed by a person or AI.

**Not settled yet:** cost in dollars and AI spend, client implementation effort, security audits, and quality after launch. See [Six Gaps the Git History Cannot Close](#six-gaps-the-git-history-cannot-close).

## The Ledger

Each build runs from its first commit to its launch date. A person-month is one person committing code in a given month. Code is counted in non-blank, hand-written lines, without vendored, generated or build files.

| Measure                                                                                                                                       | Conventional |    AI build | Change              |
| --------------------------------------------------------------------------------------------------------------------------------------------- | -----------: | ----------: | ------------------- |
| **Time and team**                                                                                                                             |              |             |                     |
| Time from first commit to launch                                                                                                              |   9.8 months |  8.4 months | about the same      |
| People who committed code                                                                                                                     |           53 |          14 | **3.8× fewer**      |
| People who made 80% of the commits                                                                                                            |           16 |           4 | **4× fewer**        |
| Most people committing in one month                                                                                                           |           38 |          12 | **3.2× fewer**      |
| Engineering person-months                                                                                                                     |          209 |          74 | **2.8× fewer**      |
| **What shipped**                                                                                                                              |              |             |                     |
| Product code at launch                                                                                                                        |      322,562 |     555,282 | **1.7× more**       |
| Test code at launch                                                                                                                           |       43,114 |     660,428 | **15× more**        |
| Documentation at launch (words in repository Markdown plus wiki pages)                                                                        |   ≈53k words | ≈6.0M words | **≈110× more**      |
| Lines of test per line of product code                                                                                                        |         0.13 |        1.19 | **9× more**         |
| **Output per person-month**                                                                                                                   |              |             |                     |
| Product code                                                                                                                                  |       ≈1,550 |      ≈7,500 | **≈4.9×**           |
| Product and test code                                                                                                                         |       ≈1,750 |     ≈16,400 | **≈9.4×**           |
| **How work flowed**                                                                                                                           |              |             |                     |
| Merged pull requests (release-promotion PRs excluded)                                                                                         |        3,579 |       4,193 | in less time        |
| Merged PRs per week                                                                                                                           |          ≈83 |        ≈117 | **1.4× more**       |
| Merged PRs per person-month                                                                                                                   |          ≈17 |         ≈57 | **3.3× more**       |
| Merged PRs reviewed by a person (review by someone other than the author)                                                                     |          72% |         48% | Conventional higher |
| Merged PRs reviewed by AI (reads the full diff in CI and can block the merge; from month 3)                                                   |           0% |         89% | ≈95% from month 4   |
| Merged PRs reviewed by a person or AI                                                                                                         |          72% |         93% | **AI build higher** |
| Median time from opening a PR to merging it                                                                                                   |        1.0 h |       1.5 h | both under 2 h      |
| Commits that were reverts (commits whose message starts with "Revert")                                                                        |        0.55% |       0.13% | **4× fewer**        |
| **Security**                                                                                                                                  |              |             |                     |
| Secrets committed during the build (likely real, after triage)                                                                                |          ≈32 |           0 | **none leaked**     |
| Runtime packages with high or critical advisories at launch (team-controlled dependencies only)                                               |           10 |           5 | **2× fewer**        |
| Commits counted as AI-written (AI co-author or agent-session trailer, plus every commit by the lead engineer, who worked only through agents) |           0% |         95% | 14,325 of 14,999    |

## The Harness Behind the Second Build

The AI build's repository was set up for agents. Instructions, workflows and checks lived in the repository, so each agent session started from the same map and ran into the same checks.

- **A spec and plan per change** — Each change carried its own spec and plan in the repository. These make up about 3.7M of the AI build's 6.0M words of documentation, and they are why that number is so large.
- **An AI review gate in CI** — Added in month 3, an AI reviewer read each pull request's full diff and could block the merge. From month 4 it covered about 95% of PRs. It made up most of the gap in human review: 93% of PRs were reviewed by a person or AI.
- **Guardrails as lint rules** — Six repository lint rules block regulated personal data from reaching logs, storage, telemetry, content schemas and raw queries. Agents hit them in their own lint runs and again in CI, so violations show up before review.
- **Tests written alongside features** — Tests grew with the product from the first month, reaching 1.19 lines of test per line of product code, against 0.13 for the conventional build.
- **Security checks built in** — Secret scanning before each commit and in CI, dependency audits, automatic dependency updates and static analysis. No real secret was committed during the build.
- **Skills for repeated work** — Common workflows, such as starting an issue, building a backend service, porting a UI screen or QA sign-off, were packaged as agent skills, so each run followed the same steps.

## Security

Three measures that compare fairly across a 2024 build and a 2026 build: secrets committed to the code, known vulnerabilities in the dependencies each product shipped with, and the security checks built into each repository at launch.

- **Secrets committed during the build:** Conventional **≈32** vs. AI build **0**. After triage. The conventional build's include 8 high-risk credentials, such as private keys and access tokens. Every finding in the AI build was a test fixture, a documentation example or a public client ID.
- **Runtime packages with high or critical advisories at launch:** Conventional **10** vs. AI build **5** (team-controlled) **+ 3** (platform template). Only advisories published before each launch count, so the conventional build isn't judged on flaws found later. The AI build's own 5 packages carry 39 advisories, most published in its last two weeks, all still open four days before launch. The other 3 come from an admin-console template supplied by the company's platform team, which the product team doesn't control.

| Security check in the repository at launch                                                                            | Conventional          | AI build                   |
| --------------------------------------------------------------------------------------------------------------------- | --------------------- | -------------------------- |
| Secret scanning in CI                                                                                                 | Yes (1 workflow/repo) | Yes (8 workflows)          |
| Secret scanning before each commit                                                                                    | Yes                   | Yes                        |
| Dependency vulnerability audit in CI                                                                                  | Yes (basic)           | Yes (3 workflows)          |
| Automatic dependency updates                                                                                          | No                    | Yes                        |
| Static code analysis in CI                                                                                            | No                    | Yes (5 workflows)          |
| Sensitive-data guardrails (lint rules blocking regulated personal data in logs, storage, telemetry, schemas, queries) | No                    | Yes (6 rules, 2 workflows) |
| Security policy (`SECURITY.md`)                                                                                       | No                    | Yes                        |
| AI code review on every pull request (can block the merge)                                                            | No                    | Yes (from month 3)         |
| Required code owners                                                                                                  | Yes                   | Yes                        |
| Threat model                                                                                                          | No                    | No                         |
| Software bill of materials                                                                                            | No                    | No                         |

_Method note:_ Secrets: `gitleaks` over each build's full history and each launch snapshot, de-duplicated by secret, then triaged by file. Test fixtures, examples, templates, content IDs and public client IDs are excluded. Validity wasn't tested. Dependencies: `osv-scanner` against an offline copy of the OSV database, on every lockfile at each launch commit. A package counts as runtime if a shipped app's production dependencies reach it. Not covered: pen-test and audit findings, and security incidents after launch.

## How the Teams Grew

The conventional build more than doubled its committer count between months 6 and 9, just before launch. The AI build levelled off at about a dozen people. Month 1 is each build's first month; the AI build's month 9 ends four days before launch.

| Build month | Conventional committers | Conventional person-months (cum.) | AI build committers | AI build person-months (cum.) |
| ----------: | ----------------------: | --------------------------------: | ------------------: | ----------------------------: |
|           1 |                       4 |                                 4 |                   2 |                             2 |
|           2 |                      16 |                                20 |                   5 |                             7 |
|           3 |                      18 |                                38 |                   6 |                            13 |
|           4 |                      18 |                                56 |                   5 |                            18 |
|           5 |                      17 |                                73 |                  10 |                            28 |
|           6 |                      17 |                                90 |                  12 |                            40 |
|           7 |                      25 |                               115 |                  11 |                            51 |
|           8 |                      23 |                               138 |                  11 |                            62 |
|           9 |                 38 peak |                               176 |          12 (part.) |                            74 |
|          10 |                      32 |                               209 |                   — |                      launched |

### Codebase and documentation at launch

Thousands of non-blank lines written during each build. Code imported at the start is left out: a 94k-line existing app that the conventional build's admin console began from, and the AI build's 8k-line console template. The AI build's 249k lines of developer tooling are also left out.

- **Conventional:** 322,562 lines of product code · 43,114 lines of test code
- **AI build:** 555,282 lines of product code · 660,428 lines of test code

Documentation at launch (measured in words, not lines, because a wiki paragraph is one long line; 1 square in the interactive chart = 10,000 words; the conventional build's wiki count is approximate):

- **Conventional (≈53k words · 5 squares):** ≈10k words in other repository docs (1 square), ≈40k words in wiki pages (4 squares)
- **AI build (≈6.0M words · 598 squares):** ≈3.7M words in per-change specs and plans (370 squares), ≈2.25M words in other repository docs — architecture, design, product, runbooks, agent instructions (225 squares), ≈30k words in wiki pages (3 squares)

## How Fast It Came Together

Each row is a feature area both products have at launch, numbered rather than named. Values are days from each build's first commit to the first file created for that feature (`git log --diff-filter=A` on feature-named paths). A first file is a start, not a finished feature. The AI build had the benefit of a known spec; the conventional build was discovering the product as it built it.

| Feature area    | Conventional (day) | AI build (day) |
| --------------- | -----------------: | -------------: |
| Feature area 1  |                  4 |              5 |
| Feature area 2  |                 27 |              5 |
| Feature area 3  |                 36 |              5 |
| Feature area 4  |                193 |              5 |
| Feature area 5  |                211 |             21 |
| Feature area 6  |                 83 |             22 |
| Feature area 7  |                112 |             22 |
| Feature area 8  |                133 |             25 |
| Feature area 9  |                117 |             26 |
| Feature area 10 |                113 |             26 |
| Feature area 11 |                 83 |             34 |

### Product and test code by build month

Thousands of non-blank lines at the end of each month, from the code as committed on that date:

| Build month | Conv. product (k) | AI product (k) | Conv. test (k) | AI test (k) |
| ----------: | ----------------: | -------------: | -------------: | ----------: |
|           1 |               3.9 |           17.3 |            0.1 |        10.0 |
|           2 |              16.0 |          125.1 |            2.7 |        53.9 |
|           3 |              70.0 |          188.6 |           10.2 |        97.0 |
|           4 |              92.4 |          257.6 |           15.7 |       175.2 |
|           5 |             139.2 |          274.1 |           14.1 |       242.7 |
|           6 |             190.1 |          322.1 |           16.6 |       323.0 |
|           7 |             222.3 |          421.6 |           20.5 |       432.6 |
|           8 |             263.6 |          462.2 |           25.3 |       533.2 |
|           9 |             307.2 |          555.3 |           41.9 |       660.4 |
|          10 |             322.6 |              — |           43.1 |           — |

## How Work Flowed

The AI build merged about 117 pull requests a week against 83, with a team a third the size. That is more than three times the merged PRs per person-month. Its PRs were also larger: a median of 172 changed lines against 51. The conventional build peaked at 331 merged PRs in week 36 (the push before launch); the AI build peaked at 288 in week 23 and ended at 204 in week 36.

The conventional team reviewed more of what it merged by hand: 72% of PRs against 48%. But the AI build added an AI review gate in month 3, and it covered about 95% of PRs from month 4, so 93% of its PRs were reviewed by a person or AI, and about 97% from month 4.

### Share of merged pull requests reviewed

By build month, from reviews by someone other than the author; automated reviewers and release-promotion PRs are excluded. The conventional build's reviews were spread across 34 people; three people did nearly all of the AI build's human reviews. The AI review gate counts when the check finished on the PR's final commit. Reviews done outside the code host, such as pairing, aren't captured.

| Build month | Conv. PRs | Conv. human review | AI PRs | AI human review | AI person or AI review |
| ----------: | --------: | -----------------: | -----: | --------------: | ---------------------: |
|           1 |        11 |                 0% |      9 |              0% |                     0% |
|           2 |       142 |                61% |     86 |             16% |                    17% |
|           3 |       214 |                75% |    180 |             39% |                    49% |
|           4 |       219 |                71% |    415 |             28% |                    97% |
|           5 |       351 |                67% |    560 |             44% |                   100% |
|           6 |       349 |                74% |    641 |             41% |                    95% |
|           7 |       308 |                68% |    618 |             42% |                   100% |
|           8 |       506 |                74% |    726 |             48% |                    96% |
|           9 |       918 |                69% |    958 |             71% |                    96% |
|          10 |       561 |                83% |      — |               — |                      — |

## The Cost After Launch

About 17 people a month kept committing to the conventional build through the following year: another 209 person-months, as much as the whole build. Some of that was new features, not only maintenance. Activity fell off as the AI build started. AI barely shows up in the conventional codebase before then, and by the end most of its little remaining work was AI-written.

### Share of commits written with AI, 2026

Both lines count commits with an AI co-author trailer or an agent-session link, plus every commit by the lead engineer. The summer dip in the AI build is most of its 674 commits with no marker; most read like agent output but can't be confirmed from git. The conventional codebase has under 100 commits a month from July, so its line moves in big steps.

| Month (2026) | Conventional (maintenance) | AI build |
| ------------ | -------------------------: | -------: |
| Jan '26      |                         0% |        — |
| Feb '26      |                         1% |        — |
| Mar '26      |                         1% |        — |
| Apr '26      |                         8% |     100% |
| May '26      |                        26% |      95% |
| Jun '26      |                        12% |      87% |
| Jul '26      |                        24% |      85% |
| Aug '26      |                        46% |      89% |
| Sep '26      |                        72% |      94% |
| Oct '26      |                        61% |     100% |
| Nov '26      |                        66% |     100% |
| Dec '26      |                        83% |      99% |

## Who Wrote the Code

- **Conventional build:** **53** committers — **16** together made 80% of commits
- **AI build:** **14** committers — **4** together made 80% of commits

Ten people committed to both products, but only one of them worked on the conventional build itself; the rest joined after its launch. The two builds were done by different teams, so the comparison doesn't control for who was on them.

## Is It Really the Same Product?

Both builds cover the same core user journey. All but one of the conventional build's features exist in the AI build, which also adds surfaces the conventional build never had.

| At launch          | Conventional             | AI build                           |
| ------------------ | ------------------------ | ---------------------------------- |
| Core user features | Full set                 | Full set except one, partly built  |
| Mobile app         | Yes                      | Yes                                |
| Web app            | Export of the mobile app | Separate, purpose-built            |
| Admin consoles     | 1                        | 2                                  |
| Sign-in            | Provided by the client   | Its own, for every surface         |
| Clients served     | One                      | Many, with self-serve provisioning |

## Method and Limits

### Sources

- **Conventional build:** four repositories (mobile and web front end, integration API, CMS, admin console), commits before its launch only.
- **AI build:** one monorepo, from its initial commit to four days before launch.
- Bot accounts are excluded. Each person's different names and emails are merged into one identity.
- Rebases and cherry-picks left copies of conventional-build commits under new hashes: its front-end repository has about 11,800 hashes for 4,068 distinct commits. Copies are counted once. Headcount, person-months and code size don't depend on commit counts.
- A commit counts as AI-written if its message has an AI co-author trailer or an agent-session link, or if the lead engineer wrote it, since all their work went through agents. 674 AI-build commits (4.5%) carry neither and are counted as not AI-written.
- Pull requests are counted once per PR number, with release promotions between branches left out.
- Code size is taken at each launch snapshot, not from lines added. The conventional build committed vendored dependencies and build output, which would add about 80M lines to a lines-added count.

### What this doesn't show

- Team size counts the people who committed code, including an external team brought in to help the conventional build. Roles that don't commit code, such as product management and design, aren't counted for either build.
- Line counts are a rough measure of output, and AI-written code tends to be longer. Person-months and test coverage are the sturdier signals.
- The conventional build's wiki count uses each page's current version, so later edits are included. Treat it as approximate.
- Reverts are the only rework measure used, because git itself writes "Revert" in both histories. Commits mentioning "fix" are 17% and 33%, but that isn't comparable: the AI build uses conventional-commit prefixes, so every correction, including test hardening, is labelled `fix:`.
- Code imported at the start of a build doesn't count as built.

## Six Gaps the Git History Cannot Close

The repositories show engineering effort and output. These would complete the picture, and each has a known source.

1. **Cost in dollars** — Person-months multiplied by each team's loaded cost.
2. **AI spend** — Model and tool costs for the AI build, so the comparison nets out what AI cost.
3. **Implementation effort** — Configuring each client. The AI build's provisioning pipeline existed before launch; the conventional build's configuration tool arrived eight months after its launch.
4. **Quality after launch** — Defects and incidents per month from the issue tracker, once the AI build has been live for a comparable period.
5. **Security audits** — Pen-test and compliance-audit findings and post-launch incidents for both products.
6. **Second-build advantage** — The AI build started with a known product. Feature timing is the measure most affected; person-months and test coverage are the least.

## Reproduce It on Your Own Repositories

The original analysis pinned each figure to a specific commit in each repository. These are the core commands, with placeholder repository names and dates.

Build-phase commits in one repository, de-duplicated across rebases:

```bash
git -C legacy-app log --all --no-merges --since=<build-start> --until=<launch> --format='%ae|%aI|%s' | sort -u | wc -l
```

Commits marked as written with an AI agent (the 95% also counts the lead engineer's unmarked commits):

```bash
git -C rebuild log --all --no-merges --since=<build-start> --until=<launch> -i -E --grep='co-authored-by:.*claude' --grep='claude-session:' --format=%H | wc -l
```

First file for a feature area:

```bash
git -C rebuild log --all --diff-filter=A --format=%ad --date=short -- ':(icase,glob)apps/**/*<feature>*' ':(icase,glob)apps/**/*<feature>*/**' | sort | head -1
```

Two parts involve judgment: merging each person's identities, and the file rules that separate product, test and generated code.

## About This Case Study: What Was Anonymized

- Company, product, client and repository names are removed. The builds are called "conventional" and "AI build".
- Other contributors are not named, and the per-person contributor ranking from the original analysis is left out. Chad Warner's own 52% contribution share is noted solely to disclose his direct participation.
- Feature names, screen and file counts and the technology stack are generalized.
- Exact dates are reduced to months; commit hashes, issue-tracker keys and platform-specific product names are removed.
- Security findings are given as counts only, without where they were found.
- Every number is unchanged from the original analysis.

---

Source: git history of five repositories across two builds · Data as of December 2026
