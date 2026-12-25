#!/usr/bin/env node

/**
 * Auto-generate the barrel export file for @harness-engineering/core.
 *
 * Scans packages/core/src/ for directories with index.ts and generates
 * `export * from './{dir}'` for each. Selective (non-star) exports are
 * declared inline below — they are few enough to maintain here and are
 * verified by TypeScript compilation.
 *
 * It also maintains packages/core/public-symbols.txt — the barrel's resolved
 * export NAMES — because a barrel built from `export *` lines can stay
 * byte-identical while the public surface behind it changes (#2473 §3). `--check`
 * fails on either a stale barrel or a symbol set that differs from the manifest.
 *
 * Usage:
 *   node scripts/generate-core-barrel.mjs           # generate barrel + manifest
 *   node scripts/generate-core-barrel.mjs --check   # verify both are fresh (CI, pre-push)
 */

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import {
  computePublicSymbols,
  diffSymbols,
  parseManifest,
  renderManifest,
} from './lib/core-public-symbols.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CORE_SRC = join(ROOT, 'packages', 'core', 'src');
const OUTPUT = join(CORE_SRC, 'index.ts');
const SYMBOL_MANIFEST = join(ROOT, 'packages', 'core', 'public-symbols.txt');
const HEADER = '// AUTO-GENERATED — do not edit. Run `pnpm run generate:barrels` to regenerate.\n';

// ---------------------------------------------------------------------------
// Selective exports — modules that intentionally avoid `export *`
// ---------------------------------------------------------------------------

/**
 * Modules listed here get custom export blocks instead of `export *`.
 * Each key is a directory name under core/src/. Any directory listed here
 * is excluded from auto-discovery.
 */
