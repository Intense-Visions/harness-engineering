---
slug: "declared-scoping-keys-make-a-missing-tenant-or-subject-term-visible-to-a-static-rule"
milestone: "v5.0 — Trust & Security Model"
order: 137
---

### Declared scoping keys make a missing tenant or subject term visible to a static rule

- **Status:** planned
- **Spec:** —
- **Summary:** Access and tenancy gaps are present from the first version and are found late. Of 153 authorisation, tenancy and exposure issues classified in one adoption only 12 read as regressions, and the median file was 91 days old when the issue was filed. The shapes were visible in the source: a cache key built from a member id with no tenant term, a document id with the same omission, a filter applied only in the client, each beside a sibling that did it correctly. No rule in the security scanner covers access control. Let a project declare its scoping keys and, per store (cache, documents, database, storage), where they must appear; add a rule that reports keys, ids and queries built from a subject identifier without the scoping term, and a sibling check that reports the one call in a group which omits what the others include. Complements the generated primitives in `verification-by-construction` and the route access inventory. Without a declaration the rule abstains and says so. Done when the three recorded shapes are reported in a fixture, correct siblings are not, and an undeclared project reports not configured.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2955
