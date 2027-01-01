---
'@harness-engineering/cli': minor
---

Hooks now start when `node` is not on the PATH of the program that runs them, for example when Node.js comes from nvm and the editor was not started from a terminal. Hook commands go through a new launcher, `.harness/hooks/launch-hook.sh`, which looks at the Node.js recorded in `~/.harness/node-path`, then PATH, then version managers and system locations. Hooks now need Node.js 22 or later, the version the CLI needs, and an older one is skipped. When there is no such Node.js, guard (`PreToolUse`) hooks block the call and print a recovery command; before, they were skipped without a message. `PostToolUse` and `Stop` hooks let the work continue and tell you once per session. `harness doctor` checks that each installed hook command starts. After updating the CLI, run `harness setup` in each project to get the new commands.
