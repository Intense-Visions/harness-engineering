/**
 * NamingFinding schema — 3-axis (ADR 0019) finding emitted by naming-craft's
 * critique phase. Reuses design-craft's Tier/Impact/Confidence types so the
 * craft family shares the axes; cross-craft consumers can introspect findings
 * without per-skill type-narrowing.
 *
 * Source: docs/changes/craft-pipeline/naming-craft/proposal.md
 *   (Outputs → NamingFinding).
 */

import type { ClumpView } from '@harness-engineering/core';
import type { Tier, Impact, Confidence } from '../../shared/craft/findings/axes.js';
import type { CraftAbstention, CraftUnanalyzableFile } from '../../shared/craft/scope.js';

export type { Tier, Impact, Confidence };

export type IdentifierKind = 'variable' | 'function' | 'type' | 'file';

export type NamingConvention = 'camelCase' | 'snake_case' | 'PascalCase' | 'kebab-case';

export interface NamingFinding {
  /** Stable code in the NAME-R\d{3} namespace. */
  code: string;
  /** Always 'critique' in v1 (no POLISH phase yet). */
  phase: 'critique';
  tier: Tier;
  impact: Impact;
  confidence: Confidence;
  target: {
    file: string;
    line?: number;
    identifier: string;
    kind: IdentifierKind;
  };
  message: string;
  cite: { rubricId: string; source: string };
  derived: { priority: number };
}

export interface NamingCraftSummary {
  phaseRun: ['critique'];
  mode: 'fast';
  durationMs: number;
  llmCalls: { provider: string; model: string; count: number; costUsd: number };
  catalog: { rubricsApplied: string[] };
  convention: ProjectConvention;
  /**
   * Count of source files walked/read. Zero means nothing analyzable was
   * found — e.g. a non-TS/JS (Python, Go, …) project — which the diagnostic
   * surfaces so an empty result isn't mistaken for a clean bill of health.
   * On a partial in-session finalize this narrows to the files actually
   * critiqued, so it never implies reach over files that went unjudged.
   */
  filesScanned: number;
  /**
   * Requested files skipped because naming-craft cannot parse their language
   * (it extracts TS/JS only). Never extracted, never critiqued, never counted
   * in `filesScanned` or the convention sample (issue #1967). Absent when
   * nothing was skipped.
   */
  unsupportedFiles?: string[];
  /**
   * Prompt-level reach of a two-step in-session finalize:
   * `promptsAnswered` of `promptsTotal` collected prompts were judged.
   * Absent on the inline path (which judges everything in one pass); when
   * present and `promptsAnswered < promptsTotal` the critique is explicitly
   * partial and the summary must not be read as full coverage.
   */
  coverage?: { promptsAnswered: number; promptsTotal: number };
  /**
   * Present only when the run examined zero candidates: its empty `findings`
   * says nothing about the code (#2625). Absent on every run that looked.
   */
  abstention?: CraftAbstention;
  /**
   * Candidate files that could not be read or parsed, each with the reason
   * (#2765). They are not in `filesScanned` and were not critiqued, so the run
   * is not a clean result for them. Present only when there is at least one.
   */
  unanalyzable?: CraftUnanalyzableFile[];
  runId: string;
}

export interface ProjectConvention {
  variables: NamingConvention | null;
  functions: NamingConvention | null;
  types: NamingConvention | null;
  files: NamingConvention | null;
}

export interface NamingCraftOutput {
  findings: NamingFinding[];
  summary: NamingCraftSummary;
  /**
   * The work units this run emits (docs/changes/clumping/proposal.md, Phase 3).
   *
   * `findings` stays the authoritative raw output; this is the GROUPED view an
   * agent files from — N like findings over one scope as one work unit rather
   * than N issues. Built by `shared/craft/findings/clumpable.ts` at the single
   * boundary a craft run owns: emission.
   */
  clumps: ClumpView;
}
