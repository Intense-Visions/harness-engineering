---
'@harness-engineering/cli': patch
---

The skill dispatcher's `scoreSkill` stays within its documented 0-1 range (#1904). The keyword component divided the number of matching skill keywords by the number of query terms, so a skill with six `testing` keywords scored 1.8 on the one-word task `testing`, was auto-injected as knowledge, and outranked a skill forced with `alwaysSuggest`. It now counts the query terms a keyword matches, like the name and description components.

Skill search and suggestions also no longer lose results because of that correction. Filler words such as `add`, `the` and `new` are dropped from the query before scoring, and the score cutoffs (search 0.25, suggest 0.4 / 0.7) apply as before to one- and two-term queries but scale down for longer ones, never below half. `add oauth login` finds `harness-auth` again, and `create a new skill` now finds `harness-skill-authoring`.
