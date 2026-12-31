---
slug: "supervised-decisions-are-recorded-so-trust-can-widen-on-evidence"
milestone: "v5.0 — Trust & Security Model"
order: 134
---

### Supervised decisions are recorded so trust can widen on evidence

- **Status:** planned
- **Spec:** —
- **Summary:** The pause protocol records auto-decisions only in trusted mode; in supervised mode its rule is to record nothing. That discards the evidence needed to decide whether trust is warranted. In one adoption 53 of 79 recommended defaults (67%) were accepted unchanged in formal questions and 79% of conversational offers were, but the acceptance differed sharply by class, and nobody could see it: 52 sessions held no decision log and autonomy was never raised. Record, in supervised mode, each recommendation with its class, the option recommended, the option the human chose and the time it waited, in the same decision log with a distinct decider value. Report acceptance per class with sample sizes, and propose (never apply) widening for a class whose acceptance is above a configured floor over enough samples, naming the overrides as counter-evidence. A class that includes irreversible actions or gates is never proposed. Done when a supervised fixture session writes one record per recommendation, `harness autonomy log` reports acceptance per class with its denominator, and a class below the floor or the sample size is reported as not eligible.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2936
