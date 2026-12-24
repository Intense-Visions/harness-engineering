import * as fs from 'fs';
import * as path from 'path';
import {
  loadProjectRoadmapMode,
  createTrackerClient,
  loadTrackerClientConfigFromProject,
  resolveRoadmapStore,
  applyRoadmapDiff,
  ensureEvidenceReporter,
  roadmapSourceExists,
  detectRoadmapStorageMode,
  archiveDoneShardsForProject,
  slugifyFeatureName,
  validateRoadmapFeatureFields,
} from '@harness-engineering/core';
import type { Roadmap, RoadmapFeature, Result } from '@harness-engineering/types';
import { resultToMcpResponse } from '../utils/result-adapter.js';
import { sanitizePath } from '../utils/sanitize-path.js';
import {
  triggerExternalSync,
  triggerScopedExternalSync,
  type RowLinkOutcome,
} from './roadmap-auto-sync.js';
import { handleManageRoadmapFileLess } from './roadmap-file-less.js';
import { initiativeInputError, normalizeInitiative } from './roadmap-initiative.js';
import { resolveInitiativeLink } from './roadmap-initiative-link.js';

export const manageRoadmapDefinition = {
  name: 'manage_roadmap',
  description:
    'Manage the project roadmap: show, add, update, remove, promote, sync, groom features, or query by filter. Reads and writes the project roadmap (sharded or single-file). The "promote" action transitions an existing row toward planned (backlog→planned) and links its spec atomically — creating a new planned row under the "Intake" lane if the feature does not exist — returning a structured RoadmapPromoteResult envelope. The "groom" action tidies the roadmap: it demotes unactionable planned rows (no spec & no plan) to backlog and archives completed features, returning the list of changes. In sharded mode each done shard is MOVED into the sharded archive `docs/roadmap.d/archive/<slug>.md` (preserving its full content, excluded from the active aggregate); in monolith mode completed features are appended to docs/roadmap-archive.md.',
  inputSchema: {
    type: 'object' as const,
    properties: {
      path: { type: 'string', description: 'Path to project root' },
      action: {
        type: 'string',
        enum: ['show', 'add', 'update', 'remove', 'promote', 'query', 'sync', 'groom'],
        description: 'Action to perform',
      },
      feature: {
        type: 'string',
        description: 'Feature name (required for add, update, remove, promote)',
      },
      milestone: {
        type: 'string',
        description: 'Milestone name (required for add; optional filter for show)',
      },
      status: {
        type: 'string',
        enum: ['backlog', 'planned', 'in-progress', 'done', 'blocked'],
        description:
          'Feature status (required for add; optional for update; optional filter for show)',
      },
      summary: {
        type: 'string',
        description: 'Feature summary (required for add; optional for update)',
      },
      spec: {
        type: 'string',
        description: 'Spec file path (optional for add/update; required for promote)',
      },
      plans: {
        type: 'array',
        items: { type: 'string' },
        description: 'Plan file paths (optional for add/update)',
      },
      blocked_by: {
        type: 'array',
        items: { type: 'string' },
        description: 'Blocking feature names (optional for add/update)',
      },
      assignee: {
        type: 'string',
        description: 'Assignee username/email (optional for update). Tracks assignment history.',
      },
      filter: {
        type: 'string',
        description:
          'Query filter: "blocked", "in-progress", "done", "planned", "backlog", or "milestone:<name>" (required for query)',
      },
      apply: {
        type: 'boolean',
        description: 'For sync action: apply proposed changes (default: false, preview only)',
      },
      force_sync: {
        type: 'boolean',
        description: 'For sync action: override human-always-wins rule',
      },
      external_id: {
        type: 'string',
        description:
          'For add action: link the new row to an EXISTING tracker ticket (e.g. "github:<owner>/<repo>#<n>"). ' +
          'The row records this External-ID and no tracker ticket is created. Idempotent: if any row ' +
          'already carries this External-ID nothing is written. Returns a compact envelope ' +
          '{ added, feature, milestone, externalId } instead of the whole roadmap. Not supported in file-less mode.',
      },
      initiative: {
        type: 'string',
        description:
          'For add/update: the product initiative this row serves, as <kind>:<ref> (e.g. "ivwork:F-12"), ' +
          "written as the row's Initiative field. An empty string (or null) clears it on update. " +
          'A malformed value is refused and nothing is written. With roadmap.evidence configured, ' +
          'an IV Work feature may be given as F-12 or as an issue key (IV-123): it is looked up and ' +
          'stored as ivwork:F-<n>, and a feature the credential cannot see is left unlinked.',
      },
    },
    required: ['path', 'action'],
  },
};

interface ManageRoadmapInput {
  path: string;
  action: 'show' | 'add' | 'update' | 'remove' | 'promote' | 'query' | 'sync' | 'groom';
  feature?: string;
  milestone?: string;
  status?: 'backlog' | 'planned' | 'in-progress' | 'done' | 'blocked';
  summary?: string;
  spec?: string;
  plans?: string[];
  blocked_by?: string[];
  assignee?: string;
  filter?: string;
  apply?: boolean;
  force_sync?: boolean;
  external_id?: string;
  /** `<kind>:<ref>`; `null` or `""` clears it on update. */
  initiative?: string | null;
}

/**
 * Read the roadmap through the store seam: `ShardStore` when `docs/roadmap.d/`
 * exists, else the monolith aggregate. Store parity guarantees an identical
 * in-memory `Roadmap` in both modes. `roadmapSourceExists` (from core) preserves
 * the distinct "roadmap not found" response vs a parse error.
 */
