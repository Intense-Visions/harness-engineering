// src/utils/workspace-packages.ts
//
// Workspace-package specifier resolution: maps a bare specifier that names a
// workspace package (`@scope/pkg`, `@scope/pkg/sub`) to a source file inside
// that package. Two rules use it:
//
// - `no-layer-violation`, with its `resolveWorkspacePackages` option on, to check
//   the file against the layer config. `null` means the import is not checked.
// - `no-circular-deps`, always, through `import-graph.ts`, to follow cycles
//   between packages. `null` means an edge is missing from the graph, so a cycle
//   through it is not reported.
//
// Deliberately cheap, synchronous and best-effort (ESLint rules are sync): it
// reads `pnpm-workspace.yaml` (or the root `package.json` `workspaces` field),
// each member's `package.json` name and `exports`, and maps a `dist/`-style
// export target back to `src/`. Anything it cannot resolve returns `null`.
//
// NOTE: this mirrors the async resolver proposed for
// `@harness-engineering/core` (constraints/workspace-packages.ts).
// eslint-plugin does not depend on core today and must stay synchronous, so
// the logic is duplicated here; consolidate once a sync variant lives in core.
import * as fs from 'fs';
import * as path from 'path';
import { minimatch } from 'minimatch';
import { isFile, readText, SOURCE_EXTS } from './source-files';

/** A workspace member, keyed by its `package.json` name. */
export interface WorkspacePackage {
  name: string;
  /** Absolute directory containing the package's `package.json`. */
  dir: string;
  manifest: PackageManifest;
}

interface PackageManifest {
  name?: unknown;
  exports?: unknown;
  main?: unknown;
  module?: unknown;
  source?: unknown;
  workspaces?: unknown;
}

/** Condition keys tried, in order, when an export entry is a conditions object. */
const CONDITION_ORDER = ['source', 'development', 'import', 'default', 'require', 'node', 'types'];
/** Build-output directories whose files are mapped back to `src/`. */
const BUILD_DIRS = ['dist', 'build', 'lib', 'out'];
/** Directories never descended into while expanding workspace globs. */
const SKIP_DIRS = new Set(['node_modules', '.git']);

interface WorkspaceCacheEntry {
  packages: Map<string, WorkspacePackage>;
  resolved: Map<string, string | null>;
}

/**
 * Per-root cache: the workspace map, and the specifier resolutions memoised
 * alongside it. ESLint invokes `create()` once per linted file, so without it the
 * map would be built for every file. It lasts for the process, except that
 * `no-circular-deps` clears it whenever it starts a new import graph.
 */
const workspaceCache = new Map<string, WorkspaceCacheEntry>();

/** Directory to the workspace root above it, cached for the same lifetime. */
const workspaceRootCache = new Map<string, string | null>();

/** Clear the workspace cache (for a new import graph, and for testing). */
export function clearWorkspaceCache(): void {
  workspaceCache.clear();
  workspaceRootCache.clear();
}

function readJson(file: string): PackageManifest | null {
  const text = readText(file);
  if (text === null) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as PackageManifest) : null;
  } catch {
    return null;
  }
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** A line up to its comment: a `#` at the start or after white space. */
function stripComment(line: string): string {
  for (let at = line.indexOf('#'); at !== -1; at = line.indexOf('#', at + 1)) {
    if (at === 0 || /\s/.test(line[at - 1]!)) return line.slice(0, at).trimEnd();
  }
  return line.trimEnd();
}

function unquote(value: string): string {
  const v = value.trim();
  if ((v.startsWith("'") && v.endsWith("'")) || (v.startsWith('"') && v.endsWith('"'))) {
    return v.slice(1, -1);
  }
  return v;
}

/** The items of a flow sequence, `['a/*', 'b']`, which may go on over several lines. */
function flowItems(lines: string[]): string[] {
  const end = lines.findIndex((line) => line.endsWith(']'));
  const text = lines
    .slice(0, end === -1 ? undefined : end + 1)
    .join(' ')
    .trim();
  return text
    .slice(1, end === -1 ? undefined : -1)
    .split(',')
    .map(unquote)
    .filter((item) => item.length > 0);
}

/** The items of a block sequence, one `- 'packages/*'` a line, up to the next key. */
function blockItems(lines: string[]): string[] {
  const end = lines.findIndex((line) => /^[^\s-]/.test(line));
  return lines
    .slice(0, end === -1 ? undefined : end)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('-'))
    .map((line) => unquote(line.slice(1)))
    .filter((item) => item.length > 0);
}

/**
 * Minimal reader for the `packages:` list of `pnpm-workspace.yaml`, as a block or a
 * flow sequence. Avoids a YAML dependency for the one key we need.
 */
export function parsePnpmWorkspacePackages(content: string): string[] {
  const lines = content.split(/\r?\n/).map(stripComment);
  const start = lines.findIndex((line) => /^packages\s*:/.test(line));
  if (start === -1) return [];
  const first = lines[start]!.slice(lines[start]!.indexOf(':') + 1).trim();
  const value = [first, ...lines.slice(start + 1)].filter((line) => line.trim() !== '');
  return value[0]?.trim().startsWith('[') ? flowItems(value) : blockItems(value);
}

