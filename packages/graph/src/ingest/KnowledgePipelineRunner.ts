/**
 * KnowledgePipelineRunner — 4-phase convergence loop for knowledge extraction,
 * reconciliation, drift detection, and remediation.
 *
 * Phases:
 * 1. EXTRACT — Run code signal extractors, diagram parsers, image analysis, business knowledge ingestor, linker
 * 2. RECONCILE — Compare pre-extraction graph snapshot against post-extraction snapshot + cross-source contradiction detection
 * 3. DETECT — Classify findings by severity, generate gap report + coverage scoring
 * 4. REMEDIATE — Apply safe fixes, converge (only with `fix: true`)
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { GraphStore } from '../store/GraphStore.js';
import type { IngestResult, NodeType } from '../types.js';
import { BusinessKnowledgeIngestor } from './BusinessKnowledgeIngestor.js';
import { DiagramParser } from './DiagramParser.js';
import { KnowledgeLinker } from './KnowledgeLinker.js';
import {
  StructuralDriftDetector,
  type KnowledgeSnapshot,
  type KnowledgeSnapshotEntry,
  type DriftResult,
  type DriftFinding,
} from './StructuralDriftDetector.js';
import {
  KnowledgeStagingAggregator,
  type GapReport,
  type GapEntry,
  type StagedEntry,
} from './KnowledgeStagingAggregator.js';
import { createExtractionRunner } from './extractors/index.js';
import { ImageAnalysisExtractor, type AnalysisProvider } from './ImageAnalysisExtractor.js';
import { ContradictionDetector, type ContradictionResult } from './ContradictionDetector.js';
import { CoverageScorer, type CoverageReport } from './CoverageScorer.js';
import { KnowledgeDocMaterializer, type MaterializeResult } from './KnowledgeDocMaterializer.js';
import type { DomainInferenceOptions } from './domain-inference.js';
import { DecisionIngestor } from './DecisionIngestor.js';

const BUSINESS_NODE_TYPES: readonly NodeType[] = [
  'business_concept',
  'business_rule',
  'business_process',
  'business_term',
  'business_metric',
  'business_fact',
];

/** Node types included in snapshot for drift detection (Phase 5 adds design + image types). */
const SNAPSHOT_NODE_TYPES: readonly NodeType[] = [
  ...BUSINESS_NODE_TYPES,
  'decision',
  'design_token',
  'design_constraint',
  'aesthetic_intent',
  'image_annotation',
];

/**
 * Minimum extraction confidence for a gap entry to be materialized into the
 * consumer's *tracked* `docs/knowledge/` tree. Entries below this floor (e.g.
 * comment-derived / low-signal extractions, #1331) are still reported as gaps
 * but are never written to disk. Conservative by design: only clearly
 * low-confidence signals are withheld. Human-authored nodes (business knowledge,
 * decisions, diagrams) carry no `metadata.confidence` and are treated as
 * trusted, so this floor cannot suppress hand-written knowledge (#1335).
 */
const MATERIALIZATION_CONFIDENCE_FLOOR = 0.5;

// ─── Public Types ───────────────────────────────────────────────────────────

