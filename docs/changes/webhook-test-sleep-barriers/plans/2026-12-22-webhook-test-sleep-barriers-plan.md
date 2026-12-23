# Plan — Replace fixed-sleep barriers in the webhook and v1-route test suites

Date: 2026-12-22
Slug: `webhook-test-sleep-barriers`
Branch: `test/webhook-sleep-barriers-1870`
Base SHA: `2ca84aea2`
Pipeline: `harness-debugging` (deflake), dispatched by `cicd-fleet`
Refs: #1870 (siblings: PR #1869, #2227 / PR #2552)

---

## 1. Premise re-check against `main`

#1870 named three files. PR #2552 (`2e58f575b`) has since converted most of their sleeps:

| File                                   | State on `2ca84aea2`                                                  |
| -------------------------------------- | --------------------------------------------------------------------- |
| `routes/v1/webhooks-url-guard.test.ts` | Done by #2552 (`whenEnded()`; the only `setTimeout` is its bound)     |
| `gateway/webhooks/delivery.test.ts`    | Done by #2552 (`untilQueue`; the one `setTimeout` is a slow receiver) |
| `server/webhooks-integration.test.ts`  | **Open.** `DELETE stops further fan-out within 100ms` slept 200ms     |

## 2. Root cause (the class)

A test starts an async chain it does not await (a route handler's `void (async () => …)()`, a bus
fan-out, or a worker tick). It then sleeps a fixed 10-200ms and asserts on the result. The sleep
guesses how long the chain takes, and a loaded runner can lose that guess: the assertion then reads
a response that was never written. A negative assertion after a sleep is worse. It cannot fail on a
slow regression, because a delivery that lands after the sleep still passes.

## 3. Fix (scope of this PR)

| File                                            | Sites | Replacement                                                                                                             |
| ----------------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------------- |
| `server/webhooks-integration.test.ts`           | 1     | Await the fan-out decision (`listForEvent`), assert the `enqueue` set, with a live subscription as the positive control |
| `gateway/webhooks/delivery-cap-release.test.ts` | 2     | Count real worker ticks (`queue.claim` calls) instead of 80ms                                                           |
| `notifications/events.test.ts`                  | 5     | Await `notification.delivery.attempted`; the negative case gets a matching control event                                |
| `routes/v1/interactions-resolve.test.ts`        | 4     | `whenEnded()`: resolve on the stubbed `res.end()`, bounded at 10s                                                       |
| `routes/v1/jobs-maintenance.test.ts`            | 5     | same                                                                                                                    |
| `routes/v1/proposals.test.ts`                   | 16    | same (`settle()` removed)                                                                                               |
| `routes/v1/routing.test.ts`                     | 7     | same                                                                                                                    |

The DELETE test was renamed. Its old name promised "within 100ms", but it slept 200ms. The new
name states what the test now proves: nothing is enqueued for the deleted subscription.

## 4. Evidence that the old pattern depends on timing

The old test files were taken from `origin/main` and run against source with a 50ms delay injected
into each handler's async path. That delay stands in for a loaded runner. The injections were
temporary and are not part of this change.

- interactions-resolve + jobs-maintenance + notifications/events: old **13 failed / 6 passed**,
  new **19/19 passed**.
- routing + proposals (delay at handler entry): old **23 failed / 4 passed**. In proposals, the
  new tests pass. In routing, a delay at entry made `readBody` miss the fixture's `nextTick` body.
  That is an artefact of where the delay was injected, not a barrier problem. With the delay moved
  to after `readBody`, routing ran old **6 failed / 5 passed** and new **11/11 passed**.
- DELETE test, with a deletion regression injected (`store.delete` made a no-op): the **old test
  passed** (a false green), with and without an extra 250ms lookup delay. The **new test failed**
  in both modes.
- `delivery-cap-release`: no delay was injected. The change makes "several ticks ran" a counted
  fact rather than a property of an 80ms window.

## 5. Not in scope (follow-up filed)

Other orchestrator suites still have sleeps, about 75 sites in about 30 files (for example
`tests/server/http.test.ts`, `tests/server/local-model-broadcast.test.ts`,
`src/workflow/execute-workflow.test.ts` and `tests/agent/backends/pi.test.ts`). Some are real
barriers and some are deliberate. Classifying and converting them is tracked in a separate issue.
