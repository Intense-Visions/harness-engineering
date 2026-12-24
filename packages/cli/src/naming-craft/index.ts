/**
 * naming-craft orchestrator — first member of the craft-pipeline
 * initiative (#1 of 10). LLM-judgment skill that critiques identifier
 * names against a curated rubric catalog.
 *
 * Source: docs/changes/craft-pipeline/naming-craft/proposal.md
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { sanitizePath } from '../mcp/utils/sanitize-path.js';
import { getProvider, type LlmProvider, InSessionLlmProvider } from './llm/provider.js';
import {
  extractIdentifiers,
  isSupportedSourceFile,
  type ExtractedIdentifier,
} from './extract/identifiers.js';
import { sampleConventions } from './extract/convention.js';
import { SEED_RUBRICS, type NamingRubric } from './catalog/rubrics/index.js';
import {
  critiqueOne,
  buildPrompt,
  parseFindingFromRaw,
  CRITIQUE_SYSTEM_PROMPT,
} from './phases/critique.js';
import {
  saveRunState,
  loadRunState,
  deleteRunState,
  pruneOldRuns,
} from '../shared/craft/runs/store.js';
import type {
  NamingCraftOutput,
  NamingFinding,
  ProjectConvention,
  IdentifierKind,
} from './findings/schema.js';
import { craftClumpView } from '../shared/craft/findings/clumpable.js';
import {
  extractCraftFileSync,
  readCraftFile,
  withCraftAbstention,
  type CraftAbstention,
  type CraftUnanalyzableFile,
} from '../shared/craft/scope.js';

export type NamingCraftMode = 'inline' | 'in-session';

export interface NamingCraftInput {
  path: string;
  files?: string[];
  kinds?: Array<IdentifierKind>;
  maxFiles?: number;
  maxIdentifiersPerFile?: number;
  /** Two-step flow toggle. Defaults follow provider: in-session if env says so, else inline. */
  mode?: NamingCraftMode;
  /** Optional provider override for testing. */
  __testProvider?: LlmProvider;
}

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
   * Requested files in a language naming-craft cannot parse (non-TS/JS).
   * They were skipped — never extracted, never critiqued (issue #1967).
   * Absent when every file was supported.
   */
  unsupportedFiles?: string[];
}

export interface FinalizeNamingCraftInput {
  path: string;
  runId: string;
  responses: Array<{ promptId: string; raw: string }>;
  /**
   * Opt into finalizing when fewer of the collected prompts were answered
   * than were collected. Without it, a materially short response set is
   * rejected rather than emitting a full-looking success — mirroring the
   * two-step-flow guard's "don't silently proceed on partial input"
   * philosophy. When true, the resulting summary carries an explicit
   * `coverage` and a narrowed `filesScanned` so the partial reach is honest.
   */
  allowPartial?: boolean;
}

const DEFAULT_MAX_FILES = 100;
const DEFAULT_MAX_IDENTIFIERS_PER_FILE = 15;
/** Extensions the project walk collects. Explicit `files` are gated by `isSupportedSourceFile`. */
const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx'];

/** Skill-specific run-state metadata persisted between collect and finalize. */
interface NamingRunMeta {
  projectRoot: string;
  startedAt: number;
  convention: ProjectConvention;
  rubricsApplied: string[];
  /** Count of source files walked at collect time (see NamingCraftSummary). */
  filesScanned: number;
  /** Supported-language candidates, the abstention denominator. Absent before #2765. */
  candidateFiles?: number;
  /** Candidates that could not be read or parsed. Absent before #2765. */
  unanalyzable?: CraftUnanalyzableFile[];
  /** Requested files skipped as unsupported-language at collect time. */
  unsupportedFiles?: string[];
  /** Pairs every queued prompt to the data needed to build a finding. */
  prompts: Array<{
    promptId: string;
    identifier: ExtractedIdentifier;
    rubricId: string;
  }>;
}

interface ProjectContext {
  projectRoot: string;
  /** Supported-language files actually read and extracted. */
  files: string[];
  /** Supported-language candidates, examined or not: the abstention denominator. */
  candidateFiles: number;
  /** Supported-language candidates that could not be read or parsed (#2765). */
  unanalyzable: CraftUnanalyzableFile[];
  /** Requested files skipped because the extractor cannot parse their language. */
  unsupportedFiles: string[];
  perFile: Map<string, ExtractedIdentifier[]>;
  convention: ProjectConvention;
}