export interface KnowledgePipelineOptions {
  readonly projectDir: string;
  readonly fix: boolean;
  readonly ci: boolean;
  readonly domain?: string;
  readonly graphDir?: string;
  readonly maxIterations?: number;
  readonly analyzeImages?: boolean;
  readonly analysisProvider?: AnalysisProvider;
  readonly imagePaths?: readonly string[];
  /**
   * Domain-inference overrides threaded into KnowledgeStagingAggregator,
   * CoverageScorer, and KnowledgeDocMaterializer. Sourced by the CLI from
   * `harness.config.json#knowledge.domainPatterns` (→ extraPatterns) and
   * `knowledge.domainBlocklist` (→ extraBlocklist). Defaults to {} when absent.
   */
  readonly inferenceOptions?: DomainInferenceOptions;
  /**
   * Caller-supplied glob patterns that *extend* the built-in
   * `DEFAULT_EXTRACTION_EXCLUDE` set for code-signal extraction. Sourced by the
   * CLI from `harness.config.json#knowledge.extractionExclude`. Test files and
   * fixture trees are always excluded regardless of this list (#1111).
   */
  readonly extractionExclude?: readonly string[];
  /**
   * Project documentation root, sourced by the CLI from
   * `harness.config.json#docsDir` (default `./docs`). May be absolute or
   * repo-relative (resolved against `projectDir`). The `architecture/` and
   * `knowledge/` subtrees scanned by phase 1 are derived from this directory,
   * so a project that relocates its docs is no longer silently invisible
   * (#1330). Defaults to `<projectDir>/docs` when unset.
   */
  readonly docsDir?: string;
  /**
   * Directory holding decision ADRs, sourced by the CLI from
   * `harness.config.json#operationalPolicy.adrDir` (default
   * `docs/knowledge/decisions`). May be absolute or repo-relative (resolved
   * against `projectDir`). When unset it derives from `docsDir` as
   * `<docsDir>/knowledge/decisions`, preserving the historical default (#1330).
   */
  readonly adrDir?: string;
}

/**
 * Resolve the documentation directories scanned by phase 1 from configured
 * `docsDir` / `adrDir` (both optional, both absolute-or-repo-relative). Keeps
 * the historical hardcoded defaults (`docs/knowledge/decisions`,
 * `docs/architecture`, `docs/knowledge`) when config is absent so existing
 * projects are unaffected (#1330).
 */
function resolveDocDirs(options: KnowledgePipelineOptions): {
  docsDir: string;
  decisionsDir: string;
  architectureDir: string;
  knowledgeDir: string;
} {
  const docsDir = options.docsDir
    ? path.resolve(options.projectDir, options.docsDir)
    : path.join(options.projectDir, 'docs');
  const decisionsDir = options.adrDir
    ? path.resolve(options.projectDir, options.adrDir)
    : path.join(docsDir, 'knowledge', 'decisions');
  return {
    docsDir,
    decisionsDir,
    architectureDir: path.join(docsDir, 'architecture'),
    knowledgeDir: path.join(docsDir, 'knowledge'),
  };
}

export interface ExtractionCounts {
  readonly codeSignals: number;
  readonly diagrams: number;
  readonly linkerFacts: number;
  readonly businessKnowledge: number;
  readonly decisions: number;
  readonly images: number;
}

export type KnowledgeVerdict = 'pass' | 'warn' | 'fail' | 'abstain';

export interface KnowledgePipelineResult {
  /**
   * Overall health verdict. `abstain` is emitted when the pre-extraction
   * baseline held no `business_*` nodes: on such a first run every fresh entry
   * classifies as `new` and the drift score approaches 1.0, so there is no
   * denominator to judge health against. It is deliberately distinct from
   * `pass`/`warn` so a reader cannot mistake a zero-baseline run for a clean one
   * (#1335).
   */
  readonly verdict: KnowledgeVerdict;
  /** True when the pre-extraction baseline held no `business_*` nodes (#1335). */
  readonly baselineEmpty: boolean;
  readonly driftScore: number;
  readonly iterations: number;
  readonly findings: DriftResult['summary'];
  readonly extraction: ExtractionCounts;
  /**
   * Aggregated parse/skip errors from every ingestor invoked during phase 1.
   * Surfaces frontmatter validation, malformed-markdown, and per-file read
   * failures that would otherwise be silently dropped (issue #504 §1).
   */
  readonly errors: readonly string[];
  readonly gaps: GapReport;
  readonly remediations: readonly string[];
  readonly contradictions: ContradictionResult;
  readonly coverage: CoverageReport;
  readonly materialization?: MaterializeResult;
}

function emptyIngestResult(): IngestResult {
  return {
    nodesAdded: 0,
    nodesUpdated: 0,
    edgesAdded: 0,
    edgesUpdated: 0,
    errors: [],
    durationMs: 0,
  };
}

// ─── Implementation ─────────────────────────────────────────────────────────

export class KnowledgePipelineRunner {
  constructor(private readonly store: GraphStore) {}

