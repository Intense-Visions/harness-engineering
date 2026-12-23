/**
 * CopyFinding schema — 3-axis (ADR 0019) finding emitted by copy-craft.
 * Imports shared craft axes (Tier / Impact / Confidence) from
 * packages/cli/src/shared/craft/.
 *
 * Source: docs/changes/craft-pipeline/copy-craft/proposal.md
 *   (Outputs → CopyFinding).
 */

import type { ClumpView } from '@harness-engineering/core';
import type { Tier, Impact, Confidence } from '../../shared/craft/findings/axes.js';
import type { CraftAbstention, CraftUnanalyzableFile } from '../../shared/craft/scope.js';

export type { Tier, Impact, Confidence };

export type CopySurface = 'error' | 'log' | 'cli-output' | 'commit' | 'pr-description' | 'comment';

export interface CopyFinding {
  /** Stable code in COPY-R\d{3} namespace. */
  code: string;
  /** Always 'critique' in v1 (no POLISH phase yet). */
  phase: 'critique';
  tier: Tier;
  impact: Impact;
  confidence: Confidence;
  target: {
    /** File path for source surfaces; ref (commit hash / PR number) for git surfaces. */
    file: string;
    line?: number;
    surface: CopySurface;
    /** The actual copy snippet that was critiqued. */
    snippet: string;
  };
  message: string;
  cite: { rubricId: string; source: string };
  derived: { priority: number };
}

export interface CopyCraftSummary {
  phaseRun: ['critique'];
  mode: 'fast';
  durationMs: number;
  llmCalls: { provider: string; model: string; count: number; costUsd: number };
  catalog: { rubricsApplied: string[]; surfacesScanned: CopySurface[] };
  counts: Record<CopySurface, number>;
  skippedSurfaces: Array<{ surface: CopySurface; reason: string }>;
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

export interface CopyCraftOutput {
  findings: CopyFinding[];
  summary: CopyCraftSummary;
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

/**
 * Shared shape returned by every extractor. The critique phase consumes
 * this uniformly regardless of which extractor produced it.
 */
export interface ExtractedCopyItem {
  file: string;
  line?: number;
  surface: CopySurface;
  snippet: string;
  context: {
    /** For errors: "TypeError", "ValidationError", "Error" */
    errorType?: string;
    /** For logs: "info", "warn", "error", "debug" */
    logLevel?: string;
    /** For commits / PRs: hash / number */
    ref?: string;
  };
}