/** The workspace member globs: pnpm-workspace.yaml first, then package.json `workspaces`. */
function workspaceGlobs(rootDir: string): string[] {
  const pnpmFile = path.join(rootDir, 'pnpm-workspace.yaml');
  if (fs.existsSync(pnpmFile)) {
    const text = readText(pnpmFile);
    return text === null ? [] : parsePnpmWorkspacePackages(text);
  }
  const root = readJson(path.join(rootDir, 'package.json'));
  const ws = root?.workspaces;
  if (Array.isArray(ws)) return stringArray(ws);
  if (ws && typeof ws === 'object') return stringArray((ws as { packages?: unknown }).packages);
  return [];
}

function isWorkspaceRoot(dir: string): boolean {
  if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) return true;
  return readJson(path.join(dir, 'package.json'))?.workspaces !== undefined;
}

/**
 * The workspace a file belongs to: its nearest ancestor directory with a
 * `pnpm-workspace.yaml`, or a `package.json` with a `workspaces` field.
 */
export function findWorkspaceRoot(filePath: string): string | null {
  const visited: string[] = [];
  let root: string | null = null;
  let dir = path.dirname(path.resolve(filePath));
  for (;;) {
    const cached = workspaceRootCache.get(dir);
    if (cached !== undefined) {
      root = cached;
      break;
    }
    visited.push(dir);
    if (isWorkspaceRoot(dir)) {
      root = dir;
      break;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  for (const seen of visited) workspaceRootCache.set(seen, root);
  return root;
}

function listDirs(dir: string): string[] {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !SKIP_DIRS.has(e.name))
      .map((e) => e.name);
  } catch {
    return [];
  }
}

const joinRel = (rel: string, child: string): string => (rel ? `${rel}/${child}` : child);

/** `rel` plus every directory below it (the `**` segment: zero or more dirs). */
function descendants(rootDir: string, rel: string): string[] {
  const out: string[] = [];
  const stack = [rel];
  while (stack.length > 0) {
    const r = stack.pop()!;
    out.push(r);
    for (const child of listDirs(path.join(rootDir, r))) stack.push(joinRel(r, child));
  }
  return out;
}