  /** Resolved per-`run()` inference options. Set on entry to `run()`. */
  private inferenceOptions: DomainInferenceOptions = {};

  async run(options: KnowledgePipelineOptions): Promise<KnowledgePipelineResult> {
    this.inferenceOptions = options.inferenceOptions ?? {};
    const remediations: string[] = [];
    const ingestErrors: string[] = [];

    // Phase 1: Capture pre-extraction snapshot, then extract. Record whether
    // the baseline held any prior business_* nodes — an empty baseline makes the
    // drift verdict an abstention rather than a warn (#1335).
    const preSnapshot = this.buildSnapshot(options.domain);
    const baselineEmpty = this.isBaselineEmpty(options.domain);
    const extraction = await this.extract(options);
    ingestErrors.push(...extraction.errors);

    // Phase 2: Reconcile pre vs post extraction
    const postSnapshot = this.buildSnapshot(options.domain);
    let driftResult = this.reconcile(preSnapshot, postSnapshot);
    const contradictions = new ContradictionDetector().detect(this.store);

    // Phase 3: Detect gaps
    let gapReport = await this.detect(options);
    const coverage = new CoverageScorer(this.inferenceOptions).score(this.store);

    // Phase 4: Remediate (convergence loop)
    let materialization: MaterializeResult | undefined;
    let iterations = 1;

    if (options.fix) {
      const loopResult = await this.runRemediationLoop(
        options,
        driftResult,
        gapReport,
        remediations,
        ingestErrors
      );
      iterations = loopResult.iterations;
      materialization = loopResult.materialization;
    }

    // Re-read final state after remediation loop
    if (options.fix && iterations > 1) {
      const finalSnapshot = this.buildSnapshot(options.domain);
      driftResult = this.reconcile(preSnapshot, finalSnapshot);
      gapReport = await this.detect(options);
    }

    // Staging is a REMEDIATE step: detect-only (the default) must leave
    // .harness/knowledge/staged/ untouched so nothing unapproved is queued (#2237).
    if (options.fix) {
      await this.stageNewFindings(driftResult, options);
    }

    return this.buildResult(
      driftResult,
      baselineEmpty,
      iterations,
      extraction.counts,
      ingestErrors,
      gapReport,
      remediations,
      contradictions,
      coverage,
      materialization
    );
  }

  /**
   * True when no `business_*` nodes exist in the store prior to extraction
   * (respecting the domain filter when set). Signals a zero-denominator "first
   * run" baseline so the verdict abstains instead of warning (#1335).
   */
  private isBaselineEmpty(domain?: string): boolean {
    for (const type of BUSINESS_NODE_TYPES) {
      for (const node of this.store.findNodes({ type })) {
        if (!domain || (node.metadata?.domain as string) === domain) return false;
      }
    }
    return true;
  }

  /** Run the remediation convergence loop; returns iteration count and accumulated materialization. */
  private async runRemediationLoop(
    options: KnowledgePipelineOptions,
    driftResult: DriftResult,
    gapReport: GapReport,
    remediations: string[],
    ingestErrors: string[]
  ): Promise<{ iterations: number; materialization?: MaterializeResult }> {
    const maxIterations = options.maxIterations ?? 5;
    let iterations = 1;
    let currentDrift = driftResult;
    let currentGapReport = gapReport;
    let previousIssueCount = currentDrift.findings.length + currentGapReport.totalGaps;
    let accumulatedMaterialization: MaterializeResult | undefined;

    while (iterations < maxIterations) {
      if (currentDrift.findings.length === 0 && currentGapReport.totalGaps === 0) break;

      const matResult = await this.remediate(currentDrift, remediations, options, currentGapReport);

      // Accumulate materialization results across iterations
      if (matResult) {
        if (!accumulatedMaterialization) {
          accumulatedMaterialization = matResult;
        } else {
          accumulatedMaterialization = {
            created: [...accumulatedMaterialization.created, ...matResult.created],
            skipped: [...accumulatedMaterialization.skipped, ...matResult.skipped],
          };
        }
      }

      // Re-run extraction and detection with proper pre/post snapshot separation
      const preSnapshot = this.buildSnapshot(options.domain);
      // Images do not change between passes, and analyzing them costs a model call each.
      const reExtract = await this.extract({ ...options, analyzeImages: false });
      ingestErrors.push(...reExtract.errors);
      const postSnapshot = this.buildSnapshot(options.domain);
      currentDrift = this.reconcile(preSnapshot, postSnapshot);
      currentGapReport = await this.detect(options);

      iterations++;
      const currentIssueCount = currentDrift.findings.length + currentGapReport.totalGaps;
      if (currentIssueCount >= previousIssueCount) break;
      previousIssueCount = currentIssueCount;
    }

    return {
      iterations,
      ...(accumulatedMaterialization ? { materialization: accumulatedMaterialization } : {}),
    };
  }

