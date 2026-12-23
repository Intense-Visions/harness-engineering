/**
 * CLI-boundary validation of numeric and enumerated flag values (#1921, #1957).
 *
 * The engines' own tests call past the option parser, which is how these
 * defects survived: an invalid numeric flag was coerced to a default (or to
 * NaN, which scopes a craft sweep to nothing), and an unknown enum member
 * typechecked through an `as` cast and silently filtered every item out.
 * Either way the run reported success over zero work. These tests drive the
 * real Commander parse and assert the run is refused, names the bad value,
 * and never reaches the engine.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Command } from 'commander';
import { runCraftCommand } from './craft-command-harness.js';

const engine = vi.fn();

function mockEngine(modulePath: string, fnName: string): void {
  vi.doMock(modulePath, async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    [fnName]: (...args: unknown[]) => engine(...args),
  }));
}

mockEngine('../../src/api-craft/index.js', 'runApiCraft');
mockEngine('../../src/cli-ergonomics-craft/index.js', 'runCliErgonomicsCraft');
mockEngine('../../src/code-craft/index.js', 'runCodeCraft');
mockEngine('../../src/copy-craft/index.js', 'runCopyCraft');
mockEngine('../../src/docs-craft/index.js', 'runDocsCraft');
mockEngine('../../src/knowledge-craft/index.js', 'runKnowledgeCraft');
mockEngine('../../src/naming-craft/index.js', 'runNamingCraft');
mockEngine('../../src/security-craft/index.js', 'runSecurityCraft');
mockEngine('../../src/spec-craft/index.js', 'runSpecCraft');
mockEngine('../../src/test-craft/index.js', 'runTestCraft');

const craft: Record<string, () => Command> = {
  'api-craft': (await import('../../src/commands/api-craft.js')).createApiCraftCommand,
  'cli-ergonomics-craft': (await import('../../src/commands/cli-ergonomics-craft.js'))
    .createCliErgonomicsCraftCommand,
  'code-craft': (await import('../../src/commands/code-craft.js')).createCodeCraftCommand,
  'copy-craft': (await import('../../src/commands/copy-craft.js')).createCopyCraftCommand,
  'docs-craft': (await import('../../src/commands/docs-craft.js')).createDocsCraftCommand,
  'knowledge-craft': (await import('../../src/commands/knowledge-craft.js'))
    .createKnowledgeCraftCommand,
  'naming-craft': (await import('../../src/commands/naming-craft.js')).createNamingCraftCommand,
  'security-craft': (await import('../../src/commands/security-craft.js'))
    .createSecurityCraftCommand,
  'spec-craft': (await import('../../src/commands/spec-craft.js')).createSpecCraftCommand,
  'test-craft': (await import('../../src/commands/test-craft.js')).createTestCraftCommand,
};
const { createAdoptionCommand } = await import('../../src/commands/adoption.js');
const { createSearchCommand } = await import('../../src/commands/search.js');
const { createUsageCommand } = await import('../../src/commands/usage.js');

let stderrWrites: string[];
let stderrSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  stderrWrites = [];
  // Commander reports an invalid argument on process.stderr, not console.error.
  stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation(((chunk: unknown) => {
    stderrWrites.push(String(chunk));
    return true;
  }) as never);
});

afterEach(() => {
  stderrSpy.mockRestore();
});

async function run(command: Command, args: string[]) {
  const result = await runCraftCommand(command, { globalArgs: ['--cwd', os.tmpdir()], args });
  return { ...result, errText: stderrWrites.join('') + result.stderrText };
}

describe('enumerated craft flags reject unknown members (#1957)', () => {
  const cases: Array<[string, string, string]> = [
    ['test-craft', '--frameworks', 'vitests'],
    ['naming-craft', '--kinds', 'klass'],
    ['spec-craft', '--kinds', 'rfc'],
    ['copy-craft', '--surfaces', 'errors'],
  ];

  it.each(cases)('%s %s %s exits non-zero, names the value, never runs', async (cmd, flag, bad) => {
    const r = await run(craft[cmd]!(), [flag, bad]);
    expect(r.exitCode).toBe(1);
    expect(r.errText).toContain(bad);
    expect(engine).not.toHaveBeenCalled();
  });

  it('rejects a bad member even after a valid one (each variadic element is checked)', async () => {
    const r = await run(craft['test-craft']!(), ['--frameworks', 'vitest', 'bogus']);
    expect(r.exitCode).toBe(1);
    expect(r.errText).toContain('bogus');
    expect(engine).not.toHaveBeenCalled();
  });

  // Review on #2761: the skill docs (and people) write comma-joined lists.
  it('accepts a comma-joined list: --kinds proposal,adr', async () => {
    engine.mockRejectedValue(new Error('stub engine'));
    await run(craft['spec-craft']!(), ['--kinds', 'proposal,adr']);
    expect(engine).toHaveBeenCalledTimes(1);
    expect((engine.mock.calls[0]![0] as { kinds: string[] }).kinds).toEqual(['proposal', 'adr']);
  });

  it('accepts comma-joined surfaces with spaces: --surfaces "error, log,comment"', async () => {
    engine.mockRejectedValue(new Error('stub engine'));
    await run(craft['copy-craft']!(), ['--surfaces', 'error, log,comment']);
    expect((engine.mock.calls[0]![0] as { surfaces: string[] }).surfaces).toEqual([
      'error',
      'log',
      'comment',
    ]);
  });

  it('still validates every comma part: --kinds proposal,bogus exits 1 naming bogus', async () => {
    const r = await run(craft['spec-craft']!(), ['--kinds', 'proposal,bogus']);
    expect(r.exitCode).toBe(1);
    expect(r.errText).toContain('Unknown value(s): bogus.');
    expect(engine).not.toHaveBeenCalled();
  });

  it('refuses an empty comma part rather than dropping it', async () => {
    const r = await run(craft['test-craft']!(), ['--frameworks', 'vitest,']);
    expect(r.exitCode).toBe(1);
    expect(engine).not.toHaveBeenCalled();
  });

  it('spec-craft --sections splits commas and canonicalizes like the extractor', async () => {
    engine.mockRejectedValue(new Error('stub engine'));
    await run(craft['spec-craft']!(), ['--sections', 'decisions,Success Criteria']);
    expect((engine.mock.calls[0]![0] as { sections: string[] }).sections).toEqual([
      'decisions',
      'success-criteria',
    ]);
  });
});

describe('numeric craft flags reject non-integers instead of passing NaN (#1921)', () => {
  const cases: Array<[string, string]> = [
    ['api-craft', '--max-files'],
    ['cli-ergonomics-craft', '--max-files'],
    ['code-craft', '--max-files'],
    ['code-craft', '--max-units-per-file'],
    ['copy-craft', '--max-files'],
    ['copy-craft', '--max-items-per-file'],
    ['copy-craft', '--pr-limit'],
    ['docs-craft', '--max-files'],
    ['knowledge-craft', '--max-files'],
    ['naming-craft', '--max-files'],
    ['naming-craft', '--max-identifiers-per-file'],
    ['security-craft', '--max-files'],
    ['security-craft', '--max-signals-per-file'],
    ['spec-craft', '--max-files'],
    ['spec-craft', '--max-sections-per-file'],
    ['test-craft', '--max-files'],
    ['test-craft', '--max-tests-per-file'],
  ];

  it.each(cases)('%s %s abc exits non-zero and never runs', async (cmd, flag) => {
    const r = await run(craft[cmd]!(), [flag, 'abc']);
    expect(r.exitCode).toBe(1);
    expect(r.errText).toContain('abc');
    expect(engine).not.toHaveBeenCalled();
  });

  it('rejects a trailing-garbage integer rather than truncating it', async () => {
    const r = await run(craft['test-craft']!(), ['--max-files', '5x']);
    expect(r.exitCode).toBe(1);
    expect(engine).not.toHaveBeenCalled();
  });
});

describe('adoption / search / usage numeric flags (#1921)', () => {
  let tmp: string;
  let cwdSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'flag-validation-'));
    cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  });

  afterEach(() => {
    cwdSpy.mockRestore();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  const cases: Array<[string, () => Command, string[]]> = [
    ['adoption skills --limit abc', createAdoptionCommand, ['skills', '--limit', 'abc']],
    ['adoption recent --limit 0', createAdoptionCommand, ['recent', '--limit', '0']],
    ['adoption retrospective --top -3', createAdoptionCommand, ['retrospective', '--top', '-3']],
    [
      'adoption retrospective --inactive-days 9x',
      createAdoptionCommand,
      ['retrospective', '--inactive-days', '9x'],
    ],
    ['search --limit abc', createSearchCommand, ['q', '--limit', 'abc']],
    ['usage sessions --limit abc', createUsageCommand, ['sessions', '--limit', 'abc']],
    ['usage daily --limit abc', createUsageCommand, ['daily', '--limit', 'abc']],
  ];

  it.each(cases)(
    '%s exits non-zero instead of silently using a default',
    async (_n, make, args) => {
      const r = await run(make(), args);
      expect(r.exitCode).toBe(1);
    }
  );
});

describe('adoption retrospective never silently overwrites a report (#1921)', () => {
  let tmp: string;
  let cwdSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'retro-overwrite-'));
    cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(tmp);
  });

  afterEach(() => {
    cwdSpy.mockRestore();
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it('refuses to overwrite an existing --out file without --force', async () => {
    const out = path.join(tmp, 'report.md');
    fs.writeFileSync(out, 'hand-edited notes\n');
    const r = await run(createAdoptionCommand(), ['retrospective', '--out', out]);
    expect(r.exitCode).toBe(1);
    expect(fs.readFileSync(out, 'utf-8')).toBe('hand-edited notes\n');
  });

  it('overwrites an existing file when --force is given', async () => {
    const out = path.join(tmp, 'report.md');
    fs.writeFileSync(out, 'old\n');
    await run(createAdoptionCommand(), ['retrospective', '--out', out, '--force']);
    expect(fs.readFileSync(out, 'utf-8')).not.toBe('old\n');
  });

  it('still writes a fresh report by default (the documented contract)', async () => {
    const out = path.join(tmp, 'fresh.md');
    await run(createAdoptionCommand(), ['retrospective', '--out', out]);
    expect(fs.existsSync(out)).toBe(true);
  });
});
