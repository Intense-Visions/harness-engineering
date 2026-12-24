/**
 * `harness copy-craft` — CLI entry for copy-craft (craft-pipeline #5).
 *
 * Source: docs/changes/craft-pipeline/copy-craft/proposal.md
 *   (Surface area → CLI).
 */

import { Command } from 'commander';
import { OutputFormatter, OutputMode } from '../output/formatter';
import type { OutputModeType } from '../output/formatter';
import { resolveOutputMode } from '../utils/output';
import { logger } from '../output/logger';
import { ExitCode } from '../utils/errors';
import { integerFlag, choiceListFlag } from '../utils/flag-parsers';
import {
  runCopyCraft,
  type CopyCraftInput,
  type CopyCraftOutput,
  type CopySurface,
} from '../copy-craft/index.js';
import { resolveCraftLlmConfig, type CraftLlmResolution } from '../shared/craft/llm/provider.js';
import { formatCraftDiagnostic, type CraftScanTally } from '../shared/craft/diagnostics.js';
import { craftEmptyResultLine, formatCraftUnanalyzable } from '../shared/craft/scope.js';

/** Valid `--surfaces` values; mirrors the MCP tool's enum (#1957). */
const COPY_SURFACE_CHOICES: readonly CopySurface[] = [
  'error',
  'log',
  'cli-output',
  'commit',
  'pr-description',
  'comment',
];
interface CopyCraftCliOptions {
  files?: string[];
  surfaces?: CopySurface[];
  maxFiles?: number;
  maxItemsPerFile?: number;
  commitsSince?: string;
  prLimit?: number;
}

export function createCopyCraftCommand(): Command {
  return new Command('copy-craft')
    .description(
      'LLM-judgment critique of prose-in-code across six surfaces: error messages, log ' +
        'lines, CLI output, commit subjects, PR descriptions, code comments. Third ' +
        'craft-pipeline ceiling skill. Graceful degradation when git/gh prereqs absent.'
    )
    .option('-f, --files <files...>', 'Optional source file/glob scope')
    .option(
      '-s, --surfaces <surfaces...>',
      'Restrict to: error / log / cli-output / commit / pr-description / comment',
      choiceListFlag(COPY_SURFACE_CHOICES)
    )
    .option('--max-files <n>', 'Cap source file count (default: 100)', integerFlag())
    .option('--max-items-per-file <n>', 'Cap per-file item sampling (default: 20)', integerFlag())
    .option('--commits-since <when>', "Commit window (default: '1 month ago')")
    .option('--pr-limit <n>', 'PR count cap (default: 20)', integerFlag(0))
    .action(async (opts: CopyCraftCliOptions, cmd) => {
      const globalOpts = cmd.optsWithGlobals();
      const outputMode = resolveOutputMode(globalOpts);
      const formatter = new OutputFormatter(outputMode);
      const cwd = (globalOpts.cwd as string | undefined) ?? process.cwd();

      const input: CopyCraftInput = { path: cwd };
      if (opts.files !== undefined) input.files = opts.files;
      if (opts.surfaces !== undefined) input.surfaces = opts.surfaces;
      if (opts.maxFiles !== undefined) input.maxFiles = opts.maxFiles;
      if (opts.maxItemsPerFile !== undefined) input.maxItemsPerFile = opts.maxItemsPerFile;
      if (opts.commitsSince !== undefined) input.commitsSince = opts.commitsSince;
      if (opts.prLimit !== undefined) input.prLimit = opts.prLimit;

      let result: CopyCraftOutput;
      try {
        result = await runCopyCraft(input);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (outputMode === OutputMode.JSON) {
          console.log(JSON.stringify({ error: message }));
        } else {
          logger.error(`copy-craft failed: ${message}`);
        }
        process.exit(ExitCode.ERROR);
        return;
      }

      if (outputMode === OutputMode.JSON) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        printResult(result, outputMode, formatter, resolveCraftLlmConfig({ projectRoot: cwd }));
      }

      const hasFoundational = result.findings.some((f) => f.tier === 'foundational');
      process.exit(hasFoundational ? ExitCode.VALIDATION_FAILED : ExitCode.SUCCESS);
    });
}

function copyScanTally(summary: CopyCraftOutput['summary']): CraftScanTally {
  const analyzed = Object.values(summary.counts).reduce((sum, n) => sum + n, 0);
  const tally: CraftScanTally = {
    unit: 'copy items',
    analyzed,
    // Surface-level skips are reported in their own "Skipped surfaces" block;
    // the item tally counts extracted items, so skipped items stays 0 here.
    skipped: 0,
  };
  if (analyzed === 0) {
    tally.skipReason =
      summary.skippedSurfaces.length > 0
        ? 'no items extracted; some surfaces skipped (see below)'
        : 'no items on supported source (.ts, .tsx, .js, .jsx) or git surfaces';
  }
  return tally;
}

function printResult(
  result: CopyCraftOutput,
  mode: OutputModeType,
  _formatter: OutputFormatter,
  resolution: CraftLlmResolution
): void {
  const verbose = mode === OutputMode.VERBOSE;
  const { findings, summary } = result;

  for (const line of formatCraftUnanalyzable(summary.unanalyzable)) console.log(line);
  if (findings.length === 0) {
    console.log(craftEmptyResultLine('copy', summary));
  } else {
    const bySurface = new Map<CopySurface, typeof findings>();
    for (const f of findings) {
      const list = bySurface.get(f.target.surface) ?? [];
      list.push(f);
      bySurface.set(f.target.surface, list);
    }
    for (const [surface, fs] of bySurface) {
      console.log(`\n[${surface}]`);
      for (const f of fs) {
        const line = f.target.line !== undefined ? `:${f.target.line}` : '';
        console.log(`  ${f.code} [${f.tier}/${f.impact}/${f.confidence}] ${f.target.file}${line}`);
        console.log(`    "${truncate(f.target.snippet, 80)}"`);
        console.log(`    ${f.message}`);
        if (verbose) console.log(`    source: ${f.cite.source}`);
      }
    }
  }

  console.log('');
  const surfaceCounts = Object.entries(summary.counts)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${s}=${n}`)
    .join(', ');
  console.log(
    `Summary: ${findings.length} findings across ${surfaceCounts || 'no items'} ` +
      `(${summary.catalog.rubricsApplied.length} rubrics, ${summary.llmCalls.count} LLM calls, ` +
      `$${summary.llmCalls.costUsd.toFixed(4)}, ${summary.durationMs}ms)`
  );
  console.log(formatCraftDiagnostic({ resolution, scan: copyScanTally(summary) }));
  if (summary.skippedSurfaces.length > 0) {
    console.log(`Skipped surfaces:`);
    for (const s of summary.skippedSurfaces) {
      console.log(`  - ${s.surface}: ${s.reason}`);
    }
  }
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + '…' : s;
}
