---
'@harness-engineering/cli': patch
---

The skill dispatcher's `scoreSkill` stays within its documented 0-1 range (#1904). The keyword component divided the number of matching skill keywords by the number of query terms, so a skill with six `testing` keywords scored 1.8 on the one-word task `testing`, was auto-injected as knowledge, and outranked a skill forced with `alwaysSuggest`. It now counts the query terms a keyword matches, like the name and description components.
