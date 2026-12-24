---
'@harness-engineering/core': patch
---

fix(core): the review floor's hardcoded-secret finding honors `harness-ignore` for the scanner rules its line matches

The heuristic security agent tagged every hardcoded-secret finding `SEC-SEC-001`, the SecurityScanner's AWS access key rule, although it is a generic assignment detector. VALIDATE honors `// harness-ignore <RULE>: <reason>` only for the finding's own rule (#1302), so an annotation naming the rule the scanner actually reports (`SEC-SEC-002` for a generic API key, `SEC-SEC-004` for a password) never matched. As a result, `harness review-ci` reported a critical on lines the scanner already treats as justified.

The finding now records every scanner secret rule its line matches (`securityRuleIds`) and shows the most specific one (`securityRuleId`): a provider rule such as `SEC-SEC-006` (Anthropic) or `SEC-SEC-009` (GitHub) before the generic `SEC-SEC-002`/`SEC-SEC-004`, and `SEC-SEC-002` when no scanner rule matches. VALIDATE silences the finding only when every one of those rules carries a justified annotation, the same condition under which the scanner reports nothing on the line. An annotation for the generic rule therefore never silences a real provider key. An annotation that names a different rule, or none, does not silence the finding either.

VALIDATE also now requires the reason, as the scanner does. `// harness-ignore SEC-SEC-002`, or `// harness-ignore SEC-SEC-002:` with nothing after the colon, no longer silences a review-floor finding. The scanner never lets such an annotation pass silently: it reports that the suppression needs a justification. The floor has no such finding to emit, so it keeps the original one. As in the scanner, a same-line annotation takes precedence over one on the line above.
