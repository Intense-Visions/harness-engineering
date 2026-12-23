---
'@harness-engineering/core': patch
'@harness-engineering/cli': patch
'@harness-engineering/types': patch
---

Inbound roadmap sync no longer creates an `in-progress` row with no assignee (#1899). When a tracker issue carries the `in-progress` label and nobody is assigned to it, which is the normal state of a GitHub issue, the inbound status write used to leave the row `in-progress` with `assignee: null`, an error-severity RMH005 violation. The transition is now held back and reported in `SyncResult.suppressedInbound` with reason `tracker-in-progress-without-assignee`. It still applies when the ticket names an assignee, or when the local row already has one. Under `forceSync`, an unassign is also refused when the row would stay (or land) `in-progress`, with the same reason; a forced unassign that moves the row off `in-progress` still applies. The `harness roadmap sync` warning header for withheld inbound writes no longer claims the tracker "had no opinion", since this reason is an incomplete opinion.
