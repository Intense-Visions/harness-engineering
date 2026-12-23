---
'@harness-engineering/core': patch
---

Inbound roadmap sync no longer creates an `in-progress` row with no assignee (#1899). When a tracker issue carries the `in-progress` label and nobody is assigned to it, which is the normal state of a GitHub issue, the inbound status write used to leave the row `in-progress` with `assignee: null`, an error-severity RMH005 violation. The transition is now held back and reported in `SyncResult.suppressedInbound` with reason `tracker-in-progress-without-assignee`. It still applies when the ticket names an assignee, or when the local row already has one.
