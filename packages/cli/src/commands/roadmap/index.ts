import { Command } from 'commander';
import { ensureEvidenceReporter } from '@harness-engineering/core';
import { createRoadmapMigrateCommand } from './migrate';
import { createRoadmapShardCommand } from './shard';
import { createRoadmapUnshardCommand } from './unshard';
import { createRoadmapRegenCommand } from './regen';
import { createRoadmapInstallHookCommand } from './install-hook';
import { createRoadmapReconcileCommand } from './reconcile';
import { createRoadmapSyncCommand } from './sync';
import { createRoadmapReferencedIssuesCommand } from './referenced-issues';
import { createRoadmapTriageCommand } from './triage';
import { createRoadmapReportCommand } from './report';

export function createRoadmapCommand(): Command {
  const roadmap = new Command('roadmap').description('Roadmap management');
  // Opt-in evidence reporting for the roadmap writes these commands make: a
  // no-op unless roadmap.evidence is configured. The bin flushes it on exit.
  roadmap.hook('preAction', (_cmd, action) => {
    // `report` sends its own snapshot and says what is wrong itself.
    if (action.name() === 'report') return;
    const cwd = (action.opts() as { cwd?: unknown }).cwd;
    ensureEvidenceReporter(typeof cwd === 'string' ? cwd : process.cwd());
  });
  roadmap.addCommand(createRoadmapMigrateCommand());
  roadmap.addCommand(createRoadmapShardCommand());
  roadmap.addCommand(createRoadmapUnshardCommand());
  roadmap.addCommand(createRoadmapRegenCommand());
  roadmap.addCommand(createRoadmapInstallHookCommand());
  roadmap.addCommand(createRoadmapReconcileCommand());
  roadmap.addCommand(createRoadmapSyncCommand());
  roadmap.addCommand(createRoadmapReferencedIssuesCommand());
  roadmap.addCommand(createRoadmapTriageCommand());
  roadmap.addCommand(createRoadmapReportCommand());
  return roadmap;
}
