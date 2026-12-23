---
'@harness-engineering/cli': patch
---

fix(cli): invalid numeric and enumerated flag values are now refused (exit 1, naming the bad value) instead of being coerced or cast. This covers `adoption --limit/--top/--inactive-days`, `search --limit`, `usage daily|sessions --limit`, every craft command's `--max-*`/`--pr-limit`, and the craft enum flags `test-craft --frameworks`, `naming-craft --kinds`, `spec-craft --kinds` and `copy-craft --surfaces`. Those enum flags accept repeated, space-separated or comma-separated values (`--kinds proposal,adr`), and every part is validated. `spec-craft --sections` also splits on commas and canonicalizes each name the way section headings are canonicalized, so `--sections Decisions` now matches. Previously a typo could run with a default, or critique nothing, and exit 0. `adoption retrospective` no longer silently overwrites an existing report; pass `--force` to replace it (#1921, #1957).
