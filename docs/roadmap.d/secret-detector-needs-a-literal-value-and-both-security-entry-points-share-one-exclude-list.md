---
slug: "secret-detector-needs-a-literal-value-and-both-security-entry-points-share-one-exclude-list"
milestone: "v5.0 — Trust & Security Model"
order: 20
---

### Secret detector needs a literal value, and both security entry points share one exclude list

- **Status:** planned
- **Spec:** —
- **Summary:** Bug. The review floor's hardcoded-secret rule (`packages/core/src/review/agents/security-agent.ts`) reports critical findings on text that holds no secret: a shell example inside a Markdown code block, a workflow line with an unterminated quote, and a placeholder string that says the key is unavailable. One adopter filed this three times over four months, once per file type, and it is still present. A critical false positive on a required review check teaches reviewers that a red review is noise; in a sample of that adopter's PRs, reviewers told authors the red harness review check was a false positive or advisory in 14. Separately, standalone `harness check-security` does not apply the `analysis.exclude` list that `harness ci check` applies to the same scan, so the two commands disagree on one tree and a finding excluded in CI fails locally. Require the rule to see a literal of plausible secret shape (length and entropy, not a placeholder, variable reference or documented example) assigned to a sensitive name; skip fenced code in documentation unless the value passes the same test; add a per-rule path exclude with a required reason; resolve excludes through one function used by both entry points; and build a false-positive corpus from the reported cases that the rule must pass in CI. Done when the three reported shapes produce no finding, a real planted key still does, and both commands report the same findings on a fixture with an exclude.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2921
