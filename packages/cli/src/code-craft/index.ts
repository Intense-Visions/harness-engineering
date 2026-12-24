/**
 * code-craft orchestrator — the code-quality member of the craft-pipeline
 * initiative. LLM-judgment ceiling skill for code readability; the ceiling
 * counterpart to the rule-based code floor (harness-entropy-cleaner for dead
 * code / drift, harness-enforce-architecture for boundaries + deps, complexity
 * thresholds).
 *
 * Walks source files, extracts the substantive units a senior reviews
 * (functions, methods, classes), and critiques each against a kind-filtered
 * rubric loop. Files with no substantive unit are skipped — the FP/cost-
 * management analogue of security-craft's zero-signal skip.
 *
 * Identifier-level naming is delegated to naming-craft (re-exported as
 * `critiqueNamesInFile`) rather than duplicated; code-craft's CODE-R006 fires
 * only when a signature's SHAPE misrepresents behavior.
 *
 * Source: docs/changes/code-craft/proposal.md
 */

import * as fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { sanitizePath } from '../mcp/utils/sanitize-path.js';
import {
  getProvider,
  InSessionLlmProvider,
  type LlmProvider,
} from '../shared/craft/llm/provider.js';
import {
  saveRunState,
  loadRunState,
  deleteRunState,
  pruneOldRuns,
} from '../shared/craft/runs/store.js';
import type { CloneClass, CloneIndex, CloneMember } from '@harness-engineering/core';
import { discoverSourceFiles } from './extract/discover.js';
import { extractCodeUnits } from './extract/units.js';
import {
  buildCodeCraftCloneIndexOutcome,
  resolveSiblingEvidence,
  type CloneIndexBuildOutcome,
} from './extract/siblings.js';
import { SEED_RUBRICS, rubricApplies, type CodeRubric } from './catalog/rubrics/index.js';
import { SEED_EXEMPLARS } from './catalog/exemplars/index.js';
import {
  critiqueOne,
  buildPrompt,
  parseFindingFromRaw,
  CRITIQUE_SYSTEM_PROMPT,
} from './phases/critique.js';
import type {
  CodeCraftOutput,
  CodeFinding,
  CodeUnit,
  SiblingIndexOutcome,
} from './findings/schema.js';
import { craftClumpView } from '../shared/craft/findings/clumpable.js';
import {
  extractCraftFile,
  readCraftFile,
  withCraftAbstention,
  type CraftAbstention,
  type CraftUnanalyzableFile,
} from '../shared/craft/scope.js';
import { resolveScopedFiles } from '../shared/craft/extract/scoped-files.js';

export type CodeCraftMode = 'inline' | 'in-session';

export interface CodeCraftInput {
  path: string;
  files?: string[];
  packages?: string[];
  maxFiles?: number;
  maxUnitsPerFile?: number;
  /** Two-step flow toggle. Defaults follow provider: in-session if env says so, else inline. */
  mode?: CodeCraftMode;
  /** Test-only LLM provider override. */
  __testProvider?: LlmProvider;
  /**
   * Attach clone-sibling evidence to sibling-aware rubric prompts. Default
   * `true`: the index costs 2.1-2.9 s at this repository's scope against a run
   * that makes up to 100 LLM calls, and an opt-in default would ship a field
   * nobody sets and a rubric still unable to answer its own question. Set
   * `false` for a run where the index build is not worth it (one `--files` unit
   * on a very large project). Programmatic only — no CLI flag and no MCP schema
   * field, so the generated reference docs are untouched.
   */
  siblings?: boolean;
  /** Test-only clone-index override, mirroring `__testProvider`. */
  __testCloneIndex?: CloneIndex;
}

/** Everything a critique needs to resolve a unit's siblings. */
interface SiblingContext {
  index: CloneIndex;
  projectRoot: string;
  /**
   * Critiqued units whose lookup resolved siblings, counted once per UNIT by
   * {@link resolveUnitSiblings} (never per rubric) — the run's incidence.
   */
  unitsWithSiblings: number;
}

/** The run's sibling channel: the context to critique with, and its outcome. */
interface SiblingRun {
  ctx: SiblingContext | undefined;
  outcome: CloneIndexBuildOutcome | { status: 'disabled'; reason: string };
}

/**
 * Build the run's sibling channel. `ctx` is `undefined` when siblings are off
 * or the index could not be built, and `outcome` says which. Called ONCE per
 * run, outside every loop — the NFR target, asserted structurally rather than
 * by wall clock. Never rejects: the index is advisory evidence, so a build
 * that fails degrades the run rather than failing it.
 */
