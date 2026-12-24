# Guides

Welcome to the Harness Engineering Guides section. These guides provide practical, step-by-step instructions for getting started with Harness Engineering and implementing best practices in your projects.

## Available Guides

### [Features Overview](./features-overview.md)

What can harness do? A complete map of every capability — commands, skills, personas, and tools — organized by what you're trying to accomplish. Start here if you want the full picture.

**Best for:** Understanding the full scope of what harness provides

### [Getting Started](./getting-started.md)

New to Harness Engineering? Start here. This guide walks you through:

- Prerequisites and system requirements
- Installation and setup
- Quick start example
- Next steps for deeper learning

**Time to completion:** 15-30 minutes

### [Best Practices](./best-practices.md)

Learn proven patterns and strategies for successful Harness Engineering adoption:

- Common patterns and anti-patterns to avoid
- Code organization and project structure
- Testing strategies and approaches
- Documentation guidelines
- Agent workflow optimization tips

**Best for:** Teams ready to scale beyond basic setup

### [Agent Worktree Patterns](./agent-worktree-patterns.md)

Git workflow guidance for agent-driven development:

- Why branch-per-task is an anti-pattern for agent work
- The worktree-per-milestone pattern
- Practical how-to for creating and managing worktrees
- When to squash-merge vs. regular merge

**Best for:** Teams using agents to implement multi-task milestones

### [Trusted Autonomy](./trusted-autonomy.md)

Let workflow skills run without stopping for approvals, safely:

- Enabling trusted mode in `~/.harness/config.json` or for one session with `harness autonomy set`
- What still pauses: irreversible actions, gates, and self-audit disagreements
- Reading the decision log with `harness autonomy log`
- The threat model and known limitations (persona subagents fail safe)

**Best for:** Users who want brainstorm-to-review runs without babysitting the agent

### [Reading Review Provenance](./review-provenance.md)

Read the review stamp autopilot places in a PR body, and check it:

- What each column means: tier, reviewers run of required, diff range, gate result, overrides
- Gating a receipt with `harness check-review-receipt`
- What the stamp does not prove
- Measuring what the pipeline's reviews let through with `harness review-attribution report`

**Best for:** Reviewers deciding how much to trust a pipeline-built PR

### [Orchestrator Guide](./orchestrator.md)

Learn how to use the Harness Orchestrator to automate your agent workforce:

- Core concepts (Daemon, State Machine, Workflows)
- Setting up `harness.orchestrator.md`
- Monitoring via TUI and HTTP API
- Graceful shutdown and lifecycle management

**Best for:** Operators managing multiple concurrent agents

### [Docker Deployment](./docker.md)

Run and deploy harness via Docker containers:

- Quick start with Docker Compose
- Individual CLI and MCP server usage
- Orchestrator and dashboard deployment
- Agent execution modes and environment variables
- Building images from source

**Best for:** Teams deploying harness as containerized services or running without local Node.js

### [Gateway Tunnel Guide](./gateway-tunnel.md)

Expose a Gateway API bridge to a remote orchestrator (or a remote bridge to a local orchestrator) using a tunnel, since the orchestrator binds `127.0.0.1` by default and only delivers to public `https://` URLs:

- Cloudflare Tunnel, Tailscale, and ngrok as the three canonical patterns
- Per-pattern recipe: install, start, register subscription, verify, teardown
- Both topology variants: bridge-local + orchestrator-remote, and bridge-remote + orchestrator-local
- Troubleshooting table, security notes (HMAC is the authn boundary, not the tunnel), and pointers to the reference Slack bridge

**Best for:** Anyone wiring an external webhook bridge to a running harness orchestrator across hosts

### [Templates and Framework Overlays](./templates-and-overlays.md)

How project scaffolding works -- the template system behind `harness init`:

- Template catalog: 19 templates across 5 languages
- Adoption levels (basic, intermediate, advanced) for TypeScript
- Language bases for Go, Python, Java, and Rust
- Framework overlays (Express, Next.js, FastAPI, Django, Gin, Axum, Spring Boot, and more)
- Template composition, merging, and customization

**Best for:** Understanding what `harness init` generates and how to choose the right template

### [Constraint Sharing](./constraint-sharing.md)

Share architectural and security constraints across projects as portable bundles:

- Creating constraint manifests and exporting bundles
- Manual installation and private registry workflows
- Merge semantics, conflict resolution, and upgrade flows
- Lockfile provenance and uninstall

**Best for:** Teams enforcing consistent architecture across multiple repositories

### [Orchestrator HTTP API and Internals](./orchestrator-api.md)

Deep reference for the Orchestrator's HTTP API, WebSocket interface, and internal subsystems:

- Complete HTTP API reference (state, interactions, chat proxy, analyze, dispatch, maintenance, sessions)
- WebSocket real-time event streaming
- Claim manager (optimistic locking, heartbeat, staleness, startup reconciliation)
- Rate limiter configuration and throttle hierarchy
- Maintenance scheduler (18 built-in tasks, cron scheduling, leader election)
- Task runner execution paths and PR lifecycle management

**Best for:** Developers integrating with the orchestrator API or operating multi-instance deployments

