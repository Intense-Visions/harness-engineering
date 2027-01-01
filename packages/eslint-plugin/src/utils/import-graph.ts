// src/utils/import-graph.ts
//
// The runtime import graph behind `no-circular-deps`, read from disk on demand.
//
// The graph is a function of the files on disk only: linted files never write
// into it, so a result does not depend on lint order, on worker split or on
// which files are linted. An import is on a cycle exactly when its target can
// reach the importing file, so strongly connected components (computed once per
// snapshot) answer the question without one search per import.
import { createRequire, isBuiltin } from 'node:module';
import * as path from 'node:path';
import type * as ts from 'typescript';
import { isFile, readText, realPath, SOURCE_EXTS, statFile } from './source-files';
import {
  clearWorkspaceCache,
  findWorkspaceRoots,
  resolveWorkspaceImport,
} from './workspace-packages';

/** How long a snapshot of the disk is trusted. An editor keeps one process for hours. */
const SNAPSHOT_TTL_MS = 5_000;

/**
 * A snapshot also lives at least this many times as long as the work spent on
 * it, so rebuilding takes at most about a tenth of a lint. With a fixed lifetime,
 * a graph that takes longer than that to read is rebuilt for every import.
 */
const LIFETIME_PER_WORK = 10;

/**
 * A larger file counts as having no imports: reading it can exhaust the memory of
 * the lint. Far above any file written by hand.
 */
const MAX_SOURCE_BYTES = 10 * 1024 * 1024;

/** The TypeScript sources a JavaScript extension in a specifier can stand for. */
const TS_TWINS: Record<string, string[]> = {
  '.js': ['.ts', '.tsx'],
  '.jsx': ['.tsx', '.ts'],
  '.mjs': ['.mts'],
  '.cjs': ['.cts'],
};

/** A specifier that names a directory: `.`, `..`, `./x/`, `../..`. */
const DIRECTORY_SPECIFIER = /(?:^|\/)\.{0,2}$/;

interface ParsedFile {
  mtimeMs: number;
  size: number;
  specifiers: string[];
}

interface Snapshot {
  createdAt: number;
  /** Time spent reading and searching this snapshot so far. */
  workMs: number;
  edges: Map<string, string[]>;
  /** Found path to real path, see {@link realPath}. */
  realPaths: Map<string, string>;
  /** File to the id of its strongly connected component, set once that component is final. */
  components: Map<string, number>;
}

const parseCache = new Map<string, ParsedFile>();
let snapshot: Snapshot | null = null;
let typescript: typeof ts | null = null;

/** Forget everything read so far (for testing). */
export function clearImportGraph(): void {
  parseCache.clear();
  snapshot = null;
}

function loadTypeScript(): typeof ts {
  if (typescript) return typescript;
  try {
    typescript = createRequire(import.meta.url)('typescript') as typeof ts;
  } catch (cause) {
    throw new Error(
      '@harness-engineering/no-circular-deps reads imports with the "typescript" package, ' +
        'which could not be loaded. Install typescript next to @harness-engineering/eslint-plugin.',
      { cause }
    );
  }
  return typescript;
}

function relativeCandidates(specifier: string, fromFile: string): string[] {
  const base = path.resolve(path.dirname(fromFile), specifier);
  const indexFiles = SOURCE_EXTS.map((ext) => path.join(base, `index${ext}`));
  if (DIRECTORY_SPECIFIER.test(specifier)) return indexFiles;

  const ext = path.extname(base);
  const stem = base.slice(0, base.length - ext.length);
  return [
    ...(TS_TWINS[ext] ?? []).map((twin) => stem + twin),
    ...(SOURCE_EXTS.includes(ext) ? [base] : []),
    ...(ext === '.js' ? [`${stem}.jsx`] : []),
    ...SOURCE_EXTS.map((sourceExt) => base + sourceExt),
    ...indexFiles,
  ];
}

function findTarget(specifier: string, fromFile: string): string | null {
  if (specifier.startsWith('.')) {
    return relativeCandidates(specifier, fromFile).find(isFile) ?? null;
  }
  if (isBuiltin(specifier)) return null; // wins over a package of the same name
  for (const root of findWorkspaceRoots(fromFile)) {
    const found = resolveWorkspaceImport(specifier, root);
    if (found) return found;
  }
  return null;
}

/** `resolveImport` without the expiry check, which would replace a graph being built. */
function resolveInSnapshot(
  { realPaths }: Snapshot,
  specifier: string,
  fromFile: string
): string | null {
  const found = findTarget(specifier, fromFile);
  if (!found) return null;
  const known = realPaths.get(found);
  if (known) return known;
  const real = realPath(found);
  realPaths.set(found, real);
  return real;
}