async function resolveSiblingRun(projectRoot: string, input: CodeCraftInput): Promise<SiblingRun> {
  if (input.siblings === false) {
    return {
      ctx: undefined,
      outcome: { status: 'disabled', reason: 'siblings: false was passed for this run' },
    };
  }
  const built =
    input.__testCloneIndex !== undefined
      ? {
          index: input.__testCloneIndex,
          outcome: { status: 'built', classes: input.__testCloneIndex.classes.length } as const,
        }
      : await buildCodeCraftCloneIndexOutcome(projectRoot);
  return {
    ctx:
      built.index === undefined
        ? undefined
        : { index: built.index, projectRoot, unitsWithSiblings: 0 },
    outcome: built.outcome,
  };
}

/** The summary's `siblingIndex`, with the incidence the run counted. */
function siblingIndexSummary(run: SiblingRun): SiblingIndexOutcome {
  if (run.outcome.status !== 'built') return run.outcome;
  return {
    status: 'built',
    classes: run.outcome.classes,
    unitsWithSiblings: run.ctx?.unitsWithSiblings ?? 0,
  };
}

const DEFAULT_MAX_FILES = 100;
const DEFAULT_MAX_UNITS_PER_FILE = 20;
/** Projected-cost guard: max prompts collected before bailing. */
const DEFAULT_PROMPT_BUDGET = 100;

export interface CollectPromptsOutput {
  status: 'collected' | 'budget-exceeded';
  runId: string;
  pendingPrompts: Array<{
    promptId: string;
    systemPrompt: string;
    userPrompt: string;
  }>;
  projection: { promptCount: number; budget: number };
  /** Populated when status='budget-exceeded'. */
  hint?: string;
  /** Persisted to disk under .harness/craft/runs/<runId>.json. */
  runFile?: string;
  /** Present only when the collect step examined zero candidates: `promptCount: 0` is then NOT a clean result (#2625). */
  abstention?: CraftAbstention;
  /** Candidate files that could not be read or parsed (#2765); present when any. */
  unanalyzable?: CraftUnanalyzableFile[];
  /**
   * The clone-index build outcome for this collection. On `budget-exceeded`
   * the `built` incidence covers only the units queued before the budget hit.
   */
  siblingIndex: SiblingIndexOutcome;
}

export interface FinalizeCodeCraftInput {
  path: string;
  runId: string;
  responses: Array<{ promptId: string; raw: string }>;
}

/** Skill-specific run-state metadata persisted between collect and finalize. */
interface CodeRunMeta {
  projectRoot: string;
  startedAt: number;
  rubricsApplied: string[];
  /** Files the collect step had to examine (the abstention denominator, #2625). Optional for older run-state files. */
  candidateFiles?: number;
  filesScanned: number;
  filesSkippedNoUnit: number;
  unitsDetected: number;
  /** Absent in run files persisted before #2765. */
  unanalyzable?: CraftUnanalyzableFile[];
  /** Optional so a run-state file written before this field existed still finalizes. */
  siblingIndex?: SiblingIndexOutcome;
  /** Pairs every queued prompt to the data needed to build a finding. */
  prompts: Array<{
    promptId: string;
    file: string;
    unit: CodeUnit;
    rubricId: string;
  }>;
}

interface RunAccumulator {
  findings: CodeFinding[];
  rubricsApplied: Set<string>;
  filesScanned: number;
  filesSkippedNoUnit: number;
  unitsDetected: number;
  unanalyzable: CraftUnanalyzableFile[];
}

