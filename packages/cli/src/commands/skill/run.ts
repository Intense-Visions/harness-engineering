import { Command } from 'commander';
import * as fs from 'fs';
import * as path from 'path';
import { parse } from 'yaml';
import { SkillMetadataSchema } from '../../skill/schema';
import { detectComplexity, type Complexity } from '../../skill/complexity';
import { buildPreamble } from './preamble';
import { logger } from '../../output/logger';
import { ExitCode } from '../../utils/errors';
import { resolveSkillDir } from '../../utils/paths';

type SkillMetadata = ReturnType<typeof SkillMetadataSchema.parse>;

function loadSkillMetadata(skillDir: string): SkillMetadata | null {
  const yamlPath = path.join(skillDir, 'skill.yaml');
  if (!fs.existsSync(yamlPath)) return null;
  try {
    const result = SkillMetadataSchema.safeParse(parse(fs.readFileSync(yamlPath, 'utf-8')));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

function resolveComplexity(
  metadata: SkillMetadata | null,
  requested: Complexity,
  projectPath: string
): 'fast' | 'thorough' | undefined {
  if (!metadata?.phases || metadata.phases.length === 0) return undefined;
  if (requested === 'standard') return detectComplexity(projectPath);
  return requested;
}

function loadPrinciples(projectPath: string): string | undefined {
  const principlesPath = path.join(projectPath, 'docs', 'principles.md');
  return fs.existsSync(principlesPath) ? fs.readFileSync(principlesPath, 'utf-8') : undefined;
}

function readMostRecentFileInDir(dirPath: string): string | undefined {
  const files = fs
    .readdirSync(dirPath)
    .map((f) => ({ name: f, mtime: fs.statSync(path.join(dirPath, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  if (files.length > 0) return fs.readFileSync(path.join(dirPath, files[0]!.name), 'utf-8');
  return undefined;
}

/**
 * An append-only log (`.jsonl`, such as the review attribution log) is something a skill writes,
 * never its prior state: it can be large and it is not a phase's output.
 */
const isAppendOnlyLog = (file: string): boolean => /\.jsonl$/i.test(file);

function loadPriorState(metadata: SkillMetadata | null, projectPath: string): string | undefined {
  if (!metadata?.state.persistent || metadata.state.files.length === 0) return undefined;

  for (const stateFilePath of metadata.state.files.filter((f) => !isAppendOnlyLog(f))) {
    const fullPath = path.join(projectPath, stateFilePath);
    if (!fs.existsSync(fullPath)) continue;

    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) return readMostRecentFileInDir(fullPath);
    return fs.readFileSync(fullPath, 'utf-8');
  }
  return undefined;
}

function validatePhaseName(metadata: SkillMetadata | null, phase: string): boolean {
  if (!metadata?.phases) return true;
  return metadata.phases.map((p) => p.name).includes(phase);
}

function resolvePhaseState(
  metadata: SkillMetadata | null,
  projectPath: string,
  phase: string
): { priorState: string | undefined; stateWarning: string | undefined } | null {
  if (!validatePhaseName(metadata, phase)) {
    const validPhases = metadata!.phases!.map((p) => p.name);
    logger.error(`Unknown phase: ${phase}. Valid phases: ${validPhases.join(', ')}`);
    return null;
  }
  const priorState = loadPriorState(metadata, projectPath);
  const stateWarning =
    !priorState && metadata?.state.persistent
      ? 'No prior phase data found. Earlier phases have not been completed. Proceed with caution.'
      : undefined;
  return { priorState, stateWarning };
}

async function appendProjectState(
  content: string,
  metadata: SkillMetadata | null,
  projectPath: string,
  hasPathOpt: boolean
): Promise<string> {
  if (!metadata?.state.persistent || !hasPathOpt) return content;
  // Event-sourced: read via the snapshot projection (the legacy .harness/state.json is gone after
  // genesis import). Gate on a non-empty projection to preserve the prior "only inject when state
  // exists" behavior.
  const { readHarnessState, isEmptyHarnessState } = await import('../../shared/state-events.js');
  const stateResult = await readHarnessState(projectPath);
  if (!stateResult.ok || isEmptyHarnessState(stateResult.value)) return content;
  const stateContent = JSON.stringify(stateResult.value, null, 2);
  return content + `\n\n---\n## Project State\n\`\`\`json\n${stateContent}\n\`\`\`\n`;
}

async function runSkill(
  name: string,
  opts: {
    path?: string;
    complexity?: string;
    phase?: string;
    party?: boolean;
    autonomous?: boolean;
    backend?: string;
  }
): Promise<void> {
  const skillDir = resolveSkillDir(name);

  if (!skillDir) {
    logger.error(`Skill not found: ${name}`);
    process.exit(ExitCode.ERROR);
    return;
  }

  const metadata = loadSkillMetadata(skillDir);
  const projectPath = opts.path ? path.resolve(opts.path) : process.cwd();
  const complexity = resolveComplexity(
    metadata,
    (opts.complexity as Complexity) ?? 'standard',
    projectPath
  );
  const principles = loadPrinciples(projectPath);

  let priorState: string | undefined;
  let stateWarning: string | undefined;
  if (opts.phase) {
    const phaseResult = resolvePhaseState(metadata, projectPath, opts.phase);
    if (!phaseResult) {
      process.exit(ExitCode.ERROR);
      return;
    }
    priorState = phaseResult.priorState;
    stateWarning = phaseResult.stateWarning;
  }

  const preamble = buildPreamble({
    ...(complexity !== undefined && { complexity }),
    phases: metadata?.phases as Array<{ name: string; description: string; required: boolean }>,
    ...(principles !== undefined && { principles }),
    ...(opts.phase !== undefined && { phase: opts.phase }),
    ...(priorState !== undefined && { priorState }),
    ...(stateWarning !== undefined && { stateWarning }),
    ...(opts.party !== undefined && { party: opts.party }),
    ...(opts.autonomous !== undefined && { autonomous: opts.autonomous }),
  });

  const skillMdPath = path.join(skillDir, 'SKILL.md');
  if (!fs.existsSync(skillMdPath)) {
    logger.error(`SKILL.md not found for skill: ${name}`);
    process.exit(ExitCode.ERROR);
    return;
  }

  const content = await appendProjectState(
    fs.readFileSync(skillMdPath, 'utf-8'),
    metadata,
    projectPath,
    !!opts.path
  );

  // Spec B Phase 3 (D7 / F4): emit a recognizable hint line ahead of
  // the preamble so an operator running `harness skill run X --backend Y`
  // can pipe the output to an evaluator that exports
  // HARNESS_BACKEND_OVERRIDE=Y before the orchestrator picks up the
  // next dispatch. The hint is a comment-shaped line so it does not
  // perturb agent prompt rendering.
  const overrideHint = opts.backend ? `<!-- HARNESS_BACKEND_OVERRIDE=${opts.backend} -->\n` : '';
  process.stdout.write(overrideHint + preamble + content);
  process.exit(ExitCode.SUCCESS);
}

export function createRunCommand(): Command {
  return new Command('run')
    .description('Run a skill (outputs SKILL.md content with context preamble)')
    .argument('<name>', 'Skill name (e.g., harness-tdd)')
    .option('--path <path>', 'Project root path for context injection')
    .option('--complexity <level>', 'Rigor level: fast, standard, thorough', 'standard')
    .option('--phase <name>', 'Start at a specific phase (for re-entry)')
    .option('--party', 'Enable multi-perspective evaluation')
    .option(
      '--autonomous',
      'Headless mode: inject the autonomous-decider preamble so the agent decides every fork at full rigor (recording each decision in the spec) instead of pausing for a human'
    )
    .option(
      '--backend <name>',
      'Spec B: one-shot routing override forwarded to the orchestrator as HARNESS_BACKEND_OVERRIDE'
    )
    .action(async (name, opts) => runSkill(name, opts));
}