/** Whether the file is JavaScript: run as written, it loads the module of an empty list. */
export function isJavaScript(filePath: string): boolean {
  return /\.[cm]?jsx?$/.test(filePath);
}

/** Whether the file only declares types, so that nothing it imports is loaded. */
export function isDeclarationFile(filePath: string): boolean {
  return /\.d\.[cm]?ts$/.test(filePath);
}

// A list that is empty, or where every name is marked `type`, counts as erased.
// That is not so with `verbatimModuleSyntax`; see `isErasedImport` in the rule.
function hasRuntimeName(names: readonly { isTypeOnly: boolean }[], isJs: boolean): boolean {
  return names.length === 0 ? isJs : names.some((name) => !name.isTypeOnly);
}

function hasRuntimeImport(clause: ts.ImportClause | undefined, isJs: boolean): boolean {
  if (!clause) return true; // import './x'
  if (clause.isTypeOnly) return false;
  const bindings = clause.namedBindings;
  if (clause.name || !bindings || !('elements' in bindings)) return true;
  return hasRuntimeName(bindings.elements, isJs);
}

function hasRuntimeExport(node: ts.ExportDeclaration, isJs: boolean): boolean {
  if (node.isTypeOnly) return false;
  const clause = node.exportClause;
  if (!clause || !('elements' in clause)) return true; // export * / export * as ns
  return hasRuntimeName(clause.elements, isJs);
}

/** Whether the import or export is gone from the compiled file. */
function isErased(tsc: typeof ts, node: ts.Statement, isJs: boolean): boolean {
  if (tsc.isImportDeclaration(node)) return !hasRuntimeImport(node.importClause, isJs);
  if (tsc.isExportDeclaration(node)) return !hasRuntimeExport(node, isJs);
  return tsc.isImportEqualsDeclaration(node) && node.isTypeOnly;
}

/** The module a statement names, or `null`. */
function specifierOf(tsc: typeof ts, node: ts.Statement): string | null {
  let source: ts.Expression | undefined;
  if (tsc.isImportDeclaration(node) || tsc.isExportDeclaration(node)) {
    source = node.moduleSpecifier;
  } else if (tsc.isImportEqualsDeclaration(node)) {
    const reference = node.moduleReference;
    if (tsc.isExternalModuleReference(reference)) source = reference.expression;
  }
  return source && tsc.isStringLiteral(source) ? source.text : null;
}

/** Parse a file; `null` when it is nested too deeply for the parser's call stack. */
function parseSource(tsc: typeof ts, filePath: string, text: string): ts.SourceFile | null {
  // Imports need no JSDoc, and its scanner never returns from `/** @param x-*/`.
  // Typed as always there, but missing before TypeScript 5.3.
  const jsDocModes = tsc.JSDocParsingMode as typeof ts.JSDocParsingMode | undefined;
  const options: ts.CreateSourceFileOptions = {
    languageVersion: tsc.ScriptTarget.Latest,
    ...(jsDocModes && { jsDocParsingMode: jsDocModes.ParseNone }),
  };
  try {
    return tsc.createSourceFile(filePath, text, options);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    // The parser is shared with ESLint and clears its state only after a whole parse.
    tsc.createSourceFile('empty.ts', '', tsc.ScriptTarget.Latest);
    return null;
  }
}

function parseSpecifiers(filePath: string, text: string): string[] {
  const tsc = loadTypeScript(); // outside any catch: without it the lint must fail
  const sourceFile = parseSource(tsc, filePath, text);
  if (!sourceFile) return [];
  const specifiers = new Set<string>();
  for (const statement of sourceFile.statements) {
    if (isErased(tsc, statement, isJavaScript(filePath))) continue;
    const specifier = specifierOf(tsc, statement);
    // A copy: the specifier is a slice that would keep the whole text in memory.
    if (specifier !== null) specifiers.add(Buffer.from(specifier).toString());
  }
  return [...specifiers];
}

/** Runtime specifiers of a file on disk; none when it is too large, or cannot be read or parsed. */
function readSpecifiers(filePath: string): string[] {
  const stat = isDeclarationFile(filePath) ? null : statFile(filePath);
  if (!stat || stat.size > MAX_SOURCE_BYTES) return [];
  const cached = parseCache.get(filePath);
  if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) {
    return cached.specifiers;
  }
  const text = readText(filePath);
  if (text === null) return [];
  const specifiers = parseSpecifiers(filePath, text);
  parseCache.set(filePath, { mtimeMs: stat.mtimeMs, size: stat.size, specifiers });
  return specifiers;
}