const SELECTIVE_EXPORTS = {
  shared: [
    {
      comment:
        'Error types and helper functions for standardized error handling across the toolkit.',
      lines: [
        "export type {\n  BaseError,\n  ValidationError,\n  ContextError,\n  ConstraintError,\n  EntropyError,\n  FeedbackError,\n} from './shared/errors';",
        "export { createError } from './shared/errors';",
        '',
        '/**\n * Language parsers and AST utilities.\n */',
        "export { TypeScriptParser } from './shared/parsers';",
        "export type {\n  LanguageParser,\n  AST,\n  Import,\n  Export,\n  ParseError,\n  HealthCheckResult,\n} from './shared/parsers';",
        "export { createParseError } from './shared/parsers';",
        '',
        '/**\n * WHATWG bad-ports list and helpers for refusing to bind unreachable ports.\n */',
        "export { WHATWG_BAD_PORTS, isBadPort, assertPortUsable } from './shared/port';",
        '',
        "/**\n * Shared filesystem discovery constant — the default skip-dir ignore set\n * (node_modules, dist, .git, etc.) applied by core's findFiles. Exported so\n * the CLI findFiles helper can apply the same defaults (issue #1188).\n */",
        "export { DEFAULT_FIND_FILES_IGNORE } from './shared/fs-utils';",
      ],
    },
  ],

  blueprint: [
    {
      comment: 'Blueprint module for scanning projects and generating codebase blueprints.',
      lines: [
        "export * from './blueprint/types';",
        "export { ProjectScanner } from './blueprint/scanner';",
        "export { BlueprintGenerator } from './blueprint/generator';",
        "export * from './blueprint/impact-lab-generator';",
      ],
    },
  ],

  'validation/branch': [
    {
      comment: 'Branch name validation.',
      lines: [
        "export { validateBranchName } from './validation/branch';",
        "export type { BranchingConfig, BranchValidationResult } from './validation/branch';",
      ],
    },
  ],

  // `craft` is SELECTIVE, not a star export, for a hard reason: `harness-strength`
  // already exports a DIFFERENT `Tier` through this barrel, and a second `export *`
  // source for that name is TS2308 ("has already exported a member named 'Tier'"),
  // which fails the core typecheck outright. `Impact` and `Confidence` are free
  // (verified against dist/index.d.ts) and keep their plain names. Being a
  // SELECTIVE_EXPORTS key also puts `craft` in SKIP_DIRS, so the directory needs no
  // index.ts of its own.
  craft: [
    {
      comment:
        'Craft axes — the canonical 3-axis craft vocabulary (ADR 0019), relocated from cli so core/fleet/clumping can read it without a cli dependency. `Tier` is exported as `CraftTier` to avoid a TS2308 collision with harness-strength Tier.',
      lines: [
        "export type { Impact, Confidence } from './craft/axes';",
        "export type { Tier as CraftTier } from './craft/axes';",
      ],
    },
  ],

  'update-checker': [
    {
      comment: 'Update checker utilities for checking for new versions of the toolkit.',
      lines: [
        "export {\n  isUpdateCheckEnabled,\n  shouldRunCheck,\n  readCheckState,\n  invalidateCheckState,\n  spawnBackgroundCheck,\n  getUpdateNotification,\n  backgroundChildCwd,\n} from './update-checker';",
        "export type { UpdateCheckState } from './update-checker';",
      ],
    },
  ],

  adoption: [
    {
      comment: 'Adoption telemetry module for tracking and aggregating skill invocations.',
      lines: [
        "export {\n  readAdoptionRecords,\n  aggregateBySkill,\n  topSkills,\n  aggregateByDay as aggregateAdoptionByDay,\n  type DailyAdoption,\n} from './adoption';",
        "export {\n  getCatalogRetrospectiveReport,\n  renderRetrospectiveMarkdown,\n  isAbandonedMidWorkflow,\n  type RetrospectiveOptions,\n  type RetrospectiveReport,\n  type RetrospectiveCoverage,\n  type SkillRetroStat,\n} from './adoption';",
      ],
    },
  ],

  telemetry: [
    {
      comment: 'Telemetry module for consent resolution and install identity.',
      lines: [
        "export {\n  resolveConsent,\n  readIdentity,\n  getOrCreateInstallId,\n  collectEvents,\n  send,\n  CacheMetricsRecorder,\n  OTLPExporter,\n  SpanKind,\n} from './telemetry';",
        "export type {\n  CacheMetricsRecorderOptions,\n  OTLPExporterOptions,\n  TraceSpan,\n  SpanAttributes,\n} from './telemetry';",
      ],
    },
  ],

  parallelization: [
    {
      comment:
        'Parallelization planner — builds a task DAG and wave-groups it into a ParallelizationPlan.',
      lines: [
        "export { planParallelization, validatePlanTasks, buildTaskGraph } from './parallelization/plan';",
        "export type {\n  ParallelizationPlan,\n  ParallelizationWave,\n  PlanParallelizationInput,\n  PlanTaskValidation,\n  FiringDecision,\n  WaveSeverity,\n} from './parallelization/plan';",
        "export { forecastOwnershipConflicts, pathsOverlap } from './parallelization/ownership';",
        "export type { OwnershipConflict, OwnershipOverlap } from './parallelization/ownership';",
      ],
    },
  ],
};

/** Directories that don't have their own index.ts and are handled via SELECTIVE_EXPORTS. */
const SKIP_DIRS = new Set(Object.keys(SELECTIVE_EXPORTS));

// ---------------------------------------------------------------------------
// Comment extraction
// ---------------------------------------------------------------------------