async function loadRoadmap(projectRoot: string): Promise<Result<Roadmap>> {
  return resolveRoadmapStore({ projectRoot }).load();
}

/**
 * Refuse a write whose field values carry a line break or other control
 * character, before anything is persisted (#2623). The roadmap is line-oriented,
 * so such a value used to land on disk as a NEW line: a forged
 * `- **Status:** done` bullet flipped the row, a forged `### ` heading made every
 * later read fail. The rules live in core (`validateRoadmapFeatureFields`) next
 * to the serializer that also refuses to emit a line break; this is the
 * API-boundary half, which reports the field and writes nothing. Runs before the
 * mode dispatch so file-less mode gets the same contract.
 */
function unsafeFieldError(input: ManageRoadmapInput): McpResponse | null {
  if (input.action !== 'add' && input.action !== 'update' && input.action !== 'promote') {
    return null;
  }
  const checked = validateRoadmapFeatureFields({
    name: input.feature,
    milestone: input.milestone,
    status: input.status,
    summary: input.summary,
    spec: input.spec,
    plans: input.plans,
    blockedBy: input.blocked_by,
    assignee: input.assignee,
    externalId: input.external_id,
    initiative: typeof input.initiative === 'string' ? input.initiative : undefined,
  });
  if (checked.ok) return null;
  return {
    content: [{ type: 'text' as const, text: `Error: ${checked.error.message}; nothing written` }],
    isError: true,
  };
}

/**
 * Persist an in-memory mutation as the minimal set of single-feature store
 * writes: in sharded mode exactly the changed shard(s) are rewritten (+ aggregate
 * regenerated); in monolith mode it is a whole-file rewrite. `before` must be a
 * structuredClone captured right after `loadRoadmap`.
 */
async function persistRoadmap(
  projectRoot: string,
  before: Roadmap,
  after: Roadmap
): Promise<Result<void>> {
  const store = resolveRoadmapStore({ projectRoot });
  // Opt-in evidence reporting: a no-op unless roadmap.evidence is configured.
  ensureEvidenceReporter(projectRoot);
  return applyRoadmapDiff(store, before, after, { projectRoot });
}

import { type McpResponse } from '../utils.js';

interface RoadmapDeps {
  parseRoadmap: Awaited<typeof import('@harness-engineering/core')>['parseRoadmap'];
  serializeRoadmap: Awaited<typeof import('@harness-engineering/core')>['serializeRoadmap'];
  syncRoadmap: Awaited<typeof import('@harness-engineering/core')>['syncRoadmap'];
  applySyncChanges: Awaited<typeof import('@harness-engineering/core')>['applySyncChanges'];
  assignFeature: Awaited<typeof import('@harness-engineering/core')>['assignFeature'];
  setStatus: Awaited<typeof import('@harness-engineering/core')>['setStatus'];
  claim: Awaited<typeof import('@harness-engineering/core')>['claim'];
  release: Awaited<typeof import('@harness-engineering/core')>['release'];
  promoteFeature: Awaited<typeof import('@harness-engineering/core')>['promoteFeature'];
  groomRoadmap: Awaited<typeof import('@harness-engineering/core')>['groomRoadmap'];
  Ok: Awaited<typeof import('@harness-engineering/types')>['Ok'];
  Err: Awaited<typeof import('@harness-engineering/types')>['Err'];
}

function archiveFilePath(projectRoot: string): string {
  return path.join(projectRoot, 'docs', 'roadmap-archive.md');
}

/**
 * Append archived (completed) features to docs/roadmap-archive.md under a
 * "Shipped" milestone, creating the file/milestone on first use. Keeps the
 * live roadmap lean (the orchestrator parses a smaller file) while preserving
 * history. The archive is a standalone, valid roadmap document.
 *
 * ## Why a failed read is an error and not an empty archive (#1862)
 *
 * This used to swallow BOTH a read failure and a parse failure into
 * `archive = null`, fabricate `{ milestones: [], assignmentHistory: [] }`, and
 * then write that over the file unconditionally — so any document
 * `parseRoadmap` could not read was replaced by a two-row archive holding only
 * the rows being archived right now. Every previously shipped row, silently gone.
 *
 * That is the same silent-data-loss shape #1862 closed one layer down, and it is
 * reachable the moment `parseAssignmentHistory` gained an `Err` arm: an archive
 * whose `## Assignment History` section this build cannot read now FAILS to parse,
 * where before it merely parsed to zero records. So the fix that stops regen from
 * deleting a section must not leave a wider deletion open here.
 *
 * Only "the file is not there yet" (`ENOENT`) starts a fresh archive. A read error
 * or a parse error refuses, returns the reason, and writes nothing.
 */
