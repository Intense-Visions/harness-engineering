---
slug: "validate-checks-the-shape-of-specs-handoffs-and-decision-records"
milestone: "Planning & Process"
order: 25
---

### Validate checks the shape of specs, handoffs and decision records

- **Status:** planned
- **Spec:** —
- **Summary:** The documents the workflow depends on are free-form, so they decay without anyone seeing it. Specs: comparing one adoption's first-quarter proposals (96) with its last (63), those with an assumptions section fell from 35% to 6%, non-goals from 82% to 37%, risks from 34% to 11%, and success criteria that cite a runnable command from 70% to 43%; 58 change directories held only a provenance file and all ten of the last month's proposals had no plan. Handoffs: 42 handoff files used about 170 distinct top-level keys, the `blockers` field was empty in every one, 28 carried leftover work (half under invented keys) and about 16 said complete with open items. A typed handoff schema exists in core, but the skills show raw JSON to write. Decision records: 48 of 82 ADRs were still Proposed or Draft after the code they describe had shipped, ten decisions were reversed after two to seven months, and all 90 decisions in one state snapshot still read "pending user response". Add shape checks to `harness validate`: a proposal has the required sections and at least one criterion with a runnable check, and a change directory is not empty; handoffs are written only through the typed save path, and a handoff that says complete with leftovers fails, with leftovers turned into tracker items at session end; a Proposed decision record whose cited files have merged is flagged, a superseding record must link what it supersedes, and pending decisions older than a threshold are listed. Done when each of the three fixtures (a spec without criteria, a complete handoff with leftovers, a Proposed record for merged code) is reported. Drop spec subsections that have nothing to say instead of requiring them: 20 of 29 specs read carried boilerplate there, and a stated "none" for registrations was wrong four times, so treat "none" as a claim to check. Report a spec whose shipped change differs from it and was never updated (5 of 11 such specs).
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2917