export async function runCodeCraft(input: CodeCraftInput): Promise<CodeCraftOutput> {
  const startedAt = Date.now();
  const projectRoot = sanitizePath(input.path);
  const maxFiles = input.maxFiles ?? DEFAULT_MAX_FILES;
  const maxUnitsPerFile = input.maxUnitsPerFile ?? DEFAULT_MAX_UNITS_PER_FILE;
  const provider = input.__testProvider ?? getProvider();

  if (provider instanceof InSessionLlmProvider) {
    throw new Error(
      'runCodeCraft is the inline entry point; the in-session provider ' +
        'requires the two-step flow. Call collectCodeCraftPrompts(...) and ' +
        'then finalizeCodeCraft(...), or set HARNESS_CRAFT_LLM=mock for tests.'
    );
  }

  const candidateFiles = collectFiles(projectRoot, input).slice(0, maxFiles);
  const acc: RunAccumulator = {
    findings: [],
    rubricsApplied: new Set<string>(),
    filesScanned: 0,
    filesSkippedNoUnit: 0,
    unitsDetected: 0,
    unanalyzable: [],
  };

  // One call per run, outside every loop (the NFR target).
  const siblingRun = await resolveSiblingRun(projectRoot, input);

  for (const file of candidateFiles) {
    await critiqueFile(file, maxUnitsPerFile, provider, acc, siblingRun.ctx);
  }

  const totalCost = sumCosts(provider);
  return {
    findings: acc.findings,
    clumps: craftClumpView(acc.findings, projectRoot),
    summary: {
      phaseRun: ['critique'],
      mode: 'fast',
      durationMs: Date.now() - startedAt,
      llmCalls: {
        provider: provider.providerId,
        model: provider.model,
        count: totalCost.count,
        costUsd: totalCost.costUsd,
      },
      catalog: {
        rubricsApplied: [...acc.rubricsApplied].sort(),
        exemplarsAvailable: SEED_EXEMPLARS.length,
      },
      counts: {
        filesScanned: acc.filesScanned,
        filesSkippedNoUnit: acc.filesSkippedNoUnit,
        unitsDetected: acc.unitsDetected,
      },
      ...withCraftAbstention('code-craft', candidateFiles.length, 'files', acc.unanalyzable),
      runId: randomUUID(),
      siblingIndex: siblingIndexSummary(siblingRun),
    },
  };
}

/**
 * Step 1 of the two-step in-session flow. Walks the project, builds one
 * prompt per (unit, rubric) pair, persists run-state to disk, and returns
 * the prompts for the calling agent to answer. No LLM is called.
 */
export async function collectCodeCraftPrompts(
  input: CodeCraftInput & { promptBudget?: number }
): Promise<CollectPromptsOutput> {
  const projectRoot = sanitizePath(input.path);
  const maxFiles = input.maxFiles ?? DEFAULT_MAX_FILES;
  const maxUnitsPerFile = input.maxUnitsPerFile ?? DEFAULT_MAX_UNITS_PER_FILE;
  const budget = input.promptBudget ?? DEFAULT_PROMPT_BUDGET;
  const runId = randomUUID();

  const candidateFiles = collectFiles(projectRoot, input).slice(0, maxFiles);
  const promptRecords: CodeRunMeta['prompts'] = [];
  const pending: CollectPromptsOutput['pendingPrompts'] = [];
  const rubricsApplied = new Set<string>();
  let filesScanned = 0;
  let filesSkippedNoUnit = 0;
  let unitsDetected = 0;
  const unanalyzable: CraftUnanalyzableFile[] = [];

  // Resolved once per run, same as the inline path.
  const siblingRun = await resolveSiblingRun(projectRoot, input);
  const siblingCtx = siblingRun.ctx;

  outer: for (const file of candidateFiles) {
    const read = await readAndExtractUnits(file);
    if (!read.ok) {
      unanalyzable.push(read.unanalyzable);
      continue;
    }
    const { source, units } = read.value;
    if (units.length === 0) {
      filesSkippedNoUnit++;
      continue;
    }
    filesScanned++;
    const eligibleUnits = units.slice(0, maxUnitsPerFile);
    unitsDetected += eligibleUnits.length;
    const queueCtx: QueueContext = {
      file,
      source,
      siblings: siblingCtx,
      records: promptRecords,
      pending,
      rubricsApplied,
    };
    for (const unit of eligibleUnits) {
      if (queuePromptsForUnit(queueCtx, unit, budget) > budget) break outer;
    }
  }

  // After the loop: the incidence is counted while prompts are queued.
  const siblingIndex = siblingIndexSummary(siblingRun);

  if (pending.length > budget) {
    return {
      status: 'budget-exceeded',
      runId,
      pendingPrompts: [],
      projection: { promptCount: pending.length, budget },
      hint:
        `Projected at least ${pending.length} LLM prompts (budget: ${budget}). ` +
        'Re-invoke with smaller maxFiles / maxUnitsPerFile, or pass promptBudget to raise the ceiling.',
      siblingIndex,
      ...withCraftAbstention('code-craft', candidateFiles.length, 'files', unanalyzable),
    };
  }

  const meta: CodeRunMeta = {
    projectRoot,
    startedAt: Date.now(),
    rubricsApplied: [...rubricsApplied].sort(),
    candidateFiles: candidateFiles.length,
    filesScanned,
    filesSkippedNoUnit,
    unitsDetected,
    unanalyzable,
    siblingIndex,
    prompts: promptRecords,
  };
  pruneOldRuns(projectRoot);
  const { runFile } = saveRunState<CodeRunMeta>(projectRoot, {
    v: 1,
    runId,
    skill: 'code-craft',
    createdAt: Date.now(),
    meta,
  });

  return {
    status: 'collected',
    runId,
    pendingPrompts: pending,
    projection: { promptCount: pending.length, budget },
    runFile,
    siblingIndex,
    ...withCraftAbstention('code-craft', candidateFiles.length, 'files', unanalyzable),
  };
}

