/**
 * Every numeric CLI flag outside the craft / adoption / search / usage set
 * (covered by cli-flag-validation.test.ts) is validated at the Commander
 * boundary through the shared `integerFlag` / `numberFlag` parsers (#1921 class).
 *
 * Before this sweep each of these read its value with a lenient `parseInt` or
 * `Number`, so `5abc` ran as 5, `abc` became NaN (or was silently swapped for a
 * default), and a negative or zero value reached the engine. For example
 * `gateway deliveries purge --older-than -1000` put the cutoff in the future and
 * deleted every delivered row, and `fleet clump-issues --max-clumps lots`
 * quietly ran uncapped.
 *
 * Each case drives the real command tree: the option must carry a parser that
 * refuses garbage and out-of-range values, accepts its minimum, and (where it
 * has one) keeps a numeric default, and a full parse with a bad value must fail
 * with Commander's invalid-argument error (exit code 1) before any action runs.
 */
import { describe, it, expect, vi } from 'vitest';
import { Command, CommanderError, InvalidArgumentError, type Option } from 'commander';

const { createSnapshotCommand } = await import('../../src/commands/snapshot.js');
const { createRecommendCommand } = await import('../../src/commands/recommend.js');
const { createDashboardCommand } = await import('../../src/commands/dashboard.js');
const { createReworkCommand } = await import('../../src/commands/rework.js');
const { createMaintenanceCommand } = await import('../../src/commands/maintenance.js');
const { createCheckDocsCommand } = await import('../../src/commands/check-docs.js');
const { createDistortionCommand } = await import('../../src/commands/distortion.js');
const { createAdviseSkillsCommand } = await import('../../src/commands/advise-skills.js');
const { createWaypointCommand } = await import('../../src/commands/waypoint.js');
const { createRoadmapTriageCommand } = await import('../../src/commands/roadmap/triage.js');
const { createNotifyCommand } = await import('../../src/commands/ci/notify.js');
const { createBenchCommand } = await import('../../src/commands/graph/bench.js');
const { createQueryCommand } = await import('../../src/commands/graph/query.js');
const { createRunCommand } = await import('../../src/commands/agent/run.js');
const { createSynthesizeCommand } = await import('../../src/commands/telemetry/synthesize.js');
const { createTelemetryCommand } = await import('../../src/commands/routing/telemetry.js');
const { createDecisionsCommand } = await import('../../src/commands/routing/decisions.js');
const { createClumpIssuesCommand } = await import('../../src/commands/fleet/clump-issues.js');
const { createDeliveriesCommand } = await import('../../src/commands/gateway/deliveries.js');
const { createHolidayConfidenceCommand } = await import('../../src/commands/holiday-confidence.js');
const { createPredictCommand } = await import('../../src/commands/predict.js');
const { createRollbackCommand } = await import('../../src/commands/rollback.js');
const { createMcpCommand, createMcpContextReportCommand } =
  await import('../../src/commands/mcp.js');

interface FlagCase {
  /** Human label: the command line the flag belongs to. */
  label: string;
  make: () => Command;
  /** Subcommand names below the factory's command, e.g. `['trends']`. */
  sub: string[];
  flag: string;
  /** Smallest accepted value. */
  min: number;
  /** Largest accepted value, when bounded above. */
  max?: number;
  /** The numeric default, or `undefined` for an optional flag with none. */
  default?: number;
  /** Positional arguments the command requires before its options. */
  positional?: string[];
  /** Accepts fractions (numberFlag) rather than integers only. */
  fractional?: boolean;
}

