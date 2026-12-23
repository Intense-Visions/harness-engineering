import { Command, Option } from 'commander';
import type { UsageRecord } from '@harness-engineering/types';
import { logger } from '../output/logger';
import { integerFlag } from '../utils/flag-parsers';

type PricingDataset = Awaited<
  ReturnType<typeof import('@harness-engineering/core').loadPricingData>
>;

interface LoadResult {
  records: UsageRecord[];
  pricingData: PricingDataset | null;
}

async function loadAndPriceRecords(
  cwd: string,
  includeClaudeSessions = false
): Promise<LoadResult> {
  const { readCostRecords, loadPricingData, calculateCost, parseCCRecords } =
    await import('@harness-engineering/core');

  const records = readCostRecords(cwd);

  if (includeClaudeSessions) {
    const ccRecords = parseCCRecords();
    records.push(...ccRecords);
  }

  if (records.length === 0) return { records, pricingData: null };

  const pricingData = await loadPricingData(cwd);
  for (const record of records) {
    if (record.model && record.costMicroUSD == null) {
      const cost = calculateCost(record, pricingData);
      if (cost != null) record.costMicroUSD = cost;
    }
  }
  return { records, pricingData };
}

/**
 * Compute estimated savings from cache reads in microdollars.
 * savings = cacheReadTokens * (inputPer1M - cacheReadPer1M) / 1M
 */
function computeCacheSavings(
  cacheReadTokens: number | undefined,
  model: string | undefined,
  pricingData: PricingDataset | null
): number | null {
  if (!cacheReadTokens || !model || !pricingData) return null;
  const pricing = pricingData.get(model);
  if (!pricing || pricing.cacheReadPer1M == null) return null;
  const savingsUSD = (cacheReadTokens / 1_000_000) * (pricing.inputPer1M - pricing.cacheReadPer1M);
  return Math.round(savingsUSD * 1_000_000);
}

function formatMicroUSD(microUSD: number | null): string {
  if (microUSD == null) return 'N/A';
  return '$' + (microUSD / 1_000_000).toFixed(4);
}

function formatTokenCount(count: number): string {
  if (count >= 1_000_000) return (count / 1_000_000).toFixed(1) + 'M';
  if (count >= 1_000) return (count / 1_000).toFixed(1) + 'K';
  return String(count);
}

function formatPercent(ratio: number): string {
  return (ratio * 100).toFixed(1) + '%';
}

function computeCacheHitRate(
  cacheReadTokens: number | undefined,
  inputTokens: number
): number | null {
  if (cacheReadTokens == null || cacheReadTokens === 0 || inputTokens === 0) return null;
  return cacheReadTokens / inputTokens;
}

function formatModels(models: string[]): string {
  if (models.length === 0) return 'unknown';
  if (models.length === 1) return models[0] ?? 'unknown';
  return `${models[0] ?? 'unknown'} and ${models.length - 1} other${models.length - 1 > 1 ? 's' : ''}`;
}

type DayRecord = Awaited<
  ReturnType<typeof import('@harness-engineering/core').aggregateByDay>
>[number];

function enrichDayForJson(day: DayRecord, pricingData: PricingDataset | null) {
  const hitRate = computeCacheHitRate(day.cacheReadTokens, day.tokens.inputTokens);
  const savings = computeCacheSavings(day.cacheReadTokens, day.models[0], pricingData);
  return {
    ...day,
    ...(hitRate != null ? { cacheHitRate: Math.round(hitRate * 1000) / 1000 } : {}),
    ...(savings != null ? { cacheSavingsMicroUSD: savings } : {}),
  };
}

function formatDayCacheColumns(day: DayRecord, pricingData: PricingDataset | null): string {
  const rate = computeCacheHitRate(day.cacheReadTokens, day.tokens.inputTokens);
  const savings = computeCacheSavings(day.cacheReadTokens, day.models[0], pricingData);
  const rateStr = rate != null ? formatPercent(rate).padStart(5) : '    -';
  const savingsStr = savings != null ? formatMicroUSD(savings).padStart(7) : '    N/A';
  return ' | ' + rateStr + ' | ' + savingsStr;
}

function printDailyTable(limited: DayRecord[], pricingData: PricingDataset | null): void {
  const hasCacheData = limited.some((d) => d.cacheReadTokens != null && d.cacheReadTokens > 0);

  const cacheHeader = hasCacheData ? ' | Cache  | Saved  ' : '';
  const cacheDivider = hasCacheData ? ' | ------ | -------' : '';
  const header =
    'Date         | Sessions | Input     | Output    | Model(s)                     | Cost  ' +
    cacheHeader;
  const divider =
    '-------------|----------|-----------|-----------|------------------------------|-------' +
    cacheDivider;
  logger.info(header);
  logger.info(divider);

  for (const day of limited) {
    const date = day.date.padEnd(12);
    const sessions = String(day.sessionCount).padStart(8);
    const input = formatTokenCount(day.tokens.inputTokens).padStart(9);
    const output = formatTokenCount(day.tokens.outputTokens).padStart(9);
    const models = formatModels(day.models).padEnd(28);
    const cost = formatMicroUSD(day.costMicroUSD);
    const cacheCol = hasCacheData ? formatDayCacheColumns(day, pricingData) : '';
    logger.info(`${date} | ${sessions} | ${input} | ${output} | ${models} | ${cost}${cacheCol}`);
  }
}

