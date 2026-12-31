# Recheck: does the patched prompt block fewer bad changes?

The first run (`../outcome-eval`, 2 tries per case) showed bad changes blocked 30 of 44
times with the current prompt and 24 of 44 with the patched one. This run repeats only the
22 bad-change cases, 6 tries each, with the same runner, cases, patch and model
(`claude-sonnet-5-6`). The measure, blocked rate on these new calls alone, was fixed first.

| Bad changes, 132 tries per prompt | Current | Patched |
| --- | --- | --- |
| Blocked (rejected with high confidence) | 78 | 81 |
| Caught | 125 | 125 |

Difference in blocked rate: +2.3 points, 95% range -4.5 to +8.3 (resampled by source
commit, 11 commits). The earlier drop did not repeat.

To rerun, set `OE_ONLY` to the comma-separated case ids and run from the repository root:

    node .claude/hillclimb/outcome-eval/run-eval.mjs --flow .claude/hillclimb/outcome-eval-recheck \
      --variant <baseline|v1> --model claude-sonnet-5-6 --reps 6 --concurrency 3

Rows already in `results.jsonl` are kept, so use a new `--flow` folder for a fresh run.
