---
slug: "autonomy-guard-judges-the-command-that-runs-not-text-that-mentions-it"
milestone: "v5.0 — Trust & Security Model"
order: 136
---

### Autonomy guard judges the command that runs, not text that mentions it

- **Status:** planned
- **Spec:** —
- **Summary:** Bug. The `autonomy-guard` hook blocked five calls in one recorded session and all five were false: the protected phrase appeared in a search pattern, in the body of a heredoc being written to a file, or beside an unrelated variable. A guard that fires on discussion of itself teaches agents to route around it, and blocks work on the guard's own code and documentation. Match only at positions a shell would execute, treat search patterns, commit messages, and heredoc bodies fed to a non-shell command as data, and keep refusing when a value that is executed cannot be determined. Build the regression set from the recorded false positives together with the existing raise attempts, and require both: no raise attempt passes, and none of the recorded benign calls is blocked. Done when both sets pass.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2952
