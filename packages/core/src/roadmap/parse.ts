import type {
  Roadmap,
  RoadmapFrontmatter,
  RoadmapMilestone,
  RoadmapFeature,
  RoadmapGroup,
  RoadmapOptionalFieldKey,
  FeatureStatus,
  Priority,
  Result,
} from '@harness-engineering/types';
import { Ok, Err } from '@harness-engineering/types';
// The H3 feature-heading grammar (both marker prefixes and the reader) lives in
// `./heading`, the single source of truth shared with the emitter and the shard
// reader, so no copy can drift and silently reclassify a tracked row (#1261).
import { GROUP_PREFIX, matchFeatureHeadings } from './heading';
// The summary escape codec lives in `./summary-field`, the single source of truth
// shared with the serializer, so the continuation of a multi-line summary is
// restored on read rather than silently dropped by the line grammar (#1756).
import { decodeSummaryField } from './summary-field';
// The list-field escape codec lives in `./list-field`, the single source of truth
// for the reversible comma escaping shared by the `Blockers` / `Plan` bullets
// (see that module for the grammar rationale, #1757).
import { decodeListField } from './list-field';
// The `## Assignment History` section grammar (both readers AND the emitter) lives
// in `./assignment-history`, the single source of truth shared with the serializer.
// It is re-exported here so `parseAssignmentHistory` keeps its historical import
// path for the shard `_meta` reader (#1811).
import { parseAssignmentHistory } from './assignment-history';
// The Initiative shape is defined once, beside the sinks that re-check it.
import { isValidInitiative, INITIATIVE_SHAPE_HINT } from './initiative';

export { parseAssignmentHistory };

const VALID_STATUSES: ReadonlySet<string> = new Set([
  'backlog',
  'planned',
  'in-progress',
  'done',
  'blocked',
  'needs-human',
]);

const EM_DASH = '\u2014';

const VALID_PRIORITIES: ReadonlySet<string> = new Set(['P0', 'P1', 'P2', 'P3']);

/**
 * Optional bullets whose authored empty form (`- **Priority:** —`) is recorded on
 * the feature so the serializer can re-emit it (#2166). Order is emission order.
 */
const OPTIONAL_FIELD_KEYS: readonly RoadmapOptionalFieldKey[] = [
  'Assignee',
  'Priority',
  'External-ID',
  'Initiative',
  'Updated-At',
];

/**
 * Parse a roadmap markdown string into a structured Roadmap object.
 * Returns Result<Roadmap> — Err on invalid input.
 */
export function parseRoadmap(rawMarkdown: string): Result<Roadmap> {
  // Every anchor below is LF-only, so normalize CRLF / CR line endings first —
  // adopter checkouts on Windows may be CRLF (#1900).
  const markdown = rawMarkdown.replace(/\r\n?/g, '\n');

  // --- Frontmatter ---
  const fmMatch = markdown.match(/^---\n([\s\S]*?)\n---/);
  if (!fmMatch) {
    return Err(new Error('Missing or malformed YAML frontmatter'));
  }

  const fmResult = parseFrontmatter(fmMatch[1]!);
  if (!fmResult.ok) return fmResult;

  // --- Body (after frontmatter) ---
  const body = markdown.slice(fmMatch[0].length);
  const milestonesResult = parseMilestones(body);
  if (!milestonesResult.ok) return milestonesResult;

  const historyResult = parseAssignmentHistory(body);
  if (!historyResult.ok) return historyResult;

  const roadmap: Roadmap = {
    frontmatter: fmResult.value,
    milestones: milestonesResult.value,
    assignmentHistory: historyResult.value,
  };
  const preamble = parsePreamble(body);
  if (preamble !== '') roadmap.preamble = preamble;
  return Ok(roadmap);
}

/**
 * The verbatim block between the document title and the first `##` heading.
 *
 * This is where a roadmap carries instructions to the tooling and humans
 * downstream of it — `<!-- markdownlint-disable-file MD013 -->`, a note on why the
 * file must not be reflowed. It is the only prose region the serializer models, so
 * `serializeRoadmap` re-emits it under `# Roadmap` and the shard store persists it
 * in `_meta.md` (#1328). Everything AFTER the first milestone heading remains
 * unmodeled and lossy by design — {@link findUnpreservedLines} reports it.
 *
 * The H1 title line is dropped here because the serializer canonicalizes the
 * title to `# Roadmap`; content on either side of it is kept, and re-emitted
 * below the title, so a second parse of the serialized form returns this same
 * string (idempotence, which the byte-stable regen depends on).
 */
