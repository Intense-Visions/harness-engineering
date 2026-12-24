/**
 * The `skills` section of the harness config for the project an MCP skill
 * tool was asked about.
 *
 * The skill tools used to call `resolveConfig()`, which searches up from the
 * server's working directory, so a tool given a `path` read whichever project
 * the server was started in. recommend_skills also never passed the result to
 * `suggest()`, so `skills.neverSuggest` and `skills.alwaysSuggest` were
 * ignored there, and since it returns knowledge skills a skill the project
 * bans could be auto-injected.
 */
import { findConfigFile, loadConfig } from '../config/loader.js';
import type { HarnessConfig } from '../config/schema.js';

export type SkillsConfig = NonNullable<HarnessConfig['skills']>;

/**
 * The `skills` config found by searching up from `projectRoot`, or `undefined`
 * when there is no config or it does not load (the tools then run with the
 * defaults, as they did before).
 */
export function loadSkillsConfig(projectRoot: string): SkillsConfig | undefined {
  const found = findConfigFile(projectRoot);
  if (!found.ok) return undefined;
  const loaded = loadConfig(found.value);
  return loaded.ok ? loaded.value.skills : undefined;
}
