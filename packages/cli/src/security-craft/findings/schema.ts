/**
 * SecurityFinding schema — 3-axis (ADR 0019) finding emitted by
 * security-craft. Imports shared craft axes from
 * packages/cli/src/shared/craft/.
 *
 * Source: docs/changes/craft-pipeline/security-craft/proposal.md
 *   (Outputs → SecurityFinding).
 */

import type { ClumpView } from '@harness-engineering/core';
import type { Tier, Impact, Confidence } from '../../shared/craft/findings/axes.js';

export type { Tier, Impact, Confidence };

/**
 * The AST signal kinds that earn a file critique. Files with zero signals
 * are skipped silently (FP-management strategy — see proposal Decisions #2).
 */
export type SignalKind =
  | 'http-handler'
  | 'middleware'
  | 'auth-api'
  | 'privileged-op'
  | 'data-egress'
  | 'raw-query'
  | 'secret-handling';

export interface SecuritySignal {
  kind: SignalKind;
  /** Specific construct identifier: 'child_process.exec', 'jwt.verify', etc. */
  marker: string;
  /** 1-based line number of the signal site. */
  line: number;
}

export interface SecurityFinding {
  /** Stable code in SEC-R\d{3} namespace. */
  code: string;
  phase: 'critique';
  tier: Tier;
  impact: Impact;
  confidence: Confidence;
  target: {
    file: string;
    /** AST signal that triggered this rubric. */
    signal: string;
    /** Line of the signal site for navigation. */
    line: number;
  };
  message: string;
  cite: { rubricId: string; source: string };
  derived: { priority: number };
}

export interface SecurityCraftSummary {
  phaseRun: ['critique'];
  mode: 'fast';
  durationMs: number;
  llmCalls: { provider: string; model: string; count: number; costUsd: number };
  catalog: { rubricsApplied: string[] };
  counts: {
    /**
     * Files the run had to examine (discovered, or passed as `files`) before
     * the maxFiles cap. The denominator: 0 here means nothing was looked at,
     * which is an abstention, not a clean pass (#2234).
     */
    candidateFiles: number;
    filesScanned: number;
    filesSkippedNoSignal: number;
    signalsDetected: number;
    /**
     * Candidate files the run could not look at — unreadable, or too
     * malformed for the parser to build a tree (#1925). These are NOT in
     * `filesSkippedNoSignal`: "could not look" is never "nothing found".
     * Absent only on a summary finalized from a run file persisted before
     * #1925, where the count is unknown.
     */
    filesUnanalyzable?: number;
  };
  /** One entry per file counted in `counts.filesUnanalyzable`; present when that count is > 0. */
  unanalyzable?: SecurityCraftUnanalyzableFile[];
  /**
   * Present only when the run abstained: it analyzed no file, so its empty
   * `findings` says nothing about the code. Absent on every run that looked.
   */
  abstention?: SecurityCraftAbstention;
  runId: string;
}

export interface SecurityCraftUnanalyzableFile {
  file: string;
  /** Why the file could not be analyzed (the read or parse error message). */
  reason: string;
}

export interface SecurityCraftAbstention {
  /**
   * `no-candidate-files`: nothing was discovered or passed (#2234).
   * `no-analyzable-files`: candidates existed but every one was unreadable or
   * unparseable (#1925).
   */
  reason: 'no-candidate-files' | 'no-analyzable-files';
  message: string;
}

export interface SecurityCraftOutput {
  findings: SecurityFinding[];
  summary: SecurityCraftSummary;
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
