---
'@harness-engineering/cli': patch
---

fix(mcp): recommend_skills honours the project's `skills.neverSuggest` and `skills.alwaysSuggest`.

Before this, recommend_skills passed no config to the skill dispatcher, so a skill the project bans could be returned, or auto-injected as a knowledge skill, and an always-suggest skill was not forced in.

The MCP skill tools (recommend_skills, search_skills, run_skill) also read the `skills` config from the server's working directory instead of the project named by `path`. They now find the config by searching up from that project.

search_skills still does not apply neverSuggest. It answers an explicit query, and the config documents neverSuggest as a dispatcher setting.

New tests pin three things:

- design_craft counts a file named in both `files` and `benchmarkTargets` as one candidate when deciding to abstain;
- the pre-commit hook's signal trap removes its temp log on SIGTERM under dash;
- recommend_skills honours neverSuggest and alwaysSuggest.
