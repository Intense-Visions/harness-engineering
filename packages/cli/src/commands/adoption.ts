import * as fs from 'node:fs';
import * as path from 'node:path';
import { Command } from 'commander';
import type { SkillAdoptionSummary } from '@harness-engineering/types';
import type {
  SkillEffectivenessScore,
  FailingSkill,
  AbandonedSkill,
} from '@harness-engineering/intelligence';
import { logger } from '../output/logger';
import { ExitCode } from '../utils/errors';
import { integerFlag } from '../utils/flag-parsers';

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60_000).toFixed(1)}m`;
}

function formatRate(rate: number): string {
  return `${(rate * 100).toFixed(0)}%`;
}

function padRight(str: string, len: number): string {
  return str.length >= len ? str : str + ' '.repeat(len - str.length);
}

function registerSkillsCommand(adoption: Command): void {
  adoption
    .command('skills')
    .description('Show top skills by invocation count')
    .option('--limit <n>', 'Number of skills to show (default: 20)', integerFlag(), 20)
    .action(async (opts, cmd) => {
      const globalOpts = cmd.optsWithGlobals();
      const limit: number = opts.limit;
      const cwd = process.cwd();

      const { readAdoptionRecords, aggregateBySkill } = await import('@harness-engineering/core');
      const records = readAdoptionRecords(cwd);

      if (records.length === 0) {
        if (globalOpts.json) {
          console.log(JSON.stringify([]));
        } else {
          logger.info('No adoption data found. Skills will be tracked after your next session.');
        }
        return;
      }

      const summaries = aggregateBySkill(records).slice(0, limit);

      if (globalOpts.json) {
        console.log(JSON.stringify(summaries, null, 2));
        return;
      }

      const header =
        'Skill                              | Invocations | Success | Avg Duration | Last Used';
      const divider =
        '-----------------------------------|-------------|---------|--------------|----------';
      console.log(header);
      console.log(divider);

      for (const s of summaries) {
        const name = padRight(s.skill, 35);
        const count = padRight(String(s.invocations), 11);
        const rate = padRight(formatRate(s.successRate), 7);
        const dur = padRight(formatDuration(s.avgDuration), 12);
        const last = s.lastUsed.slice(0, 10);
        console.log(`${name} | ${count} | ${rate} | ${dur} | ${last}`);
      }

      console.log(`\nTotal: ${records.length} invocations across ${summaries.length} skill(s)`);
    });
}

function registerRecentCommand(adoption: Command): void {
  adoption
    .command('recent')
    .description('Show recent skill invocations')
    .option('--limit <n>', 'Number of invocations to show (default: 20)', integerFlag(), 20)
    .action(async (opts, cmd) => {
      const globalOpts = cmd.optsWithGlobals();
      const limit: number = opts.limit;
      const cwd = process.cwd();

      const { readAdoptionRecords } = await import('@harness-engineering/core');
      const records = readAdoptionRecords(cwd);

      if (records.length === 0) {
        if (globalOpts.json) {
          console.log(JSON.stringify([]));
        } else {
          logger.info('No adoption data found. Skills will be tracked after your next session.');
        }
        return;
      }

      // Sort by startedAt descending, take limit
      const sorted = [...records].sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      );
      const limited = sorted.slice(0, limit);

      if (globalOpts.json) {
        console.log(JSON.stringify(limited, null, 2));
        return;
      }

      const header = 'Date       | Skill                              | Outcome   | Duration';
      const divider = '-----------|------------------------------------|-----------|---------';
      console.log(header);
      console.log(divider);

      for (const r of limited) {
        const date = r.startedAt.slice(0, 10);
        const skill = padRight(r.skill, 35);
        const outcome = padRight(r.outcome, 9);
        const dur = formatDuration(r.duration);
        console.log(`${date}  | ${skill}| ${outcome} | ${dur}`);
      }

      console.log(`\nShowing ${limited.length} of ${records.length} invocations`);
    });
}

type AdoptionRecord = Awaited<
  ReturnType<typeof import('@harness-engineering/core').readAdoptionRecords>
>[number];

function computePhaseRates(skillRecords: AdoptionRecord[]) {
  const phaseMap = new Map<string, number>();
  for (const r of skillRecords) {
    for (const phase of r.phasesReached) {
      phaseMap.set(phase, (phaseMap.get(phase) ?? 0) + 1);
    }
  }
  return Array.from(phaseMap.entries())
    .map(([phase, count]) => ({ phase, count, rate: count / skillRecords.length }))
    .sort((a, b) => b.count - a.count);
}

function computeOutcomes(skillRecords: AdoptionRecord[]) {
  const outcomes = { completed: 0, failed: 0, abandoned: 0 };
  for (const r of skillRecords) {
    if (r.outcome in outcomes) {
      outcomes[r.outcome as keyof typeof outcomes]++;
    }
  }
  return outcomes;
}

function printSkillDetail(
  name: string,
  summary: SkillAdoptionSummary,
  phaseRates: ReturnType<typeof computePhaseRates>,
  skillRecords: AdoptionRecord[]
): void {
  console.log(`Skill: ${name}`);
  console.log(`Invocations: ${summary.invocations}`);
  console.log(`Success rate: ${formatRate(summary.successRate)}`);
  console.log(`Avg duration: ${formatDuration(summary.avgDuration)}`);
  console.log(`Last used: ${summary.lastUsed.slice(0, 10)}`);
  if (summary.tier != null) {
    console.log(`Tier: ${summary.tier}`);
  }

  if (phaseRates.length > 0) {
    console.log('\nPhase completion rates:');
    for (const p of phaseRates) {
      console.log(
        `  ${padRight(p.phase, 20)} ${formatRate(p.rate)} (${p.count}/${skillRecords.length})`
      );
    }
  }

  const outcomes = computeOutcomes(skillRecords);
  console.log('\nOutcome breakdown:');
  console.log(`  Completed: ${outcomes.completed}`);
  console.log(`  Failed: ${outcomes.failed}`);
  console.log(`  Abandoned: ${outcomes.abandoned}`);
}

function registerSkillCommand(adoption: Command): void {
  adoption
    .command('skill <name>')
    .description('Show detail for a specific skill')
    .action(async (name: string, _opts, cmd) => {
      const globalOpts = cmd.optsWithGlobals();
      const cwd = process.cwd();

      const { readAdoptionRecords, aggregateBySkill } = await import('@harness-engineering/core');
      const records = readAdoptionRecords(cwd);
      const skillRecords = records.filter((r) => r.skill === name);

      if (skillRecords.length === 0) {
        if (globalOpts.json) console.log(JSON.stringify(null));
        else logger.info(`No adoption data found for skill "${name}".`);
        return;
      }

      const summary = aggregateBySkill(skillRecords)[0] as SkillAdoptionSummary;
      const phaseRates = computePhaseRates(skillRecords);

      if (globalOpts.json) {
        console.log(
          JSON.stringify({ summary, phaseRates, totalRecords: skillRecords.length }, null, 2)
        );
        return;
      }

      printSkillDetail(name, summary, phaseRates, skillRecords);
    });
}

/**
 * Discovers catalog skill names for coverage context by scanning
 * `agents/skills/claude-code/` under the project root. Returns undefined
 * when that directory is absent (e.g. a consumer project), so the
 * retrospective simply omits coverage rather than reporting a false zero.
 */
function discoverCatalogSkills(projectRoot: string): string[] | undefined {
  const skillsDir = path.join(projectRoot, 'agents', 'skills', 'claude-code');
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(skillsDir, { withFileTypes: true });
  } catch {
    return undefined;
  }
  const names = entries
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .filter((name) => fs.existsSync(path.join(skillsDir, name, 'skill.yaml')));
  return names.length > 0 ? names : undefined;
}

interface SkillEffectivenessSection {
  /** Per-skill Bayesian scores, worst smoothed success rate first. */
  scores: SkillEffectivenessScore[];
  /** Skills failing above threshold, sample-aware ranked. */
  failing: FailingSkill[];
  /** Skills abandoned mid-workflow above threshold, sample-aware ranked. */
  abandoned: AbandonedSkill[];
}

/** Renders a heading + Markdown table (or an italic empty-note when no rows). */
function markdownSection(
  heading: string,
  columns: string[],
  rows: string[][],
  emptyNote: string
): string[] {
  const out = [heading, ''];
  if (rows.length === 0) {
    out.push(`_${emptyNote}_`);
  } else {
    out.push(`| ${columns.join(' | ')} |`);
    out.push(`| ${columns.map(() => '---').join(' | ')} |`);
    out.push(...rows.map((cells) => `| ${cells.join(' | ')} |`));
  }
  out.push('');
  return out;
}

/**
 * Renders the Bayesian skill-effectiveness section appended to the base
 * retrospective Markdown. The scores come from the intelligence skill scorer;
 * Laplace smoothing keeps low-volume skills from dominating the ranking.
 */
function renderSkillEffectivenessSection(section: SkillEffectivenessSection): string {
  const lines = [
    '## Bayesian skill effectiveness',
    '',
    'Laplace-smoothed success rate (α = 1), so a skill invoked once cannot claim 0% or 100% ' +
      'certainty. Use this sample-aware view — not raw counts — to decide what to fix or prune.',
    '',
    ...markdownSection(
      '### Least effective skills (smoothed success rate ascending)',
      ['Skill', 'Invocations', 'Completed', 'Failed', 'Abandoned', 'Smoothed success rate'],
      section.scores.map((s) => [
        `\`${s.skill}\``,
        `${s.invocations}`,
        `${s.completed}`,
        `${s.failed}`,
        `${s.abandonedMidWorkflow}`,
        formatRate(s.successRate),
      ]),
      'No skill telemetry to score.'
    ),
    ...markdownSection(
      '### Failing skills (Bayesian-ranked)',
      ['Skill', 'Invocations', 'Failed', 'Raw failure rate', 'Smoothed success rate'],
      section.failing.map((s) => [
        `\`${s.skill}\``,
        `${s.invocations}`,
        `${s.failed}`,
        formatRate(s.failureRate),
        formatRate(s.smoothedSuccessRate),
      ]),
      'No skill meets the failing-rate threshold.'
    ),
    ...markdownSection(
      '### Abandoned mid-workflow (Bayesian-ranked)',
      ['Skill', 'Invocations', 'Abandoned', 'Abandonment rate', 'Smoothed success rate'],
      section.abandoned.map((s) => [
        `\`${s.skill}\``,
        `${s.invocations}`,
        `${s.abandonedMidWorkflow}`,
        formatRate(s.abandonmentRate),
        formatRate(s.smoothedSuccessRate),
      ]),
      'No skill meets the abandonment-rate threshold.'
    ),
  ];
  return lines.join('\n').trimEnd() + '\n';
}

