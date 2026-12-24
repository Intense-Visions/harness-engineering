---
'@harness-engineering/types': minor
'@harness-engineering/core': minor
'@harness-engineering/cli': minor
---

Roadmap rows can carry an optional `- **Initiative:** <kind>:<ref>` bullet (for example `ivwork:F-12`) naming the product initiative the row serves, for evidence reporters. It parses into `RoadmapFeature.initiative`, round-trips byte for byte in monolith and sharded roadmaps (an authored `—` is kept), is emitted after `External-ID` only when set, and is a modeled field, so the monolith write guard never refuses a roadmap that uses it. A value outside `^[a-z][a-z0-9-]{1,19}:[A-Za-z0-9._/-]{1,64}$` is a parse error naming the row. In file-less mode it rides in the issue body's `harness-meta` block (`initiative:`), read and written by the GitHub Issues and Linear trackers and carried over by `harness roadmap migrate --to=file-less`. Core exports `INITIATIVE_PATTERN`, `INITIATIVE_SHAPE_HINT` and `isValidInitiative`. `manage_roadmap` `add` and `update` take `initiative` in both modes (`null` or `""` clears it on update); a malformed value is refused before anything is written, and in file-less mode a tracker that did not keep the value is reported with a warning.
