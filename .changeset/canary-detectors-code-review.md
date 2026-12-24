---
'@harness-engineering/core': minor
'@harness-engineering/cli': minor
---

`harness-code-review` now runs canary's four test detectors when the canary plugin is installed. `resolveReviewHooksWithCanary` wires them at that skill's `after:mechanical` event, where they are advisory. `planCanaryReviewDetectors` takes an optional `changedFiles` list and skips the detectors when the diff holds no test file, and its plan now carries a `skipReason`. Autopilot's wiring is unchanged, and a review that autopilot runs still runs the detectors once.