function isExpired({ createdAt, workMs }: Snapshot, now: number): boolean {
  return now - createdAt >= Math.max(SNAPSHOT_TTL_MS, LIFETIME_PER_WORK * workMs);
}

/** Run `use` on the current snapshot, or on a new one if that has expired, and time it. */
function withSnapshot<T>(use: (graph: Snapshot) => T): T {
  const startedAt = Date.now();
  if (!snapshot || isExpired(snapshot, startedAt)) {
    snapshot = {
      createdAt: startedAt,
      workMs: 0,
      edges: new Map(),
      realPaths: new Map(),
      components: new Map(),
    };
    clearWorkspaceCache(); // package resolutions, misses included, are as old as the graph
  }
  const graph = snapshot;
  try {
    return use(graph);
  } finally {
    graph.workMs += Date.now() - startedAt;
  }
}

function edgesOf(graph: Snapshot, filePath: string): string[] {
  const known = graph.edges.get(filePath);
  if (known) return known;
  const targets = new Set<string>();
  for (const specifier of readSpecifiers(filePath)) {
    const target = resolveInSnapshot(graph, specifier, filePath);
    if (target) targets.add(target);
  }
  const edges = [...targets];
  graph.edges.set(filePath, edges);
  return edges;
}

interface Frame {
  file: string;
  index: number;
  low: number;
  next: number;
}

/**
 * Tarjan's algorithm from `start`, with an explicit stack so a long import chain
 * cannot overflow the call stack. A component is closed only after everything it
 * reaches has been read, so its id is final and later calls reuse it.
 */
function closeComponents(graph: Snapshot, start: string): void {
  if (graph.components.has(start)) return;
  const indexes = new Map<string, number>();
  const open: string[] = [];
  const frames: Frame[] = [];

  const enter = (file: string): void => {
    const index = indexes.size;
    indexes.set(file, index);
    open.push(file);
    frames.push({ file, index, low: index, next: 0 });
  };

  enter(start);
  while (frames.length > 0) {
    const frame = frames[frames.length - 1]!;
    const target = edgesOf(graph, frame.file)[frame.next++];
    if (target !== undefined) {
      if (graph.components.has(target)) continue; // closed: cannot reach back here
      const seen = indexes.get(target);
      if (seen === undefined) enter(target);
      else frame.low = Math.min(frame.low, seen);
      continue;
    }
    frames.pop();
    const parent = frames[frames.length - 1];
    if (parent) parent.low = Math.min(parent.low, frame.low);
    if (frame.low === frame.index) {
      const id = graph.components.size;
      for (const member of open.splice(open.lastIndexOf(frame.file)))
        graph.components.set(member, id);
    }
  }
}

/**
 * Shortest import path `[from, …, to]` by breadth-first search, or `null`. When both
 * are in one component the path is too, so nothing outside it is searched.
 */
function shortestPath(graph: Snapshot, from: string, to: string): string[] | null {
  const { components } = graph;
  const component = components.get(to);
  const withinComponent = components.get(from) === component;
  const cameFrom = new Map<string, string | null>([[from, null]]);
  for (const file of cameFrom.keys()) {
    if (file === to) {
      const steps: string[] = [];
      for (let step: string | null = to; step !== null; step = cameFrom.get(step) ?? null) {
        steps.unshift(step);
      }
      return steps;
    }
    for (const target of edgesOf(graph, file)) {
      if (cameFrom.has(target)) continue;
      if (withinComponent && components.get(target) !== component) continue;
      cameFrom.set(target, file);
    }
  }
  return null;
}

/**
 * Resolve an import to the {@link realPath} of a source file, or `null` when it
 * names no TypeScript or JavaScript file of this project.
 */
export function resolveImport(specifier: string, fromFile: string): string | null {
  return withSnapshot((graph) => resolveInSnapshot(graph, specifier, fromFile));
}

/**
 * The cycle an import `fromFile -> toFile` closes, as `[from, to, …, from]`, or
 * `null`. Both paths must come from {@link realPath}. `fromFile` may import
 * `toFile` only in an unsaved buffer; everything else is read from disk.
 */
export function findImportCycle(fromFile: string, toFile: string): string[] | null {
  if (fromFile === toFile) return [fromFile, fromFile];
  return withSnapshot((graph) => {
    closeComponents(graph, fromFile);
    const sameComponent = graph.components.get(fromFile) === graph.components.get(toFile);
    // An import that is on disk but leaves the component cannot lead back.
    if (!sameComponent && edgesOf(graph, fromFile).includes(toFile)) return null;
    const back = shortestPath(graph, toFile, fromFile);
    return back ? [fromFile, ...back] : null;
  });
}