function parsePreamble(body: string): string {
  const firstH2 = body.match(/^## /m);
  const head = firstH2 ? body.slice(0, firstH2.index) : body;
  return head.replace(/^# .*$/m, '').trim();
}

function parseFrontmatter(raw: string): Result<RoadmapFrontmatter> {
  const lines = raw.split('\n');
  const map = new Map<string, string>();
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    map.set(key, val);
  }

  const project = map.get('project');
  const versionStr = map.get('version');
  const lastSynced = map.get('last_synced');
  const lastManualEdit = map.get('last_manual_edit');
  const created = map.get('created');
  const updated = map.get('updated');

  if (!project || !versionStr || !lastSynced || !lastManualEdit) {
    return Err(
      new Error(
        'Frontmatter missing required fields: project, version, last_synced, last_manual_edit'
      )
    );
  }

  const version = parseInt(versionStr, 10);
  if (isNaN(version)) {
    return Err(new Error('Frontmatter version must be a number'));
  }

  const fm: RoadmapFrontmatter = { project, version, lastSynced, lastManualEdit };
  if (created) fm.created = created;
  if (updated) fm.updated = updated;
  return Ok(fm);
}

function parseMilestones(body: string): Result<RoadmapMilestone[]> {
  const milestones: RoadmapMilestone[] = [];
  const h2Pattern = /^## (.+)$/gm;
  const h2Matches: Array<{ heading: string; startIndex: number; fullMatch: string }> = [];
  let match: RegExpExecArray | null;
  let bodyEnd = body.length;
  while ((match = h2Pattern.exec(body)) !== null) {
    if (match[1] === 'Assignment History') {
      bodyEnd = match.index;
      break;
    }
    h2Matches.push({ heading: match[1]!, startIndex: match.index, fullMatch: match[0] });
  }

  for (let i = 0; i < h2Matches.length; i++) {
    const h2 = h2Matches[i]!;
    const nextStart = i + 1 < h2Matches.length ? h2Matches[i + 1]!.startIndex : bodyEnd;
    const sectionBody = body.slice(h2.startIndex + h2.fullMatch.length, nextStart);

    // Classify after stripping the `Milestone: ` prefix: the serializer drops it,
    // so `## Milestone: Backlog` must already parse as the backlog (#1901).
    const milestoneName = h2.heading.replace(/^Milestone:\s*/, '');
    const isBacklog = milestoneName === 'Backlog';

    const sectionsResult = parseMilestoneSections(sectionBody, milestoneName);
    if (!sectionsResult.ok) return sectionsResult;
    const { features, groups } = sectionsResult.value;

    // `groups` is attached ONLY when non-empty, so a strict roadmap's milestones
    // keep their exact prior own-key shape (name, isBacklog, features) — D4.
    // This is observable, not cosmetic: an unconditional `groups: []` would change
    // `Object.keys(milestone)` and break the existing `toEqual(VALID_ROADMAP)`
    // fixtures (toEqual tolerates undefined-valued keys, but NOT an empty array).
    // Note it is NOT required by the shard round-trip guard: that compares parser
    // output on BOTH sides, so an unconditional `[]` would appear symmetrically
    // and stay deep-equal.
    const milestone: RoadmapMilestone = { name: milestoneName, isBacklog, features };
    if (groups.length > 0) milestone.groups = groups;
    milestones.push(milestone);
  }

  return Ok(milestones);
}

/** The two kinds of H3 section a milestone body can hold. */
interface MilestoneSections {
  features: RoadmapFeature[];
  groups: RoadmapGroup[];
}

/** 1-based line number of `index` within `text`, for error locators. */
function lineNumberAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text[i] === '\n') line++;
  }
  return line;
}

/**
 * Split one milestone's body into its two kinds of H3 section: strict feature rows and
 * narrative `### Group:` sections. Sections are walked in document order; each H3 owns
 * the text up to the next column-0 H3 (or the end of the milestone body).
 *
 * `milestoneName` is used only to locate errors. Returns `Err` on the first invalid
 * feature row or unnamed group, leaving the caller's roadmap unbuilt.
 */
