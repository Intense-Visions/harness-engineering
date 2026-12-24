---
'@harness-engineering/cli': patch
---

fix(cli): neverSuggest skills no longer decide the domain-word fallback; `-ize` only for allow-listed stems

- **A banned skill no longer turns off "fix ci".** `suggest()` decided whether to fall back to the domain word alone ("fix ci" scores skills on "ci") by looking at every indexed skill, including those in `skills.neverSuggest`. So banning one skill about both "fix" and "ci" left "fix ci" with no CI skill at all. Banned skills are now excluded from that decision. This affects `recommend_skills` and `run_skill`; `search_skills` does not read `neverSuggest`.
- **`-ize` only where it keeps the topic.** The `-ize` inflection applied to every stem, so `author` matched "authorized" and `local` matched "localize". It now applies only to a small allowlist chosen from a scan of the catalog (`container`, `memo`, `normal`, `visual`). On the two labelled query sets used for the previous change, results are identical.
