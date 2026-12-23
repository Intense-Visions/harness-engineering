// packages/cli/src/shared/craft/scope.ts
//
// The two scope checks every craft MCP tool shares (#2625; same defect class
// as #2622 and the umbrella #2084, "reports success without running").
//
// 1. `craftPathError` — the `path` a craft tool is handed must be an existing
//    directory. Before this guard, a nonexistent path discovered zero files
//    and the run reported `findings: []`, the same output as a clean critique.
//    In in-session mode the only reason it errored was the run-state mkdir,
//    and under a writable parent that mkdir CREATED the missing directory.
//
// 2. `withCraftAbstention` — a run over an existing scope that examined zero
//    candidates abstains instead of reporting a clean result. The shape is
//    the one security-craft introduced for the same reason (#2234):
//    `{ reason: 'no-candidate-files', message }`, on the collect output and
//    on `summary` of the run/finalize output. Absent on every run that looked.

import * as fs from 'node:fs';
import * as path from 'node:path';
import { CraftSourceParseError } from './extract/parse-ts.js';

/**
 * Validate a craft tool's `path` input. Returns an error message, or `null`
 * when `path` names an existing directory. Relative paths resolve against the
 * process cwd, the same resolution `sanitizePath` applies downstream.
 */
export function craftPathError(tool: string, inputPath: unknown): string | null {
  if (typeof inputPath !== 'string' || inputPath.length === 0) {
    return `${tool}: \`path\` is required`;
  }
  const resolved = path.resolve(inputPath);
  let stat: fs.Stats;
  try {
    stat = fs.statSync(resolved);
  } catch {
    return (
      `${tool}: path "${inputPath}" does not exist (resolved to ${resolved}). ` +
      'Pass the project root directory; nothing was critiqued.'
    );
  }
  if (!stat.isDirectory()) {
    return (
      `${tool}: path "${inputPath}" is not a directory (resolved to ${resolved}). ` +
      'Pass the project root directory, and scope individual files with `files`; ' +
      'nothing was critiqued.'
    );
  }
  return null;
}

/**
 * Why a craft run's empty result says nothing about the code.
 *
 * `no-candidate-files`: nothing was discovered or passed (#2625).
 * `no-analyzable-files`: candidates existed, but every one was unreadable or
 * unparseable, so none was examined (#2765).
 */
export interface CraftAbstention {
  reason: 'no-candidate-files' | 'no-analyzable-files';
  message: string;
}

/**
 * A candidate file a craft run could not examine: it could not be read, or its
 * extractor could not parse it. The shape security-craft introduced (#1925),
 * shared by every craft collector (#2765). Such a file is never counted as
 * "nothing to report" and never critiqued; the run carries on with the rest.
 */
export interface CraftUnanalyzableFile {
  file: string;
  /** The read or parse error message. */
  reason: string;
}

/** The outcome of reading (and optionally parsing) one candidate file. */
export type CraftFileRead<T> =
  | { ok: true; value: T }
  | { ok: false; unanalyzable: CraftUnanalyzableFile };

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** A filesystem error (ENOENT, EISDIR, EACCES, ...): it carries a string `code`. */
function isFsError(err: unknown): boolean {
  return err instanceof Error && typeof (err as NodeJS.ErrnoException).code === 'string';
}

/**
 * Read one candidate file as UTF-8, keeping "could not look" apart from
 * "nothing found": a filesystem error is returned as an unanalyzable entry,
 * never swallowed into a skip. Anything else is not a property of the file and
 * is rethrown.
 */
export function readCraftFile(file: string): CraftFileRead<string> {
  try {
    return { ok: true, value: fs.readFileSync(file, 'utf-8') };
  } catch (err) {
    if (!isFsError(err)) throw err;
    return {
      ok: false,
      unanalyzable: { file, reason: `could not read ${file}: ${messageOf(err)}` },
    };
  }
}

