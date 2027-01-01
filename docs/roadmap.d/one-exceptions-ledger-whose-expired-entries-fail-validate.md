---
slug: "one-exceptions-ledger-whose-expired-entries-fail-validate"
milestone: "v5.0 — Enforcement Hardening"
order: 44
---

### One exceptions ledger whose expired entries fail validate

- **Status:** planned
- **Spec:** —
- **Summary:** Temporary softening becomes permanent when nothing reads the expiry. In one adoption the harness CI job stayed `continue-on-error` for six months, a `--skip` outlived the expiry written beside it, all five entries in `.harness/config-overrides.json` had expired and were still in the file, and a step-level `continue-on-error` showed a failing review with two blocking findings as green. `protect-config` already ignores an expired override, and this repository gates its dependency-audit register, but there is no general ledger for skipped checks, known-red gates, soft-gated CI steps or quarantined tests, and nothing reports an entry past its date. Define one exceptions ledger (what is excepted, owner, tracking issue, expiry, reason), have `harness validate` fail on an expired or malformed entry and warn ahead of expiry, give soft gates a dated promotion plan in the same ledger, and add a strict mode that runs with every exception lifted to show what they hide. Done when an expired entry fails validate with the entry named, a skip or soft gate without a ledger entry is reported, and `--strict` prints the findings the exceptions currently suppress. Include test quarantine: an entry for a parked test needs an issue and an expiry of 90 days or less, closing the issue while the test is still parked fails, and the entry is released when the test passes unparked. In one adoption 75 tests were parked in ten weeks and stayed so for a median of about 33 days. Credentials with a known expiry fit the same ledger and open a rotation issue before the date.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2874
