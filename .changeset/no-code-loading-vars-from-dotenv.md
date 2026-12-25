---
'@harness-engineering/types': patch
'@harness-engineering/core': patch
'@harness-engineering/cli': patch
---

A project's `.env` no longer passes code-loading variables to the child processes harness starts. harness loads `.env` in its bins and in the roadmap and analyses sync paths. It now never takes `NODE_OPTIONS`, `NODE_PATH`, `NODE_REPL_EXTERNAL_MODULE` or a dynamic-linker preload or library-path variable (`LD_PRELOAD`, `DYLD_INSERT_LIBRARIES`, ...) from that file. When it leaves one out, it says so on stderr. Your own values of these variables are unchanged and still reach every child. Every other `.env` variable loads as before, `NODE_ENV` included.

The background update check and skill-freshness probe now run, like the telemetry reporter, without any `NODE_*` or code-loading variable. `@harness-engineering/types` exports the shared `CODE_LOADING_ENV_VARS`, `isCodeLoadingEnvVar` and `backgroundChildEnv`.
