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

/** Parse a base-10 integer `>= min`, rejecting `abc`, `5x`, `1.5` and the empty string. */
export function integerFlag(min = 1): (value: string) => number {
  return (value: string): number => {
    const trimmed = value.trim();
    const n = /^[+-]?\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
    if (!Number.isSafeInteger(n) || n < min) {
      throw new InvalidArgumentError(`Expected an integer >= ${min}.`);
    }
    return n;
  };
}

/**
 * Parse one element of a variadic option restricted to `choices`, accumulating
 * into the previous value. Every element is checked, so `--frameworks vitest
 * bogus` is refused rather than half-applied.
 */
export function choiceListFlag<T extends string>(
  choices: readonly T[]
): (value: string, previous: T[] | undefined) => T[] {
  return (value: string, previous: T[] | undefined): T[] => {
    if (!(choices as readonly string[]).includes(value)) {
      throw new InvalidArgumentError(`Allowed choices are ${choices.join(', ')}.`);
    }
    return [...(previous ?? []), value as T];
  };
}
