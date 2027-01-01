---
slug: "cli-version-staleness-is-reported-and-upgrades-preview-what-they-change"
milestone: "v1.0 Distribution"
order: 0
---

### CLI version staleness is reported and upgrades preview what they change

- **Status:** planned
- **Spec:** —
- **Summary:** An adopter's CI ran the CLI six major versions behind for months without any signal, then ran one version in one workflow and another in seven for four more months, so local and CI runs disagreed on the same tree. Upgrades were avoided because each one changed results with no way to tell a new detector from new code: one release began scanning another file type and flipped `ci check` from passing to failing on 18 findings, and an earlier one enabled a drift detector that reported 1,614 findings, after which the gate was disabled and stayed disabled after the upstream fix shipped. Two CI failures were a transitive dependency returning 404 during an unpinned global install. Three additions. Staleness: `harness doctor` and `ci check` print the running version against the latest and against a repo-declared pin, warn past a threshold of majors, and fail when workflows in one repository pin different versions; templates stamp the current version at render time and install from a lockfile-backed manifest that dependency bots can update. Upgrade preview: `harness update --preview` runs old and new versions on the same tree, reports the delta by check as "new detector" findings, and offers to baseline exactly that delta. Unblock report: on update, list disabled gates, skips and overrides whose cited upstream issue has closed. Done when a stale or mixed pin is reported, a preview shows the finding delta before anything changes, and a skip citing a fixed upstream issue is listed.
- **Blockers:** —
- **Plan:** —
- **Assignee:** —
- **Priority:** —
- **External-ID:** github:Intense-Visions/harness-engineering#2900
