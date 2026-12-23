---
'@harness-engineering/core': patch
---

fix(core): the review floor's hardcoded-secret finding carries the scanner rule its line matches

The heuristic security agent tagged every hardcoded-secret finding `SEC-SEC-001`, the SecurityScanner's AWS access key rule, although it is a generic assignment detector. VALIDATE honors `// harness-ignore <RULE>: <reason>` only for the finding's own rule (#1302), so an annotation naming the rule the scanner actually reports (`SEC-SEC-002` for a generic API key, `SEC-SEC-004` for a password) never matched, and `harness review-ci` reported a critical on lines the scanner already treats as justified. The finding now takes its rule id from the scanner's own secret rules (the first whose pattern matches the line, else `SEC-SEC-002`). An annotation that names a different rule, or none, still does not silence it.
