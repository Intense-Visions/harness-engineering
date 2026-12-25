import type {
  Roadmap,
  RoadmapMilestone,
  RoadmapFeature,
  RoadmapOptionalFieldKey,
} from '@harness-engineering/types';
// The H3 heading emitter lives in `./heading`, the single source of truth shared
// with both readers, so the emitter cannot drift from them (#1261).
import { serializeFeatureHeading } from './heading';
// The summary escape codec lives in `./summary-field`, the single source of truth
// shared with the parser, so a multi-line summary survives the line-oriented
// grammar's parse → serialize round-trip intact (#1756).
import { encodeSummaryField } from './summary-field';
// The list-field escape codec lives in `./list-field`, the single source of truth
// for the reversible comma escaping shared by the `Blockers` / `Plan` bullets
// (see that module for the grammar rationale, #1757).
import { encodeListField } from './list-field';
// The `## Assignment History` section grammar (emitter AND both readers) lives in
// `./assignment-history`, the single source of truth shared with the parser. It is
// re-exported here so `serializeAssignmentHistory` keeps its historical import
// path for the shard `_meta` writer (#1811).
import { serializeAssignmentHistory } from './assignment-history';
// Refuses a field value carrying a line break, which the line-oriented grammar
// would otherwise write as a forged bullet or heading (#2623).
import { assertSerializableFeature } from './field-guard';

export { serializeAssignmentHistory };

const EM_DASH = '\u2014';

/**
 * Serialize a Roadmap object to markdown string.
 * Produces output that round-trips with parseRoadmap.
 */
export function serializeRoadmap(roadmap: Roadmap): string {
  const lines: string[] = [];

  // Frontmatter
  lines.push('---');
  lines.push(`project: ${roadmap.frontmatter.project}`);
  lines.push(`version: ${roadmap.frontmatter.version}`);
  if (roadmap.frontmatter.created) {
    lines.push(`created: ${roadmap.frontmatter.created}`);
  }
  if (roadmap.frontmatter.updated) {
    lines.push(`updated: ${roadmap.frontmatter.updated}`);
  }
  lines.push(`last_synced: ${roadmap.frontmatter.lastSynced}`);
  lines.push(`last_manual_edit: ${roadmap.frontmatter.lastManualEdit}`);
  lines.push('---');
  lines.push('');
  lines.push('# Roadmap');

  // The directive/notes block under the title is re-emitted verbatim so a
  // parse → mutate → serialize cycle never silently drops it (#1328) — same
  // contract as the narrative `### Group:` sections below.
  if (roadmap.preamble) {
    lines.push('');
    lines.push(roadmap.preamble);
  }

  for (const milestone of roadmap.milestones) {
    lines.push(...serializeMilestoneSection(milestone));
  }

  // Assignment history section (omit if empty)
  if (roadmap.assignmentHistory && roadmap.assignmentHistory.length > 0) {
    lines.push('');
    lines.push(...serializeAssignmentHistory(roadmap.assignmentHistory));
  }

  lines.push('');
  return lines.join('\n');
}

/** One milestone: its heading, its strict feature rows, then its narrative groups. */
function serializeMilestoneSection(milestone: RoadmapMilestone): string[] {
  const lines: string[] = ['', serializeMilestoneHeading(milestone)];
  for (const feature of milestone.features) {
    lines.push('');
    lines.push(...serializeFeature(feature));
  }
  // Narrative `### Group:` sections are re-emitted verbatim AFTER the strict
  // features so a parse → mutate → serialize cycle never silently drops them.
  for (const group of milestone.groups ?? []) {
    lines.push('');
    lines.push(`### Group: ${group.name}`);
    // An empty body emits the heading alone — pushing a blank line plus an empty
    // string would leave a stray trailing blank line in the file.
    if (group.body !== '') {
      lines.push('');
      lines.push(group.body);
    }
  }
  return lines;
}

function serializeMilestoneHeading(milestone: RoadmapMilestone): string {
  if (!milestone.isBacklog) assertSerializableFeature({ milestone: milestone.name });
  return milestone.isBacklog ? '## Backlog' : `## ${milestone.name}`;
}

function orDash(value: string | null | undefined): string {
  return value ?? EM_DASH;
}

function listOrDash(items: string[]): string {
  return encodeListField(items) ?? EM_DASH;
}

function serializeExtendedLines(feature: RoadmapFeature): string[] {
  const hasExtended =
    feature.assignee !== null ||
    feature.priority !== null ||
    feature.externalId !== null ||
    feature.updatedAt !== null;
  // An optional bullet the source carried with an empty `—` value is re-emitted
  // even when no extended field has a value, so an authored
  // `- **Priority:** —` survives a round-trip (#2166).
  const keptEmpty = new Set(feature.emptyOptionalFields ?? []);
  const lines: string[] = [];
  // Assignee / Priority / External-ID are emitted together whenever any extended
  // field has a value (the historical block shape); Initiative and Updated-At
  // only when set. Initiative never pulls in the block on its own, so adding it
  // to a row changes exactly one line.
  const block: Array<[RoadmapOptionalFieldKey, string | null, boolean]> = [
    ['Assignee', feature.assignee, hasExtended],
    ['Priority', feature.priority, hasExtended],
    ['External-ID', feature.externalId, hasExtended],
    ['Initiative', feature.initiative ?? null, false],
    ['Updated-At', feature.updatedAt, false],
  ];
  for (const [key, value, inBlock] of block) {
    if (inBlock || value !== null || keptEmpty.has(key)) {
      lines.push(`- **${key}:** ${orDash(value)}`);
    }
  }
  return lines;
}

/**
 * Serialize a single feature to its markdown lines: the `### name` heading, a
 * blank line, then the `- **Field:** value` bullet block. Exported so the shard
 * file format can reuse the exact same row emission (spec: reuse, do not
 * reimplement).
 */
export function serializeFeature(feature: RoadmapFeature): string[] {
  assertSerializableFeature(feature);
  const lines = [
    serializeFeatureHeading(feature.name),
    '',
    `- **Status:** ${feature.status}`,
    `- **Spec:** ${orDash(feature.spec)}`,
    `- **Summary:** ${encodeSummaryField(feature.summary)}`,
    `- **Blockers:** ${listOrDash(feature.blockedBy)}`,
    `- **Plan:** ${listOrDash(feature.plans)}`,
    ...serializeExtendedLines(feature),
  ];
  return lines;
}