function appendToArchive(
  projectRoot: string,
  archived: import('@harness-engineering/types').RoadmapFeature[],
  project: string,
  deps: RoadmapDeps
): Result<void> {
  const { parseRoadmap, serializeRoadmap, Ok, Err } = deps;
  if (archived.length === 0) return Ok(undefined);
  const filePath = archiveFilePath(projectRoot);
  const nowIso = new Date().toISOString();

  let existingContent: string | null = null;
  try {
    existingContent = fs.readFileSync(filePath, 'utf-8');
  } catch (err) {
    // A missing archive is the ordinary first-run case. Anything else (a
    // permissions error, a directory in the way) must NOT be papered over with an
    // empty archive that the unconditional write below would then commit to disk.
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      return Err(
        new Error(
          `Refusing to write docs/roadmap-archive.md: the existing archive could not be read ` +
            `(${(err as Error).message}). Nothing was archived, and the roadmap was left ` +
            `unchanged.`
        )
      );
    }
  }

  let archive: import('@harness-engineering/types').Roadmap;
  if (existingContent === null) {
    archive = {
      frontmatter: { project, version: 1, lastSynced: nowIso, lastManualEdit: nowIso },
      milestones: [],
      assignmentHistory: [],
    };
  } else {
    const existing = parseRoadmap(existingContent);
    if (!existing.ok) {
      return Err(
        new Error(
          `Refusing to overwrite docs/roadmap-archive.md: it exists but could not be parsed, ` +
            `and writing a fresh archive over it would delete every row already archived ` +
            `there. Repair the file, then re-run groom. Parse error: ${existing.error.message}`
        )
      );
    }
    archive = existing.value;
  }

  let shipped = archive.milestones.find((m) => m.name === 'Shipped');
  if (!shipped) {
    shipped = { name: 'Shipped', isBacklog: false, features: [] };
    archive.milestones.push(shipped);
  }
  shipped.features.push(...archived);
  archive.frontmatter.lastManualEdit = nowIso;

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, serializeRoadmap(archive), 'utf-8');
  return Ok(undefined);
}

function roadmapNotFoundError(): McpResponse {
  return {
    content: [
      {
        type: 'text' as const,
        text: 'Error: roadmap not found. Create a roadmap first.',
      },
    ],
    isError: true,
  };
}

async function handleShow(
  projectPath: string,
  input: ManageRoadmapInput,
  deps: RoadmapDeps
): Promise<McpResponse> {
  const { Ok } = deps;

  if (!roadmapSourceExists(projectPath)) return roadmapNotFoundError();

  const result = await loadRoadmap(projectPath);
  if (!result.ok) return resultToMcpResponse(result);

  let roadmap = result.value;

  // Milestone names match case-insensitively so callers need not know the stored casing;
  // an unknown name yields an empty milestone list rather than an error.
  if (input.milestone) {
    const milestoneFilter = input.milestone;
    roadmap = {
      ...roadmap,
      milestones: roadmap.milestones.filter(
        (m) => m.name.toLowerCase() === milestoneFilter.toLowerCase()
      ),
    };
  }

  // Keep only features in the requested status, then drop milestones left with none, so the
  // caller never has to skim past milestones that matched nothing.
  if (input.status) {
    const statusFilter = input.status;
    roadmap = {
      ...roadmap,
      milestones: roadmap.milestones
        .map((m) => ({
          ...m,
          features: m.features.filter((f) => f.status === statusFilter),
        }))
        .filter((m) => m.features.length > 0),
    };
  }

  return resultToMcpResponse(Ok(roadmap));
}

function makeAddFieldError(label: string): McpResponse {
  return {
    content: [{ type: 'text' as const, text: `Error: ${label} is required for add action` }],
    isError: true,
  };
}

function validateAddFields(input: ManageRoadmapInput): McpResponse | null {
  const required: Array<[keyof ManageRoadmapInput, string]> = [
    ['feature', 'feature'],
    ['milestone', 'milestone'],
    ['status', 'status'],
    ['summary', 'summary'],
  ];
  for (const [field, label] of required) {
    if (!input[field]) return makeAddFieldError(label);
  }
  return null;
}

function buildFeatureFromInput(input: ManageRoadmapInput): RoadmapFeature {
  const feature: RoadmapFeature = {
    name: input.feature!,
    status: input.status!,
    spec: input.spec ?? null,
    plans: input.plans ?? [],
    blockedBy: input.blocked_by ?? [],
    summary: input.summary!,
    assignee: null,
    priority: null,
    externalId: input.external_id ?? null,
    updatedAt: null,
  };
  // Attached only when set, matching the parser, so the row read back from
  // disk is deep-equal to the one written.
  const initiative = normalizeInitiative(input.initiative ?? null);
  if (initiative !== null) feature.initiative = initiative;
  return feature;
}

/** Set (or, for `null` / `""`, clear) a row's Initiative in place. */
function applyInitiative(feature: RoadmapFeature, value: string | null): void {
  const initiative = normalizeInitiative(value);
  if (initiative === null) delete feature.initiative;
  else feature.initiative = initiative;
}

/**
 * `<kind>:<ref>` with no whitespace — e.g. `github:owner/repo#42`. The value is
 * written verbatim into a markdown field line, so whitespace (a newline in
 * particular) would let a caller inject extra fields into the row.
 */
const EXTERNAL_ID_PATTERN = /^[a-z][a-z0-9-]*:\S+$/;

/**
 * `add` with a caller-supplied External-ID (#2328): the ticket already exists,
 * so the row records the link and the tracker is NOT asked to create one —
 * a create here mints a duplicate of the very issue being routed. Idempotent
 * by External-ID across every milestone, and the response is a compact
 * envelope: echoing the whole roadmap made this call's payload grow with the
 * roadmap (hundreds of KB) for a caller that only needs to know the outcome.
 */
