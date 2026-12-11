---
'@harness-engineering/cli': patch
---

Telemetry no longer executes a hook script from the project directory and no longer writes through symlinks. The CLI's background telemetry flush used to run a reporter script from the project's own `.harness/hooks/` directory, so a repository could supply code that ran on any `harness` command. It now always runs the reporter that ships with the installed CLI. Writes to `.harness/metrics/adoption.jsonl`, `.harness/dispatch-last-head.txt`, and the reporter's state files are skipped when `.harness`, `.harness/metrics`, or the target is a symlink, and the target is opened with `O_NOFOLLOW` where the platform supports it. Telemetry opt-outs and sending are unchanged.
