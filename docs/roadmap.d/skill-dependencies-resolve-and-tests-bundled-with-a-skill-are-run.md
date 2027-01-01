---
slug: "skill-dependencies-resolve-and-tests-bundled-with-a-skill-are-run"
milestone: "v5.0 — Enforcement Hardening"
order: 229
---

### Skill dependencies resolve and tests bundled with a skill are run

- **Status:** planned
- **Spec:** —
- **Summary:** `depends_on` in a skill is a plain list of strings that nothing resolves, so a dangling name passes both `harness skill validate` and `harness validate`; one project built its own workflow and tool to catch it. Scripts and tests that ship inside a skill are equally unwatched: one skill carried 24 tests that no runner reached, 7 of 32 local skill directories in the same project held 83 tests, and this toolkit has had the same defect. Resolve every dependency against the merged catalogue (project, installed and bundled) and fail on an unknown name or a cycle. Discover test files under skill directories, report any that no configured test command reaches, and have skill authoring require a run command when a skill bundles scripts. Done when a dangling dependency and a cycle each fail validation with the skill named, and a bundled test outside every runner's reach is reported.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2950
