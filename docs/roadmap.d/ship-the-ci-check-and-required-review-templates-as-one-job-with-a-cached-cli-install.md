---
slug: "ship-the-ci-check-and-required-review-templates-as-one-job-with-a-cached-cli-install"
milestone: "Intake"
order: 62
---

### Ship the CI check and required-review templates as one job with a cached CLI install

- **Status:** planned
- **Spec:** —
- **Summary:** The shipped CI templates render the harness check and the required-review check as separate workflows, each with its own checkout, dependency install and CLI install. Measured on an adopter's pull requests over one day, each of the two spent about 1.6 of 1.7 minutes on setup and a few seconds on the check itself, and the uncached global CLI install ran 139 times at about half a minute each. On a private repository each job is also billed rounded up to a whole minute, so two workflows cost at least double one. Change the templates so both checks can run as steps of one job with one setup, each keeping its own pass, fail or abstained result and its own required-check name where the adopter needs separate contexts; and ship a setup step (a composite action or documented cache recipe) that restores the pinned CLI from cache instead of reinstalling it. Done when a rendered project runs both checks with one setup, a cache hit installs the CLI in seconds, an abstained check still fails closed, and setup time per PR commit is reported before and after.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2867