async function handleAddLinked(
  projectPath: string,
  input: ManageRoadmapInput,
  deps: RoadmapDeps
): Promise<McpResponse> {
  const externalId = input.external_id!;
  if (!EXTERNAL_ID_PATTERN.test(externalId)) {
    return {
      content: [
        {
          type: 'text' as const,
          text: `Error: external_id "${externalId}" is malformed; expected <kind>:<ref> with no whitespace (e.g. github:owner/repo#42)`,
        },
      ],
      isError: true,
    };
  }

  const result = await loadRoadmap(projectPath);
  if (!result.ok) return resultToMcpResponse(result);
  const roadmap = result.value;
  const before = structuredClone(roadmap);

  const wanted = externalId.toLowerCase();
  for (const m of roadmap.milestones) {
    const existing = m.features.find((f) => f.externalId?.toLowerCase() === wanted);
    if (existing) {
      return resultToMcpResponse(
        deps.Ok({
          added: false,
          feature: existing.name,
          milestone: m.name,
          externalId: existing.externalId,
          message: `A row already carries External-ID ${existing.externalId}; nothing written.`,
        })
      );
    }
  }

  const milestone = roadmap.milestones.find(
    (m) => m.name.toLowerCase() === input.milestone!.toLowerCase()
  );
  if (!milestone) {
    return {
      content: [{ type: 'text' as const, text: `Error: milestone "${input.milestone}" not found` }],
      isError: true,
    };
  }

  milestone.features.push(buildFeatureFromInput(input));
  roadmap.frontmatter.lastManualEdit = new Date().toISOString();

  const persisted = await persistRoadmap(projectPath, before, roadmap);
  if (!persisted.ok) return resultToMcpResponse(persisted);

  return resultToMcpResponse(
    deps.Ok({
      added: true,
      feature: input.feature!,
      milestone: milestone.name,
      externalId,
    })
  );
}

/**
 * Response envelope for `add`. Follows the `claimRefusedResponse` convention:
 * the roadmap shape is spread and sibling keys are added, so every consumer
 * reading `.milestones` / `.assignmentHistory` is unaffected.
 *
 * `no-token`, `failed`, and a `linked` outcome carrying a warning are all
 * surfaced in the response text, but the response is NOT marked isError. The
 * row WAS written and is locally valid; at worst the tracker link is missing.
 * Marking it an error would tell callers the add failed, inviting a retry that
 * mints a duplicate issue. Loud-but-not-fatal is the correct severity.
 */
function addResponse(roadmap: Roadmap, link: RowLinkOutcome, deps: RoadmapDeps): McpResponse {
  const body: Record<string, unknown> = { ...roadmap, link };
  const unlinked =
    'The row has no External-ID and will not be reconciled by merge-triggered auto-done.';
  if (link.kind === 'no-token') {
    body.message = `Row added, but the tracker link was skipped: GITHUB_TOKEN not found. ${unlinked}`;
  } else if (link.kind === 'failed') {
    // The recovery must be the one that actually works. Re-running `add` CANNOT
    // work: the row is already persisted, so a second add pushes a duplicate
    // slug and applyRoadmapDiff's collision guard rejects the whole write.
    // `sync --apply` links the row that already exists, and title dedup means
    // it joins the existing ticket rather than minting a second one.
    const state = link.externalId
      ? `Ticket ${link.externalId} exists but the row on disk was not linked to it.`
      : unlinked;
    body.message =
      `Row added, but the tracker link failed: ${link.reason}. ${state} ` +
      'Do NOT re-run add — the row is already persisted, so a second add is ' +
      'rejected as a slug collision. Run manage_roadmap sync with apply=true ' +
      'to link the existing row.';
  } else if (link.kind === 'linked' && link.warning) {
    body.message =
      `Row added and linked to ${link.externalId}, but the tracker reported: ` +
      `${link.warning}. The link itself is on disk; only the ticket patch failed.`;
  }
  // Through resultToMcpResponse like every other success path, so the body is
  // serialized with bigIntSafeReplacer rather than a bare JSON.stringify.
  return resultToMcpResponse(deps.Ok(body));
}

async function handleAdd(
  projectPath: string,
  input: ManageRoadmapInput,
  deps: RoadmapDeps
): Promise<McpResponse> {
  const validationError = validateAddFields(input);
  if (validationError) return validationError;

  if (!roadmapSourceExists(projectPath)) return roadmapNotFoundError();

  if (input.external_id !== undefined) return handleAddLinked(projectPath, input, deps);

  const result = await loadRoadmap(projectPath);
  if (!result.ok) return resultToMcpResponse(result);

  const roadmap = result.value;
  const before = structuredClone(roadmap);
  const milestone = roadmap.milestones.find(
    (m) => m.name.toLowerCase() === input.milestone!.toLowerCase()
  );
  if (!milestone) {
    return {
      content: [{ type: 'text' as const, text: `Error: milestone "${input.milestone}" not found` }],
      isError: true,
    };
  }

  milestone.features.push(buildFeatureFromInput(input));

  // Update last_manual_edit timestamp
  roadmap.frontmatter.lastManualEdit = new Date().toISOString();

  const persisted = await persistRoadmap(projectPath, before, roadmap);
  if (!persisted.ok) return resultToMcpResponse(persisted);

  // Row-scoped tracker push. Ownership sits HERE, not in the dispatcher: the
  // response must be annotated BEFORE it is serialized, or every consumer
  // sees `externalId: null` on a row that is in fact linked on disk.
  const link = await triggerScopedExternalSync(projectPath, input.feature!);
  if (link.kind === 'linked') {
    // The push mutated its own loaded copy; mirror the stamp onto the object
    // this response serializes so the response matches disk.
    const added = milestone.features.find(
      (f) => f.name.toLowerCase() === input.feature!.toLowerCase()
    );
    if (added) added.externalId = link.externalId;
  }
  return addResponse(roadmap, link, deps);
}

/**
 * Build the response for a refused claim (first-claim-wins lost race).
 *
 * The roadmap is unchanged, so the persisted file is NOT rewritten. The response
 * stays backward-compatible — it still serializes the roadmap object (callers
 * that read `.milestones` / `.assignmentHistory` keep working) — but adds an
 * explicit `claimed: false` flag plus a human-readable `message`, and is marked
 * `isError` so the auto-sync trigger skips the no-op (matching the promote
 * envelope convention).
 */
