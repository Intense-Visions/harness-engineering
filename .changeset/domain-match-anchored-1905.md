---
'@harness-engineering/cli': patch
---

Skill content matching no longer matches domain and category markers inside other words (#1905). The two-letter design marker `ui` made `build` and `guide` full design matches, `ci` matched `decide`, and `orm` matched `performance`. `computeDomainMatch`, `inferDomain` and the match category now match markers as whole words or their inflections (`test`/`testing`, `encrypt`/`encryption`), so unrelated skills stop reaching the `consider` tier on domain cross-talk alone.
