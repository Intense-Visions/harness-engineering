---
'@harness-engineering/cli': patch
---

fix(craft): every craft tool now lists the files it could not examine instead of skipping them silently or aborting the run (#2765).

Before, most collectors read each candidate inside a swallowing `catch`, so an unreadable file was dropped (naming-craft and test-craft still counted it in `filesScanned`, and spec-craft in `docsScanned`). The collectors that parse TypeScript (code, copy, naming, test) also let a parse failure throw out of the whole run, and design-craft did the same on an unreadable file, so one bad file lost the advisory for every other file.

All eleven craft tools now follow security-craft's model:

- Each unreadable or unparseable candidate is listed in a new `summary.unanalyzable` field (`{ file, reason }[]`, present only when there is one), and the run carries on with the rest.
- The in-session collect output carries the list too, and finalize reads it from the run state.
- A run whose every candidate was unanalyzable abstains with the new reason `no-analyzable-files`.
- The CLI commands list the unexamined files. When a run has no findings but did not examine everything, they print "not a clean result" instead of "No … findings.", and they now print an abstention as one.

Output contract changes, all additive:

- A new optional `unanalyzable` field on each craft summary and collect output.
- `CraftAbstention.reason` gains `'no-analyzable-files'`.
- naming-craft and test-craft `filesScanned`, and spec-craft `docsScanned`, now count only the files actually examined.