function claimRefusedResponse(
  featureName: string,
  roadmap: import('@harness-engineering/core').Roadmap,
  currentAssignee: string | null
): McpResponse {
  const message =
    `Claim refused: "${featureName}" is already in-progress under ` +
    `${currentAssignee ?? 'another owner'} (first-claim-wins). ` +
    `Release it first to hand off.`;
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify({ ...roadmap, claimed: false, message }),
      },
    ],
    isError: true,
  };
}

async function handleUpdate(
  projectPath: string,
  input: ManageRoadmapInput,
  deps: RoadmapDeps
): Promise<McpResponse> {
  const { syncRoadmap, applySyncChanges, Ok } = deps;

  if (!input.feature) {
    return {
      content: [{ type: 'text' as const, text: 'Error: feature is required for update action' }],
      isError: true,
    };
  }

  if (!roadmapSourceExists(projectPath)) return roadmapNotFoundError();

  const result = await loadRoadmap(projectPath);
  if (!result.ok) return resultToMcpResponse(result);

  const roadmap = result.value;
  const before = structuredClone(roadmap);
  let found = false;
  for (const m of roadmap.milestones) {
    const feature = m.features.find((f) => f.name.toLowerCase() === input.feature!.toLowerCase());
    if (feature) {
      const date = new Date().toISOString().slice(0, 10);
      // Route status/assignee through the assignee-lifecycle authority so the
      // `assignee ≠ null ⟺ in-progress` invariant holds on every write:
      // - setStatus auto-clears the assignee on any move away from in-progress
      //   (e.g. mark-done releases the executor);
      // - a non-empty assignee is a claim (forces in-progress, first-claim-wins);
      // - an empty assignee releases the claim.
      // Deliberate deviation from the spec's "reject a bare assignee write on a
      // non-in-progress row": we coerce to in-progress instead (an assignee *is*
      // the claim). Rationale + accepted trade-off in ADR-0045. Either way the
      // invariant cannot be violated by this path.
      if (input.status) deps.setStatus(roadmap, feature, input.status, date);
      if (input.summary !== undefined) feature.summary = input.summary;
      if (input.spec !== undefined) feature.spec = input.spec || null;
      if (input.plans !== undefined) feature.plans = input.plans;
      if (input.blocked_by !== undefined) feature.blockedBy = input.blocked_by;
      if (input.initiative !== undefined) applyInitiative(feature, input.initiative);
      if (input.assignee !== undefined) {
        if (input.assignee) {
          deps.claim(roadmap, feature, input.assignee, date);
          // First-claim-wins: claim() no-ops when the row is already in-progress
          // under a different owner. Without an explicit signal the caller would
          // see a "success" with an unchanged assignee and silently lose the race.
          if (feature.assignee !== input.assignee) {
            return claimRefusedResponse(input.feature!, roadmap, feature.assignee);
          }
        } else {
          deps.release(roadmap, feature, date);
        }
      }
      found = true;
      break;
    }
  }

  if (!found) {
    return {
      content: [{ type: 'text' as const, text: `Error: feature "${input.feature}" not found` }],
      isError: true,
    };
  }

  // Cascade: when this update marks a feature done (or otherwise resolves a
  // blocker), flip dependents from blocked → planned in the same write.
  //
  // This is an unblock-only cascade. syncRoadmap also re-derives `blocked` for
  // any planned feature with an unfinished blocker (sync.ts inferStatus); since
  // planned/blocked are lateral in STATUS_RANK that move is not a regression, so
  // applying it verbatim re-blocks unrelated bystanders on every single update
  // (#610). Drop any transition *into* blocked here — re-blocking is the explicit
  // `sync` action's job, not a side-effect of editing one feature.
  //
  // `syncRoadmap` is async since the event-sourced cutover (#598): inferStatus now
  // reads progress from the snapshot projection rather than a mutated state.json.
  const cascade = await syncRoadmap({ projectPath, roadmap });
  if (cascade.ok) {
    const unblocking = cascade.value.filter((change) => change.to !== 'blocked');
    if (unblocking.length > 0) {
      applySyncChanges(roadmap, unblocking);
    }
  }

  roadmap.frontmatter.lastManualEdit = new Date().toISOString();

  const persisted = await persistRoadmap(projectPath, before, roadmap);
  if (!persisted.ok) return resultToMcpResponse(persisted);
  return resultToMcpResponse(Ok(roadmap));
}

async function handleRemove(
  projectPath: string,
  input: ManageRoadmapInput,
  deps: RoadmapDeps
): Promise<McpResponse> {
  const { Ok } = deps;

  if (!input.feature) {
    return {
      content: [{ type: 'text' as const, text: 'Error: feature is required for remove action' }],
      isError: true,
    };
  }

  if (!roadmapSourceExists(projectPath)) return roadmapNotFoundError();

  const result = await loadRoadmap(projectPath);
  if (!result.ok) return resultToMcpResponse(result);

  const roadmap = result.value;
  const before = structuredClone(roadmap);
  let found = false;
  for (const m of roadmap.milestones) {
    const idx = m.features.findIndex((f) => f.name.toLowerCase() === input.feature!.toLowerCase());
    if (idx !== -1) {
      m.features.splice(idx, 1);
      found = true;
      break;
    }
  }

  if (!found) {
    return {
      content: [{ type: 'text' as const, text: `Error: feature "${input.feature}" not found` }],
      isError: true,
    };
  }

  roadmap.frontmatter.lastManualEdit = new Date().toISOString();

  const persisted = await persistRoadmap(projectPath, before, roadmap);
  if (!persisted.ok) return resultToMcpResponse(persisted);
  return resultToMcpResponse(Ok(roadmap));
}