  /** Assemble the final pipeline result. */
  private buildResult(
    driftResult: DriftResult,
    baselineEmpty: boolean,
    iterations: number,
    extraction: ExtractionCounts,
    errors: readonly string[],
    gaps: GapReport,
    remediations: readonly string[],
    contradictions: ContradictionResult,
    coverage: CoverageReport,
    materialization?: MaterializeResult
  ): KnowledgePipelineResult {
    return {
      verdict: this.computeVerdict(driftResult, baselineEmpty),
      baselineEmpty,
      driftScore: driftResult.driftScore,
      iterations,
      findings: driftResult.summary,
      extraction,
      errors: Array.from(new Set(errors)),
      gaps,
      remediations,
      contradictions,
      coverage,
      ...(materialization ? { materialization } : {}),
    };
  }

  // ── Phase 1: EXTRACT ──────────────────────────────────────────────────────

  private async extract(
    options: KnowledgePipelineOptions
  ): Promise<{ counts: ExtractionCounts; errors: string[] }> {
    const extractedDir = path.join(options.projectDir, '.harness', 'knowledge', 'extracted');
    await fs.mkdir(extractedDir, { recursive: true });

    // Code signal extractors (test files + fixture trees excluded by default;
    // config-supplied globs extend that set)
    const runner = createExtractionRunner(options.extractionExclude ?? []);
    const extractionResult = await runner.run(options.projectDir, this.store, extractedDir);

    // Diagram parsers
    const diagramParser = new DiagramParser(this.store);
    const diagramResult = await diagramParser.ingest(options.projectDir);

    // Image analysis (when enabled, provider supplied, and paths non-empty)
    let imageCount = 0;
    let imageErrors: readonly string[] = [];
    const imagePaths = options.imagePaths ?? [];
    if (options.analyzeImages && options.analysisProvider && imagePaths.length > 0) {
      const imageExtractor = new ImageAnalysisExtractor({
        analysisProvider: options.analysisProvider,
        rootDir: options.projectDir,
      });
      const imageResult = await imageExtractor.analyze(this.store, imagePaths);
      imageCount = imageResult.nodesAdded;
      imageErrors = imageResult.errors;
    }

    // Documentation directories, derived from configured docsDir/adrDir (#1330).
    const { decisionsDir, architectureDir, knowledgeDir } = resolveDocDirs(options);

    // Business knowledge from docs/knowledge/ (docsDir-derived)
    const bkIngestor = new BusinessKnowledgeIngestor(this.store);
    let bkResult: IngestResult;
    try {
      bkResult = await bkIngestor.ingest(knowledgeDir);
    } catch {
      bkResult = emptyIngestResult();
    }

    // Solutions docs from docs/solutions/ (knowledge-track only — bug-track skipped at ingestor)
    const solutionsDir = path.join(options.projectDir, 'docs', 'solutions');
    let solutionsResult: IngestResult;
    try {
      solutionsResult = await bkIngestor.ingestSolutions(solutionsDir);
    } catch {
      solutionsResult = emptyIngestResult();
    }
    // Strategy anchor from repo-root STRATEGY.md (Strategic Anchor phase 7).
    // Produces business_fact nodes with metadata.domain === 'strategy'. Absent
    // STRATEGY.md is the common case for existing projects — the ingestor
    // soft-fails so adoption stays opt-in.
    const strategyPath = path.join(options.projectDir, 'STRATEGY.md');
    let strategyResult: IngestResult;
    try {
      strategyResult = await bkIngestor.ingestStrategy(strategyPath);
    } catch {
      strategyResult = emptyIngestResult();
    }

    // Aggregate solutions + strategy ingestion errors alongside the knowledge
    // ingestion errors so contributors get a unified view of frontmatter /
    // parse failures.
    bkResult = {
      ...bkResult,
      nodesAdded: bkResult.nodesAdded + solutionsResult.nodesAdded + strategyResult.nodesAdded,
      errors: [...bkResult.errors, ...solutionsResult.errors, ...strategyResult.errors],
    };

    // Decision ADRs from docs/knowledge/decisions/ (YAML-frontmatter format)
    // PLUS architecture-advisor markdown ADRs from docs/architecture/<topic>/ADR-*.md.
    // Both flow into the same `decision` node type so drift detection +
    // contradiction detection apply uniformly.
    const decisionIngestor = new DecisionIngestor(this.store);
    let decisionResult: IngestResult;
    try {
      decisionResult = await decisionIngestor.ingest(decisionsDir);
    } catch {
      decisionResult = emptyIngestResult();
    }
    let architectureResult: IngestResult;
    try {
      architectureResult = await decisionIngestor.ingestArchitecture(architectureDir);
    } catch {
      architectureResult = emptyIngestResult();
    }
    decisionResult = {
      ...decisionResult,
      nodesAdded: decisionResult.nodesAdded + architectureResult.nodesAdded,
      edgesAdded: decisionResult.edgesAdded + architectureResult.edgesAdded,
      errors: [...decisionResult.errors, ...architectureResult.errors],
    };

    // Knowledge linker (scans connector-ingested nodes for business signals)
    const linker = new KnowledgeLinker(this.store, extractedDir);
    const linkResult = await linker.link();

    return {
      counts: {
        // Report signals actually extracted this run (records written), not
        // `nodesAdded` (deduped new store insertions) which reads as 0 on a
        // re-scan even while thousands of records were written (#1340).
        codeSignals: extractionResult.signalsExtracted,
        diagrams: diagramResult.nodesAdded,
        linkerFacts: linkResult.factsCreated,
        businessKnowledge: bkResult.nodesAdded,
        decisions: decisionResult.nodesAdded,
        images: imageCount,
      },
      errors: [...bkResult.errors, ...decisionResult.errors, ...imageErrors],
    };
  }

