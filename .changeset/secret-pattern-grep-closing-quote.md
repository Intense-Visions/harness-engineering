---
'@harness-engineering/core': patch
---

Fix a hardcoded-secret false positive in both the review security floor and the assignment rules of the security scanner (SEC-SEC-002, SEC-SEC-004). An anchored grep pattern was read as an assignment:

```sh
KEY=$(grep '^API_KEY=' .env | cut -d= -f2)
```

This happened because the quote that closes the pattern looked like the quote that opens a value. It is now skipped when nothing later on the line could be a secret: only options, short words, lowercase file paths and variable references. A line that greps for a name and then writes a literal is still reported.

Both detectors also keep looking past a value that is only a variable reference, so a literal assigned later on the same line is now reported.

The review security floor no longer reports a quoted prefix plus one plain word of up to 20 letters, such as `'key-unavailable'` or `'API_UNAVAILABLE'`: that is an identifier, not a key. Values with mixed case or digits, and every `sk-` or `pk-` value, are still flagged.
