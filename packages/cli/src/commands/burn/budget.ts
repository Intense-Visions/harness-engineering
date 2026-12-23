import {
  human,
  readRawConfig,
  readSummary,
  refresh,
  resolvePaths,
  saveRawConfig,
} from '@harness-engineering/burn';
import chalk from 'chalk';
import { Command } from 'commander';

import { printReport } from './report';
import { parseDecimalValue, parseScaledUnits } from '../../utils/flag-parsers';

/** Parse `250M`, `1.2B`, `800k`, `1.5x` (multiple of the 4wk median), or a raw number. */
export function parseBudget(arg: string, baselineMedian: number | null): number | null {
  // Strict: parseFloat read `250Mx`, `5abc` and `-1` as budgets and dropped the rest.
  // A budget must be > 0 — a zero budget is stored as "not set".
  const a = arg.trim().toLowerCase();
  if (a.endsWith('x')) {
    const multiple = parseDecimalValue(a.slice(0, -1), 0);
    if (multiple === null || multiple <= 0) return null;
    return baselineMedian ? multiple * baselineMedian : null;
  }
  const value = parseScaledUnits(a);
  return value !== null && value > 0 ? value : null;
}

/**
 * Why `arg` could not become a budget. Only blame a missing baseline when there is
 * none and the multiple itself is readable: `250mx` is a typo, not a baseline gap.
 */
function unreadableBudgetHint(arg: string, baselineMedian: number | null): string {
  const isMultiple = arg.trim().toLowerCase().endsWith('x');
  if (baselineMedian === null && isMultiple && parseBudget(arg, 1) !== null) {
    return 'No baseline yet — set an absolute number instead.';
  }
  return `Could not read '${arg}'. Try: 250M, 1.2x, or off`;
}

export function setBudget(arg: string | undefined): number {
  const paths = resolvePaths();

  if (arg === undefined) {
    const current = readRawConfig(paths).weekly_budget_units;
    console.log(`budget: ${current ? `${human(Number(current))} units` : 'not set'}`);
    return 0;
  }

  const cfg = readRawConfig(paths);
  if (['off', 'none', 'clear'].includes(arg.trim().toLowerCase())) {
    cfg.weekly_budget_units = null;
    saveRawConfig(paths, cfg);
    // Must rescan: the cached summary still holds a budget-derived status, so
    // skipping this leaves a stale CRITICAL on the statusline indefinitely.
    refresh(paths);
    console.log(`${chalk.green('Budget cleared')} — back to pace-vs-baseline only.`);
    return 0;
  }

  refresh(paths);
  const median = readSummary(paths)?.baseline.median_units ?? null;
  const value = parseBudget(arg, median);
  if (value === null) {
    console.log(chalk.yellow(unreadableBudgetHint(arg, median)));
    return 1;
  }

  cfg.weekly_budget_units = Math.round(value);
  saveRawConfig(paths, cfg);
  refresh(paths);
  console.log(chalk.green(`Weekly budget set to ${human(value)} units.`));
  return printReport();
}

export function createBudgetCommand(): Command {
  return new Command('budget')
    .description('Set or clear the self-imposed weekly ceiling (250M, 1.2x, or off)')
    .argument('[value]', 'budget value; omit to show the current setting')
    .action((value?: string) => {
      process.exitCode = setBudget(value);
    });
}