function parseMilestoneSections(
  sectionBody: string,
  milestoneName: string
): Result<MilestoneSections> {
  const features: RoadmapFeature[] = [];
  const groups: RoadmapGroup[] = [];
  // Split on H3 headings via the shared grammar — it accepts both "### Feature: X"
  // and "### X" and reports whether the `Feature: ` escape was present, so the
  // group test below can be restricted to headings that did NOT carry it.
  const h3Matches = matchFeatureHeadings(sectionBody);

  for (let i = 0; i < h3Matches.length; i++) {
    const h3 = h3Matches[i]!;
    const nextStart = i + 1 < h3Matches.length ? h3Matches[i + 1]!.startIndex : sectionBody.length;
    const h3Body = sectionBody.slice(h3.startIndex + h3.fullMatch.length, nextStart);

    // Explicit `### Group: <name>` marker: capture the section verbatim and skip
    // feature validation entirely. The marker is authoritative — a plain `### X`
    // with no Status still errors below (no silent inference).
    //
    // The explicit `Feature: ` prefix WINS over the group marker, so a genuinely
    // tracked feature whose name happens to begin with "Group: " can still be
    // authored as `### Feature: Group: <name>` and stays a feature. Without this
    // guard such a row (and its External-ID tracker mapping) would be silently
    // reclassified as narrative and vanish from `milestone.features`.
    if (!h3.explicitFeature && h3.name.startsWith(GROUP_PREFIX)) {
      // Trim the name so `Group: Foo` and `Group: Foo   ` are the same group, and
      // reject an empty one: it would round-trip as `### Group: ` with a trailing
      // space, which any trim-on-save editor turns into `### Group:` — no longer
      // the marker, so the whole roadmap would then fail to parse.
      const groupName = h3.name.slice(GROUP_PREFIX.length).trim();
      if (groupName === '') {
        return Err(
          new Error(
            `Milestone "${milestoneName}" has a group heading with no name ` +
              `(line ${lineNumberAt(sectionBody, h3.startIndex)} of that section). ` +
              'Write `### Group: <name>`, for example `### Group: Delivery arc`.'
          )
        );
      }
      groups.push({ name: groupName, body: h3Body.trim() });
      continue;
    }

    const featureResult = parseFeatureBlock(h3.name, h3Body);
    if (!featureResult.ok) return featureResult;
    features.push(featureResult.value);
  }

  return Ok({ features, groups });
}

function extractFieldMap(body: string): Map<string, string> {
  const fieldMap = new Map<string, string>();
  const fieldPattern = /^- \*\*(.+?):\*\* (.+)$/gm;
  let match: RegExpExecArray | null;
  while ((match = fieldPattern.exec(body)) !== null) {
    fieldMap.set(match[1]!, match[2]!);
  }
  return fieldMap;
}

/** Parse a comma-separated field, returning [] for empty/dash/none values. */
function parseListField(fieldMap: Map<string, string>, ...keys: string[]): string[] {
  let raw = EM_DASH;
  for (const key of keys) {
    const val = fieldMap.get(key);
    if (val !== undefined) {
      raw = val;
      break;
    }
  }
  if (raw === EM_DASH || raw === 'none') return [];
  return decodeListField(raw);
}

/** Validate and return the status field, or an Err if invalid. */
function validateStatus(name: string, fieldMap: Map<string, string>): Result<FeatureStatus> {
  const statusRaw = fieldMap.get('Status');
  if (!statusRaw || !VALID_STATUSES.has(statusRaw)) {
    return Err(
      new Error(
        `Feature "${name}" has invalid status: "${statusRaw ?? '(missing)'}". ` +
          `Valid statuses: ${[...VALID_STATUSES].join(', ')}`
      )
    );
  }
  return Ok(statusRaw as FeatureStatus);
}