// The structured envelope is the contract (consumed by the brainstorming skill, dashboard,
// and autopilot). Refusals/failures are marked isError so the auto-sync trigger skips them
// and no mirror push fires on an unchanged roadmap; the full envelope JSON is carried in the
// text either way.
function promoteEnvelopeResponse(
  envelope: import('@harness-engineering/core').RoadmapPromoteResult
): McpResponse {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(envelope) }],
    isError: envelope.ok === false,
  };
}

async function handlePromote(
  projectPath: string,
  input: ManageRoadmapInput,
  deps: RoadmapDeps
): Promise<McpResponse> {
  const { promoteFeature } = deps;

  if (!input.feature) {
    return {
      content: [{ type: 'text' as const, text: 'Error: feature is required for promote action' }],
      isError: true,
    };
  }
  if (!input.spec) {
    return {
      content: [{ type: 'text' as const, text: 'Error: spec is required for promote action' }],
      isError: true,
    };
  }

  // D4: no roadmap → silent skip. The skill still commits the spec; no envelope.
  if (!roadmapSourceExists(projectPath)) return roadmapNotFoundError();

  const result = await loadRoadmap(projectPath);
  // A malformed roadmap surfaces as a write-failed envelope (D4): promotion
  // cannot proceed against a broken file and the human must repair it.
  if (!result.ok) {
    return promoteEnvelopeResponse({
      ok: false,
      reason: 'write-failed',
      feature: input.feature,
      detail: result.error.message,
    });
  }

  const before = structuredClone(result.value);
  const { result: envelope, nextRoadmap } = promoteFeature(result.value, {
    feature: input.feature,
    spec: input.spec,
    ...(input.summary !== undefined ? { summary: input.summary } : {}),
  });

  // Only a mutating success touches the file; noop and refusals leave it byte-identical.
  if (envelope.ok && envelope.transitioned !== 'noop') {
    nextRoadmap.frontmatter.lastManualEdit = new Date().toISOString();
    const persisted = await persistRoadmap(projectPath, before, nextRoadmap);
    if (!persisted.ok) {
      return promoteEnvelopeResponse({
        ok: false,
        reason: 'write-failed',
        feature: input.feature,
        detail: persisted.error.message,
      });
    }
  }

  // The structured envelope is returned verbatim for callers to branch on.
  return promoteEnvelopeResponse(envelope);
}

async function handleQuery(
  projectPath: string,
  input: ManageRoadmapInput,
  deps: RoadmapDeps
): Promise<McpResponse> {
  const { Ok } = deps;

  if (!input.filter) {
    return {
      content: [{ type: 'text' as const, text: 'Error: filter is required for query action' }],
      isError: true,
    };
  }

  if (!roadmapSourceExists(projectPath)) return roadmapNotFoundError();

  const result = await loadRoadmap(projectPath);
  if (!result.ok) return resultToMcpResponse(result);

  const roadmap = result.value;
  const allFeatures = roadmap.milestones.flatMap((m) =>
    m.features.map((f) => ({ ...f, milestone: m.name }))
  );

  const filter = input.filter.toLowerCase();
  let filtered: typeof allFeatures;

  if (filter.startsWith('milestone:')) {
    const milestoneName = filter.slice('milestone:'.length).trim();
    filtered = allFeatures.filter((f) => f.milestone.toLowerCase().includes(milestoneName));
  } else {
    // Treat filter as a status value
    filtered = allFeatures.filter((f) => f.status === filter);
  }

  return resultToMcpResponse(Ok(filtered));
}

async function handleSync(
  projectPath: string,
  input: ManageRoadmapInput,
  deps: RoadmapDeps
): Promise<McpResponse> {
  const { syncRoadmap, Ok } = deps;

  if (!roadmapSourceExists(projectPath)) return roadmapNotFoundError();

  const result = await loadRoadmap(projectPath);
  if (!result.ok) return resultToMcpResponse(result);

  const roadmap = result.value;
  const before = structuredClone(roadmap);
  const syncResult = await syncRoadmap({
    projectPath,
    roadmap,
    forceSync: input.force_sync ?? false,
  });
  if (!syncResult.ok) return resultToMcpResponse(syncResult);

  const changes = syncResult.value;

  if (changes.length === 0) {
    return resultToMcpResponse(Ok({ changes: [], message: 'Roadmap is up to date.' }));
  }

  if (input.apply) {
    deps.applySyncChanges(roadmap, changes);
    const persisted = await persistRoadmap(projectPath, before, roadmap);
    if (!persisted.ok) return resultToMcpResponse(persisted);
    return resultToMcpResponse(Ok({ changes, applied: true, roadmap }));
  }

  return resultToMcpResponse(Ok({ changes, applied: false }));
}

