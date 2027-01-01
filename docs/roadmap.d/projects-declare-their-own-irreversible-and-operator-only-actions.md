---
slug: "projects-declare-their-own-irreversible-and-operator-only-actions"
milestone: "v5.0 — Trust & Security Model"
order: 21
---

### Projects declare their own irreversible and operator-only actions

- **Status:** planned
- **Spec:** —
- **Summary:** The pause protocol's list of irreversible actions is fixed: merge, push, PR, publish, and deleting branches, issues, remote resources or unrecoverable local work. Real projects have their own: a live push of configuration to a production tenant, a content publish, a data migration, a store submission, sending to real users. In one adoption's learnings log, 35 entries across 31 sections restate the same fact, that one such live push is never an agent action, because there was nowhere to declare it; the orchestrator dispatched the human-gated item behind it as a fresh attempt at least six times; and agents separately excluded files that deploy on merge without being asked, because nothing told them which paths were deploy-coupled. Let the project declare, in configuration that only a human can loosen: command patterns and tool names that are irreversible or operator-only, paths whose change deploys on merge, and for each a class (always pause, or never an agent action) with a one-line reason. Feed the list to the pause protocol, the autonomy guard hook, the orchestrator's dispatch filter (an item whose remaining work is operator-only ends as blocked on a human, once) and the fleet confirm step, which shows the declared exclusions. Done when a declared operator-only command is refused by the guard with the project's reason, and an item that needs it is routed to a human once and not re-dispatched. Give each declared action an owner role as well as a class. In the same adoption a live push authorised by the operator after 23 seconds was challenged afterwards by the person who owned that environment; the question had gone to the wrong human. The pause names the owning role and does not accept an answer from another one without recording that it did.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2922
