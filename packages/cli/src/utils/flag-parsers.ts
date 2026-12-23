import { InvalidArgumentError } from 'commander';

/**
 * Commander argument parsers that validate a flag's value at the CLI boundary
 * (#1921, #1957).
 *
 * The defect class they close: a value the command cannot honour was either
 * coerced (`parseInt('abc') || 20` silently runs with 20; `parseInt('abc')`
 * alone hands NaN to an engine that then scopes its sweep to nothing) or cast
 * (`opts.frameworks as TestFramework[]` lets `vitests` typecheck, then filters
 * every item out). Both report success over zero work. Throwing
 * `InvalidArgumentError` makes Commander refuse the run with exit 1 and a
 * message naming the flag and the offending value, before any action runs.
 *
 * Commander does not pass an option's default through its parser, so a
 * command using these must give a typed (numeric / array) default, not a
 * string one.
 */

const INTEGER_TEXT = /^[+-]?\d+$/;
const DECIMAL_TEXT = /^[+-]?(\d+\.?\d*|\.\d+)$/;

/**
 * The strict integer reading behind `integerFlag`, for a command that reports a
 * bad value through its own error path (a JSON error envelope, a specific exit
 * code) rather than Commander's. Returns the base-10 integer when `value` is
 * one, `>= min` and (when given) `<= max`, else `null`. `abc`, `5x`, `1.5`,
 * `1e3`, `0x10` and the empty string are all `null`; `Number()` would have read
 * the last four as numbers.
 */
export function parseIntegerValue(value: string, min: number, max?: number): number | null {
  const trimmed = value.trim();
  const n = INTEGER_TEXT.test(trimmed) ? Number(trimmed) : Number.NaN;
  if (!Number.isSafeInteger(n) || n < min || (max !== undefined && n > max)) return null;
  return n;
}

/** The strict decimal reading behind `numberFlag`; `null` unless a plain decimal `>= min`. */
export function parseDecimalValue(value: string, min = -Infinity): number | null {
  const trimmed = value.trim();
  const n = DECIMAL_TEXT.test(trimmed) ? Number(trimmed) : Number.NaN;
  if (!Number.isFinite(n) || n < min) return null;
  return n;
}

const UNIT_SCALE: Readonly<Record<string, number>> = { k: 1e3, m: 1e6, b: 1e9 };

/**
 * Read a burn-unit amount: a plain decimal with an optional `k` / `m` / `b`
 * scale suffix (`250M`, `1.2b`, `800k`, `42`), case-insensitive. Returns the
 * scaled amount, or `null` for anything else. `parseFloat` read `250Mx`,
 * `5abc` and `1e3` as numbers and silently dropped the rest.
 */
export function parseScaledUnits(value: string): number | null {
  const m = /^(.*?)([kmb])?$/.exec(value.trim().toLowerCase());
  if (!m) return null;
  const amount = parseDecimalValue(m[1]!, 0);
  if (amount === null) return null;
  return amount * (m[2] ? UNIT_SCALE[m[2]]! : 1);
}

/**
 * Parse a base-10 integer `>= min` (and `<= max` when given), rejecting `abc`,
 * `5x`, `1.5`, `1e3`, `0x10` and the empty string.
 */
export function integerFlag(min = 1, max?: number): (value: string) => number {
  return (value: string): number => {
    const n = parseIntegerValue(value, min, max);
    if (n === null) {
      throw new InvalidArgumentError(
        max === undefined
          ? `Expected an integer >= ${min}.`
          : `Expected an integer from ${min} to ${max}.`
      );
    }
    return n;
  };
}

/**
 * Parse a finite decimal number `>= min`, rejecting `abc`, `0.5x`, `NaN`,
 * `Infinity`, hex and the empty string. For a fractional flag such as a
 * threshold, where `integerFlag` would refuse a valid value.
 */
export function numberFlag(min = 0): (value: string) => number {
  return (value: string): number => {
    const n = parseDecimalValue(value, min);
    if (n === null) {
      throw new InvalidArgumentError(`Expected a number >= ${min}.`);
    }
    return n;
  };
}

/** Commander parser for a burn-unit amount (`250M`, `1.2B`, `800k`, `42`); see `parseScaledUnits`. */
export function unitsFlag(): (value: string) => number {
  return (value: string): number => {
    const n = parseScaledUnits(value);
    if (n === null) {
      throw new InvalidArgumentError('Expected a non-negative amount such as 250M, 1.2B or 800k.');
    }
    return n;
  };
}

/**
 * Split one raw variadic element on commas, trimming each part, so
 * `--kinds proposal,adr`, `--kinds proposal adr` and `--kinds proposal --kinds
 * adr` all mean the same thing. An empty part (`a,,b`, a trailing comma) is
 * refused rather than dropped.
 */
function splitListElement(value: string): string[] {
  const parts = value.split(',').map((part) => part.trim());
  if (parts.some((part) => part === '')) {
    throw new InvalidArgumentError('Empty list item.');
  }
  return parts;
}

/**
 * Parse one element of a variadic option restricted to `choices`, accumulating
 * into the previous value. Each element may itself be comma-separated, and
 * every part is checked, so `--frameworks vitest bogus` and `--frameworks
 * vitest,bogus` are refused rather than half-applied.
 */
export function choiceListFlag<T extends string>(
  choices: readonly T[]
): (value: string, previous: T[] | undefined) => T[] {
  return (value: string, previous: T[] | undefined): T[] => {
    const parts = splitListElement(value);
    const unknown = parts.filter((part) => !(choices as readonly string[]).includes(part));
    if (unknown.length > 0) {
      throw new InvalidArgumentError(
        `Unknown value(s): ${unknown.join(', ')}. Allowed choices are ${choices.join(', ')}.`
      );
    }
    return [...(previous ?? []), ...(parts as T[])];
  };
}

/**
 * Parse one element of an open-ended variadic list (no closed set to check
 * against), accepting comma-separated parts and normalizing each with
 * `normalize`. A part that normalizes to the empty string is refused.
 */
export function listFlag(
  normalize: (part: string) => string = (part) => part
): (value: string, previous: string[] | undefined) => string[] {
  return (value: string, previous: string[] | undefined): string[] => {
    const parts = splitListElement(value).map(normalize);
    if (parts.some((part) => part === '')) {
      throw new InvalidArgumentError(`"${value}" contains no usable name.`);
    }
    return [...(previous ?? []), ...parts];
  };
}
