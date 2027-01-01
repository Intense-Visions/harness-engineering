---
slug: "start-of-work-probe-for-open-pull-requests-that-touch-the-same-files"
milestone: "Parallel Execution & State"
order: 25
---

### Start-of-work probe for open pull requests that touch the same files

- **Status:** planned
- **Spec:** —
- **Summary:** Work is started on files that an open PR is already rewriting, and the collision is found at merge time or not at all. In one adoption a PR was opened against a route that an open PR had rewritten and was closed as dead; 27 of 473 blocking review items were stale-versus-main or cross-PR sequencing problems that only a reviewer with whole-repository context caught; and there were 462 catch-up merges of the base into branches, 34 of them in one hour. The adopter wrote an in-flight check script. The planned collision-detection row depends on a lease design and two other rows. Add the cheap version independently: at the start of work (planning, autopilot's first phase, each fleet lane) list open PRs and unmerged claimed branches whose changed files overlap the files the plan names, show the overlap with each PR's age and state, and treat a heavy overlap as a judgment pause: rebase onto it, wait for it, or proceed with the reason recorded. Use paged file lists so PRs with more than 100 files are not silently truncated. Done when a plan naming a file changed by an open fixture PR reports that PR before the first edit, and a PR with more than 100 changed files is read in full.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2911