/** Apply one glob segment to one root-relative directory. */
function expandSegment(rootDir: string, rel: string, segment: string): string[] {
  if (segment === '**') return descendants(rootDir, rel);
  if (!/[*?[{]/.test(segment)) return [joinRel(rel, segment)];
  return listDirs(path.join(rootDir, rel))
    .filter((child) => minimatch(child, segment))
    .map((child) => joinRel(rel, child));
}

/**
 * Expand a workspace directory glob (e.g. `packages/*`, `apps/**`, `docs`)
 * into root-relative directories, segment by segment.
 */
function expandDirGlob(rootDir: string, glob: string): string[] {
  const segments = glob
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/\/+$/, '')
    .split('/')
    .filter((s) => s.length > 0);
  let current: string[] = [''];
  for (const segment of segments) {
    // A Set: several `**` segments reach the same directory in many ways.
    current = [...new Set(current.flatMap((rel) => expandSegment(rootDir, rel, segment)))];
  }
  return current.filter((r) => r.length > 0);
}

/**
 * Map every workspace package name to its directory and manifest. The root itself
 * is a member too, unless another one has its name. Returns an empty map for a repo that declares no workspace.
 */
export function loadWorkspacePackages(rootDir: string): Map<string, WorkspacePackage> {
  const globs = workspaceGlobs(rootDir);
  const include = globs.filter((g) => !g.startsWith('!'));
  const exclude = globs.filter((g) => g.startsWith('!')).map((g) => g.slice(1).replace(/\/+$/, ''));

  const packages = new Map<string, WorkspacePackage>();
  if (include.length === 0) return packages;
  const add = (dir: string): void => {
    const manifest = readJson(path.join(dir, 'package.json'));
    if (!manifest || typeof manifest.name !== 'string' || packages.has(manifest.name)) return;
    packages.set(manifest.name, { name: manifest.name, dir, manifest });
  };
  for (const pattern of include) {
    const dirs = expandDirGlob(rootDir, pattern)
      .filter((d) => !exclude.some((ex) => minimatch(d, ex)))
      .sort();
    for (const rel of dirs) add(path.join(rootDir, rel));
  }
  add(rootDir);
  return packages;
}

/** Split `@scope/pkg/a/b` into the package name and its `./a/b` subpath. */
export function splitBareSpecifier(specifier: string): { name: string; subpath: string } | null {
  if (specifier.startsWith('.') || specifier.startsWith('/') || specifier.includes(':')) {
    return null;
  }
  const parts = specifier.split('/');
  const nameLength = specifier.startsWith('@') ? 2 : 1;
  if (parts.length < nameLength || parts.slice(0, nameLength).some((p) => p.length === 0)) {
    return null;
  }
  const name = parts.slice(0, nameLength).join('/');
  const rest = parts.slice(nameLength).join('/');
  return { name, subpath: rest ? `./${rest}` : '.' };
}

/** Far deeper than any real `exports` map; keeps a malformed one off the call stack's end. */
const MAX_EXPORTS_DEPTH = 100;

/** The entries an array or a conditions object offers, in the order they are tried. */
function exportChoices(entry: unknown): unknown[] {
  if (Array.isArray(entry)) return entry;
  if (!entry || typeof entry !== 'object') return [];
  const conditions = entry as Record<string, unknown>;
  return CONDITION_ORDER.filter((key) => key in conditions).map((key) => conditions[key]);
}

/** Pick a string target out of an export entry (string, conditions object, or array). */
function exportTarget(entry: unknown, depth = 0): string | null {
  if (typeof entry === 'string') return entry;
  if (depth > MAX_EXPORTS_DEPTH) return null;
  for (const choice of exportChoices(entry)) {
    const target = exportTarget(choice, depth + 1);
    if (target) return target;
  }
  return null;
}

/** The manifest's declared target for a subpath, or null when it declares none. */
function declaredTarget(manifest: PackageManifest, subpath: string): string | null {
  const { exports } = manifest;
  if (exports !== undefined && exports !== null) {
    const isSubpathMap =
      typeof exports === 'object' &&
      !Array.isArray(exports) &&
      Object.keys(exports).some((k) => k.startsWith('.'));
    if (isSubpathMap) return exportTarget((exports as Record<string, unknown>)[subpath]);
    return subpath === '.' ? exportTarget(exports) : null;
  }
  if (subpath !== '.') return subpath;
  for (const field of [manifest.source, manifest.module, manifest.main]) {
    if (typeof field === 'string') return field;
  }
  return null;
}

/** Relative targets to try: the declared one, then its `src/` twin for a build dir. */
function candidateTargets(target: string): string[] {
  const rel = target.replace(/^\.\//, '');
  const candidates = [rel];
  const first = rel.split('/')[0]!;
  if (BUILD_DIRS.includes(first)) candidates.push('src/' + rel.slice(first.length + 1));
  return candidates;
}

/**
 * First existing source file for a package-relative path, trying source
 * extensions and `index` files. Build output (`dist/` etc.) is never source —
 * {@link candidateTargets} supplies its `src/` twin instead.
 */
function firstSourceFile(dir: string, rel: string): string | null {
  if (BUILD_DIRS.includes(rel.split('/')[0]!)) return null;
  const abs = path.join(dir, rel);
  const ext = path.extname(abs);
  let base = abs;
  if (abs.endsWith('.d.ts')) {
    base = abs.slice(0, -'.d.ts'.length);
  } else if (SOURCE_EXTS.includes(ext)) {
    if (isFile(abs)) return abs;
    base = abs.slice(0, -ext.length);
  }
  const candidates = [
    ...SOURCE_EXTS.map((e) => base + e),
    ...SOURCE_EXTS.map((e) => path.join(base, 'index' + e)),
  ];
  return candidates.find(isFile) ?? null;
}

/**
 * Resolve a bare specifier to an absolute source file (forward slashes) inside
 * a workspace package, or `null` when it names no workspace package or no
 * source file is found.
 */
export function resolveWorkspaceSpecifier(
  specifier: string,
  packages: ReadonlyMap<string, WorkspacePackage>
): string | null {
  const split = splitBareSpecifier(specifier);
  if (!split) return null;
  const pkg = packages.get(split.name);
  if (!pkg) return null;

  const targets: string[] = [];
  const declared = declaredTarget(pkg.manifest, split.subpath);
  if (declared) targets.push(...candidateTargets(declared));
  // Conventional fallback: `src/index` for the root, `src/<subpath>` otherwise.
  targets.push(split.subpath === '.' ? 'src/index' : 'src/' + split.subpath.slice(2));

  for (const rel of targets) {
    const found = firstSourceFile(pkg.dir, rel);
    if (found) return found.replace(/\\/g, '/');
  }
  return null;
}

/**
 * Cached entry point used by both rules: resolve `specifier` against the
 * workspace rooted at `rootDir`. The workspace map and each resolution are
 * computed once per root until {@link clearWorkspaceCache} is called.
 */
export function resolveWorkspaceImport(specifier: string, rootDir: string): string | null {
  const key = path.resolve(rootDir);
  let entry = workspaceCache.get(key);
  if (!entry) {
    entry = { packages: loadWorkspacePackages(key), resolved: new Map() };
    workspaceCache.set(key, entry);
  }
  if (entry.resolved.has(specifier)) return entry.resolved.get(specifier)!;
  const result =
    entry.packages.size > 0 ? resolveWorkspaceSpecifier(specifier, entry.packages) : null;
  entry.resolved.set(specifier, result);
  return result;
}
