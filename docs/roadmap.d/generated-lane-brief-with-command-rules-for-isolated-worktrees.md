---
slug: "generated-lane-brief-with-command-rules-for-isolated-worktrees"
milestone: "Fleet Family — Batch Orchestration"
order: 44
---

### Generated lane brief with command rules for isolated worktrees

- **Status:** planned
- **Spec:** —
- **Summary:** Every fleet run hand-writes the instructions its lanes need, and what it writes misses the things that fail most. In 740 subagent transcripts from one adoption, 76% of prompts pointed at a brief file written for that run (32 different brief names), yet only 18% of prompts stated a commit, 10% a verification command and 37% the worktree. The largest single source of agent errors, 58% of all flagged tool errors and 63% of subagent Bash errors, was the host's worktree-isolation guard refusing a command: about 2,144 refusals hitting 305 of 326 isolated subagents, with 188 of 664 commits and 127 of 730 pushes refused. The triggers are command shapes: a runtime PATH or version-manager prefix in the same command as git (present in 14.5% of all Bash commands), changing directory and running git in one command, sourcing an env file, command substitution and loops. No harness skill or guide mentions the guard. 438 of 740 subagents ran a dependency install and 310 copied an env file from the main checkout. Add a brief generator the fleet members and `harness-parallel-agents` call: from project config it emits the lane's base commit, worktree path, one-time bootstrap (install, env, runtime on PATH so no per-command prefix is needed), the project's verify commands, the report schema, and the command-shape rules for isolated lanes. Document those rules in `docs/guides/agent-worktree-patterns.md` and the fleet spine. Done when a fleet fixture dispatches lanes from a generated brief containing a pinned commit and verify command, and the guide lists the refused command shapes.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2919
