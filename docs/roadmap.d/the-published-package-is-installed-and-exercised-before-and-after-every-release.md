---
slug: "the-published-package-is-installed-and-exercised-before-and-after-every-release"
milestone: "v5.0 — Enforcement Hardening"
order: 227
---

### The published package is installed and exercised before and after every release

- **Status:** planned
- **Spec:** —
- **Summary:** Maintainers run the build output of the current commit; adopters run the package from the registry. Workflows in this repository call the built output 46 times and the installed package once, for its version, help and imports, so packaging, version-pin, upgrade and fresh-project defects reach adopters unseen: 37 of 85 environment-class bugs were reported by people outside the primary authors, a higher share than for bugs overall, and 89 of 120 releases were followed by another within 48 hours. Add a job that packs the packages as they would be published, installs them into empty fixture projects (a single-package repository, a workspace, a non-JavaScript project, and Windows), then runs initialisation, a first commit through the generated hooks, validation, the CI check and an upgrade from the previous release. Run it before publishing and nightly against the registry version. Each step reports what it examined, so an empty pass fails. Done when a package with a missing file, a hook that cannot launch, or a template pinned to an old version turns the job red.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2948
