---
'@harness-engineering/cli': patch
---

The skill dispatcher's `scoreSkill` stays within its documented 0-1 range (#1904). The keyword component divided the number of matching skill keywords by the number of query terms, so a skill with six `testing` keywords scored 1.8 on the one-word task `testing`, was auto-injected as knowledge, and outranked a skill forced with `alwaysSuggest`. It now counts the query terms a keyword matches, like the name and description components.

Skill search and suggestions also no longer lose results because of that correction, and are more precise. Filler words such as `add`, `the` and `make` are dropped from the query before scoring (never a word that is itself a catalog keyword, like `new` or `get`), repeated words count once, and the score cutoffs (search 0.25, suggest 0.4 / 0.7) apply as before to one- and two-term queries but scale down for longer ones, never below half. A skill keyword now matches only a whole query word, so the two-letter keyword `in` no longer matches `monitoring` or `integration`. A search made only of filler words returns nothing instead of the whole catalog. `add oauth login` finds `harness-auth` again.