/**
 * Run a file's extractor, turning a `CraftSourceParseError` (the parser could
 * not build a tree for this file) into an unanalyzable entry for that file
 * alone, so one bad file neither aborts the run nor passes as a file with
 * nothing in it. Any other throw is an extractor bug, not a property of the
 * file, and is rethrown rather than filed as "could not parse".
 */
export async function extractCraftFile<T>(
  file: string,
  extract: () => T | Promise<T>
): Promise<CraftFileRead<T>> {
  try {
    return { ok: true, value: await extract() };
  } catch (err) {
    if (!(err instanceof CraftSourceParseError)) throw err;
    return { ok: false, unanalyzable: { file, reason: err.message } };
  }
}

/** {@link extractCraftFile} for a synchronous extractor. */
export function extractCraftFileSync<T>(file: string, extract: () => T): CraftFileRead<T> {
  try {
    return { ok: true, value: extract() };
  } catch (err) {
    if (!(err instanceof CraftSourceParseError)) throw err;
    return { ok: false, unanalyzable: { file, reason: err.message } };
  }
}

/**
 * Spread into a collect output or a run/finalize `summary`. Yields
 * `{ abstention }` when the run examined zero candidates, or when it had
 * candidates but every one was unanalyzable, and `{ unanalyzable }` whenever
 * any candidate could not be examined. Yields `{}` for a run that examined
 * every candidate.
 *
 * `candidates` is the number of units the run had to examine (discovered, or
 * passed as `files`) — the denominator, not the number that produced findings.
 * `undefined` (a run-state file from before the count existed) never abstains.
 *
 * `opts.sourceFiles` is for a craft whose `candidates` counts examined units
 * that are not all files (copy-craft counts copy items, some from commit
 * subjects and PR descriptions). Such a run abstains as `no-analyzable-files`
 * only when it examined nothing at all (`candidates === 0`) AND every source
 * file was unanalyzable: an unreadable file never hides what the other
 * surfaces did examine.
 *
 * Unanalyzable entries are counted by distinct file, so a file listed twice
 * cannot stand in for a second candidate.
 */
export function withCraftAbstention(
  skill: string,
  candidates: number | undefined,
  unit = 'files',
  unanalyzable: readonly CraftUnanalyzableFile[] = [],
  opts: { sourceFiles?: number | undefined } = {}
): { abstention?: CraftAbstention; unanalyzable?: CraftUnanalyzableFile[] } {
  const distinct = dedupeUnanalyzable(unanalyzable);
  const listed = distinct.length > 0 ? { unanalyzable: distinct } : {};
  const nonFileSurfaces = 'sourceFiles' in opts;
  const candidateFiles = nonFileSurfaces ? opts.sourceFiles : candidates;
  const examinedNothingElse = !nonFileSurfaces || candidates === 0;
  if (
    examinedNothingElse &&
    candidateFiles !== undefined &&
    candidateFiles > 0 &&
    distinct.length >= candidateFiles
  ) {
    return {
      ...listed,
      abstention: {
        reason: 'no-analyzable-files',
        message:
          `${skill} could not examine any of its ${candidateFiles} candidate files: each was ` +
          'unreadable or could not be parsed (see `unanalyzable`). This is an abstention, not a ' +
          'clean result.',
      },
    };
  }
  if (candidates !== 0) return listed;
  return {
    ...listed,
    abstention: {
      reason: 'no-candidate-files',
      message:
        `${skill} examined 0 ${unit}: discovery found nothing to critique under the given ` +
        'path, and no files were passed. This is an abstention, not a clean result — pass ' +
        '`files` explicitly or point `path` at the directory that holds them.',
    },
  };
}

/** One entry per file, keeping the first reason recorded for it. */
function dedupeUnanalyzable(
  unanalyzable: readonly CraftUnanalyzableFile[]
): CraftUnanalyzableFile[] {
  const seen = new Set<string>();
  const out: CraftUnanalyzableFile[] = [];
  for (const entry of unanalyzable) {
    if (seen.has(entry.file)) continue;
    seen.add(entry.file);
    out.push(entry);
  }
  return out;
}

