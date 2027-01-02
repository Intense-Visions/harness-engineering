---
'@harness-engineering/core': patch
---

Fix a hardcoded-secret false positive in both the review security floor and the assignment rules of the security scanner (SEC-SEC-002, SEC-SEC-004). An anchored grep pattern was read as an assignment:

```sh
KEY=$(grep '^API_KEY=' .env | cut -d= -f2)
```

This happened because the quote that closes the pattern looked like the quote that opens a value. It is now skipped when `grep` runs the pattern and every other command on the line only reads, such as `cut`, `head` or `exit`, or uses only variable references. A piped substitution inside double quotes, `KEY="$(grep ... | cut ...)"`, is still reported. A line that greps for a name and then writes a value is still reported.

Both detectors also keep looking past a value that is only a variable reference, so a literal assigned later on the same line is now reported.

The review security floor no longer reports a quoted prefix plus one plain word of up to 20 letters, such as `'key-unavailable'` or `'API_UNAVAILABLE'`: that is nearly always an identifier. The cost is that a secret made of one plain word behind such a prefix is no longer reported by this check. Values with mixed case or digits, and every `sk-` or `pk-` value, are still flagged.
