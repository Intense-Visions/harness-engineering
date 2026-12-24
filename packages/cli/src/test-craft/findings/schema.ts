/**
 * TestFinding schema — 3-axis (ADR 0019) finding emitted by test-craft.
 * Imports shared craft axes from packages/cli/src/shared/craft/.
 *
 * Source: docs/changes/craft-pipeline/test-craft/proposal.md
 *   (Outputs → TestFinding).
 */

import type { ClumpView } from '@harness-engineering/core';
import type { Tier, Impact, Confidence } from '../../shared/craft/findings/axes.js';
import type { CraftAbstention, CraftUnanalyzableFile } from '../../shared/craft/scope.js';

export type { Tier, Impact, Confidence };

export type TestFramework = 'vitest' | 'jest' | 'mocha' | 'playwright' | 'pytest' | 'unknown';

export interface TestFinding {
  /** Stable code in TEST-R\d{3} namespace. */
  code: string;
  /** Always 'critique' in v1 (no POLISH phase yet). */
  phase: 'critique';
  tier: Tier;
  impact: Impact;
  confidence: Confidence;
  target: {
    file: string;
    line: number;
    /** The test name (first string-literal argument to it/test). */
    testName: string;
    /** Chain of enclosing describe blocks, outermost first. */
    nesting: string[];
    framework: TestFramework;
  };
  message: string;
  cite: { rubricId: string; source: string };
  derived: { priority: number };
}

export interface TestCraftSummary {
  phaseRun: ['critique'];
  mode: 'fast';
  durationMs: number;
  llmCalls: { provider: string; model: string; count: number; costUsd: number };
  catalog: { rubricsApplied: string[] };
  counts: {
    filesScanned: number;
    testsExtracted: number;
    testsSkippedOrTodo: number;
    sourcePaired: number;
    /**
     * (test, rubric) pairs whose critique threw and was discarded. Non-zero
     * means the run is partly unmeasured: `findings: []` alongside a non-zero
     * value here is an abstention, not a clean bill of health (issue #1346).
     */
    critiqueErrors: number;
    /**
     * Tests dropped because a file exceeded `maxTestsPerFile`. Non-zero means
     * `testsExtracted` is a cap, not the population (issue #1347).
     */
    testsTruncated: number;
  };
  frameworksDetected: Record<TestFramework, number>;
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

export interface TestCraftOutput {
  findings: TestFinding[];
  summary: TestCraftSummary;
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
 * Per-test extraction shape. Consumed by the critique phase uniformly.
 */
export interface ExtractedTest {
  file: string;
  line: number;
  testName: string;
  /** Outermost to innermost describe chain. */
  nesting: string[];
  /** Callback body text (truncated downstream for prompt cost). */
  body: string;
  framework: TestFramework;
  skipped: boolean;
  todo: boolean;
  only: boolean;
}
