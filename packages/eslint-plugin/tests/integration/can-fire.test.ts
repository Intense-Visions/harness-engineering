// tests/integration/can-fire.test.ts
//
// The can-fire gate: every rule in the plugin must report its firing fixture and
// stay quiet on its silent one, through the real ESLint engine on real files.
// A new rule needs an entry in can-fire.fixtures.ts.
import type { Rule } from 'eslint';
import { describe, expect, it } from 'vitest';
import plugin from '../../src/index';
import {
  createEngine,
  createWorkspace,
  removeWorkspace,
  type Rules,
} from '../helpers/lint-workspace';
import {
  BASE_WORKSPACE,
  canFireFixtures,
  DEFAULT_FILE,
  type CanFireFixture,
  type FixtureCase,
} from './can-fire.fixtures';

/** Reports every file whose syntax tree reached the rules. */
const linted: Rule.RuleModule = {
  create: (context) => ({
    Program(node) {
      context.report({ node, message: 'linted' });
    },
  }),
};

interface CaseResult {
  /** Reports of the rule under test. */
  reports: string[];
  /** Why the result proves nothing: the file was ignored or did not parse. */
  invalid: string[];
}

async function runCase(
  rules: Rules,
  name: string,
  options: unknown[],
  fixture: FixtureCase
): Promise<CaseResult> {
  const file = fixture.file ?? DEFAULT_FILE;
  const root = createWorkspace({ ...BASE_WORKSPACE, ...fixture.extraFiles, [file]: fixture.code });
  try {
    const ruleId = `@harness-engineering/${name}`;
    const engine = createEngine(
      root,
      { [ruleId]: ['error', ...options], '@harness-engineering/linted': 'error' },
      { ...rules, linted }
    );
    const messages = (await engine.lintFiles([file])).flatMap((result) => result.messages);
    const reports = messages.filter((m) => m.ruleId === ruleId).map((m) => m.message);
    const reached = messages.some((m) => m.ruleId === '@harness-engineering/linted');
    // ESLint's own messages (file ignored, parse error) carry no rule id.
    const invalid = messages.filter((m) => m.ruleId === null).map((m) => m.message);
    if (!reached && invalid.length === 0) invalid.push('the file was not linted');
    return { reports, invalid };
  } finally {
    removeWorkspace(root);
  }
}

/** Everything wrong with one rule's fixture; empty when the rule can fire and can stay quiet. */
async function fixtureProblems(
  rules: Rules,
  name: string,
  fixture: CanFireFixture | undefined
): Promise<string[]> {
  if (!fixture) return [`${name}: no fixture in can-fire.fixtures.ts`];
  const options = fixture.options ?? [];
  const fires = await runCase(rules, name, options, fixture.fires);
  const silent = await runCase(rules, name, options, fixture.silent);
  return [
    ...fires.invalid.map((m) => `${name}: firing fixture is invalid: ${m}`),
    ...silent.invalid.map((m) => `${name}: silent fixture is invalid: ${m}`),
    ...(fires.reports.length === 0 ? [`${name}: firing fixture reports nothing`] : []),
    ...silent.reports.map((m) => `${name}: silent fixture reports: ${m}`),
  ];
}

describe('every rule can fire', () => {
  const rules = plugin.rules as Rules;

  it('has a fixture for every rule and no fixture for a rule that is gone', () => {
    expect(Object.keys(canFireFixtures).sort()).toEqual(Object.keys(rules).sort());
  });

  it.each(Object.keys(rules))('%s', async (name) => {
    expect(await fixtureProblems(rules, name, canFireFixtures[name])).toEqual([]);
  });
});

describe('the gate itself can fire', () => {
  const inert: Rule.RuleModule = { create: () => ({}) };
  const code = 'export const x = 1;\n';
  const pair: CanFireFixture = { fires: { code }, silent: { code } };

  it('rejects a rule without a fixture', async () => {
    expect(await fixtureProblems({ inert }, 'inert', undefined)).toEqual([
      'inert: no fixture in can-fire.fixtures.ts',
    ]);
  });

  it('rejects a rule that reports nothing', async () => {
    expect(await fixtureProblems({ inert }, 'inert', pair)).toEqual([
      'inert: firing fixture reports nothing',
    ]);
  });

  it('rejects a silent fixture that reports something', async () => {
    expect(await fixtureProblems({ noisy: linted }, 'noisy', pair)).toEqual([
      'noisy: silent fixture reports: linted',
    ]);
  });

  it('rejects a silent fixture that was ignored or does not parse', async () => {
    const ignored = { file: 'packages/app/src/notes.txt', code };
    const broken = { code: 'export const = ;\n' };
    for (const silent of [ignored, broken]) {
      const problems = await fixtureProblems({ noisy: linted }, 'noisy', { ...pair, silent });
      expect(problems).toEqual([expect.stringContaining('noisy: silent fixture is invalid: ')]);
    }
  });
});
