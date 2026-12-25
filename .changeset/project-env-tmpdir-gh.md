---
'@harness-engineering/types': minor
'@harness-engineering/core': minor
'@harness-engineering/cli': patch
---

A project's `.env` can no longer choose the temporary directory, the repository or host `gh` acts on, or shell startup files. harness now also leaves out `TMPDIR`, `TMP`, `TEMP`, `GH_REPO`, `GH_HOST`, `GH_CONFIG_DIR`, `BASH_ENV` and `ZDOTDIR`. Names match in any letter case. `GH_TOKEN` and `GITHUB_TOKEN` still load from `.env`, and so does `ENV`. As before, your own values of these variables still apply, and harness names each variable it leaves out on stderr.

The background update check, skill-freshness check and telemetry reporter now run from harness's directory in your home directory, created if missing. If that can't be used, they run from the home directory, then from the directory of the running Node executable, and are skipped if none of these exists. They no longer run from the temporary directory, so no environment variable decides where they start. A background check that fails to start no longer stops the command you ran. That includes running harness with a home directory that doesn't exist, as for service users and some containers.

`@harness-engineering/types` exports `TOOL_TARGET_ENV_VARS`. `@harness-engineering/core` exports `backgroundChildCwd`.
