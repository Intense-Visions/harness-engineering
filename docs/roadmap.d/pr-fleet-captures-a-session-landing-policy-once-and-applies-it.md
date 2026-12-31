---
slug: "pr-fleet-captures-a-session-landing-policy-once-and-applies-it"
milestone: "Fleet Family — Batch Orchestration"
order: 39
---

### pr-fleet captures a session landing policy once and applies it

- **Status:** planned
- **Spec:** —
- **Summary:** In eight weeks of recorded sessions the operator typed a merge authorisation about 44 times, most of them the same standing instruction repeated per PR ("land what is ready", "land anything with the reviews it needs"). `pr-fleet` takes a checked land set at CONFIRM but has no way to hold a standing policy for PRs that become ready later in the session, so it stops at each one. Let CONFIRM capture a session-scoped landing policy in explicit terms (which authors, which paths or labels are excluded, what review and check evidence is required, whether a human change request always blocks), record it as a typed decision, and apply it to every PR that later meets it, re-asking only for PRs outside the policy. The policy never widens itself, expires with the session, and every land made under it is listed in the report with the clause that authorised it. Done when a PR that becomes ready mid-session lands under a recorded policy without a new prompt, and a PR outside the policy still stops for the human. Allow project scope as well as session scope, with an expiry: 11 of 96 formal questions in that adoption asked the same landing scope again in a later run, and a long policy was pasted twice. A project-scoped policy is stored where only a human can loosen it, is shown at CONFIRM each time it is used, and lapses at its expiry.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2871