/** Maps directory names to human-readable JSDoc descriptions. */
/** Canonical ordering and JSDoc descriptions for all modules. */
const DIR_COMMENTS = {
  validation: 'Validation module for verifying project structure, configuration, and conventions.',
  'validation/branch': 'Branch name validation.',
  context: 'Context module for managing AI agent context and knowledge maps.',
  constraints: 'Constraints module for enforcing architectural boundaries and dependency rules.',
  annotations: 'Annotations module for protected code regions and harness-ignore directives.',
  entropy:
    'Entropy module for detecting and remediating codebase drift, dead code, and complexity.',
  duplication:
    'Duplication module — Type-1/2 whole-unit clone index (normalized token fingerprints) over TS/JS sources; the shared substrate for the duplication entropy detector, code-craft sibling evidence, and idiom epidemiology.',
  performance: 'Performance module for benchmarking and regression detection.',
  feedback: 'Feedback module for agent-driven code review and telemetry.',
  architecture: 'Architecture module for analyzing and visualizing codebase structure.',
  state: 'State management module for tracking project health, learnings, and transitions.',
  workflow: 'Workflow module for executing multi-step tasks and agent chains.',
  pipeline: 'Pipeline module for orchestrating skill execution and turn-based interactions.',
  security: 'Security module for secret detection and vulnerability scanning.',
  ci: 'CI module for integrating with continuous integration systems.',
  review: 'Review pipeline module for automated code review workflows.',
  receipts:
    'Pipeline receipts — typed review receipts, the credential-free gate that recomputes them, the provenance stamp, and the stage-attribution log (shift-left pipeline fidelity).',
  roadmap: 'Roadmap module for parsing, serializing, and syncing project roadmaps.',
  comprehension:
    'Comprehension module — per-module compiled comprehension units (unit model, source-hash provenance, markdown store, IO/provider-injected compiler).',
  fleet:
    'Fleet coordination module — pure cross-run work-claim lease primitives (build/parse/server-clock TTL), per-leaf context-replay budget enforcement (resolve/enforce/format), and the shared spend-envelope decision primitive consulted by both the orchestrator loop and the fleet-command dispatch path, for the -fleet family.',
  craft:
    'Craft axes module — the canonical 3-axis craft vocabulary (ADR 0019) read by the fleet clumping floor.',
  rollback: 'Rollback module — post-ship revert-readiness classification (pure, IO-injected).',
  rework:
    'Rework module — per-surface (file-path) rework-rate metric from local git history, splitting planned (roadmap-linked multi-part delivery) from unplanned (waste) rework. Report-only.',
  interaction: 'Interaction module for managing agent-to-human interactions.',
  blueprint: 'Blueprint module for scanning projects and generating codebase blueprints.',
  'update-checker': 'Update checker utilities for checking for new versions of the toolkit.',
  'code-nav': 'Code navigation module for AST-based exploration (outline, search, unfold).',
  pricing: 'Pricing module for model cost lookup and calculation.',
  usage: 'Usage module for aggregating token usage and cost data.',
  adoption: 'Adoption telemetry module for tracking and aggregating skill invocations.',
  compaction: 'Compaction module for reducing MCP tool response token consumption.',
  'rate-distortion':
    'Rate-distortion context compaction — report-only ablation harness that replays runs with an information class ablated and fits a task-conditioned distortion model (sensitivity matrix) from the measured error/rework delta. The reusable measurement substrate for MDL pruning (#1630); does not wire the live compaction dial (#1633).',
  caching: 'Caching module — stability classification and cache-aware utilities.',
  telemetry: 'Telemetry module for consent resolution and install identity.',
  'telemetry-synthesis':
    'Telemetry-synthesis module — pure composition of the five in-repo telemetry surfaces into one report (#563).',
  skills: 'Skills module — canonical required-section lists for skill validation gates.',
  hooks:
    'Cross-skill lifecycle hooks — resolve/normalize project-declared `skillHooks` and build the hook input-context contract (env/stdin/brief).',
};

// ---------------------------------------------------------------------------
// Discovery
// ---------------------------------------------------------------------------

function discoverStarModules() {
  return readdirSync(CORE_SRC)
    .filter((entry) => {
      if (SKIP_DIRS.has(entry)) return false;
      const full = join(CORE_SRC, entry);
      if (!statSync(full).isDirectory()) return false;
      if (!existsSync(join(full, 'index.ts'))) return false;
      return true;
    })
    .sort();
}

// ---------------------------------------------------------------------------
// Generation
// ---------------------------------------------------------------------------

