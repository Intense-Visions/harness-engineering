---
'@harness-engineering/types': minor
'@harness-engineering/cli': patch
---

A project's `.env` can no longer change TLS trust or configure git or npm. harness already left out code-loading variables (`NODE_OPTIONS`, `LD_PRELOAD`, ...). It now also leaves out `NODE_TLS_REJECT_UNAUTHORIZED`, `NODE_EXTRA_CA_CERTS`, `SSL_CERT_FILE`, `SSL_CERT_DIR`, every `GIT_*` and `npm_config_*` variable, and `SSH_ASKPASS`. Names match in any letter case. `NODE_TLS_REJECT_UNAUTHORIZED` also applied to harness's own connections, such as tracker sync calls that carry your token. Your own values of these variables still apply, and harness names each variable it leaves out on stderr. The configuration reference now lists these variables and what still loads.

`@harness-engineering/types` exports `isDeniedFromProjectEnv`, `TLS_TRUST_ENV_VARS`, `TOOL_CONFIG_ENV_PREFIXES` and `TOOL_COMMAND_ENV_VARS`.
