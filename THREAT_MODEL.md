# Threat model

The attackers the harness's own review pipeline defends against, and the ones it does not. The
`security` and `adversarial` reviewers read this file (harness-code-review, "Threat model and
exploit proof"): an attack outside it is a documented limit, never a blocking finding. The full
reasoning is in [ADR 0139](docs/knowledge/decisions/0139-review-receipts-are-claims-recomputed-by-gates.md)
(review receipts are claims recomputed by gates) and
[ADR 0141](docs/knowledge/decisions/0141-security-findings-are-proven-by-exploit.md); this file
only summarises it.

## In scope

- **Honest mistakes and shortcuts** (`honest-mistake`): an agent or a human that runs fewer
  reviewers than it claims, reuses a stale findings file, narrows a range, miscounts, or skips a
  step. The gates recompute what they can so these fail loudly.
- **Content from outside contributors** (`outside-contributor`): PR bodies, issue text and
  branch names written by someone without write access, read by `harness pre-merge-brief`,
  `harness review-attribution record` and the provenance stamp reader. Such text is rendered
  inert and a stamp read from it is shown as stated, never as verified.
- **Third-party repository content** (`third-party-repository`): files of a repository the tool
  reads but does not own (a cloned fork, a PR's tree, a dependency's files), and
  the paths, symlinks and file sizes in it.

## Out of scope

- **A session forging files it writes itself** (`malicious-session`): the receipts, findings
  files, round archives and `autopilot-state.json` are written by the session under review. A
  session that deliberately forges them, or rewrites its own remote-tracking refs, is not
  defended against; the gates make such a claim visible on the stamp, they do not prove it false.
- Other accounts on the same machine (`local-user`) and other tenants (`other-tenant`): the
  harness runs as one user in that user's checkout.
- Compromised dependencies (`compromised-dependency`) are the supply-chain audit's to find, not
  the review gate's.
