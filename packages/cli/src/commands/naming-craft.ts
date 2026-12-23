/**
 * `harness naming-craft` — CLI entry for naming-craft (craft-pipeline #1).
 *
 * Source: docs/changes/craft-pipeline/naming-craft/proposal.md
 *   (Surface area → CLI).
 */

import { Command, Option } from 'commander';
import { OutputFormatter, OutputMode } from '../output/formatter';
import type { OutputModeType } from '../output/formatter';
import { resolveOutputMode } from '../utils/output';
import { logger } from '../output/logger';
import { ExitCode } from '../utils/errors';
import { integerFlag, choiceListFlag } from '../utils/flag-parsers';
import {
  runNamingCraft,
  type NamingCraftInput,
  type NamingCraftOutput,
  type IdentifierKind,
} from '../naming-craft/index.js';
import { resolveCraftLlmConfig, type CraftLlmResolution } from '../shared/craft/llm/provider.js';
import { formatCraftDiagnostic, type CraftScanTally } from '../shared/craft/diagnostics.js';
import { craftEmptyResultLine, formatCraftUnanalyzable } from '../shared/craft/scope.js';

/** Valid `--kinds` values; mirrors the MCP tool's enum (#1957). */
const IDENTIFIER_KIND_CHOICES: readonly IdentifierKind[] = ['variable', 'function', 'type', 'file'];
interface NamingCraftCliOptions {
  files?: string[];
  kinds?: IdentifierKind[];
  maxFiles?: number;
  maxIdentifiersPerFile?: number;
}

/** Validated options (#1921, #1957), built outside the command chain. */
function kindsOption(): Option {
  return new Option(
    '-k, --kinds <kinds...>',
    'Restrict to variable / function / type / file (default: all)'
  ).argParser(choiceListFlag(IDENTIFIER_KIND_CHOICES));
}

function maxIdentifiersPerFileOption(): Option {
  return new Option(
    '--max-identifiers-per-file <n>',
    'Cap per-file identifier sampling (default: 15)'
  ).argParser(integerFlag());
}

export function createNamingCraftCommand(): Command {
  return new Command('naming-craft')
    .description(
      'LLM-judgment critique of identifier names (variables, functions, types, files). ' +
        'First craft-pipeline ceiling skill; uses curated rubric catalog from Martin/Beck/Karlton.'
    )
    .option('-f, --files <files...>', 'Optional file/glob scope')
    .addOption(kindsOption())
    .option('--max-files <n>', 'Cap file count (default: 100)', integerFlag())
    .addOption(maxIdentifiersPerFileOption())
    .action(async (opts: NamingCraftCliOptions, cmd) => {
      const globalOpts = cmd.optsWithGlobals();
      const outputMode = resolveOutputMode(globalOpts);
      const formatter = new OutputFormatter(outputMode);
      const cwd = (globalOpts.cwd as string | undefined) ?? process.cwd();

      const input: NamingCraftInput = { path: cwd };
      if (opts.files !== undefined) input.files = opts.files;
      if (opts.kinds !== undefined) input.kinds = opts.kinds;
      if (opts.maxFiles !== undefined) input.maxFiles = opts.maxFiles;
      if (opts.maxIdentifiersPerFile !== undefined)
        input.maxIdentifiersPerFile = opts.maxIdentifiersPerFile;

      let result: NamingCraftOutput;
      try {
        result = await runNamingCraft(input);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (outputMode === OutputMode.JSON) {
          console.log(JSON.stringify({ error: message }));
        } else {
          logger.error(`naming-craft failed: ${message}`);
        }
        process.exit(ExitCode.ERROR);
        return;
      }

      if (outputMode === OutputMode.JSON) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        printResult(result, outputMode, formatter, resolveCraftLlmConfig({ projectRoot: cwd }));
      }

      const hasError = result.findings.some((f) => f.tier === 'foundational');
      process.exit(hasError ? ExitCode.VALIDATION_FAILED : ExitCode.SUCCESS);
    });
}

function namingScanTally(summary: NamingCraftOutput['summary']): CraftScanTally {
  const tally: CraftScanTally = {
    unit: 'files',
    analyzed: summary.filesScanned,
    skipped: summary.unsupportedFiles?.length ?? 0,
  };
  if (tally.skipped > 0) {
    tally.skipReason = 'unsupported language; naming-craft analyzes .ts, .tsx, .js, .jsx only';
  } else if (summary.filesScanned === 0) {
    tally.skipReason = 'no source files for supported languages (.ts, .tsx, .js, .jsx)';
  }
  return tally;
}

function printResult(
  result: NamingCraftOutput,
  mode: OutputModeType,
  _formatter: OutputFormatter,
  resolution: CraftLlmResolution
): void {
  const verbose = mode === OutputMode.VERBOSE;
  const { findings, summary } = result;

  for (const line of formatCraftUnanalyzable(summary.unanalyzable)) console.log(line);
  if (findings.length === 0) {
    console.log(craftEmptyResultLine('naming', summary));
  } else {
    const byFile = new Map<string, typeof findings>();
    for (const f of findings) {
      const list = byFile.get(f.target.file) ?? [];
      list.push(f);
      byFile.set(f.target.file, list);
    }
    for (const [file, fs] of byFile) {
      console.log(`\n${file}`);
      for (const f of fs) {
        const line = f.target.line !== undefined ? `:${f.target.line}` : '';
        console.log(
          `  ${f.code} [${f.tier}/${f.impact}/${f.confidence}] ${f.target.kind} ${f.target.identifier}${line}`
        );
        console.log(`    ${f.message}`);
        if (verbose) console.log(`    source: ${f.cite.source}`);
      }
    }
  }

  console.log('');
  console.log(
    `Summary: ${findings.length} findings ` +
      `(rubrics: ${summary.catalog.rubricsApplied.length}, ` +
      `LLM calls: ${summary.llmCalls.count}, cost: $${summary.llmCalls.costUsd.toFixed(4)}, ` +
      `${summary.durationMs}ms)`
  );
  console.log(
    `Convention: vars=${summary.convention.variables ?? '?'}, funcs=${summary.convention.functions ?? '?'}, ` +
      `types=${summary.convention.types ?? '?'}, files=${summary.convention.files ?? '?'}`
  );
  console.log(formatCraftDiagnostic({ resolution, scan: namingScanTally(summary) }));
}
