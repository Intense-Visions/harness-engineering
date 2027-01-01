---
'@harness-engineering/core': patch
---

Fix a hardcoded-secret false positive in both the review security floor and the SEC-SEC-002 scanner rule. When `NAME=` directly follows the opening quote of a string (an optional `^` or name prefix aside), as in `KEY=$(grep '^API_KEY=' .env | cut -d= -f2)`, the quote after `=` is that same quote character, and the word ends there, the quote now counts as closing the grep pattern rather than opening a secret value. Literals nested in a string of the other quote type, unterminated literals outside any string, literals after a stray quote such as a contraction, values joined directly to the closing quote (as in `docker run -e`), and later literals on the same line are still flagged.

The review security floor also no longer reports a quoted prefix plus one plain word, such as `'key-unavailable'`, `'token_expiredsession'` or `'API_UNAVAILABLE'`, as a hardcoded secret: that is an identifier, not a key. A prefixed value whose suffix mixes case or contains digits (an `sk-` prefix followed by mixed-case letters, or a `key-` prefix followed by hex digits) is still flagged.
