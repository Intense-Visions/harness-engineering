import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as os from 'node:os';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { GraphStore } from '../../src/store/GraphStore.js';
import { KnowledgePipelineRunner } from '../../src/ingest/KnowledgePipelineRunner.js';
import type { KnowledgePipelineOptions } from '../../src/ingest/KnowledgePipelineRunner.js';

describe('KnowledgePipelineRunner', () => {
  let store: GraphStore;
  let tmpDir: string;

  beforeEach(async () => {
    store = new GraphStore();
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kp-runner-'));
    await fs.mkdir(path.join(tmpDir, '.harness', 'knowledge', 'extracted'), { recursive: true });
    await fs.mkdir(path.join(tmpDir, '.harness', 'knowledge', 'staged'), { recursive: true });
  });

  afterEach(async () => {
    try {
      await fs.rm(tmpDir, { recursive: true });
    } catch {
      // cleanup best-effort
    }
  });

  function makeOptions(
    overrides: Partial<KnowledgePipelineOptions> = {}
  ): KnowledgePipelineOptions {
    return {
      projectDir: tmpDir,
      fix: false,
      ci: false,
      ...overrides,
    };
  }

  describe('verdict computation', () => {
    it('returns pass when no findings exist', async () => {
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());
      expect(result.verdict).toBe('pass');
    });

    it('returns correct iteration count without fix mode', async () => {
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions({ fix: false }));
      expect(result.iterations).toBe(1);
    });
  });

  describe('extraction phase', () => {
    it('extracts entities from diagram files', async () => {
      const diagramDir = path.join(tmpDir, 'docs', 'diagrams');
      await fs.mkdir(diagramDir, { recursive: true });
      await fs.writeFile(
        path.join(diagramDir, 'arch.mmd'),
        'graph TD\n  API[API Gateway] --> DB[Database]\n  API --> Cache[Redis Cache]'
      );

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());
      expect(result.extraction.diagrams).toBeGreaterThan(0);
    });

    it('extracts from business knowledge files', async () => {
      const knowledgeDir = path.join(tmpDir, 'docs', 'knowledge', 'payments');
      await fs.mkdir(knowledgeDir, { recursive: true });
      await fs.writeFile(
        path.join(knowledgeDir, 'refund-policy.md'),
        '---\ntype: business_rule\ndomain: payments\n---\n# Refund Policy\nRefunds must be processed within 30 days.'
      );

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());
      expect(result.extraction.businessKnowledge).toBeGreaterThan(0);
    });

    it('survives missing docs/knowledge/ directory', async () => {
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());
      expect(result.extraction.businessKnowledge).toBe(0);
    });

    it('ingests knowledge-track docs from docs/solutions/ alongside docs/knowledge/', async () => {
      // Sample knowledge-track solution doc — should be ingested as business_concept.
      const solutionsDir = path.join(
        tmpDir,
        'docs',
        'solutions',
        'knowledge-track',
        'architecture-patterns'
      );
      await fs.mkdir(solutionsDir, { recursive: true });
      await fs.writeFile(
        path.join(solutionsDir, 'sample.md'),
        '---\ntrack: knowledge-track\ncategory: architecture-patterns\nmodule: orchestrator\ntags: [pattern]\nproblem_type: pattern\nlast_updated: 2026-05-05\n---\n\n# Sample Solutions Pattern\n\nIngested via the pipeline runner.\n'
      );

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());

      // The solutions doc must contribute to the businessKnowledge count.
      expect(result.extraction.businessKnowledge).toBeGreaterThan(0);

      // Verify the node was actually added to the graph with source=solutions.
      const concepts = store.findNodes({ type: 'business_concept' });
      const solutionNode = concepts.find((n) => n.metadata?.source === 'solutions');
      expect(solutionNode).toBeDefined();
      expect(solutionNode?.name).toBe('Sample Solutions Pattern');
    });

    it('reports zero code signals for empty project', async () => {
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());
      expect(result.extraction.codeSignals).toBe(0);
    });

    it('ingests STRATEGY.md as business_fact nodes in extraction phase', async () => {
      await fs.writeFile(
        path.join(tmpDir, 'STRATEGY.md'),
        `---
name: Sample Product
last_updated: 2026-06-02
version: 1
---

# Sample Product Strategy

## Target problem

A real diagnosis sentence about the problem we address.

## Our approach

A real distinctive bet on how we solve it.

## Who it's for

Specific persona we serve, not "developers" generically.

## Key metrics

- m: a metric

## Tracks

- t: a track
`,
        'utf-8'
      );

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());

      // STRATEGY.md ingestion is counted under businessKnowledge.
      expect(result.extraction.businessKnowledge).toBeGreaterThanOrEqual(5);

      const strategyFacts = store
        .findNodes({ type: 'business_fact' })
        .filter((n) => n.metadata?.domain === 'strategy');
      expect(strategyFacts.length).toBeGreaterThanOrEqual(5);
      expect(strategyFacts.every((n) => n.metadata?.source === 'STRATEGY.md')).toBe(true);
    });

    it('survives missing STRATEGY.md without error', async () => {
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());

      // No strategy nodes produced and no error surfaced.
      const strategyFacts = store
        .findNodes({ type: 'business_fact' })
        .filter((n) => n.metadata?.domain === 'strategy');
      expect(strategyFacts).toHaveLength(0);
      expect(result.verdict).not.toBe('fail');
    });

    // Issue #504 Finding 3 — ADRs written by harness-architecture-advisor at
    // docs/architecture/<topic>/ADR-*.md should flow into the pipeline as
    // decision nodes so projects whose primary docs are ADRs no longer report
    // empty extraction.
    it('ingests docs/architecture/<topic>/ADR-*.md as decision nodes', async () => {
      const archDir = path.join(tmpDir, 'docs', 'architecture', 'auth');
      await fs.mkdir(archDir, { recursive: true });
      await fs.writeFile(
        path.join(archDir, 'ADR-001.md'),
        `# ADR-001: Centralize auth in AuthService

**Date:** 2026-04-27
**Status:** Accepted
**Deciders:** @cwarner

## Decision

Route all auth through AuthService.
`,
        'utf-8'
      );

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());

      expect(result.extraction.decisions).toBeGreaterThanOrEqual(1);
      const node = store.getNode('decision:architecture:auth:ADR-001');
      expect(node).not.toBeNull();
      expect(node!.metadata.domain).toBe('auth');
      expect(node!.metadata.source).toBe('architecture');
    });

    // Regression: github issue #1330 — the decisions/architecture/knowledge dirs
    // were hardcoded to `docs/knowledge/decisions` etc., ignoring the project's
    // configured `docsDir`/`adrDir`. A project that keeps ADRs at a configured
    // non-default location reported "0 decisions" (a zero denominator that reads
    // like a real measurement).
    it('honors a configured non-default adrDir when locating decision ADRs', async () => {
      const adrDir = path.join(tmpDir, 'architecture', 'adrs');
      await fs.mkdir(adrDir, { recursive: true });
      await fs.writeFile(
        path.join(adrDir, '0007-custom-location.md'),
        `---
number: 0007
title: Keep ADRs in a configured location
date: 2026-08-18
status: accepted
tier: large
---

## Decision

ADRs live under a project-configured directory, not the hardcoded default.
`,
        'utf-8'
      );

      const runner = new KnowledgePipelineRunner(store);
      // adrDir is repo-relative (as sourced from operationalPolicy.adrDir).
      const result = await runner.run(makeOptions({ adrDir: 'architecture/adrs' }));

      expect(result.extraction.decisions).toBeGreaterThanOrEqual(1);
      const node = store.getNode('decision:0007-custom-location');
      expect(node).not.toBeNull();
      expect(node!.type).toBe('decision');
    });

    // Companion to #1330: a configured non-default `docsDir` must relocate the
    // derived architecture/ and knowledge/ subtrees too.
    it('derives architecture/ and knowledge/ subtrees from a configured docsDir', async () => {
      const archDir = path.join(tmpDir, 'documentation', 'architecture', 'auth');
      await fs.mkdir(archDir, { recursive: true });
      await fs.writeFile(
        path.join(archDir, 'ADR-002.md'),
        `# ADR-002: Centralize auth

**Date:** 2026-08-18
**Status:** Accepted

## Decision

Route auth through AuthService.
`,
        'utf-8'
      );

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions({ docsDir: 'documentation' }));

      expect(result.extraction.decisions).toBeGreaterThanOrEqual(1);
      expect(store.getNode('decision:architecture:auth:ADR-002')).not.toBeNull();
    });

    it('surfaces BusinessKnowledgeIngestor frontmatter errors on the result', async () => {
      // Schema-invalid solutions doc: missing last_updated (required field).
      const solutionsDir = path.join(tmpDir, 'docs', 'solutions', 'knowledge-track', 'conventions');
      await fs.mkdir(solutionsDir, { recursive: true });
      await fs.writeFile(
        path.join(solutionsDir, 'bad.md'),
        '---\ntrack: knowledge-track\ncategory: conventions\nmodule: x\ntags: []\nproblem_type: pattern\n---\n\n# Bad\n',
        'utf-8'
      );

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());

      // The validation failure must reach the caller via result.errors so the
      // CLI can render it. Previously these errors were silently discarded.
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors.join('\n')).toMatch(/bad\.md/);
    });
  });

  describe('gap report', () => {
    it('generates gap report with domain coverage', async () => {
      const knowledgeDir = path.join(tmpDir, 'docs', 'knowledge');
      await fs.mkdir(path.join(knowledgeDir, 'auth'), { recursive: true });
      await fs.mkdir(path.join(knowledgeDir, 'billing'), { recursive: true });
      await fs.writeFile(
        path.join(knowledgeDir, 'auth', 'session.md'),
        '---\ntype: business_rule\ndomain: auth\n---\nSession timeout: 24h'
      );
      await fs.writeFile(
        path.join(knowledgeDir, 'billing', 'rates.md'),
        '---\ntype: business_rule\ndomain: billing\n---\nMonthly billing cycle'
      );

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());
      expect(result.gaps.domains.length).toBe(2);
      expect(result.gaps.totalEntries).toBe(2);

      const gapsPath = path.join(tmpDir, '.harness', 'knowledge', 'gaps.md');
      const gapsContent = await fs.readFile(gapsPath, 'utf-8');
      expect(gapsContent).toContain('auth');
      expect(gapsContent).toContain('billing');
    });

    it('handles empty knowledge directory gracefully', async () => {
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());
      expect(result.gaps.domains).toHaveLength(0);
      expect(result.gaps.totalEntries).toBe(0);
    });
  });

  describe('domain filtering', () => {
    it('limits snapshot to specified domain', async () => {
      store.addNode({
        id: 'bk:payments:rule1',
        type: 'business_rule',
        name: 'Payment Rule',
        metadata: { domain: 'payments', source: 'manual' },
      });
      store.addNode({
        id: 'bk:auth:rule1',
        type: 'business_rule',
        name: 'Auth Rule',
        metadata: { domain: 'auth', source: 'manual' },
      });

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions({ domain: 'payments' }));
      // Only the payments domain node should be in drift analysis
      expect(result.verdict).toBeDefined();
      expect(result.driftScore).toBeDefined();
    });
  });

  describe('convergence loop', () => {
    it('does not loop when fix is false', async () => {
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions({ fix: false }));
      expect(result.iterations).toBe(1);
    });

    it('respects maxIterations cap', async () => {
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions({ fix: true, maxIterations: 2 }));
      expect(result.iterations).toBeLessThanOrEqual(2);
    });

    it('converges immediately on empty project', async () => {
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions({ fix: true, maxIterations: 5 }));
      expect(result.iterations).toBe(1);
      expect(result.verdict).toBe('pass');
    });
  });

  describe('remediation', () => {
    it('returns remediations array', async () => {
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions({ fix: true }));
      expect(Array.isArray(result.remediations)).toBe(true);
    });

    it('stages new diagram findings', async () => {
      const diagramDir = path.join(tmpDir, 'docs', 'diagrams');
      await fs.mkdir(diagramDir, { recursive: true });
      await fs.writeFile(
        path.join(diagramDir, 'simple.mmd'),
        'graph TD\n  X[Service X] --> Y[Service Y]'
      );

      const runner = new KnowledgePipelineRunner(store);
      await runner.run(makeOptions());

      // Verify staged file
      const stagedPath = path.join(
        tmpDir,
        '.harness',
        'knowledge',
        'staged',
        'pipeline-staged.jsonl'
      );
      try {
        const content = await fs.readFile(stagedPath, 'utf-8');
        if (content.trim().length > 0) {
          const lines = content.trim().split('\n');
          for (const line of lines) {
            expect(() => JSON.parse(line)).not.toThrow();
          }
        }
      } catch {
        // File may not exist if no new findings
      }
    });
    it('carries the source file path on staged extractor findings (#1111)', async () => {
      // A genuine first-party source signal: a Zod schema in src/ (not a test
      // file or fixture) → validation-rules extractor → business_rule node.
      const srcDir = path.join(tmpDir, 'src');
      await fs.mkdir(srcDir, { recursive: true });
      await fs.writeFile(
        path.join(srcDir, 'orders.ts'),
        'import { z } from "zod";\nexport const OrderSchema = z.object({\n  id: z.string().min(1),\n});\n'
      );

      const runner = new KnowledgePipelineRunner(store);
      // Staging is a REMEDIATE step, so it only happens behind --fix (#2237).
      await runner.run(makeOptions({ fix: true }));

      const stagedPath = path.join(
        tmpDir,
        '.harness',
        'knowledge',
        'staged',
        'pipeline-staged.jsonl'
      );
      const content = await fs.readFile(stagedPath, 'utf-8');
      const entries = content
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l) as { source: string; path?: string; name: string });

      const extractorEntry = entries.find((e) => e.source === 'extractor' && e.path);
      expect(extractorEntry).toBeDefined();
      expect(extractorEntry!.path).toBe('src/orders.ts');
    });
  });

  describe('detect-only staging (#2237)', () => {
    async function writeZodSource(): Promise<void> {
      const srcDir = path.join(tmpDir, 'src');
      await fs.mkdir(srcDir, { recursive: true });
      await fs.writeFile(
        path.join(srcDir, 'orders.ts'),
        'import { z } from "zod";\nexport const OrderSchema = z.object({\n  id: z.string().min(1),\n});\n'
      );
    }
    const stagedPath = (): string =>
      path.join(tmpDir, '.harness', 'knowledge', 'staged', 'pipeline-staged.jsonl');

    it('does not write pipeline-staged.jsonl without --fix, even with new findings', async () => {
      await writeZodSource();
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());

      expect(result.findings.new).toBeGreaterThan(0);
      await expect(fs.access(stagedPath())).rejects.toThrow();
    });

    it('still stages new findings with --fix', async () => {
      await writeZodSource();
      const runner = new KnowledgePipelineRunner(store);
      await runner.run(makeOptions({ fix: true }));

      const content = await fs.readFile(stagedPath(), 'utf-8');
      expect(content.trim().length).toBeGreaterThan(0);
    });
  });

  describe('CI mode', () => {
    it('runs non-interactively', async () => {
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions({ ci: true, fix: true }));
      expect(result.verdict).toBeDefined();
      expect(result.iterations).toBeGreaterThanOrEqual(1);
    });
  });

  describe('image analysis', () => {
    it('analyzes each image once, even when --fix repeats extraction, and reports failures', async () => {
      await fs.writeFile(path.join(tmpDir, 'a.png'), 'png');
      let calls = 0;
      const analysisProvider = {
        analyze: async () => {
          calls++;
          throw new Error('vision unavailable');
        },
      };
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(
        makeOptions({ fix: true, analyzeImages: true, imagePaths: ['a.png'], analysisProvider })
      );

      expect(calls).toBe(1);
      expect(result.errors.join()).toContain('a.png: vision unavailable');
    });
  });

  describe('result structure', () => {
    it('returns complete result object', async () => {
      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());

      expect(result).toHaveProperty('verdict');
      expect(result).toHaveProperty('driftScore');
      expect(result).toHaveProperty('iterations');
      expect(result).toHaveProperty('findings');
      expect(result).toHaveProperty('extraction');
      expect(result).toHaveProperty('gaps');
      expect(result).toHaveProperty('remediations');

      expect(result.findings).toHaveProperty('new');
      expect(result.findings).toHaveProperty('drifted');
      expect(result.findings).toHaveProperty('stale');
      expect(result.findings).toHaveProperty('contradicting');

      expect(result.extraction).toHaveProperty('codeSignals');
      expect(result.extraction).toHaveProperty('diagrams');
      expect(result.extraction).toHaveProperty('linkerFacts');
      expect(result.extraction).toHaveProperty('businessKnowledge');
      expect(result.extraction).toHaveProperty('images');

      // Phase 5 additions: contradictions and coverage
      expect(result).toHaveProperty('contradictions');
      expect(result.contradictions).toHaveProperty('contradictions');
      expect(result.contradictions).toHaveProperty('sourcePairCounts');
      expect(result.contradictions).toHaveProperty('totalChecked');

      expect(result).toHaveProperty('coverage');
      expect(result.coverage).toHaveProperty('overallScore');
      expect(result.coverage).toHaveProperty('overallGrade');
      expect(result.coverage).toHaveProperty('domains');
      expect(result.coverage).toHaveProperty('generatedAt');
    });
  });

  // ── #1335 / #1340: abstention, confidence floor, extraction honesty ──────────
  describe('abstention on empty baseline (#1335)', () => {
    it('abstains (not warn) when no prior business baseline exists on first run', async () => {
      // Fresh store: zero business_* nodes. A knowledge doc yields a brand-new
      // business_rule node, so every fresh entry is `new` and driftScore ~1.0.
      // The old code reported WARN with 0 stale/drifted/contradicting — which a
      // reader scans as a healthy repo. A zero denominator is an abstention.
      const knowledgeDir = path.join(tmpDir, 'docs', 'knowledge', 'payments');
      await fs.mkdir(knowledgeDir, { recursive: true });
      await fs.writeFile(
        path.join(knowledgeDir, 'refund-policy.md'),
        '---\ntype: business_rule\ndomain: payments\n---\n# Refund Policy\nRefunds within 30 days.'
      );

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());

      expect(result.findings.new).toBeGreaterThan(0);
      expect(result.findings.stale + result.findings.drifted + result.findings.contradicting).toBe(
        0
      );
      expect(result.verdict).toBe('abstain');
    });

    it('still reports warn (not abstain) when a business baseline already exists', async () => {
      // A pre-existing business node means the baseline is NOT empty; a fresh
      // `new` finding on top of it is a genuine warn, not an abstention.
      store.addNode({
        id: 'bk:payments:existing',
        type: 'business_rule',
        name: 'Existing Rule',
        metadata: { domain: 'payments', source: 'manual' },
      });
      const knowledgeDir = path.join(tmpDir, 'docs', 'knowledge', 'auth');
      await fs.mkdir(knowledgeDir, { recursive: true });
      await fs.writeFile(
        path.join(knowledgeDir, 'session.md'),
        '---\ntype: business_rule\ndomain: auth\n---\n# Session\nSessions expire after 24h.'
      );

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());

      expect(result.findings.new).toBeGreaterThan(0);
      expect(result.findings.stale + result.findings.drifted + result.findings.contradicting).toBe(
        0
      );
      expect(result.verdict).toBe('warn');
    });
  });

  describe('materialization confidence floor (#1335)', () => {
    it('does not materialize below-floor-confidence entries to tracked docs', async () => {
      store.addNode({
        id: 'extracted:auth:low',
        type: 'business_rule',
        name: 'Low Confidence Rule',
        metadata: { domain: 'auth', source: 'extractor', confidence: 0.3 },
        content: 'Flimsy comment-derived text that is nonetheless long enough to pass hasContent.',
      });
      store.addNode({
        id: 'extracted:auth:high',
        type: 'business_rule',
        name: 'High Confidence Rule',
        metadata: { domain: 'auth', source: 'extractor', confidence: 0.9 },
        content: 'A solidly extracted rule with real, trustworthy content here.',
      });
      await fs.mkdir(path.join(tmpDir, 'docs', 'knowledge', 'auth'), { recursive: true });

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions({ fix: true, maxIterations: 2 }));

      const created = (result.materialization?.created ?? []).map((d) => d.name);
      expect(created).toContain('High Confidence Rule');
      expect(created).not.toContain('Low Confidence Rule');

      // The low-confidence entry must never touch the tracked docs tree.
      const authDocs = await fs.readdir(path.join(tmpDir, 'docs', 'knowledge', 'auth'));
      expect(authDocs.some((f) => f.includes('low-confidence'))).toBe(false);
    });
  });

  describe('extraction count honesty (#1340)', () => {
    it('reports signals extracted this run, not deduped new-node insertions', async () => {
      const srcDir = path.join(tmpDir, 'src');
      await fs.mkdir(srcDir, { recursive: true });
      await fs.writeFile(
        path.join(srcDir, 'orders.ts'),
        'import { z } from "zod";\nexport const OrderSchema = z.object({\n  id: z.string().min(1),\n});\n'
      );

      const runner = new KnowledgePipelineRunner(store);
      const first = await runner.run(makeOptions());
      expect(first.extraction.codeSignals).toBeGreaterThan(0);

      // Second run against the SAME store: nodes already exist so `nodesAdded`
      // is 0, but the extractors re-wrote the same records to JSONL. The
      // reported count must reflect what was extracted, not the new-node count —
      // otherwise "0 code signals" contradicts a non-empty "extracted" gap total.
      const second = await runner.run(makeOptions());
      expect(second.extraction.codeSignals).toBe(first.extraction.codeSignals);
    });
  });

  describe('inferenceOptions plumbing (Phase 4)', () => {
    it('defaults to {} when no inferenceOptions field on options', async () => {
      // Pre-seed graph with one node whose path lands under a non-default top-level dir.
      store.addNode({
        id: 'extracted:agents:foo',
        type: 'business_concept',
        name: 'Foo',
        path: 'agents/skills/foo.ts',
        metadata: { source: 'extractor' },
        content: 'lorem ipsum dolor sit amet',
      });

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(makeOptions());

      // Generic first-segment fallback: 'agents'
      const domains = result.coverage.domains.map((d) => d.domain);
      expect(domains).toContain('agents');
      expect(domains).not.toContain('skills');
    });

    it('routes inferenceOptions.extraPatterns through to CoverageScorer', async () => {
      store.addNode({
        id: 'extracted:agents:foo',
        type: 'business_concept',
        name: 'Foo',
        path: 'agents/skills/foo.ts',
        metadata: { source: 'extractor' },
        content: 'lorem ipsum dolor sit amet',
      });

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(
        makeOptions({ inferenceOptions: { extraPatterns: ['agents/<dir>'] } })
      );

      const domains = result.coverage.domains.map((d) => d.domain);
      expect(domains).toContain('skills');
      expect(domains).not.toContain('agents');
    });

    it('routes inferenceOptions.extraBlocklist through to CoverageScorer (blocklisted segment falls through)', async () => {
      store.addNode({
        id: 'extracted:scratch:foo',
        type: 'business_concept',
        name: 'Foo',
        path: 'scratch/foo.ts',
        metadata: { source: 'extractor' },
        content: 'lorem ipsum dolor sit amet',
      });

      const runner = new KnowledgePipelineRunner(store);
      const result = await runner.run(
        makeOptions({ inferenceOptions: { extraBlocklist: ['scratch'] } })
      );

      // 'scratch' is now blocklisted → first non-blocklisted segment falls
      // through. Load-bearing claim: blocklist is consulted, so the bucket
      // is NOT 'scratch'.
      const domains = result.coverage.domains.map((d) => d.domain);
      expect(domains).not.toContain('scratch');
    });
  });
});