  // ── Phase 2: RECONCILE ────────────────────────────────────────────────────

  private buildSnapshot(domain?: string): KnowledgeSnapshot {
    let nodes = SNAPSHOT_NODE_TYPES.flatMap((type) => this.store.findNodes({ type }));

    if (domain) {
      nodes = nodes.filter((n) => (n.metadata?.domain as string) === domain);
    }

    return {
      entries: nodes.map((n) => ({
        id: n.id,
        type: n.type,
        contentHash: n.hash ?? n.id,
        source: (n.metadata?.source as string) ?? 'unknown',
        name: n.name,
      })),
      timestamp: new Date().toISOString(),
    };
  }

  private reconcile(current: KnowledgeSnapshot, fresh: KnowledgeSnapshot): DriftResult {
    const detector = new StructuralDriftDetector();
    return detector.detect(current, fresh);
  }

  // ── Phase 3: DETECT ───────────────────────────────────────────────────────

  private async detect(options: KnowledgePipelineOptions): Promise<GapReport> {
    const { knowledgeDir } = resolveDocDirs(options);
    const aggregator = new KnowledgeStagingAggregator(options.projectDir, this.inferenceOptions);
    const gapReport = await aggregator.generateGapReport(knowledgeDir, this.store);
    await aggregator.writeGapReport(gapReport);
    return gapReport;
  }

  // ── Phase 4: REMEDIATE ────────────────────────────────────────────────────