/**
 * The line a craft command prints when a run produced no findings. Only a run
 * that examined every candidate may print the plain "No <noun> findings.": an
 * abstention says it looked at nothing, and an unanalyzable file means part of
 * the scope went unexamined (#2765).
 */
export function craftEmptyResultLine(
  noun: string,
  summary: { abstention?: CraftAbstention; unanalyzable?: readonly CraftUnanalyzableFile[] }
): string {
  if (summary.abstention !== undefined) return `Abstained: ${summary.abstention.message}`;
  const unexamined = summary.unanalyzable?.length ?? 0;
  if (unexamined > 0) {
    return (
      `No ${noun} findings in the files examined — but ${unexamined} file(s) could not be ` +
      'examined, so this is not a clean result.'
    );
  }
  return `No ${noun} findings.`;
}

/**
 * Lines a craft command prints after its findings when a run did not examine
 * every candidate, so an empty or short findings list is never read as a clean
 * result. Empty when every candidate was examined.
 */
export function formatCraftUnanalyzable(
  unanalyzable: readonly CraftUnanalyzableFile[] | undefined
): string[] {
  if (unanalyzable === undefined || unanalyzable.length === 0) return [];
  return [
    `Not examined: ${unanalyzable.length} file(s) could not be read or parsed, so this is not a ` +
      'clean result for them:',
    ...unanalyzable.map((u) => `  ${u.file}: ${u.reason}`),
  ];
}

/**
 * The smallest value each numeric craft MCP input accepts, the same bound the
 * matching CLI flag enforces through `integerFlag` (#1921). Every cap must be
 * a whole number `>= 1`; `prLimit` alone may be `0` (skip the PR surface).
 *
 * Before this guard the MCP side took whatever JSON arrived: `maxFiles: -1`
 * became `slice(0, -1)` and silently dropped the last file, `1.5` truncated,
 * `0` critiqued nothing, and a string was coerced by `slice`. Each reported a
 * normal-looking critique over a scope the caller never asked for.
 */
export const CRAFT_INTEGER_INPUT_MINIMUMS: Readonly<Record<string, number>> = {
  maxFiles: 1,
  maxUnitsPerFile: 1,
  maxItemsPerFile: 1,
  maxIdentifiersPerFile: 1,
  maxSignalsPerFile: 1,
  maxSectionsPerFile: 1,
  maxTestsPerFile: 1,
  promptBudget: 1,
  prLimit: 0,
};

/**
 * Render a rejected input value for an error message. `JSON.stringify` prints
 * `NaN` and `Infinity` as `null`, which names a value the caller never sent.
 */
function describeValue(value: unknown): string {
  return typeof value === 'number' ? String(value) : JSON.stringify(value);
}

/**
 * Validate every numeric craft input present on `input`. Returns an error
 * message naming the first offending input and its value, or `null` when each
 * present one is a safe integer at or above its minimum. An absent input
 * (`undefined` or `null`) takes the tool's default and is not checked.
 */
export function craftIntegerInputError(tool: string, input: unknown): string | null {
  if (typeof input !== 'object' || input === null) return null;
  const record = input as Record<string, unknown>;
  for (const [name, min] of Object.entries(CRAFT_INTEGER_INPUT_MINIMUMS)) {
    const value = record[name];
    if (value === undefined || value === null) continue;
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min) {
      return (
        `${tool}: \`${name}\` must be an integer >= ${min}, got ${describeValue(value)}. ` +
        'Nothing was critiqued.'
      );
    }
  }
  return null;
}

/** `craftPathError`, then `craftIntegerInputError`: the full input check a craft tool runs first. */
export function craftInputError(
  tool: string,
  input: { path?: unknown } | null | undefined
): string | null {
  return craftPathError(tool, input?.path) ?? craftIntegerInputError(tool, input);
}
