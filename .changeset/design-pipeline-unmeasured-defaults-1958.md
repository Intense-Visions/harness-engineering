---
'@harness-engineering/cli': patch
---

`design-pipeline` no longer reports unmeasured defaults as measurements (#1958). The result now includes `phasesSkipped` (`'freshen'` under `--no-freshen`, `'fix'` without `--fix`, `'fill'` under `--no-fill`) in both the CLI `--json` output and the `run_design_pipeline` MCP output. The human report prints `FRESHEN  skipped (--no-freshen): inputs not measured`, `FIX      not run (pass --fix)` and `FILL     skipped (--no-fill): …` instead of the zero values those phases never measured. `inputs` now holds only what FRESHEN found. FILL records the files it scaffolds in `bootstrapped` and no longer overwrites `inputs`, which had made a bare run on an empty project report a design system it did not have.
