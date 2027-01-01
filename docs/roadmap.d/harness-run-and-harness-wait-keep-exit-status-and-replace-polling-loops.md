---
slug: "harness-run-and-harness-wait-keep-exit-status-and-replace-polling-loops"
milestone: "Parallel Execution & State"
order: 26
---

### harness run and harness wait keep exit status and replace polling loops

- **Status:** planned
- **Spec:** —
- **Summary:** Two habits of coding agents cost accuracy and time, and both come from wanting short output. Exit status is thrown away: of 6,227 verification commands in one adoption's transcripts, 89% were piped through `tail`, `grep` or `head` and only 31% of those captured the exit code; 1,539 of 2,742 commit and push commands were piped the same way; 1,754 command results carried error text with no error flag; and operator notes record three separate times a red gate was read as green for this reason. Polling: 4,392 sleep-and-check calls took 179 of 507 hours of command wall time, most of them watching a local background log, and 60 chained sleeps were refused by the host. Add two small commands and have the skills use them. `harness run -- <command>` runs the command, writes the full output to a log file, and prints the exit code, the duration, the log path and only the failing lines or a bounded tail, returning the command's own exit code. `harness wait` blocks in one call on a named condition (a PR's checks reaching a decisive state, a background job's log reaching a marker or its process exiting, a file appearing), with a timeout, and prints a summary and a distinct exit code for success, failure and timeout. State both in the verify, execution and fleet skills as the way to run gates and to wait. Done when a failing command wrapped in `harness run` returns non-zero with its failing lines shown, and `harness wait` on a PR's checks returns once with the verdict.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2920
