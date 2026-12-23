import { Command } from 'commander';
import * as path from 'path';
import * as childProcess from 'child_process';
import type { Result } from '@harness-engineering/core';
import { Ok, Err } from '@harness-engineering/core';
import { requestPeerReview, type AgentType } from '@harness-engineering/core';
import { resolveConfig } from '../../config/loader';
import { logger } from '../../output/logger';
import { CLIError, ExitCode } from '../../utils/errors';
import { loadPersona } from '../../persona/loader';
import { runPersona, type CommandExecutor } from '../../persona/runner';
import { executeSkill } from '../../persona/skill-executor';
import { ALLOWED_PERSONA_COMMANDS } from '../../persona/constants';
import { resolvePersonasDir } from '../../utils/paths';
import type { TriggerContext } from '../../persona/schema';
import { integerFlag } from '../../utils/flag-parsers';

interface RunOptions {
  configPath?: string;
  timeout?: number;
}

export async function runAgentTask(
  task: string,
  options: RunOptions
): Promise<Result<{ success: boolean; output: string }, CLIError>> {
  const configResult = resolveConfig(options.configPath);
  if (!configResult.ok) {
    return configResult;
  }

  // Map task to agent type
  const agentTypeMap: Record<string, AgentType> = {
    review: 'architecture-enforcer',
    'doc-review': 'documentation-maintainer',
    'test-review': 'test-reviewer',
  };

  const agentType = agentTypeMap[task];
  if (!agentType) {
    return Err(
      new CLIError(
        `Unknown task: ${task}. Available: ${Object.keys(agentTypeMap).join(', ')}`,
        ExitCode.ERROR
      )
    );
  }

  const config = configResult.value;
  const timeout = options.timeout ?? config.agent?.timeout ?? 300000;

  // Request peer review using core library's executor
  const reviewResult = await requestPeerReview(
    agentType,
    {
      files: [],
      diff: '',
      commitMessage: task,
      metadata: { task, timeout },
    },
    { timeout }
  );

  if (!reviewResult.ok) {
    return Err(new CLIError(`Agent task failed: ${reviewResult.error.message}`, ExitCode.ERROR));
  }

  const review = reviewResult.value;
  return Ok({
    success: review.approved,
    output: review.approved
      ? `Agent task '${task}' completed successfully`
      : `Agent task '${task}' found issues:\n${review.comments.map((c) => `  - ${c.message}`).join('\n')}`,
  });
}

const VALID_TRIGGERS = new Set([
  'always',
  'on_pr',
  'on_commit',
  'on_review',
  'scheduled',
  'manual',
  'on_plan_approved',
  'auto',
]);

function resolveTrigger(triggerOpt: string): TriggerContext | 'auto' {
  if (triggerOpt === 'auto') return 'auto';
  return triggerOpt as TriggerContext;
}

function createCommandExecutor(): CommandExecutor {
  return async (command: string) => {
    if (!ALLOWED_PERSONA_COMMANDS.has(command)) {
      return Err(new Error(`Unknown harness command: ${command}`));
    }
    try {
      childProcess.execFileSync('npx', ['harness', command], { stdio: 'inherit' });
      return Ok(null);
    } catch (error) {
      return Err(new Error(error instanceof Error ? error.message : String(error)));
    }
  };
}

async function runPersonaMode(
  opts: { persona: string; trigger: string },
  quiet: boolean
): Promise<void> {
  // Reject rather than silently run under a different trigger's steps (#1917).
  if (!VALID_TRIGGERS.has(opts.trigger)) {
    logger.error(`Unknown trigger: ${opts.trigger}. Available: ${[...VALID_TRIGGERS].join(', ')}`);
    process.exit(ExitCode.ERROR);
  }

  const personasDir = resolvePersonasDir();
  const filePath = path.join(personasDir, `${opts.persona}.yaml`);
  const personaResult = loadPersona(filePath);
  if (!personaResult.ok) {
    logger.error(personaResult.error.message);
    process.exit(ExitCode.ERROR);
  }

  const report = await runPersona(personaResult.value, {
    trigger: resolveTrigger(opts.trigger),
    commandExecutor: createCommandExecutor(),
    skillExecutor: executeSkill,
    projectPath: process.cwd(),
  });

  if (!quiet) {
    logger.info(`Persona '${report.persona}' status: ${report.status}`);
    for (const s of report.steps) {
      const icon = s.status === 'pass' ? 'v' : s.status === 'fail' ? 'x' : '-';
      const typeTag = s.type === 'skill' ? ' [skill]' : '';
      console.log(`  [${icon}] ${s.name}${typeTag} (${s.durationMs}ms)`);
      if (s.artifactPath) console.log(`      artifact: ${s.artifactPath}`);
    }
  }

  process.exit(report.status === 'fail' ? ExitCode.ERROR : ExitCode.SUCCESS);
}

export function createRunCommand(): Command {
  return new Command('run')
    .description('Run an agent task')
    .argument('[task]', 'Task to run (review, doc-review, test-review)')
    .option('--timeout <ms>', 'Timeout in milliseconds', integerFlag(), 300000)
    .option('--persona <name>', 'Run a persona by name')
    .option('--trigger <context>', 'Trigger context (auto, on_pr, on_commit, manual)', 'auto')
    .action(async (task, opts, cmd) => {
      const globalOpts = cmd.optsWithGlobals();

      if (opts.persona) {
        await runPersonaMode(opts, globalOpts.quiet);
        return;
      }

      if (!task) {
        logger.error('Either a task argument or --persona flag is required.');
        process.exit(ExitCode.ERROR);
      }

      const result = await runAgentTask(task, {
        configPath: globalOpts.config,
        timeout: opts.timeout as number,
      });

      if (!result.ok) {
        logger.error(result.error.message);
        process.exit(result.error.exitCode);
      }

      logger.success(result.value.output);
      process.exit(ExitCode.SUCCESS);
    });
}
