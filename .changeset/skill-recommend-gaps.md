---
'@harness-engineering/cli': patch
---

fix(cli): skill search finds exact names and two-letter domain words; recommend_skills knowledge needs a task

- `search_skills` returns a skill first when the query is its own name: `harness-brainstorming`, `harness brainstorming`, `/harness:brainstorming`, or the bare `brainstorming`. A name match alone used to score 0.15, below the 0.25 cutoff. Searching each skill's exact name now finds all 787 bundled skills (535 before).
- Queries keep the two-letter domain words `ai`, `cd`, `ci`, `db`, `ml`, `qa`, `ts`, `ui` and `ux`, and skill name segments match them. Such a word adds to a skill that also matches a longer query word, and costs nothing to one that does not: "db migration" still finds `drizzle-migrations`, and does not return skills that only say "db". The filler phrase "set up" is dropped, so "set up ci" no longer searches for `set` and returns `db-nested-sets`; it now returns the CI skills.
- `recommend_skills` takes an optional `task`. Knowledge skills (`autoInjectKnowledge`, and the new `knowledgeRecommendations`) are scored against the task, the stack profile and `recentFiles`. Before, the tool scored them against an empty query with no profile, whose best possible score (0.3) was below every cutoff, so it never returned one. Without `task` both lists are empty and `knowledgeNote` says that a task is needed.
- Blank keywords, stack signals and path globs in a skill.yaml are dropped when the index is built. A blank or all-`*` stack signal no longer gives every skill a recency boost for any recently edited file.