function registerDailyCommand(usage: Command): void {
  usage
    .command('daily')
    .description('Show per-day token usage and cost')
    // Canonical flag — spelled the same as `sessions --limit` so the surface is guessable.
    .option('--limit <n>', 'Number of days to show (default: 7, max: 90)', integerFlag(), 7)
    // Hidden, deprecated alias of `--limit`. Kept working for backward compatibility
    // (`usage` is a published contract); hidden from --help and emits a stderr notice.
    .addOption(
      new Option('--days <n>', 'Deprecated alias of --limit').argParser(integerFlag()).hideHelp()
    )
    .action(async (opts, cmd) => {
      const globalOpts = cmd.optsWithGlobals();
      // `--days` is a deprecated alias for `--limit`; both select the first N day rows.
      // `--limit` wins when explicitly provided, otherwise fall back to `--days`, then default.
      const daysProvided = opts.days !== undefined;
      if (daysProvided) {
        console.error(
          'warning: `usage daily --days <n>` is deprecated; use `--limit <n>` instead.'
        );
      }
      const limitExplicit = cmd.getOptionValueSource('limit') === 'cli';
      const rawLimit = limitExplicit ? opts.limit : daysProvided ? opts.days : opts.limit;
      const days = Math.min(rawLimit as number, 90);
      const cwd = process.cwd();

      const { records, pricingData } = await loadAndPriceRecords(
        cwd,
        globalOpts.includeClaudeSessions
      );
      if (records.length === 0) {
        if (globalOpts.json) console.log(JSON.stringify([]));
        else logger.info('No usage data found. Run some harness sessions first.');
        return;
      }

      const { aggregateByDay } = await import('@harness-engineering/core');
      const limited = aggregateByDay(records).slice(0, days);

      if (globalOpts.json) {
        console.log(
          JSON.stringify(
            limited.map((d) => enrichDayForJson(d, pricingData)),
            null,
            2
          )
        );
        return;
      }

      printDailyTable(limited, pricingData);
    });
}

function registerSessionsCommand(usage: Command): void {
  usage
    .command('sessions')
    .description('List recent sessions with token usage and cost')
    .option('--limit <n>', 'Number of sessions to show (default: 10, max: 100)', integerFlag(), 10)
    .action(async (opts, cmd) => {
      const globalOpts = cmd.optsWithGlobals();
      const limit = Math.min(opts.limit as number, 100);
      const cwd = process.cwd();

      const { records } = await loadAndPriceRecords(cwd, globalOpts.includeClaudeSessions);
      if (records.length === 0) {
        if (globalOpts.json) {
          console.log(JSON.stringify([]));
        } else {
          logger.info('No usage data found. Run some harness sessions first.');
        }
        return;
      }

      const { aggregateBySession } = await import('@harness-engineering/core');
      const sessionData = aggregateBySession(records);
      const limited = sessionData.slice(0, limit);

      if (globalOpts.json) {
        console.log(JSON.stringify(limited, null, 2));
        return;
      }

      const header =
        'Session ID           | Started              | Duration  | Tokens    | Model                | Cost';
      const divider =
        '---------------------|----------------------|-----------|-----------|----------------------|--------';
      logger.info(header);
      logger.info(divider);

      for (const s of limited) {
        const id = s.sessionId.slice(0, 20).padEnd(20);
        const started = s.firstTimestamp.slice(0, 19).padEnd(20);
        const durationMs =
          new Date(s.lastTimestamp).getTime() - new Date(s.firstTimestamp).getTime();
        const durationMin = Math.max(1, Math.round(durationMs / 60000));
        const duration = `${durationMin}m`.padStart(9);
        const tokens = formatTokenCount(s.tokens.totalTokens).padStart(9);
        const model = (s.model ?? 'unknown').slice(0, 20).padEnd(20);
        const cost = formatMicroUSD(s.costMicroUSD);
        logger.info(`${id} | ${started} | ${duration} | ${tokens} | ${model} | ${cost}`);
      }
    });
}

type SessionRecord = Awaited<
  ReturnType<typeof import('@harness-engineering/core').aggregateBySession>
>[number];

function reportSessionNotFound(id: string, sessionData: SessionRecord[], useJson: boolean): void {
  // Fuzzy match: find sessions containing the given id as substring
  const fuzzy = sessionData.filter(
    (s) => s.sessionId.includes(id) || id.includes(s.sessionId.slice(0, 8))
  );
  const suggestions = fuzzy.slice(0, 3).map((s) => s.sessionId);
  const errMsg = `Session "${id}" not found.`;

  if (useJson) {
    console.log(JSON.stringify({ error: errMsg, suggestions }));
    return;
  }

  logger.error(errMsg);
  if (suggestions.length > 0) {
    logger.info('Did you mean:');
    for (const s of suggestions) {
      logger.info(`  ${s}`);
    }
  }
}

