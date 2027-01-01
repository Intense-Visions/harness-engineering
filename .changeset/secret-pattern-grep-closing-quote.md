---
'@harness-engineering/core': patch
---

Fix a hardcoded-secret false positive in both the review security floor and the assignment rules of the security scanner (SEC-SEC-002, SEC-SEC-004). An anchored grep pattern such as `KEY=$(grep '^API_KEY=' .env | cut -d= -f2)` was read as an assignment, because the quote that closes the pattern looked like the quote that opens a value. It is now skipped, unless text is joined directly to the closing quote or a key-like literal follows on the same line.

Both detectors also keep looking past a value that is only a variable reference, so a literal assigned after `A_TOKEN="$X"` on the same line is now reported.

The review security floor no longer reports a quoted prefix plus one plain word of up to 20 letters, such as `'key-unavailable'` or `'API_UNAVAILABLE'`: that is an identifier, not a key. Values with mixed case or digits, and every `sk-` or `pk-` value, are still flagged.