async function handleGroom(
  projectPath: string,
  _input: ManageRoadmapInput,
  deps: RoadmapDeps
): Promise<McpResponse> {
  const { groomRoadmap, Ok } = deps;

  if (!roadmapSourceExists(projectPath)) return roadmapNotFoundError();

  const result = await loadRoadmap(projectPath);
  if (!result.ok) return resultToMcpResponse(result);

  const before = structuredClone(result.value);
  const { roadmap: groomed, archived, changes } = groomRoadmap(result.value);

  if (changes.length === 0) {
    return resultToMcpResponse(
      Ok({ changes: [], archived: 0, demoted: 0, message: 'Roadmap is already tidy.' })
    );
  }

  groomed.frontmatter.lastManualEdit = new Date().toISOString();

  const sharded = detectRoadmapStorageMode(projectPath) === 'sharded';
  const persisted = sharded
    ? await persistGroomSharded(projectPath, before, groomed, archived)
    : await persistGroomMonolith(projectPath, before, groomed, archived, deps);
  if (!persisted.ok) return resultToMcpResponse(persisted);

  const demoted = changes.filter((c) => c.kind === 'demoted').length;
  const archiveTarget = sharded ? 'docs/roadmap.d/archive/' : 'docs/roadmap-archive.md';
  return resultToMcpResponse(
    Ok({
      changes,
      archived: archived.length,
      demoted,
      message: `Groomed: ${demoted} demoted to backlog, ${archived.length} archived to ${archiveTarget}.`,
    })
  );
}

/**
 * Monolith groom persistence: append archived rows to the whole-file archive
 * (`docs/roadmap-archive.md`) and persist demotions/removals against the aggregate.
 */
async function persistGroomMonolith(
  projectPath: string,
  before: Roadmap,
  groomed: Roadmap,
  archived: import('@harness-engineering/types').RoadmapFeature[],
  deps: RoadmapDeps
): Promise<Result<void>> {
  // The archive stays a whole-file write (docs/roadmap-archive.md is NOT sharded).
  // A refusal here aborts the groom BEFORE the rows are removed from the live
  // roadmap, so a groom that cannot archive never drops a row on the floor.
  const appended = appendToArchive(projectPath, archived, groomed.frontmatter.project, deps);
  if (!appended.ok) return appended;
  // Archived rows are removeFeature'd, demoted rows patchFeature'd.
  return persistRoadmap(projectPath, before, groomed);
}

/**
 * Sharded groom persistence: MOVE each `done` shard into the sharded archive
 * (`docs/roadmap.d/archive/<slug>.md`, byte-for-byte) and regenerate the active
 * aggregate so archived rows drop out — then persist demotions/unassignments.
 *
 * The archive move (not a `removeFeature`) is what preserves the shard's full
 * frontmatter + body, keeping the motion reversible. Demotions are diffed against
 * `before` MINUS the archived rows so `applyRoadmapDiff` never issues a
 * `removeFeature` for a shard already moved out of the active dir.
 */
async function persistGroomSharded(
  projectPath: string,
  before: Roadmap,
  groomed: Roadmap,
  archived: import('@harness-engineering/types').RoadmapFeature[]
): Promise<Result<void>> {
  const slugs = archived.map((f) => slugifyFeatureName(f.name));
  const moved = await archiveDoneShardsForProject(projectPath, slugs);
  if (!moved.ok) return moved;

  // Demotions only: the archived shards are already moved, so exclude them from
  // `before` to avoid a removeFeature on a now-absent shard. `archiveDoneShardsForProject`
  // already regenerated the aggregate, so a groom with no demotions still lands
  // an archive-excluding aggregate.
  const archivedSlugs = new Set(slugs);
  const beforeActive: Roadmap = {
    ...before,
    milestones: before.milestones.map((m) => ({
      ...m,
      features: m.features.filter((f) => !archivedSlugs.has(slugifyFeatureName(f.name))),
    })),
  };
  return persistRoadmap(projectPath, beforeActive, groomed);
}

const readOnlyActions = new Set(['show', 'query']);

async function dispatchAction(
  action: ManageRoadmapInput['action'],
  projectPath: string,
  input: ManageRoadmapInput,
  deps: RoadmapDeps
): Promise<McpResponse> {
  switch (action) {
    case 'show':
      return handleShow(projectPath, input, deps);
    case 'add':
      return handleAdd(projectPath, input, deps);
    case 'update':
      return handleUpdate(projectPath, input, deps);
    case 'remove':
      return handleRemove(projectPath, input, deps);
    case 'promote':
      return handlePromote(projectPath, input, deps);
    case 'query':
      return handleQuery(projectPath, input, deps);
    case 'sync':
      return handleSync(projectPath, input, deps);
    case 'groom':
      return handleGroom(projectPath, input, deps);
    default:
      return { content: [{ type: 'text' as const, text: `Error: unknown action` }], isError: true };
  }
}

function shouldTriggerExternalSync(input: ManageRoadmapInput, response: McpResponse): boolean {
  if (response.isError || readOnlyActions.has(input.action)) return false;
  if (input.action === 'sync') return input.apply === true;
  // Groom is a local reorganization (demote/archive). Mirroring it would read
  // archived rows leaving the aggregate as deletions; run `sync` explicitly instead.
  if (input.action === 'groom') return false;
  // `add` writes exactly one row. Mirroring it as a whole-repo reconcile
  // rewrites OTHER rows with tracker state — the same principle the `groom`
  // exclusion above already states. handleAdd performs a row-scoped push
  // instead, so the new row still gets its External-ID.
  if (input.action === 'add') return false;
  return true;
}

/**
 * Statuses the roadmap parser accepts (`VALID_STATUSES` in core's
 * `roadmap/parse.ts`; `FeatureStatus` in types). The schema `enum` above is
 * advisory — the MCP Server does not validate input — and the parser only sees
 * a written row on the read-back AFTER persist, so an unchecked status used to
 * land on disk and make every later read fail (#2619).
 */
