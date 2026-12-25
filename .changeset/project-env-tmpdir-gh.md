---
'@harness-engineering/types': minor
'@harness-engineering/core': patch
'@harness-engineering/cli': patch
---

A project's `.env` can no longer choose the temporary directory, the repository or host `gh` acts on, or shell startup files. harness now also leaves out `TMPDIR`, `TMP`, `TEMP`, `GH_REPO`, `GH_HOST`, `GH_CONFIG_DIR`, `BASH_ENV` and `ZDOTDIR`. Names match in any letter case. `GH_TOKEN` and `GITHUB_TOKEN` still load from `.env`, and so does `ENV`. As before, your own values of these variables still apply, and harness names each variable it leaves out on stderr.

The background update check, skill-freshness check and telemetry reporter now run from harness's directory in your home directory, created if missing. They no longer run from the temporary directory, so no environment variable decides where they start.

`@harness-engineering/types` exports `TOOL_TARGET_ENV_VARS`. `@harness-engineering/core` exports `backgroundChildCwd`.