### [Intelligence Pipeline](./intelligence-pipeline.md)

How the LLM-powered intelligence pipeline enriches, scores, and simulates work items before dispatch:

- SEL (Spec Enrichment Layer) — LLM analysis with graph-validated system discovery
- CML (Complexity Modeling Layer) — structural, semantic, and historical complexity scoring
- PESL (Pre-Execution Simulation Layer) — graph-only and full LLM simulation modes
- Effectiveness tracking and agent specialization with temporal decay
- Tuning parameters, provider configuration, and cost considerations

**Best for:** Teams using the orchestrator's intelligence pipeline for automated routing decisions

### [Roadmap Guide](./roadmap-sync.md)

Complete guide to the harness roadmap system — structure, management, sync, and auto-pick:

- Roadmap file structure, feature fields, statuses, and milestones
- Managing features via slash commands and MCP tools
- Configuring GitHub Issues as a bidirectional sync adapter
- Assignment history, affinity scoring, and the auto-pick pilot

**Best for:** Teams using `docs/roadmap.md` for project tracking and planning

### [Roadmap Evidence](./roadmap-evidence.md)

Report roadmap rows linked to a product initiative to a planning tool (IV Work), one way and opt-in:

- Linking rows with the `Initiative` field, and the link check in `manage_roadmap`
- The `roadmap.evidence` config, `harness login ivwork` and `IVWORK_KEY`
- Exactly what is sent, and when: after writes, and `harness roadmap report` snapshots in CI
- Troubleshooting by error code

**Best for:** Teams that track product initiatives in IV Work and want progress from the roadmap

### [Running Maintenance On Demand](./on-demand-maintenance.md)

Run the harness maintenance registry on demand, without an orchestrator, using `harness maintenance run`:

- The overdue-aware default vs `--all`, and which infra tasks are excluded from the sweep
- Report-first by default vs `--fix` (real dispatch when a backend is configured; honest no-backend skip otherwise)
- Reading the consolidated report and `last-run-summary.json`, plus CI exit codes
- The `/harness:maintenance-pipeline` skill and how on-demand complements the cron scheduler

**Best for:** Developers who want to answer "which maintenance did I forget to run?" without standing up an orchestrator

### [Graph Query Guide](./graph-queries.md)

Query the knowledge graph to understand code structure, trace dependencies, and analyze impact:

- ContextQL BFS-based traversal engine -- parameters, filtering, and bidirectional queries
- Complete reference for all 28 node types and 26 edge types
- Common query patterns: dependencies, reverse dependencies, co-changed files, impact analysis
- FusionLayer hybrid search (keyword + semantic)
- MCP tools: `ask_graph`, `query_graph`, `search_similar`, `find_context_for`, `get_relationships`, `get_impact`, `compute_blast_radius`, `detect_anomalies`
- Natural language query pipeline: intent classification, entity extraction, and resolution

**Best for:** Developers and agents querying the knowledge graph for context assembly and impact analysis

### [MCP Tool Workflows](./mcp-workflows.md)

Practical workflows showing how to combine MCP tools for common tasks:

- Starting a new feature (recommend, gather context, assess)
- Code review pipeline (quick check, self-review, full 7-phase review)
- Architecture analysis (graph query, blast radius, failure prediction, decay trends)
- Security checks (vulnerability scan, dependency validation)
- Performance analysis (complexity, baselines, critical paths)

**Best for:** AI agents and developers using harness MCP tools in combination

### [Skill-Proposal Loop](./skill-proposal-loop.md)

Operate the opt-in skill-proposal loop: the two emission surfaces
(`emit_skill_proposal` capture + session-terminus retrospection), the exact
retrospection gating (env flag + analysis provider), how to activate it locally,
and the review → soundness-gate → promotion flow. Inspect live posture with
`harness proposals status`.

**Best for:** Operators enabling and triaging agent-proposed skills

### [Local Model Lifecycle Manager](./local-model-lifecycle.md)

Enable and operate the local model pool: hardware-aware recommendations,
disk-budget-bounded install/swap/evict via the review queue, CLI + dashboard
approve/reject, and known limitations.

**Best for:** Operators running an opt-in, self-managing local model pool

### [Local-Model Execution](./local-execution.md)

Run autonomous **contained** engineering/maintenance tasks on local models,
on-device and safely: the validated coder/reasoner/judge setup, the
`local-eligible` task-fit triage checklist, operating rules (scoped queue,
enforced gates, bounded retries, fresh-server bursts), hardware notes, and the
hybrid escalation variant.

**Best for:** Operators evaluating or running local-model execution of scoped tasks

## How to Use These Guides

1. **Start with Getting Started** if you're new to Harness Engineering
2. **Review Best Practices** once you have a working setup
3. **Reference the Standard Documentation** for detailed principle explanations
4. **Check the Reference Docs** for CLI commands and configuration options

## Quick Links

- [Standard Documentation](/standard/) - Core principles and deep dives
- [Reference Documentation](/reference/) - CLI and configuration reference
- [Implementation Guide](/standard/implementation.md) - Detailed adoption roadmap

---

_Last Updated: 2026-04-18_