function gatherProjectContext(input: NamingCraftInput): ProjectContext {
  const projectRoot = sanitizePath(input.path);
  const maxFiles = input.maxFiles ?? DEFAULT_MAX_FILES;
  const requested = collectFiles(projectRoot, input.files).slice(0, maxFiles);
  // Explicit `files` bypass the walker's extension filter. Partition here so a
  // file the extractor cannot parse is reported as skipped rather than
  // best-effort parsed into phantom identifiers, and so it never contributes
  // to — or is judged against — the convention sampled from TS/JS (#1967).
  const candidates = requested.filter((f) => isSupportedSourceFile(f));
  const unsupportedFiles = requested.filter((f) => !isSupportedSourceFile(f));
  const allIdentifiers: ExtractedIdentifier[] = [];
  const perFile: Map<string, ExtractedIdentifier[]> = new Map();
  const files: string[] = [];
  const unanalyzable: CraftUnanalyzableFile[] = [];
  for (const file of candidates) {
    // A file that cannot be read or parsed is listed as unanalyzable (#2765):
    // it used to be skipped while still counted in filesScanned, and an
    // unparseable one aborted the whole run.
    const read = readCraftFile(file);
    const ids = read.ok
      ? extractCraftFileSync(file, () => extractIdentifiers(file, read.value))
      : read;
    if (!ids.ok) {
      unanalyzable.push(ids.unanalyzable);
      continue;
    }
    files.push(file);
    perFile.set(file, ids.value);
    allIdentifiers.push(...ids.value);
  }
  const convention = sampleConventions(allIdentifiers, files);
  return {
    projectRoot,
    files,
    candidateFiles: candidates.length,
    unanalyzable,
    unsupportedFiles,
    perFile,
    convention,
  };
}

/** Spread into an output/summary: present only when something was skipped. */
function unsupportedField(unsupportedFiles: readonly string[] | undefined): {
  unsupportedFiles?: string[];
} {
  return unsupportedFiles !== undefined && unsupportedFiles.length > 0
    ? { unsupportedFiles: [...unsupportedFiles] }
    : {};
}

export async function runNamingCraft(input: NamingCraftInput): Promise<NamingCraftOutput> {
  const startedAt = Date.now();
  const maxIdentifiersPerFile = input.maxIdentifiersPerFile ?? DEFAULT_MAX_IDENTIFIERS_PER_FILE;
  const provider = input.__testProvider ?? getProvider();

  if (provider instanceof InSessionLlmProvider) {
    throw new Error(
      'runNamingCraft is the inline entry point; the in-session provider ' +
        'requires the two-step flow. Call collectNamingCraftPrompts(...) and ' +
        'then finalizeNamingCraft(...), or set HARNESS_CRAFT_LLM=mock for tests.'
    );
  }

  const {
    projectRoot,
    files,
    candidateFiles,
    unanalyzable,
    unsupportedFiles,
    perFile,
    convention,
  } = gatherProjectContext(input);
  const rubrics = SEED_RUBRICS;
  const findings: NamingFinding[] = [];

  for (const [, identifiers] of perFile) {
    const sample = sampleIdentifiers(identifiers, maxIdentifiersPerFile, input.kinds);
    for (const identifier of sample) {
      for (const rubric of rubrics) {
        if (!rubric.appliesTo.includes(identifier.kind)) continue;
        try {
          const finding = await critiqueOne({ identifier, rubric, convention, provider });
          if (finding !== null) findings.push(finding);
        } catch {
          // Swallow per-(identifier, rubric) errors — one bad LLM call
          // shouldn't sink the whole run.
        }
      }
    }
  }

  const totalCost = sumCosts(provider);
  return {
    findings,
    clumps: craftClumpView(findings, projectRoot),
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
      catalog: { rubricsApplied: rubrics.map((r) => r.id) },
      convention,
      filesScanned: files.length,
      ...unsupportedField(unsupportedFiles),
      runId: randomUUID(),
      ...withCraftAbstention('naming-craft', candidateFiles, 'files', unanalyzable),
    },
  };
}

/**
 * Step 1 of the two-step in-session flow. Walks the project, builds one
 * prompt per (identifier, rubric) pair, persists run-state to disk, and
 * returns the prompts for the calling agent to answer. No LLM is called.
 */
