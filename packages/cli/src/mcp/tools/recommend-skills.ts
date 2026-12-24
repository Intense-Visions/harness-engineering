import {
  captureHealthSnapshot,
  loadCachedSnapshot,
  isSnapshotFresh,
} from '../../skill/health-snapshot.js';
import type { HealthSnapshot } from '../../skill/health-snapshot.js';
import { recommend } from '../../skill/recommendation-engine.js';
import { loadOrRebuildIndex } from '../../skill/index-builder.js';
import { suggest } from '../../skill/dispatcher.js';
import { loadOrGenerateProfile } from '../../skill/stack-profile.js';
import { loadSkillsConfig } from '../../skill/skills-config.js';

/**
 * Said in the output when no `task` was given. Knowledge skills are picked by
 * what the task is about; recent files and the stack alone match dozens of
 * skills equally (a `.tsx` file matches every React skill's `**\/*.tsx` glob),
 * so the tool returns none rather than an arbitrary few.
 */
export const KNOWLEDGE_NEEDS_TASK =
  'Pass `task` (what you are working on) to get knowledge skills; recentFiles and the stack profile refine the match but cannot choose skills on their own.';

export const recommendSkillsDefinition = {
  name: 'recommend_skills',
  description:
    'Recommend skills based on codebase health. Returns sequenced workflow with urgency markers.',
  inputSchema: {
    type: 'object' as const,
    properties: {
      path: {
        type: 'string',
        description: 'Project root path (defaults to cwd)',
      },
      noCache: {
        type: 'boolean',
        description: 'Force fresh health snapshot even if cache is fresh',
      },
      top: {
        type: 'number',
        description: 'Max recommendations to return (default 5)',
      },
      task: {
        type: 'string',
        description:
          'What you are working on. Required for knowledge skills (autoInjectKnowledge, knowledgeRecommendations); without it they are empty and knowledgeNote says why.',
      },
      recentFiles: {
        type: 'array',
        items: { type: 'string' },
        description: 'Recently edited files; refine the knowledge-skill match for `task`',
      },
    },
    required: [] as string[],
  },
};

export async function handleRecommendSkills(
  input: Record<string, unknown>
): Promise<{ content: Array<{ type: string; text: string }> }> {
  const projectRoot = (input.path as string) || process.cwd();
  const noCache = (input.noCache as boolean) || false;
  const top = (input.top as number) || 5;
  const recentFiles = (input.recentFiles as string[]) || [];
  const task = typeof input.task === 'string' ? input.task.trim() : '';

  // Resolve snapshot
  let snapshot: HealthSnapshot | null = null;
  let usedCache = false;

  if (!noCache) {
    const cached = loadCachedSnapshot(projectRoot);
    if (cached && isSnapshotFresh(cached, projectRoot)) {
      snapshot = cached;
      usedCache = true;
    }
  }

  if (!snapshot) {
    snapshot = await captureHealthSnapshot(projectRoot);
  }

  // Load skill index
  // The config of the project asked about, not of the server's working
  // directory: its neverSuggest / alwaysSuggest decide what may be suggested.
  const skillsConfig = loadSkillsConfig(projectRoot);
  const index = loadOrRebuildIndex('claude-code', projectRoot, skillsConfig?.tierOverrides);

  // Build skills record
  const skills: Record<
    string,
    { addresses: (typeof index.skills)[string]['addresses']; dependsOn: string[] }
  > = {};
  for (const [name, entry] of Object.entries(index.skills)) {
    skills[name] = { addresses: entry.addresses, dependsOn: entry.dependsOn };
  }

  const result = recommend(snapshot, skills, { top });

  // Knowledge skills come from the dispatcher, scored against the task with the
  // stack profile and recent files. Without a task the dispatcher has nothing to
  // rank on (its best score with an empty query, 0.3, is below every cutoff), so
  // say so instead of calling it.
  const knowledge = task
    ? suggest(index, task, loadOrGenerateProfile(projectRoot), recentFiles, skillsConfig)
    : null;
  const output = {
    ...result,
    autoInjectKnowledge: knowledge?.autoInjectKnowledge ?? [],
    knowledgeRecommendations: knowledge?.knowledgeRecommendations ?? [],
    ...(knowledge ? {} : { knowledgeNote: KNOWLEDGE_NEEDS_TASK }),
    snapshotAge: snapshot ? (usedCache ? 'cached' : 'fresh') : 'none',
  };

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(output, null, 2),
      },
    ],
  };
}
