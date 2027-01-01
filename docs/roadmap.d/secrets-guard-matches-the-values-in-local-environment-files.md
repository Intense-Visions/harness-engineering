---
slug: "secrets-guard-matches-the-values-in-local-environment-files"
milestone: "v5.0 — Trust & Security Model"
order: 138
---

### Secrets guard matches the values in local environment files

- **Status:** planned
- **Spec:** —
- **Summary:** Pattern-based secret detection trades missed secrets against noise; both have been reported here. One project using the toolkit wrote a check with no false positives: it reads the values in the developer's own untracked environment files and refuses a commit whose staged diff contains any of them verbatim. Add it as a pre-commit and agent-hook check. Read only untracked, ignored environment files; skip short, common and non-secret values (booleans, ports, local addresses, public prefixes); compare in memory; and report the variable name and location, never the value. It complements pattern rules and replaces none. Done when a staged file with a value from an ignored environment file is refused naming only the variable, common values never match, and no output or log contains the value.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2956
