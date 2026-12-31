---
slug: "ship-the-ci-health-alarm-to-adopters-and-count-runs-that-never-ran"
milestone: "v5.0 — Enforcement Hardening"
order: 54
---

### Ship the CI health alarm to adopters and count runs that never ran

- **Status:** planned
- **Spec:** —
- **Summary:** This repository watches its own default branch with `scripts/main-health-check.mjs`; adopters get nothing, and the evidence from one adopter's 160,233 workflow runs says they need it more. Its integration branch's main CI was red 40% of the time, with one red stretch of 113 hours during which 92 pushes landed. A third of commits on one default branch and over half on the other never received a completed run, although the workflow was configured not to cancel in-progress runs, because a queued run is still dropped when a newer one arrives. One scheduled workflow failed 145 of 145 runs over five months and eight others had streaks of 10 to 167; 35 commits exist only to fix a job that had been red for a long stretch or had never succeeded. And 83% of all recorded failures were runs that never executed a job: a bot-opened PR whose runs waited for approval and expired, which moved the apparent PR failure rate from 3.4% to 26%. Ship the alarm as a template covering every default-branch and scheduled workflow: unhealthy on N consecutive decisive reds or no success in a window, reporting pushes landed while red and commits with no decisive run. Fix the decisive-run rule here and in the template to exclude zero-job and approval-expired runs as "never ran" alongside cancelled and skipped. Have the workflow audit flag PRs opened with a token that cannot trigger runs, concurrency groups that drop default-branch commits, and scheduled workflows with no alarm. Done when the template raises one tracking issue for a red scheduled job and the health script abstains on a history of zero-job failures.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2903
