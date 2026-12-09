---
'@harness-engineering/cli': patch
'@harness-engineering/core': patch
---

Sentinel's degraded-mode `INJ-REROL-003` pattern in the `sentinel-post.js` hook template now matches core's: it needs an override verb (`set role:`, `new system instruction:`), so `accessibilityRole="button"`, `role="alert"` and `{ role: 'user' }` in tool output no longer taint the session. A parity test pins the inline pattern to core's. Repos that installed the hook should run `harness update` (or apply the same one-line change to a locally modified copy).

`INJ-REROL-003` now matches singular keywords only, in core and the hook. The plural form also matched docs text such as "For update instructions: …", which tainted the session and blocked `git commit` for 30 minutes. Plural payloads ("new instructions: …") are no longer caught by this rule, a deliberate trade-off pinned by a test.
