---
'@harness-engineering/orchestrator': patch
---

`Orchestrator.stop()` now waits for the in-flight polling tick to settle before tearing down, bounded at 10 s so a tick stuck on a hung tracker or LLM call cannot hang shutdown (a warning is logged if the bound is hit). Previously `start()` ran its first tick fire-and-forget and `stop()` resolved while that tick was still running, so it kept logging and touching the workspace after shutdown. This failed main CI run 51224186402 with a vitest `EnvironmentTeardownError`.

`PlanWatcher` now rescans the plans directory on every watch event instead of trusting the event's filename. On macOS, FSEvents can coalesce a burst of changes into a single `change` event that names the watched directory rather than the new file, so a newly saved plan was sometimes missed and its pending interaction never resolved. It also rescans every 2 s as a fallback, because `fs.watch` can deliver no events at all on a loaded host. A plan overwritten under the same name (for example, written to a temp file and renamed over the plan) still resolves, because the watcher compares each plan's modification time as well as its name. The fallback interval can be disabled with the new `pollMs: null` constructor option.
