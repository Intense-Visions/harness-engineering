# Case Studies

Evidence from real-world repositories built with harness engineering.

## [Built Twice: The same product, with and without AI agents](./built-twice.md)

An anonymized git-history comparison of two builds of the same consumer engagement platform in a regulated industry—rebuilt by an enterprise engineering team using Harness Engineering (not an Intense Visions agency build). Harness Engineering creator Chad Warner participated on the AI-build team and contributed **52%** of its weighted engineering work.

- **2024 — Conventional build:** 9.8 months to launch, 53 committers, 209 engineer-months
- **2026 — AI build (harness-engineered repository):** 8.4 months to launch, 14 committers, 74 engineer-months

| Headline metric              | Conventional |   AI build | Change            |
| ---------------------------- | -----------: | ---------: | ----------------- |
| Engineer-months              |          209 |         74 | **2.8× fewer**    |
| Product code at launch       |   323k lines | 555k lines | **1.7× more**     |
| Test code at launch          |    43k lines | 660k lines | **15× more**      |
| Commits counted AI-written\* |           0% |        95% | 99% in last 3 mo. |
| Secrets committed (triaged)  |          ≈32 |          0 | **None leaked**   |

\* Commits with an AI marker, plus every commit by the lead engineer, who worked only through agents.

- [Read the full case study (Markdown)](./built-twice.md)
- <a href="/case-studies/built-twice-report.html" target="_blank" rel="noopener">Open interactive report with charts</a> (docs site only; on GitHub, use the link below)
- [Read the interactive version on intensevisions.com](https://intensevisions.com/case-studies/built-twice)
