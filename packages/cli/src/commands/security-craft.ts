/**
 * `harness security-craft` — CLI entry for security-craft (craft-pipeline #10).
 *
 * Source: docs/changes/craft-pipeline/security-craft/proposal.md
 *   (Surface area → CLI).
 */

import { Command, Option } from 'commander';
import { OutputFormatter, OutputMode } from '../output/formatter';
import type { OutputModeType } from '../output/formatter';
import { resolveOutputMode } from '../utils/output';
import { logger } from '../output/logger';
import { ExitCode } from '../utils/errors';
import { integerFlag } from '../utils/flag-parsers';
import {
  runSecurityCraft,
  type SecurityCraftInput,
  type SecurityCraftOutput,
} from '../security-craft/index.js';
import { resolveCraftLlmConfig, type CraftLlmResolution } from '../shared/craft/llm/provider.js';
import { formatCraftDiagnostic, type CraftScanTally } from '../shared/craft/diagnostics.js';

interface SecurityCraftCliOptions {
  files?: string[];
  packages?: string[];
  maxFiles?: number;
  maxSignalsPerFile?: number;
}

/** Validated options (#1921, #1957), built outside the command chain. */
function maxSignalsPerFileOption(): Option {
  return new Option(
    '--max-signals-per-file <n>',
    'Cap per-file signal critique (default: 10)'
  ).argParser(integerFlag());
}

export function createSecurityCraftCommand(): Command {
  return new Command('security-craft')
    .description(
      'LLM-judgment critique of security posture (TS/JS source). Sixth non-design ' +
        'craft-pipeline ceiling skill (the final sub-project). AST-driven signal detection ' +
        'fires only on files with security-relevant constructs; conservative confidence ' +
        'defaults manage the FP risk inherent in judgment-based security.'
    )
    .option('-f, --files <files...>', 'Optional file scope (overrides discovery)')
    .option('-p, --packages <names...>', 'Restrict to specific packages under packages/')
    .option('--max-files <n>', 'Cap source-file count (default: 100)', integerFlag())
    .addOption(maxSignalsPerFileOption())
    .action(async (opts: SecurityCraftCliOptions, cmd) => {
      const globalOpts = cmd.optsWithGlobals();
      const outputMode = resolveOutputMode(globalOpts);
      const formatter = new OutputFormatter(outputMode);
      const cwd = (globalOpts.cwd as string | undefined) ?? process.cwd();

      const input: SecurityCraftInput = { path: cwd };
      if (opts.files !== undefined) input.files = opts.files;
      if (opts.packages !== undefined) input.packages = opts.packages;
      if (opts.maxFiles !== undefined) input.maxFiles = opts.maxFiles;
      if (opts.maxSignalsPerFile !== undefined) input.maxSignalsPerFile = opts.maxSignalsPerFile;

      let result: SecurityCraftOutput;
      try {
        result = await runSecurityCraft(input);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (outputMode === OutputMode.JSON) {
          console.log(JSON.stringify({ error: message }));
        } else {
          logger.error(`security-craft failed: ${message}`);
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

function securityScanTally(summary: SecurityCraftOutput['summary']): CraftScanTally {
  const { filesScanned, filesSkippedNoSignal } = summary.counts;
  // An unanalyzable file is never folded into "skipped, no signal" (#1925).
  const unanalyzable = summary.counts.filesUnanalyzable ?? 0;
  // Only "no source files" when there were none: a run whose every file
  // failed to parse or read DID find source files (#1925).
  if (filesScanned === 0 && filesSkippedNoSignal === 0 && unanalyzable === 0) {
    return {
      unit: 'files',
      analyzed: 0,
      skipped: 0,
      skipReason: 'no source files for supported languages (.ts, .tsx, .js, .jsx)',
    };
  }
  const tally: CraftScanTally = {
    unit: 'files',
    analyzed: filesScanned,
    skipped: filesSkippedNoSignal,
  };
  const reasons: string[] = [];
  if (filesSkippedNoSignal > 0) reasons.push('no security signal');
  if (unanalyzable > 0) reasons.push(`${unanalyzable} could not be analyzed`);
  if (reasons.length > 0) tally.skipReason = reasons.join('; ');
  return tally;
}

function printResult(
  result: SecurityCraftOutput,
  mode: OutputModeType,
  _formatter: OutputFormatter,
  resolution: CraftLlmResolution
): void {
  const verbose = mode === OutputMode.VERBOSE;
  const { findings, summary } = result;

  if (summary.abstention !== undefined) {
    // 0 files examined: an empty findings list here is not a clean result (#2234).
    console.log(`Abstained: ${summary.abstention.message}`);
  } else if (findings.length === 0 && (summary.unanalyzable?.length ?? 0) > 0) {
    console.log(
      `No security findings in the files analyzed — but ${summary.unanalyzable?.length} ` +
        'file(s) could not be analyzed, so this is not a clean result for them.'
    );
  } else if (findings.length === 0) {
    console.log('No security findings.');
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
        console.log(
          `  ${f.code} [${f.tier}/${f.impact}/${f.confidence}] ${f.target.signal}:${f.target.line}`
        );
        console.log(`    ${f.message}`);
        if (verbose) console.log(`    source: ${f.cite.source}`);
      }
    }
  }

  for (const u of summary.unanalyzable ?? []) {
    console.log(`Could not analyze: ${u.reason}`);
  }

  console.log('');
  console.log(
    `Summary: ${findings.length} findings across ${summary.counts.filesScanned} files ` +
      `(${summary.counts.filesSkippedNoSignal} skipped, ${summary.counts.signalsDetected} signals, ` +
      `${summary.catalog.rubricsApplied.length} rubrics, ${summary.llmCalls.count} LLM calls, ` +
      `$${summary.llmCalls.costUsd.toFixed(4)}, ${summary.durationMs}ms)`
  );
  console.log(formatCraftDiagnostic({ resolution, scan: securityScanTally(summary) }));
}