/** Validate and return the priority field, or an Err if invalid. */
function validatePriority(name: string, fieldMap: Map<string, string>): Result<Priority | null> {
  const priorityRaw = fieldMap.get('Priority') ?? EM_DASH;
  if (priorityRaw !== EM_DASH && !VALID_PRIORITIES.has(priorityRaw)) {
    return Err(
      new Error(
        `Feature "${name}" has invalid priority: "${priorityRaw}". ` +
          `Valid priorities: ${[...VALID_PRIORITIES].join(', ')}`
      )
    );
  }
  return Ok(priorityRaw === EM_DASH ? null : (priorityRaw as Priority));
}

/** Validate and return the optional Initiative field, or an Err if malformed. */
function validateInitiative(name: string, fieldMap: Map<string, string>): Result<string | null> {
  const raw = optionalField(fieldMap, 'Initiative');
  if (raw !== null && !isValidInitiative(raw)) {
    return Err(
      new Error(`Feature "${name}" has invalid Initiative: "${raw}"; ${INITIATIVE_SHAPE_HINT}`)
    );
  }
  return Ok(raw);
}

/** Read an optional dash-or-value field, returning null for em-dash. */
function optionalField(fieldMap: Map<string, string>, key: string): string | null {
  const raw = fieldMap.get(key) ?? EM_DASH;
  return raw === EM_DASH ? null : raw;
}

/**
 * Parse a single per-row bullet block (the `- **Field:** value` lines) into a
 * RoadmapFeature, given the feature `name` (from the H3 heading). Exported so the
 * shard file format can reuse the exact same field parsing (spec: reuse, do not
 * reimplement). The `body` may include the `### name` heading line — it is ignored
 * (only `- **...:**` bullets are read).
 */
export function parseFeatureBlock(name: string, body: string): Result<RoadmapFeature> {
  const fieldMap = extractFieldMap(body);

  const statusResult = validateStatus(name, fieldMap);
  if (!statusResult.ok) return statusResult;

  const priorityResult = validatePriority(name, fieldMap);
  if (!priorityResult.ok) return priorityResult;

  const initiativeResult = validateInitiative(name, fieldMap);
  if (!initiativeResult.ok) return initiativeResult;

  const feature: RoadmapFeature = {
    name,
    status: statusResult.value,
    spec: optionalField(fieldMap, 'Spec'),
    plans: parseListField(fieldMap, 'Plans', 'Plan'),
    blockedBy: parseListField(fieldMap, 'Blocked by', 'Blockers'),
    summary: decodeSummaryField(fieldMap.get('Summary') ?? ''),
    assignee: optionalField(fieldMap, 'Assignee'),
    priority: priorityResult.value,
    externalId: optionalField(fieldMap, 'External-ID'),
    updatedAt: optionalField(fieldMap, 'Updated-At'),
  };
  // Attached only when the row carries a value, so every row without one keeps
  // the exact shape the `toEqual` fixtures and the diff writer compare.
  if (initiativeResult.value !== null) feature.initiative = initiativeResult.value;
  const emptyOptionalFields = keptEmptyOptionalFields(feature, fieldMap);
  if (emptyOptionalFields.length > 0) feature.emptyOptionalFields = emptyOptionalFields;
  return Ok(feature);
}

/**
 * The empty optional bullets the serializer would NOT re-emit from the row's values
 * alone, so the row must remember them to survive a round-trip (#2166).
 *
 * Whenever any extended field has a value, `serializeFeature` already emits the
 * whole Assignee / Priority / External-ID block (dashes included), so only an
 * empty `Updated-At` or `Initiative` needs recording then (neither is part of
 * that block). With no extended value, the serializer
 * emits nothing, so every authored empty bullet is recorded. Recording only the
 * otherwise-lost bullets keeps the model's shape unchanged for every row the
 * serializer already round-tripped (the `toEqual` fixtures depend on it), and the
 * field is attached ONLY when non-empty for the same reason.
 */
function keptEmptyOptionalFields(
  feature: RoadmapFeature,
  fieldMap: Map<string, string>
): RoadmapOptionalFieldKey[] {
  const hasExtended =
    feature.assignee !== null ||
    feature.priority !== null ||
    feature.externalId !== null ||
    feature.updatedAt !== null;
  return OPTIONAL_FIELD_KEYS.filter(
    (key) =>
      fieldMap.get(key) === EM_DASH &&
      (!hasExtended || key === 'Updated-At' || key === 'Initiative')
  );
}
