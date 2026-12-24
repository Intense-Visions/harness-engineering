---
'@harness-engineering/cli': patch
---

fix(mcp): the skill dispatcher's knowledge suggestions honour `skills.neverSuggest` and `skills.alwaysSuggest`.

recommend_skills passed no config to the skill dispatcher, so a skill the project bans could be returned, or auto-injected as a knowledge skill, and an always-suggest skill was not forced in. It now passes the project's `skills` config.

The dispatcher itself checked neverSuggest only while scoring. Its two related-skills walks (from auto-injected knowledge skills and from recommended behavioral skills) added a banned skill when an allowed one named it as related. Both walks now skip banned skills, and the returned lists are filtered as a backstop.

The MCP skill tools (recommend_skills, search_skills, run_skill) also read the `skills` config from the server's working directory instead of the project named by `path`. They now find the config by searching up from that project.

Scope: these settings govern the dispatcher's suggestions. They do not filter the health-based `recommendations` of recommend_skills and `harness recommend`, which come from health signals, nor an explicit search_skills query. The configuration reference now says so.

New tests pin three further things:

- design_craft counts a file named in both `files` and `benchmarkTargets` as one candidate when deciding to abstain;
- the pre-commit hook's signal trap removes its temp log on SIGTERM under dash, and on CI the dash leg must run;
- recommend_skills, search_skills and run_skill read the config of the `path` project.
