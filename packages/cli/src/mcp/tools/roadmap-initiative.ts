/**
 * The `initiative` parameter of `manage_roadmap` `add` and `update`, shared by
 * the file-backed and file-less branches so both refuse exactly the same values
 * (docs/changes/roadmap-evidence-reporter/proposal.md § manage_roadmap).
 *
 * A non-empty value must already be a `<kind>:<ref>` Initiative (core's
 * `isValidInitiative`); `null` or `""` means "none" (on `update`, clear it).
 * Without an evidence reporter configured the value is stored as given; with
 * one, roadmap-initiative-link.ts first turns an issue key or bare ref into
 * the canonical `ivwork:F-<n>` through IV Work's link check.
 */
import { isValidInitiative, INITIATIVE_SHAPE_HINT } from '@harness-engineering/core';

/** The value as callers may send it: the MCP server does not validate types. */
export type InitiativeInput = string | null | undefined;

/** `null` for "none", else the value to store. */
export function normalizeInitiative(value: string | null): string | null {
  return value === null || value === '' ? null : value;
}

/**
 * The refusal for a malformed `initiative` on `add` / `update`, or `null` when
 * the value may be written. Runs before anything is persisted.
 */
export function initiativeInputError(action: string, value: unknown): string | null {
  if (action !== 'add' && action !== 'update') return null;
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') {
    return `Error: initiative must be a string; nothing written.`;
  }
  if (isValidInitiative(value)) return null;
  return `Error: initiative "${value}" is malformed; ${INITIATIVE_SHAPE_HINT}; nothing written`;
}