function generate() {
  const lines = [];

  lines.push(HEADER);
  lines.push('/**');
  lines.push(' * @harness-engineering/core');
  lines.push(' *');
  lines.push(' * Core library for Harness Engineering toolkit.');
  lines.push(' * This library provides the fundamental building blocks for codebase analysis,');
  lines.push(' * validation, entropy management, and agent-driven workflows.');
  lines.push(' */');
  lines.push('');

  // 1. Preamble: re-export @harness-engineering/types
  lines.push('/**');
  lines.push(' * Re-export all fundamental types from the types package.');
  lines.push(' */');
  lines.push("export * from '@harness-engineering/types';");
  lines.push('');

  // 2. Selective: shared/errors + shared/parsers
  if (SELECTIVE_EXPORTS.shared) {
    for (const block of SELECTIVE_EXPORTS.shared) {
      lines.push('/**');
      lines.push(` * ${block.comment}`);
      lines.push(' */');
      lines.push(...block.lines);
      lines.push('');
    }
  }

  // 3. Auto-discovered star exports (alphabetical, interleaved with selective)
  const starModules = discoverStarModules();

  // Merge star modules and selective modules in a readable order.
  // We use the order from DIR_COMMENTS as the canonical order,
  // falling through to alphabetical for unknown modules.
  const allModules = new Set([...starModules, ...Object.keys(SELECTIVE_EXPORTS)]);
  const orderedKeys = Object.keys(DIR_COMMENTS);
  const ordered = [
    ...orderedKeys.filter((k) => allModules.has(k)),
    ...[...allModules].filter((k) => !orderedKeys.includes(k) && k !== 'shared').sort(),
  ];

  for (const mod of ordered) {
    if (mod === 'shared') continue; // already handled above

    if (SELECTIVE_EXPORTS[mod]) {
      for (const block of SELECTIVE_EXPORTS[mod]) {
        lines.push('/**');
        lines.push(` * ${block.comment}`);
        lines.push(' */');
        lines.push(...block.lines);
        lines.push('');
      }
    } else if (starModules.includes(mod)) {
      const comment = DIR_COMMENTS[mod] || `${mod.charAt(0).toUpperCase() + mod.slice(1)} module.`;
      lines.push('/**');
      lines.push(` * ${comment}`);
      lines.push(' */');
      lines.push(`export * from './${mod}';`);
      lines.push('');
    }
  }

  // 4. Epilogue: deprecated VERSION
  lines.push('/**');
  lines.push(' * The current version of the Harness Engineering core library.');
  lines.push(' *');
  lines.push(' * @deprecated Read the CLI version from `@harness-engineering/cli/package.json`');
  lines.push(' * instead. This hardcoded constant drifts from the actual CLI version on each');
  lines.push(' * release. Kept only as a fallback for consumers that cannot resolve the CLI');
  lines.push(' * package at runtime.');
  lines.push(' */');
  lines.push("export { VERSION } from './version';");
  lines.push('');

  return lines.join('\n');
}

// --- Main ---

function currentSymbols() {
  return computePublicSymbols({
    entry: OUTPUT,
    baseUrl: ROOT,
    // Resolve the re-exported types package from SOURCE, never a stale dist.
    paths: { '@harness-engineering/types': ['packages/types/src/index.ts'] },
  });
}

const content = generate();

if (process.argv.includes('--check')) {
  let failed = false;
  if (!existsSync(OUTPUT)) {
    console.error('Core barrel not found. Run: pnpm run generate:barrels');
    process.exit(1);
  }
  const existing = readFileSync(OUTPUT, 'utf-8');
  if (existing !== content) {
    console.error('Core barrel is stale. Run: pnpm run generate:barrels');
    failed = true;
  } else {
    console.log('Core barrel is up to date.');
  }

  const symbols = currentSymbols();
  // An empty surface means resolution failed (no entry, unresolvable re-exports) —
  // never compare against it as if it were a real, clean answer.
  if (symbols.length === 0) {
    console.error('Core public symbols resolved to an EMPTY set — refusing to compare.');
    process.exit(1);
  }
  if (!existsSync(SYMBOL_MANIFEST)) {
    console.error(
      'Core public-symbol manifest (packages/core/public-symbols.txt) not found. Run: pnpm run generate:barrels'
    );
    process.exit(1);
  }
  const { added, removed } = diffSymbols(
    parseManifest(readFileSync(SYMBOL_MANIFEST, 'utf-8')),
    symbols
  );
  if (added.length > 0 || removed.length > 0) {
    console.error(
      `Core public symbols drifted from packages/core/public-symbols.txt ` +
        `(+${added.length} added, -${removed.length} removed). ` +
        'Run: pnpm run generate:barrels and commit the manifest.'
    );
    for (const n of added) console.error(`  + ${n}`);
    for (const n of removed) console.error(`  - ${n}`);
    failed = true;
  } else {
    console.log(`Core public symbols are up to date (${symbols.length} names).`);
  }
  if (failed) process.exit(1);
} else {
  writeFileSync(OUTPUT, content);
  console.log(`Generated ${OUTPUT}`);
  const symbols = currentSymbols();
  writeFileSync(SYMBOL_MANIFEST, renderManifest(symbols));
  console.log(`Generated ${SYMBOL_MANIFEST} (${symbols.length} names)`);
}
