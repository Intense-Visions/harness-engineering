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

/** Why a craft run's empty result says nothing about the code. */
export interface CraftAbstention {
  reason: 'no-candidate-files';
  message: string;
}

/**
 * Spread into a collect output or a run/finalize `summary`: yields
 * `{ abstention }` when the run examined zero candidates, `{}` otherwise.
 *
 * `candidates` is the number of units the run had to examine (discovered, or
 * passed as `files`) — the denominator, not the number that produced findings.
 */
export function withCraftAbstention(
  skill: string,
  candidates: number | undefined,
  unit = 'files'
): { abstention?: CraftAbstention } {
  if (candidates !== 0) return {};
  return {
    abstention: {
      reason: 'no-candidate-files',
      message:
        `${skill} examined 0 ${unit}: discovery found nothing to critique under the given ` +
        'path, and no files were passed. This is an abstention, not a clean result — pass ' +
        '`files` explicitly or point `path` at the directory that holds them.',
    },
  };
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
 * Validate every numeric craft input present on `input`. Returns an error
 * message naming the first offending input and its value, or `null` when each
 * present one is a safe integer at or above its minimum. An absent input
 * (`undefined` or `null`) takes the tool's default and is not checked.
 */
/**
 * Render a rejected input value for an error message. `JSON.stringify` prints
 * `NaN` and `Infinity` as `null`, which names a value the caller never sent.
 */
function describeValue(value: unknown): string {
  return typeof value === 'number' ? String(value) : JSON.stringify(value);
}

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