export async function collectNamingCraftPrompts(
  input: NamingCraftInput & { promptBudget?: number }
): Promise<CollectPromptsOutput> {
  const maxIdentifiersPerFile = input.maxIdentifiersPerFile ?? DEFAULT_MAX_IDENTIFIERS_PER_FILE;
  const budget = input.promptBudget ?? DEFAULT_PROMPT_BUDGET;
  const {
    projectRoot,
    files,
    candidateFiles,
    unanalyzable,
    unsupportedFiles,
    perFile,
    convention,
  } = gatherProjectContext(input);
  const rubrics = SEED_RUBRICS;
  const runId = randomUUID();

  const promptRecords: NamingRunMeta['prompts'] = [];
  const pending: CollectPromptsOutput['pendingPrompts'] = [];

  outer: for (const [, identifiers] of perFile) {
    const sample = sampleIdentifiers(identifiers, maxIdentifiersPerFile, input.kinds);
    for (const identifier of sample) {
      for (const rubric of rubrics) {
        if (!rubric.appliesTo.includes(identifier.kind)) continue;
        // Use the InSession provider only to gain a stable promptId per pair.
        const promptId = `p${promptRecords.length + 1}`;
        const userPrompt = buildPrompt({ identifier, rubric, convention });
        promptRecords.push({ promptId, identifier, rubricId: rubric.id });
        pending.push({ promptId, systemPrompt: CRITIQUE_SYSTEM_PROMPT, userPrompt });
        if (pending.length > budget) break outer;
      }
    }
  }

  if (pending.length > budget) {
    return {
      status: 'budget-exceeded',
      runId,
      pendingPrompts: [],
      projection: { promptCount: pending.length, budget },
      ...unsupportedField(unsupportedFiles),
      ...withCraftAbstention('naming-craft', candidateFiles, 'files', unanalyzable),
      hint:
        `Projected at least ${pending.length} LLM prompts (budget: ${budget}). ` +
        'Re-invoke with smaller maxFiles / maxIdentifiersPerFile, or pass promptBudget to raise the ceiling.',
    };
  }

  const meta: NamingRunMeta = {
    projectRoot,
    startedAt: Date.now(),
    convention,
    rubricsApplied: rubrics.map((r) => r.id),
    filesScanned: files.length,
    candidateFiles,
    unanalyzable,
    ...unsupportedField(unsupportedFiles),
    prompts: promptRecords,
  };
  pruneOldRuns(projectRoot);
  const { runFile } = saveRunState<NamingRunMeta>(projectRoot, {
    v: 1,
    runId,
    skill: 'naming-craft',
    createdAt: Date.now(),
    meta,
  });

  return {
    status: 'collected',
    runId,
    pendingPrompts: pending,
    projection: { promptCount: pending.length, budget },
    runFile,
    ...unsupportedField(unsupportedFiles),
    ...withCraftAbstention('naming-craft', candidateFiles, 'files', unanalyzable),
  };
}

/**
 * Step 2 of the two-step in-session flow. Loads run-state, applies the
 * supplied responses through the same parser the inline path uses, and
 * returns the final NamingCraftOutput. Deletes the run-state file on
 * successful completion.
 */
export async function finalizeNamingCraft(
  input: FinalizeNamingCraftInput
): Promise<NamingCraftOutput> {
  const startedAt = Date.now();
  const projectRoot = sanitizePath(input.path);
  const state = loadRunState<NamingRunMeta>(projectRoot, input.runId);
  if (state === null) {
    throw new Error(
      `naming-craft: no persisted run found for runId=${input.runId} under ${projectRoot}. ` +
        'Run collectNamingCraftPrompts first, or ensure the path matches the project root used at collection time.'
    );
  }
  if (state.skill !== 'naming-craft') {
    throw new Error(
      `naming-craft: runId=${input.runId} belongs to skill ${state.skill}, not naming-craft.`
    );
  }

  const rubricById = new Map(SEED_RUBRICS.map((r) => [r.id, r]));
  const promptById = new Map(state.meta.prompts.map((p) => [p.promptId, p]));
  const findings: NamingFinding[] = [];
  const answeredPromptIds = new Set<string>();

  for (const response of input.responses) {
    const promptRecord = promptById.get(response.promptId);
    if (promptRecord === undefined) continue;
    answeredPromptIds.add(response.promptId);
    const rubric = rubricById.get(promptRecord.rubricId);
    if (rubric === undefined) continue;
    const finding = parseFindingFromRaw(response.raw, {
      identifier: promptRecord.identifier,
      rubric,
    });
    if (finding !== null) findings.push(finding);
  }

  // Reconcile actual reach against the prompt set collected at step 1. Only
  // prompts we can match to a collected record count as answered — stray or
  // duplicate IDs never inflate coverage.
  const promptsTotal = state.meta.prompts.length;
  const promptsAnswered = answeredPromptIds.size;

  // A materially short response set would otherwise finalize into a
  // normal-looking NamingCraftOutput whose summary reads as a completed
  // critique of the whole scope while almost none of it was judged. Refuse
  // it loudly unless the caller explicitly opted into a partial finalize —
  // the same stance the inline path takes when handed an in-session provider.
  if (promptsAnswered < promptsTotal && input.allowPartial !== true) {
    throw new Error(
      `naming-craft: finalize received ${promptsAnswered} of ${promptsTotal} collected ` +
        `prompts for runId=${input.runId}. Finalizing now would report a full-scope ` +
        'critique while the rest went unjudged. Answer every prompt returned by the ' +
        'collect call, or pass allowPartial:true to record an explicit partial critique.'
    );
  }

  deleteRunState(projectRoot, input.runId);

  // On a partial finalize, report only the files actually critiqued so
  // filesScanned never implies reach over files that were never judged. A
  // full finalize keeps the collect-time walk count (which also covers files
  // that were walked but yielded no promptable identifier).
  const filesScanned =
    promptsAnswered >= promptsTotal
      ? (state.meta.filesScanned ?? 0)
      : new Set([...answeredPromptIds].map((id) => promptById.get(id)!.identifier.file)).size;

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
      catalog: { rubricsApplied: state.meta.rubricsApplied },
      convention: state.meta.convention,
      filesScanned,
      ...unsupportedField(state.meta.unsupportedFiles),
      coverage: { promptsAnswered, promptsTotal },
      ...withCraftAbstention(
        'naming-craft',
        state.meta.candidateFiles ?? state.meta.filesScanned,
        'files',
        state.meta.unanalyzable
      ),
      runId: input.runId,
    },
  };
}

