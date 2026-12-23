---
'@harness-engineering/cli': patch
---

fix(cli): skill matching uses whole words in names, descriptions and match reasons

- The skill dispatcher (Tier 1 suggestions, `search_skills`, `recommend_skills`) matched skill name segments and descriptions by substring: the query word `brainstorming` matched the skill `events-event-storming`, `form` matched a description saying "performance", and `set` matched "keyset". They now match whole words and their inflections, like keywords already did (#2758).
- Query terms drop leading and trailing punctuation, so `test,` is the term `test` and finds the same skills (it found none before). `c++` keeps its suffix.
- `matchContent` match reasons no longer list a skill keyword that is only a substring of a spec keyword (`orm` inside `brainstorming`), or a blank keyword.
- A blank or whitespace-only keyword matches nothing.
- `harness-auth` gains the keyword `login`. "add oauth login" used to find it only because the name segment `auth` is a substring of `oauth`.
- Faster: `containsMarker` skips the regex when the marker is not in the text at all. On the bundled catalog, `suggest` and `matchContent` take less time than before this change, despite the extra whole-word checks.