const cases: FlagCase[] = [
  {
    label: 'snapshot trends',
    make: createSnapshotCommand,
    sub: ['trends'],
    flag: '--last',
    min: 1,
    default: 10,
  },
  { label: 'recommend', make: createRecommendCommand, sub: [], flag: '--top', min: 1, default: 5 },
  {
    label: 'dashboard',
    make: createDashboardCommand,
    sub: [],
    flag: '--port',
    min: 1,
    max: 65535,
    default: 3700,
  },
  {
    label: 'dashboard',
    make: createDashboardCommand,
    sub: [],
    flag: '--api-port',
    min: 1,
    max: 65535,
    default: 3701,
  },
  {
    label: 'rework',
    make: createReworkCommand,
    sub: [],
    flag: '--min-commits',
    min: 0,
    default: 2,
  },
  { label: 'rework', make: createReworkCommand, sub: [], flag: '--top', min: 1 },
  {
    label: 'maintenance show',
    make: createMaintenanceCommand,
    sub: ['show'],
    flag: '--limit',
    min: 1,
    default: 5,
    positional: ['some-task'],
  },
  {
    label: 'check-docs',
    make: createCheckDocsCommand,
    sub: [],
    flag: '--min-coverage',
    min: 0,
    max: 100,
    default: 80,
  },
  {
    label: 'distortion fit',
    make: createDistortionCommand,
    sub: ['fit'],
    flag: '--threshold',
    min: 0,
    fractional: true,
  },
  { label: 'advise-skills', make: createAdviseSkillsCommand, sub: [], flag: '--top', min: 1 },
  { label: 'waypoint ship', make: createWaypointCommand, sub: ['ship'], flag: '--limit', min: 0 },
  { label: 'roadmap triage', make: createRoadmapTriageCommand, sub: [], flag: '--limit', min: 0 },
  {
    label: 'ci notify',
    make: createNotifyCommand,
    sub: [],
    flag: '--pr',
    min: 1,
    positional: ['report.json'],
  },
  { label: 'graph bench', make: createBenchCommand, sub: [], flag: '--top', min: 1, default: 5 },
  {
    label: 'graph query',
    make: createQueryCommand,
    sub: [],
    flag: '--depth',
    min: 0,
    default: 3,
    positional: ['node-id'],
  },
  {
    label: 'agent run',
    make: createRunCommand,
    sub: [],
    flag: '--timeout',
    min: 1,
    default: 300000,
  },
  {
    label: 'telemetry synthesize',
    make: createSynthesizeCommand,
    sub: [],
    flag: '--window',
    min: 1,
  },
  { label: 'routing telemetry', make: createTelemetryCommand, sub: [], flag: '--last', min: 1 },
  { label: 'routing decisions', make: createDecisionsCommand, sub: [], flag: '--last', min: 1 },
  {
    label: 'fleet clump-issues',
    make: createClumpIssuesCommand,
    sub: [],
    flag: '--limit',
    min: 1,
    default: 1000,
  },
  {
    label: 'fleet clump-issues',
    make: createClumpIssuesCommand,
    sub: [],
    flag: '--max-clumps',
    min: 1,
  },
  {
    label: 'fleet clump-issues',
    make: createClumpIssuesCommand,
    sub: [],
    flag: '--max-per-clump',
    min: 1,
  },
  {
    label: 'fleet clump-issues',
    make: createClumpIssuesCommand,
    sub: [],
    flag: '--min-to-clump',
    min: 2,
  },
  {
    label: 'gateway deliveries purge',
    make: createDeliveriesCommand,
    sub: ['purge'],
    flag: '--older-than',
    min: 0,
  },
  {
    label: 'holiday-confidence',
    make: createHolidayConfidenceCommand,
    sub: [],
    flag: '--window',
    min: 1,
    default: 30,
  },
  { label: 'predict', make: createPredictCommand, sub: [], flag: '--horizon', min: 1, default: 12 },
  {
    label: 'rollback evaluate',
    make: createRollbackCommand,
    sub: ['evaluate'],
    flag: '--pr',
    min: 1,
  },
  {
    label: 'mcp context-report',
    make: createMcpContextReportCommand,
    sub: [],
    flag: '--window',
    min: 1,
    default: 200_000,
  },
  {
    label: 'mcp context-report',
    make: createMcpContextReportCommand,
    sub: [],
    flag: '--top',
    min: 1,
    default: 10,
  },
  { label: 'mcp', make: createMcpCommand, sub: [], flag: '--budget-tokens', min: 0 },
];

function subcommand(root: Command, names: string[]): Command {
  let cmd = root;
  for (const name of names) {
    const next = cmd.commands.find((c) => c.name() === name);
    if (!next) throw new Error(`no subcommand ${name} under ${cmd.name()}`);
    cmd = next;
  }
  return cmd;
}

function option(c: FlagCase): Option {
  const opt = subcommand(c.make(), c.sub).options.find((o) => o.long === c.flag);
  if (!opt) throw new Error(`${c.label} has no ${c.flag}`);
  return opt;
}

/** Make every command in the tree throw instead of exiting, and keep stderr quiet. */
function quiet(cmd: Command): void {
  cmd.exitOverride();
  cmd.configureOutput({ writeErr: () => {}, writeOut: () => {} });
  for (const child of cmd.commands) quiet(child);
}

const garbage = ['abc', '5abc', '1.5', '1e3', '0x10', '', 'NaN', 'Infinity'];

describe('numeric CLI flags are validated at the Commander boundary (#1921 class)', () => {
  it.each(cases)('$label $flag refuses garbage and out-of-range values', (c) => {
    const parse = option(c).parseArg;
    expect(parse, `${c.label} ${c.flag} has no parser`).toBeTypeOf('function');
    const bad = [...garbage, String(c.min - 1), '-1'];
    if (c.max !== undefined) bad.push(String(c.max + 1));
    for (const value of c.fractional ? bad.filter((v) => v !== '1.5') : bad) {
      expect(() => parse!(value, undefined), `${c.flag} ${JSON.stringify(value)}`).toThrow(
        InvalidArgumentError
      );
    }
  });

  it.each(cases)('$label $flag accepts its minimum and a typical value', (c) => {
    const parse = option(c).parseArg!;
    expect(parse(String(c.min), undefined)).toBe(c.min);
    expect(parse(` ${c.min + 3} `, undefined)).toBe(c.min + 3);
    if (c.max !== undefined) expect(parse(String(c.max), undefined)).toBe(c.max);
    if (c.fractional) expect(parse('0.25', undefined)).toBe(0.25);
  });

  it.each(cases)('$label $flag keeps a numeric default, not a string one', (c) => {
    // Commander does not run a default through the parser, so a string default
    // would reach the action unvalidated and with the wrong type.
    expect(option(c).defaultValue).toBe(c.default);
  });

  it.each(cases)('$label $flag 5abc fails the parse with exit 1 before any action', async (c) => {
    const action = vi.fn();
    const root = new Command('harness');
    root.option('--json').option('-c, --config <path>');
    const top = c.make();
    root.addCommand(top);
    const target = subcommand(top, c.sub);
    target.action(action);
    quiet(root);
    const argv = [top.name(), ...c.sub, ...(c.positional ?? []), c.flag, '5abc'];
    const err = await root.parseAsync(argv, { from: 'user' }).then(
      () => null,
      (e: unknown) => e
    );
    expect(err).toBeInstanceOf(CommanderError);
    expect((err as CommanderError).code).toBe('commander.invalidArgument');
    expect((err as CommanderError).exitCode).toBe(1);
    expect((err as CommanderError).message).toContain("'5abc'");
    expect(action).not.toHaveBeenCalled();
  });
});