function printSessionDetail(match: SessionRecord, pricingData: PricingDataset | null): void {
  logger.info(`Session: ${match.sessionId}`);
  logger.info(`Started: ${match.firstTimestamp}`);
  logger.info(`Ended:   ${match.lastTimestamp}`);
  logger.info(`Model:   ${match.model ?? 'unknown'}`);
  logger.info(`Source:  ${match.source}`);
  logger.info('');
  logger.info('Token Breakdown:');
  logger.info(`  Input tokens:          ${formatTokenCount(match.tokens.inputTokens)}`);
  logger.info(`  Output tokens:         ${formatTokenCount(match.tokens.outputTokens)}`);
  logger.info(`  Total tokens:          ${formatTokenCount(match.tokens.totalTokens)}`);
  if (match.cacheReadTokens != null) {
    logger.info(`  Cache read tokens:     ${formatTokenCount(match.cacheReadTokens)}`);
  }
  if (match.cacheCreationTokens != null) {
    logger.info(`  Cache creation tokens: ${formatTokenCount(match.cacheCreationTokens)}`);
  }
  const hitRate = computeCacheHitRate(match.cacheReadTokens, match.tokens.inputTokens);
  if (hitRate != null) {
    const savings = computeCacheSavings(match.cacheReadTokens, match.model, pricingData);
    logger.info('');
    logger.info('Cache Performance:');
    logger.info(`  Cache hit rate:        ${formatPercent(hitRate)}`);
    if (savings != null) {
      logger.info(`  Estimated savings:     ${formatMicroUSD(savings)}`);
    }
  }
  logger.info('');
  logger.info(`Cost: ${formatMicroUSD(match.costMicroUSD)}`);
}

function registerSessionCommand(usage: Command): void {
  usage
    .command('session <id>')
    .description('Show detailed token breakdown for a specific session')
    .action(async (id: string, _opts, cmd) => {
      const globalOpts = cmd.optsWithGlobals();
      const cwd = process.cwd();

      const { records, pricingData } = await loadAndPriceRecords(
        cwd,
        globalOpts.includeClaudeSessions
      );

      const { aggregateBySession } = await import('@harness-engineering/core');
      const sessionData = aggregateBySession(records);
      const match = sessionData.find((s) => s.sessionId === id);

      if (!match) {
        reportSessionNotFound(id, sessionData, globalOpts.json);
        process.exitCode = 1;
        return;
      }

      if (globalOpts.json) {
        const hitRate = computeCacheHitRate(match.cacheReadTokens, match.tokens.inputTokens);
        const savings = computeCacheSavings(match.cacheReadTokens, match.model, pricingData);
        const enriched = {
          ...match,
          ...(hitRate != null ? { cacheHitRate: Math.round(hitRate * 1000) / 1000 } : {}),
          ...(savings != null ? { cacheSavingsMicroUSD: savings } : {}),
        };
        console.log(JSON.stringify(enriched, null, 2));
        return;
      }

      printSessionDetail(match, pricingData);
    });
}

function registerLatestCommand(usage: Command): void {
  usage
    .command('latest')
    .description('Show the most recently completed session cost summary')
    .action(async (_opts, cmd) => {
      const globalOpts = cmd.optsWithGlobals();
      const cwd = process.cwd();

      const { records } = await loadAndPriceRecords(cwd, globalOpts.includeClaudeSessions);
      if (records.length === 0) {
        if (globalOpts.json) {
          console.log(JSON.stringify({ error: 'No usage data found' }));
        } else {
          logger.info('No usage data found. Run some harness sessions first.');
        }
        return;
      }

      const { aggregateBySession } = await import('@harness-engineering/core');
      const sessionData = aggregateBySession(records);
      // Already sorted descending by firstTimestamp
      const latest = sessionData[0];

      if (!latest) {
        if (globalOpts.json) {
          console.log(JSON.stringify({ error: 'No session data found' }));
        } else {
          logger.info('No session data found.');
        }
        return;
      }

      if (globalOpts.json) {
        console.log(JSON.stringify(latest, null, 2));
        return;
      }

      logger.info(`Session: ${latest.sessionId}`);
      logger.info(`Started: ${latest.firstTimestamp}`);
      logger.info(`Ended:   ${latest.lastTimestamp}`);
      logger.info(`Model:   ${latest.model ?? 'unknown'}`);
      logger.info(
        `Tokens:  ${formatTokenCount(latest.tokens.totalTokens)} (${formatTokenCount(latest.tokens.inputTokens)} in / ${formatTokenCount(latest.tokens.outputTokens)} out)`
      );
      logger.info(`Cost:    ${formatMicroUSD(latest.costMicroUSD)}`);
    });
}

export function createUsageCommand(): Command {
  const usage = new Command('usage').description('Token usage and cost tracking');

  usage.option(
    '--include-claude-sessions',
    'Include Claude Code session data from ~/.claude/projects/'
  );

  registerDailyCommand(usage);
  registerSessionsCommand(usage);
  registerSessionCommand(usage);
  registerLatestCommand(usage);

  return usage;
}
