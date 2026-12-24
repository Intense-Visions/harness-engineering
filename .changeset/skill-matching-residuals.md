---
'@harness-engineering/cli': patch
---

fix(cli): skill matching residuals — "set-up" filler, domain-word fallback, recommendation cutoff, `-ize` inflections, whole-word phase ordering

- **"set-up" is filler like "set up".** `queryTermsOf` dropped "set up" but kept the hyphenated `set-up` as a term, and that term matched the keyword `set`. As a result, "set-up ci" found `zod-array-validation` and no CI skill.
- **Domain words stand alone when the other words only say what is wrong.** A two-letter domain word (`ci`, `db`, `ui`, …) only adds to a match on a longer term, so "fix ci" and "ci failing" found no CI skill: no CI skill is about "fix" or "failing". When every longer word of the task is a problem word (fix, failing, broken, error, debug, …) and no skill matches the domain word together with one of them in its keywords or name, `search_skills` and `suggest()` now score each skill that matches no longer word on the domain words alone. A task with a longer word that names a topic ("ui accessibility audit", "ci caching dependencies", "db migration") is scored as before, so a skill matching only `ui` or `ci` never outranks the skills about that topic.
- **Recommendation cutoff 0.4 → 0.34 (`RECOMMEND_CUTOFF`).** A skill whose keywords match every term scores 0.3 plus its description share, so "oauth2 login" scored `harness-auth` 0.35 and `suggest()` recommended nothing. On a 30-query labelled sample, 0.34 raised the queries with a relevant recommendation from 13 to 19, with precision within one result of 0.4's: 31/35 before, 46/52 after. 0.32 and 0.30 lowered precision.
- **`-ize` inflections.** `container` now matches "containerize", "containerized" and "containerizing". The `-ization` nouns are left out because they drift from short stems (`author` → "authorization", `local` → "localization").
- **Phase ordering by whole words.** `sequenceRecommendations` matched its diagnostic/fix/validation words as substrings of skill names, so a `latest-*` skill counted as a test skill and a `prefix-*` skill as a fix skill. It now matches whole words or their inflections. No bundled skill changes phase.
