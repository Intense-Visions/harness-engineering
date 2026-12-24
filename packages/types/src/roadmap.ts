/**
 * Valid statuses for a roadmap feature.
 */
export type FeatureStatus =
  | 'backlog'
  | 'planned'
  | 'in-progress'
  | 'done'
  | 'blocked'
  | 'needs-human';

/**
 * Priority override levels for roadmap features.
 * When present, priority replaces positional ordering as the primary sort key.
 */
export type Priority = 'P0' | 'P1' | 'P2' | 'P3';

/**
 * A feature entry in the project roadmap.
 */
export interface RoadmapFeature {
  /** Feature name (from the H3 heading, without "Feature:" prefix) */
  name: string;
  /** Current status */
  status: FeatureStatus;
  /** Relative path to the spec file, or null if none */
  spec: string | null;
  /** Relative paths to plan files */
  plans: string[];
  /** Names of blocking features (textual references) */
  blockedBy: string[];
  /** One-line summary */
  summary: string;
  /** GitHub username, email, or display name — null if unassigned */
  assignee: string | null;
  /** Optional priority override — null uses positional ordering */
  priority: Priority | null;
  /** External tracker ID (e.g., "github:owner/repo#42") — null if not synced */
  externalId: string | null;
  /** ISO timestamp of last claim/heartbeat update — null if never set */
  updatedAt: string | null;
  /**
   * The product-level initiative this row serves, as a tracker-neutral
   * `<kind>:<ref>` (e.g. `"ivwork:F-12"`), from the optional
   * `- **Initiative:** …` bullet. The parser sets it only when the row carries a
   * value, so a row without one keeps its exact shape; `null` or absent means
   * none. Read by evidence reporters; never written back by them.
   */
  initiative?: string | null;
  /**
   * Optional bullets the source row carried with an empty (`—`) value. The
   * serializer re-emits exactly these so an authored `- **Priority:** —` survives
   * a parse → serialize round-trip instead of being dropped (#2166). Set by the
   * parser only when non-empty; absent on rows built in code.
   */
  emptyOptionalFields?: RoadmapOptionalFieldKey[];
}

/** The optional per-row bullets whose empty (`—`) form a round-trip preserves. */
export type RoadmapOptionalFieldKey =
  | 'Assignee'
  | 'Priority'
  | 'External-ID'
  | 'Initiative'
  | 'Updated-At';

/**
 * A thematic grouping / narrative section in a milestone. Authored as an
 * `### Group: <name>` H3. Its body is free-form markdown captured verbatim and
 * NOT parsed as roadmap features.
 */
export interface RoadmapGroup {
  /** Group/theme name (heading text after the "Group: " prefix). */
  name: string;
  /** Verbatim markdown body of the section (trimmed of surrounding blank lines). */
  body: string;
}

/**
 * A milestone grouping in the roadmap. The special "Backlog" milestone
 * has `isBacklog: true` and appears as `## Backlog` instead of `## Milestone: <name>`.
 */
export interface RoadmapMilestone {
  /** Milestone name (e.g., "MVP Release") or "Backlog" */
  name: string;
  /** True for the special Backlog section */
  isBacklog: boolean;
  /** Features in this milestone, in document order */
  features: RoadmapFeature[];
  /** Narrative grouping sections, in document order. Present only when non-empty. */
  groups?: RoadmapGroup[];
}

/**
 * A single record in the assignment history log.
 * Reassignment produces two records: 'unassigned' for previous, 'assigned' for new.
 */
export interface AssignmentRecord {
  /** Feature name */
  feature: string;
  /** Assignee identifier (username, email, or display name) */
  assignee: string;
  /** What happened */
  action: 'assigned' | 'completed' | 'unassigned';
  /** ISO date string (YYYY-MM-DD) */
  date: string;
}

/**
 * YAML frontmatter of the roadmap file.
 */
export interface RoadmapFrontmatter {
  /** Project name */
  project: string;
  /** Schema version (currently 1) */
  version: number;
  /** ISO date when roadmap was created */
  created?: string;
  /** ISO date when roadmap was last updated */
  updated?: string;
  /** ISO timestamp of last automated sync */
  lastSynced: string;
  /** ISO timestamp of last manual edit */
  lastManualEdit: string;
}

/**
 * Parsed roadmap document.
 */
export interface Roadmap {
  /** Parsed frontmatter */
  frontmatter: RoadmapFrontmatter;
  /**
   * Verbatim content between the document title and the first milestone heading —
   * in practice the roadmap's directive block (`markdownlint-disable-file`, a note
   * on why the file is formatter-exempt). Absent when there is none, so a
   * preamble-free roadmap stays byte-identical through parse → serialize (#1328).
   */
  preamble?: string;
  /** Milestones in document order (including Backlog) */
  milestones: RoadmapMilestone[];
  /** Assignment history records, in document order */
  assignmentHistory: AssignmentRecord[];
}