/**
 * Computes the Bayesian skill-effectiveness view from adoption records.
 * `computeSkillEffectiveness` sorts best first, so the scores are reversed to
 * surface the least effective skills at the top.
 */
async function buildSkillEffectiveness(
  records: import('@harness-engineering/types').SkillInvocationRecord[],
  topN: number
): Promise<SkillEffectivenessSection> {
  const { computeSkillEffectiveness, detectFailingSkills, detectAbandonedSkills } =
    await import('@harness-engineering/intelligence');
  return {
    scores: computeSkillEffectiveness(records).reverse().slice(0, topN),
    failing: detectFailingSkills(records).slice(0, topN),
    abandoned: detectAbandonedSkills(records).slice(0, topN),
  };
}

function registerRetrospectiveCommand(adoption: Command): void {
  adoption
    .command('retrospective')
    .description('Generate a catalog retrospective from adoption telemetry')
    .option('--inactive-days <n>', 'Inactivity threshold in days (default: 90)', integerFlag(), 90)
    .option('--top <n>', 'Rows per ranked section (default: 10)', integerFlag(), 10)
    .option('--out <path>', 'Output file path (default: docs/retrospectives/YYYY-MM-DD.md)')
    .option('--no-write', 'Print the report to stdout instead of writing a file')
    .option('--force', 'Overwrite the output file if it already exists')
    .action(async (opts, cmd) => {
      const globalOpts = cmd.optsWithGlobals();
      const cwd = process.cwd();

      const { readAdoptionRecords, getCatalogRetrospectiveReport, renderRetrospectiveMarkdown } =
        await import('@harness-engineering/core');
      const records = readAdoptionRecords(cwd);
      const catalogSkills = discoverCatalogSkills(cwd);

      const topN: number = opts.top;
      const report = getCatalogRetrospectiveReport(records, {
        inactiveDays: opts.inactiveDays as number,
        topN,
        ...(catalogSkills ? { catalogSkills } : {}),
      });
      const skillEffectiveness = await buildSkillEffectiveness(records, topN);

      if (globalOpts.json) {
        console.log(JSON.stringify({ ...report, skillEffectiveness }, null, 2));
        return;
      }

      const markdown =
        renderRetrospectiveMarkdown(report) +
        '\n' +
        renderSkillEffectivenessSection(skillEffectiveness);

      // --no-write sets opts.write === false (commander negation semantics).
      if (opts.write === false) {
        console.log(markdown);
        return;
      }

      writeRetrospectiveFile(cwd, opts.out, report, markdown, opts.force === true);
    });
}

