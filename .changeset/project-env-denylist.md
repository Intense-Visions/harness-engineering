---
'@harness-engineering/types': minor
'@harness-engineering/cli': patch
---

A project's `.env` can no longer change TLS trust, configure git or npm, or move where tools read their configuration. harness already left out code-loading variables (`NODE_OPTIONS`, `LD_PRELOAD`, ...). It now also leaves out:

- `NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_EXTRA_CA_CERTS`, `SSL_CERT_FILE` and `SSL_CERT_DIR`
- every `GIT_*` and `npm_config_*` variable, and `SSH_ASKPASS`
- every `XDG_*` variable, `HOME`, `USERPROFILE`, `HOMEDRIVE`, `HOMEPATH`, `GNUPGHOME` and `PREFIX`

Names match in any letter case. `NODE_TLS_REJECT_UNAUTHORIZED` also applied to harness's own connections, such as tracker sync calls that carry your token. Your own values of these variables still apply, and harness names each variable it leaves out on stderr.

This changes behaviour for projects that set any of these in `.env`. For example, a per-project git identity (`GIT_AUTHOR_*`, `GIT_COMMITTER_*`), a corporate CA or an npm registry set there no longer applies. Set it in your own environment instead. The configuration reference lists these variables and what still loads.

`@harness-engineering/types` exports `isDeniedFromProjectEnv`, `TLS_TRUST_ENV_VARS`, `TOOL_CONFIG_ENV_PREFIXES`, `TOOL_COMMAND_ENV_VARS`, `CONFIG_LOCATION_ENV_VARS` and `CONFIG_LOCATION_ENV_PREFIXES`.