  private async remediate(
    driftResult: DriftResult,
    remediations: string[],
    options: KnowledgePipelineOptions,
    gapReport: GapReport
  ): Promise<MaterializeResult | undefined> {
    for (const finding of driftResult.findings) {
      switch (finding.classification) {
        case 'stale':
          // Auto-remove stale nodes (source is gone)
          this.store.removeNode(finding.entryId);
          remediations.push(`removed stale: ${finding.entryId}`);
          break;
        case 'new':
          // Staged separately via stageNewFindings after convergence
          break;
        case 'drifted':
          // CI mode: skip (report only). Interactive: flag for user.
          if (!options.ci) {
            remediations.push(`flagged drifted: ${finding.entryId}`);
          }
          break;
        case 'contradicting':
          // Never auto-resolve — Iron Law
          break;
      }
    }

    // Materialize docs for undocumented entries (non-CI only). Gate on a
    // confidence floor so low-confidence / comment-derived signals are reported
    // as gaps but never written to the consumer's tracked docs tree (#1335).
    if (!options.ci) {
      const allGapEntries = gapReport.domains.flatMap((d) => d.gapEntries);
      const materializable = allGapEntries.filter(
        (e) => e.hasContent && this.entryConfidence(e) >= MATERIALIZATION_CONFIDENCE_FLOOR
      );
      if (materializable.length > 0) {
        const materializer = new KnowledgeDocMaterializer(this.store, this.inferenceOptions);
        const matResult = await materializer.materialize(materializable, {
          projectDir: options.projectDir,
          dryRun: false,
        });
        for (const doc of matResult.created) {
          remediations.push(`created doc: ${doc.filePath}`);
        }
        return matResult;
      }
    }
    return undefined;
  }

  private async stageNewFindings(
    driftResult: DriftResult,
    options: KnowledgePipelineOptions
  ): Promise<void> {
    const newFindings = driftResult.findings.filter((f) => f.classification === 'new');
    if (newFindings.length === 0) return;

    const stagedEntries: StagedEntry[] = newFindings
      .filter((f): f is DriftFinding & { fresh: KnowledgeSnapshotEntry } => f.fresh != null)
      .map((f) => {
        // Carry the source file path from the materialized graph node so a
        // staged finding is attributable without grepping the repo (#1111).
        const nodePath = this.store.getNode(f.fresh.id)?.path;
        return {
          id: f.fresh.id,
          source: this.classifySource(f.fresh.source),
          nodeType: f.fresh.type,
          name: f.fresh.name,
          confidence: 0.7,
          contentHash: f.fresh.contentHash,
          timestamp: new Date().toISOString(),
          ...(nodePath ? { path: nodePath } : {}),
        };
      });

    if (stagedEntries.length > 0) {
      const aggregator = new KnowledgeStagingAggregator(options.projectDir, this.inferenceOptions);
      await aggregator.aggregate(stagedEntries, [], []);
    }
  }

  /**
   * Confidence of a gap entry's backing graph node. Extractor / linker nodes
   * carry an explicit `metadata.confidence` (0.0-1.0); human-authored nodes
   * carry none and are treated as fully trusted so the floor cannot suppress
   * hand-written knowledge (#1335).
   */
  private entryConfidence(entry: GapEntry): number {
    const confidence = this.store.getNode(entry.nodeId)?.metadata?.confidence;
    return typeof confidence === 'number' ? confidence : 1;
  }

  private classifySource(source: string): 'extractor' | 'linker' | 'diagram' {
    if (source === 'linker' || source === 'knowledge-linker') return 'linker';
    if (source === 'diagram') return 'diagram';
    return 'extractor';
  }

  // ── Verdict ───────────────────────────────────────────────────────────────

  private computeVerdict(driftResult: DriftResult, baselineEmpty: boolean): KnowledgeVerdict {
    const { summary } = driftResult;
    const unresolved = summary.drifted + summary.stale + summary.contradicting;

    if (unresolved > 0) return 'fail';
    if (summary.new === 0) return 'pass';
    // Every fresh entry is `new` and nothing is unresolved. With no prior
    // business baseline there is no denominator to judge health against, so we
    // abstain rather than emit a WARN that reads as clean (#1335).
    return baselineEmpty ? 'abstain' : 'warn';
  }
}
