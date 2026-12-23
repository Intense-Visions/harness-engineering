/**
 * ApiFinding schema — 3-axis (ADR 0019) finding emitted by api-craft. Imports
 * the shared craft axes from packages/cli/src/shared/craft/.
 *
 * Structural twin of cli-ergonomics-craft's CliErgonomicsFinding (per-surface
 * critique of a discovered artifact) and a direct sibling of the rest of the
 * craft family's per-skill finding types.
 */

import type { ClumpView } from '@harness-engineering/core';
import type { Tier, Impact, Confidence } from '../../shared/craft/findings/axes.js';
import type { CraftAbstention, CraftUnanalyzableFile } from '../../shared/craft/scope.js';
import type { ApiSurfaceKind } from '../catalog/rubrics/types.js';

export type { Tier, Impact, Confidence };

export interface ApiFinding {
  /** Stable code in the API-R\d{3} namespace. */
  code: string;
  /** Always 'critique' in v1 (POLISH / BENCHMARK phases are deferred). */
  phase: 'critique';
  tier: Tier;
  impact: Impact;
  confidence: Confidence;
  target: {
    file: string;
    /** Relative path from the project root for display. */
    relative: string;
    kind: ApiSurfaceKind;
  };
  message: string;
  cite: { rubricId: string; source: string };
  derived: { priority: number };
}

export interface ApiCraftSummary {
  phaseRun: ['critique'];
  mode: 'fast';
  durationMs: number;
  llmCalls: { provider: string; model: string; count: number; costUsd: number };
  catalog: { rubricsApplied: string[]; exemplarsAvailable: number };
  counts: {
    filesScanned: number;
    filesSkipped: number;
  };
  /**
   * Present only when the run examined zero candidates: its empty `findings`
   * says nothing about the code (#2625). Absent on every run that looked.
   */
  abstention?: CraftAbstention;
  /**
   * Candidate files that could not be read or parsed, each with the reason
   * (#2765). They were not critiqued, so the run is not a clean result for
   * them. Present only when there is at least one.
   */
  unanalyzable?: CraftUnanalyzableFile[];
  runId: string;
}

export interface ApiCraftOutput {
  findings: ApiFinding[];
  summary: ApiCraftSummary;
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