/**
 * Step 2 of the two-step in-session flow. Loads run-state, applies the
 * supplied responses through the same parser the inline path uses, and
 * returns the final CodeCraftOutput. Deletes the run-state file on success.
 */
export async function finalizeCodeCraft(input: FinalizeCodeCraftInput): Promise<CodeCraftOutput> {
  const startedAt = Date.now();
  const projectRoot = sanitizePath(input.path);
  const state = loadRunState<CodeRunMeta>(projectRoot, input.runId);
  if (state === null) {
    throw new Error(
      `code-craft: no persisted run found for runId=${input.runId} under ${projectRoot}. ` +
        'Run collectCodeCraftPrompts first, or ensure the path matches the project root used at collection time.'
    );
  }
  if (state.skill !== 'code-craft') {
    throw new Error(
      `code-craft: runId=${input.runId} belongs to skill ${state.skill}, not code-craft.`
    );
  }

  const rubricById = new Map(SEED_RUBRICS.map((r) => [r.id, r]));
  const promptById = new Map(state.meta.prompts.map((p) => [p.promptId, p]));
  const findings: CodeFinding[] = [];

  for (const response of input.responses) {
    const promptRecord = promptById.get(response.promptId);
    if (promptRecord === undefined) continue;
    const rubric = rubricById.get(promptRecord.rubricId);
    if (rubric === undefined) continue;
    const finding = parseFindingFromRaw(response.raw, {
      file: promptRecord.file,
      unit: promptRecord.unit,
      rubric,
    });
    if (finding !== null) findings.push(finding);
  }

  deleteRunState(projectRoot, input.runId);

  return {
    findings,
    clumps: craftClumpView(findings, projectRoot),
    summary: {
      phaseRun: ['critique'],
      mode: 'fast',
      durationMs: Date.now() - startedAt,
      llmCalls: {
        provider: 'in-session',
        model: 'host-chat',
        count: input.responses.length,
        costUsd: 0,
      },
      catalog: {
        rubricsApplied: state.meta.rubricsApplied,
        exemplarsAvailable: SEED_EXEMPLARS.length,
      },
      counts: {
        filesScanned: state.meta.filesScanned,
        filesSkippedNoUnit: state.meta.filesSkippedNoUnit,
        unitsDetected: state.meta.unitsDetected,
      },
      ...withCraftAbstention(
        'code-craft',
        state.meta.candidateFiles ?? state.meta.filesScanned + state.meta.filesSkippedNoUnit,
        'files',
        state.meta.unanalyzable
      ),
      runId: input.runId,
      ...(state.meta.siblingIndex !== undefined ? { siblingIndex: state.meta.siblingIndex } : {}),
    },
  };
}

/**
 * Everything one file's critique loop needs, bundled.
 *
 * `critiqueUnit` already took 5 parameters against a `parameterCount` warn bar
 * of 5, so adding the sibling channel as a 6th would have breached the
 * pre-commit hook mid-commit — which is exactly how Phases 3 and 4 each lost a
 * commit. Bundling BEFORE adding the channel keeps the hook green by
 * construction rather than by luck.
 */
interface CritiqueFileContext {
  file: string;
  source: string;
  provider: LlmProvider;
  acc: RunAccumulator;
  siblings: SiblingContext | undefined;
}

/**
 * Read one candidate and extract its units. A file that cannot be read or
 * parsed comes back as unanalyzable (#2765): it is neither counted as a file
 * with no units nor allowed to abort the run.
 */
async function readAndExtractUnits(
  file: string
): Promise<
  | { ok: true; value: { source: string; units: CodeUnit[] } }
  | { ok: false; unanalyzable: CraftUnanalyzableFile }