/**
 * Cross-cutting entry: critique names in a single file without the
 * project walk. Used by future craft skills (docs-craft, test-craft,
 * code-craft) that already have file context.
 */
export async function critiqueNamesInFile(
  file: string,
  opts: {
    source?: string;
    kinds?: Array<IdentifierKind>;
    convention?: ProjectConvention;
    provider?: LlmProvider;
    rubrics?: ReadonlyArray<NamingRubric>;
    maxIdentifiers?: number;
  } = {}
): Promise<NamingFinding[]> {
  const source = opts.source ?? fs.readFileSync(file, 'utf-8');
  const identifiers = extractIdentifiers(file, source);
  const convention = opts.convention ?? sampleConventions(identifiers, [file]);
  const rubrics = opts.rubrics ?? SEED_RUBRICS;
  const provider = opts.provider ?? getProvider();
  const sample = sampleIdentifiers(
    identifiers,
    opts.maxIdentifiers ?? DEFAULT_MAX_IDENTIFIERS_PER_FILE,
    opts.kinds
  );
  const findings: NamingFinding[] = [];
  for (const identifier of sample) {
    for (const rubric of rubrics) {
      if (!rubric.appliesTo.includes(identifier.kind)) continue;
      try {
        const finding = await critiqueOne({ identifier, rubric, convention, provider });
        if (finding !== null) findings.push(finding);
      } catch {
        /* swallow per-call */
      }
    }
  }
  return findings;
}

function collectFiles(projectRoot: string, explicitFiles: readonly string[] | undefined): string[] {
  if (explicitFiles !== undefined && explicitFiles.length > 0) {
    return explicitFiles.map((f) => (path.isAbsolute(f) ? f : path.join(projectRoot, f)));
  }
  const out: string[] = [];
  walk(projectRoot, out, 0);
  return out;
}

function walk(dir: string, out: string[], depth: number): void {
  if (depth > 8) return;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (
      entry.name.startsWith('.') ||
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name === 'build' ||
      entry.name === 'coverage'
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out, depth + 1);
    else if (entry.isFile() && EXTENSIONS.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
}

/**
 * Weighted sample: exported first, then long-scope, then random fill.
 */
function sampleIdentifiers(
  identifiers: readonly ExtractedIdentifier[],
  max: number,
  kindsFilter: ReadonlyArray<IdentifierKind> | undefined
): ExtractedIdentifier[] {
  const candidates = identifiers.filter((i) => {
    if (kindsFilter !== undefined && !kindsFilter.includes(i.kind)) return false;
    return true;
  });
  const exported = candidates.filter((i) => i.exported);
  const longScope = candidates.filter((i) => !i.exported && i.scopeSize === 'long');
  const shortScope = candidates.filter((i) => !i.exported && i.scopeSize === 'short');
  const out: ExtractedIdentifier[] = [];
  const dedup = new Set<string>();
  for (const list of [exported, longScope, shortScope]) {
    for (const id of list) {
      const key = `${id.kind}:${id.name}:${id.line}`;
      if (dedup.has(key)) continue;
      dedup.add(key);
      out.push(id);
      if (out.length >= max) return out;
    }
  }
  return out;
}

interface CostSummary {
  count: number;
  costUsd: number;
}

function sumCosts(provider: LlmProvider): CostSummary {
  // MockLlmProvider exposes getCosts(); production providers may not.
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
  NamingFinding,
  NamingCraftOutput,
  IdentifierKind,
  ProjectConvention,
} from './findings/schema.js';
