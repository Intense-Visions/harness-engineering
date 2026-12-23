---
'@harness-engineering/orchestrator': patch
---

On Windows, resolving an interaction from a plan file could fail once and never succeed. `InteractionQueue` moves its temp file into place with a rename, and Windows refuses a rename over a file another handle has open (a concurrent `list()`, a dashboard poll, an antivirus scan) with EPERM, EACCES or EBUSY. The queue now retries those three errors with backoff for about 1.5 s before giving up. `PlanWatcher` no longer swallows a failed plan silently: it logs a warning and retries the same plan on the next scan, up to 5 attempts per plan version. `InteractionQueue` accepts `rename` and `renameRetryDelaysMs` options, and `PlanWatcher` accepts a `logger` option.