> {
  const read = readCraftFile(file);
  if (!read.ok) return read;
  const source = read.value;
  const extracted = await extractCraftFile(file, () => extractCodeUnits(source, file));
  if (!extracted.ok) return extracted;
  return { ok: true, value: { source, units: extracted.value } };
}

/** Critique every substantive unit in one file across its applicable rubrics. */
async function critiqueFile(
  file: string,
  maxUnitsPerFile: number,
  provider: LlmProvider,
  acc: RunAccumulator,
  siblings: SiblingContext | undefined
): Promise<void> {
  const read = await readAndExtractUnits(file);
  if (!read.ok) {
    acc.unanalyzable.push(read.unanalyzable);
    return;
  }
  const { source, units } = read.value;
  if (units.length === 0) {
    acc.filesSkippedNoUnit++;
    return;
  }
  acc.filesScanned++;
  const eligibleUnits = units.slice(0, maxUnitsPerFile);
  acc.unitsDetected += eligibleUnits.length;
  const ctx: CritiqueFileContext = { file, source, provider, acc, siblings };
  for (const unit of eligibleUnits) {
    await critiqueUnit(ctx, unit);
  }
}

/** Run every applicable rubric against a single unit, folding findings into `acc`. */
async function critiqueUnit(ctx: CritiqueFileContext, unit: CodeUnit): Promise<void> {
  // Hoisted out of the rubric loop deliberately: 7 rubrics apply to a function
  // and the resolver is pure, so this is the difference between 7,880 and
  // ~55,000 lookups on a full-corpus run.
  const evidence = resolveUnitSiblings(ctx.siblings, ctx.file, unit);
  for (const rubric of SEED_RUBRICS) {
    if (!rubricApplies(rubric, unit.kind)) continue;
    ctx.acc.rubricsApplied.add(rubric.id);
    try {
      const finding = await critiqueOne({
        file: ctx.file,
        source: ctx.source,
        unit,
        rubric,
        provider: ctx.provider,
        ...evidence,
      });
      if (finding !== null) ctx.acc.findings.push(finding);
    } catch {
      /* swallow per-(unit, rubric) errors */
    }
  }
}

/**
 * The sibling fields for one unit, as a spreadable object.
 *
 * Returns `{}` rather than `{ siblings: undefined }` so the two fields stay
 * ABSENT on the prompt input, matching how `CloneClass.sharedImport` is
 * published.
 *
 * The plan justified this as "keeping `buildPrompt`'s `siblings !== undefined`
 * check meaningful". That reason is WRONG and the mutant proved it: the gate
 * tests the VALUE, so `{ siblings: undefined }` fails it identically and the
 * unconditional form is runtime-EQUIVALENT — it survives all 8 integration
 * cases. What actually enforces the shape is the type layer:
 * `exactOptionalPropertyTypes: true` (tsconfig.base.json) rejects the
 * unconditional form with TS2375. Recorded so the next reader does not inherit
 * a false runtime rationale, and so `npx tsc --noEmit` is understood to be this
 * line's real guard.
 */
function resolveUnitSiblings(
  ctx: SiblingContext | undefined,
  file: string,
  unit: CodeUnit
): { siblings?: CloneMember[]; siblingClass?: CloneClass } {
  if (ctx === undefined) return {};
  const evidence = resolveSiblingEvidence(ctx.index, ctx.projectRoot, file, unit);
  if (evidence === undefined) return {};
  ctx.unitsWithSiblings += 1;
  return { siblings: evidence.siblings, siblingClass: evidence.siblingClass };
}

/** Everything the prompt-collection loop needs for one file. */
interface QueueContext {
  file: string;
  source: string;
  siblings: SiblingContext | undefined;
  records: CodeRunMeta['prompts'];
  pending: CollectPromptsOutput['pendingPrompts'];
  rubricsApplied: Set<string>;
}

/**
 * Queue every applicable rubric's prompt for one unit; returns the new pending
 * count.
 *
 * `budget` is taken and checked after EACH push, returning early, because that
 * is exactly what the inline loop did before this helper existed: the budget
 * breaks MID-UNIT, so a run can stop partway through a unit's rubrics.
 * Checking once per unit instead would let `pending` exceed `budget` by up to
 * (rubrics-for-kind - 1) = 6 and would move `projection.promptCount` in a
 * `budget-exceeded` response. Measured pre-change and asserted as literals:
 * budget 8 projects 9, budget 13 projects 14 — always budget + 1, never a
 * whole extra unit's worth.
 */