/** Writes the rendered retrospective to disk and logs a one-line summary. */
function writeRetrospectiveFile(
  cwd: string,
  outOpt: string | undefined,
  report: Awaited<
    ReturnType<typeof import('@harness-engineering/core').getCatalogRetrospectiveReport>
  >,
  markdown: string,
  force: boolean
): void {
  const date = report.generatedAt.slice(0, 10);
  const outPath = outOpt
    ? path.resolve(cwd, outOpt)
    : path.join(cwd, 'docs', 'retrospectives', `${date}.md`);
  const relPath = path.relative(cwd, outPath).replaceAll('\\', '/');
  // Writing is the default, so overwriting must not be (#1921): a same-day
  // re-run or a mistyped --out would otherwise replace an existing file
  // (possibly hand-annotated) without a word.
  if (!force && fs.existsSync(outPath)) {
    logger.error(
      `${relPath} already exists; refusing to overwrite it. ` +
        'Re-run with --force to replace it, --out <path> to write elsewhere, or --no-write to print.'
    );
    process.exit(ExitCode.VALIDATION_FAILED);
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, markdown, 'utf-8');

  logger.info(`Catalog retrospective written to ${relPath}`);
  logger.info(
    `${report.totalRecords} records · ${report.distinctSkills} skills · window ${report.windowDays}d`
  );
}

export function createAdoptionCommand(): Command {
  const adoption = new Command('adoption')
    .description('View skill adoption telemetry')
    .option('--json', 'Output in JSON format');

  registerSkillsCommand(adoption);
  registerRecentCommand(adoption);
  registerSkillCommand(adoption);
  registerRetrospectiveCommand(adoption);

  return adoption;
}