const WRITABLE_STATUSES: ReadonlySet<string> = new Set([
  'backlog',
  'planned',
  'in-progress',
  'done',
  'blocked',
  'needs-human',
]);

/** Reject an invalid `status` on a write action before anything is persisted. */
function invalidStatusError(input: ManageRoadmapInput): McpResponse | null {
  if (input.action !== 'add' && input.action !== 'update') return null;
  // A falsy status is "not supplied": add reports it as a missing field and
  // update leaves the row's status unchanged, exactly as before.
  if (!input.status || WRITABLE_STATUSES.has(input.status)) return null;
  return {
    content: [
      {
        type: 'text' as const,
        text:
          `Error: invalid status "${String(input.status)}"; nothing written. ` +
          `Valid statuses: ${[...WRITABLE_STATUSES].join(', ')}`,
      },
    ],
    isError: true,
  };
}

export async function handleManageRoadmap(input: ManageRoadmapInput): Promise<McpResponse> {
  // `sanitizePath` throws synchronously on a missing/non-string `path` (e.g.
  // `path.resolve(undefined)`). Every other validation failure in this file
  // resolves to a graceful `{ isError: true }` McpResponse rather than
  // rejecting the returned promise — this guard keeps that contract for a
  // bad `path` too, instead of leaking an unhandled rejection to the caller.
  let projectPathPre: string;
  try {
    projectPathPre = sanitizePath(input.path);
  } catch (error) {
    return {
      content: [
        {
          type: 'text' as const,
          text: `Error: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      isError: true,
    };
  }

  const statusError = invalidStatusError(input);
  if (statusError) return statusError;

  // Phase 4 / S1: dispatch on roadmap mode.
  // Note: `sanitizePath(input.path)` runs upstream of the file-less guard,
  // so any externalId resolution downstream (in handleManageRoadmapFileLess)
  // sees a sanitized project path. The externalId itself comes from the
  // tracker client response, not from `input`, and is guarded again by the
  // adapter's confused-deputy check (see github-issues.ts).
  const fieldError = unsafeFieldError(input);
  if (fieldError) return fieldError;
  // IV Work link check (only with roadmap.evidence configured): resolves an
  // issue key or bare ref to ivwork:F-<n> before the shape check below.
  const link = await resolveInitiativeLink(projectPathPre, input.action, input.initiative);
  if (link.kind === 'refuse') {
    return { content: [{ type: 'text' as const, text: link.message }], isError: true };
  }
  const linkedInput = withInitiative(input, link.initiative);
  const response = await manageRoadmapChecked(projectPathPre, linkedInput);
  return link.note ? withNote(response, link.note) : response;
}

/** `input` with `initiative` replaced (`undefined` drops it: leave the link as it is). */
function withInitiative(
  input: ManageRoadmapInput,
  initiative: string | null | undefined
): ManageRoadmapInput {
  const { initiative: _old, ...rest } = input;
  return initiative === undefined ? rest : { ...rest, initiative };
}

/** Append a note to a successful answer; an error answer stands alone. */
function withNote(response: McpResponse, note: string): McpResponse {
  if (response.isError) return response;
  return { ...response, content: [...response.content, { type: 'text' as const, text: note }] };
}

async function manageRoadmapChecked(
  projectPathPre: string,
  input: ManageRoadmapInput
): Promise<McpResponse> {
  const initiativeError = initiativeInputError(input.action, input.initiative);
  if (initiativeError) {
    return { content: [{ type: 'text' as const, text: initiativeError }], isError: true };
  }
  const mode = loadProjectRoadmapMode(projectPathPre);
  if (mode === 'file-less') {
    const trackerCfg = loadTrackerClientConfigFromProject(projectPathPre);
    if (!trackerCfg.ok) {
      return {
        content: [{ type: 'text' as const, text: `Error: ${trackerCfg.error.message}` }],
        isError: true,
      };
    }
    const clientResult = createTrackerClient(trackerCfg.value);
    if (!clientResult.ok) {
      return {
        content: [{ type: 'text' as const, text: `Error: ${clientResult.error.message}` }],
        isError: true,
      };
    }
    return handleManageRoadmapFileLess(input, clientResult.value);
  }

  try {
    const {
      parseRoadmap,
      serializeRoadmap,
      syncRoadmap,
      applySyncChanges,
      assignFeature,
      setStatus,
      claim,
      release,
      promoteFeature,
      groomRoadmap,
      ensureWaypointEmitter,
    } = await import('@harness-engineering/core');

    // Waypoint sdlc.* emission (opt-in, pnyon/pnyon#124): lazily install the
    // emitter so the sanctioned mutators (setStatus/claim/release) spool
    // events. Memoized; a guaranteed no-op unless harness.config.json
    // declares waypoint.sink, and never fatal to the roadmap operation.
    try {
      ensureWaypointEmitter(projectPathPre);
    } catch {
      /* Waypoint emitter init failure is non-fatal */
    }
    const { Ok, Err } = await import('@harness-engineering/types');

    const projectPath = projectPathPre;
    const deps: RoadmapDeps = {
      parseRoadmap,
      serializeRoadmap,
      syncRoadmap,
      applySyncChanges,
      assignFeature,
      setStatus,
      claim,
      release,
      promoteFeature,
      groomRoadmap,
      Ok,
      Err,
    };
    const response = await dispatchAction(input.action, projectPath, input, deps);

    if (shouldTriggerExternalSync(input, response)) {
      await triggerExternalSync(projectPath).catch(() => {});
    }

    return response;
  } catch (error) {
    return {
      content: [
        {
          type: 'text' as const,
          text: `Error: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      isError: true,
    };
  }
}