function queuePromptsForUnit(ctx: QueueContext, unit: CodeUnit, budget: number): number {
  const evidence = resolveUnitSiblings(ctx.siblings, ctx.file, unit);
  for (const rubric of SEED_RUBRICS) {
    if (!rubricApplies(rubric, unit.kind)) continue;
    ctx.rubricsApplied.add(rubric.id);
    const promptId = `p${ctx.records.length + 1}`;
    const userPrompt = buildPrompt({
      file: ctx.file,
      source: ctx.source,
      unit,
      rubric,
      ...evidence,
    });
    ctx.records.push({ promptId, file: ctx.file, unit, rubricId: rubric.id });
    ctx.pending.push({ promptId, systemPrompt: CRITIQUE_SYSTEM_PROMPT, userPrompt });
    if (ctx.pending.length > budget) return ctx.pending.length;
  }
  return ctx.pending.length;
}

/**
 * Cross-cutting entry: critique a single source file without a project walk.
 * Returns `[]` for files with no substantive unit (consistent with the
 * orchestrator's skip strategy).
 */
export async function critiqueCodeInFile(
  file: string,
  opts: {
    source?: string;
    rubrics?: ReadonlyArray<CodeRubric>;
    provider?: LlmProvider;
    maxUnits?: number;
    /**
     * A clone index to resolve siblings against. This entry does **not**
     * auto-build one: a single-file cross-cutting call should not pay the
     * 2.1-2.9 s whole-project index uninvited, and every caller already holds a
     * project root it can pass. Supply both this and `projectRoot` to get
     * sibling evidence here.
     */
    cloneIndex?: CloneIndex;
    /** Root that `cloneIndex`'s member paths are relative to. */
    projectRoot?: string;
  } = {}
): Promise<CodeFinding[]> {
  const source = opts.source ?? fs.readFileSync(file, 'utf-8');
  const units = (await extractCodeUnits(source, file)).slice(
    0,
    opts.maxUnits ?? DEFAULT_MAX_UNITS_PER_FILE
  );
  if (units.length === 0) return [];
  const rubrics = opts.rubrics ?? SEED_RUBRICS;
  const provider = opts.provider ?? getProvider();
  const siblings: SiblingContext | undefined =
    opts.cloneIndex !== undefined && opts.projectRoot !== undefined
      ? { index: opts.cloneIndex, projectRoot: opts.projectRoot, unitsWithSiblings: 0 }
      : undefined;
  const findings: CodeFinding[] = [];
  for (const unit of units) {
    const evidence = resolveUnitSiblings(siblings, file, unit);
    for (const rubric of rubrics) {
      if (!rubricApplies(rubric, unit.kind)) continue;
      try {
        const finding = await critiqueOne({ file, source, unit, rubric, provider, ...evidence });
        if (finding !== null) findings.push(finding);
      } catch {
        /* swallow */
      }
    }
  }
  return findings;
}

function collectFiles(projectRoot: string, input: CodeCraftInput): string[] {
  if (input.files !== undefined && input.files.length > 0) {
    return resolveScopedFiles(projectRoot, input.files);
  }
  return discoverSourceFiles(projectRoot, input.packages);
}

interface CostSummary {
  count: number;
  costUsd: number;
}

function sumCosts(provider: LlmProvider): CostSummary {
  const maybeGetCosts = (provider as unknown as { getCosts?: () => readonly { costUsd: number }[] })
    .getCosts;
  if (typeof maybeGetCosts !== 'function') return { count: 0, costUsd: 0 };
  const costs = maybeGetCosts.call(provider);
  return {
    count: costs.length,
    costUsd: costs.reduce((sum, c) => sum + c.costUsd, 0),
  };
}

export type {
  CodeFinding,
  CodeCraftOutput,
  CodeUnit,
  UnitKind,
  SiblingIndexOutcome,
} from './findings/schema.js';
export type { CodeRubric } from './catalog/rubrics/index.js';
export { SEED_RUBRICS } from './catalog/rubrics/index.js';
export { SEED_EXEMPLARS } from './catalog/exemplars/index.js';
export type { CodeExemplar } from './catalog/exemplars/index.js';

/**
 * Naming reuse (not duplication): identifier-level naming critique is
 * naming-craft's territory. code-craft re-exports its single-file entry so a
 * consumer that wants both structural and naming critique imports one module.
 */
export { critiqueNamesInFile } from '../naming-craft/index.js';
