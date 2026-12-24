import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { parseBudget } from './budget';
import { applySettings, buildPlan, install, shellWord, unmergeableHooks } from './install';

const BIN = '/opt/harness/burn/dist/bin/burn-hud.mjs';

describe('install plan', () => {
  it('treats a fresh settings file as pure additions', () => {
    const plan = buildPlan({}, BIN);
    expect(plan.added).toEqual(['statusLine', 'SessionStart', 'Stop']);
    expect(plan.replaced).toEqual([]);
    expect(plan.clobbered).toBeNull();
  });

  it('reports the old Python HUD as a replacement, not an addition', () => {
    // The cutover case: these entries point at the predecessor and are the ones
    // that must be removed, or both HUDs scan and both hooks speak.
    const plan = buildPlan(
      {
        statusLine: { command: '/Users/x/.claude/hud/statusline.sh' },
        hooks: {
          SessionStart: [
            { hooks: [{ command: '/Users/x/.claude/hud/hooks/burn-session-brief.sh' }] },
          ],
          Stop: [{ hooks: [{ command: '/Users/x/.claude/hud/hooks/burn-escalation.sh' }] }],
        },
      },
      BIN
    );
    expect(plan.added).toEqual([]);
    expect(plan.replaced).toHaveLength(3);
    expect(plan.clobbered).toBeNull();
  });

  it('flags an unrelated statusline as a take-over rather than claiming to leave it', () => {
    // A statusline is single-valued, so installing one necessarily takes it.
    // Saying otherwise would make the printed plan disagree with the write.
    const plan = buildPlan({ statusLine: { command: 'starship prompt' } }, BIN);
    expect(plan.clobbered).toBe('starship prompt');
    expect(plan.replaced).toEqual([]);
  });

  it('leaves unrelated hooks out of the plan entirely', () => {
    const plan = buildPlan(
      { hooks: { Stop: [{ hooks: [{ command: 'my-own-linter.sh' }] }] } },
      BIN
    );
    expect(plan.replaced).toEqual([]);
    expect(plan.added).toContain('Stop'); // ours is added alongside, not instead
  });

  it('recognises an already-installed HUD as a replacement', () => {
    const plan = buildPlan({ statusLine: { command: `${BIN} line` } }, BIN);
    expect(plan.replaced[0]).toContain('burn-hud.mjs line');
  });
});

describe('settings rewrite', () => {
  interface Hooked {
    hooks?: Record<string, { hooks?: { command?: string }[] }[]>;
  }

  function stopCommands(settings: Record<string, unknown>): string[] {
    return ((settings as Hooked).hooks?.Stop ?? []).flatMap((e) =>
      (e.hooks ?? []).map((h) => h.command ?? '')
    );
  }

  it('is idempotent — installing twice leaves one hook, not two', () => {
    // Two Stop hooks means the escalation fires twice per assistant turn, and
    // a warning that double-prints is the noise this HUD exists to avoid.
    const once = applySettings({}, BIN);
    const twice = applySettings(once, BIN);
    expect(stopCommands(twice)).toEqual([`${BIN} stop`]);
  });

  it('drops the predecessor rather than running both HUDs', () => {
    const migrated = applySettings(
      {
        hooks: {
          Stop: [{ hooks: [{ command: '/Users/x/.claude/hud/hooks/burn-escalation.sh' }] }],
        },
      },
      BIN
    );
    expect(stopCommands(migrated)).toEqual([`${BIN} stop`]);
  });

  it('preserves unrelated hooks and unrelated settings keys', () => {
    const migrated = applySettings(
      {
        permissions: { allow: ['Bash(npm run:*)'] },
        hooks: { Stop: [{ hooks: [{ command: 'my-own-linter.sh' }] }] },
      },
      BIN
    );
    expect(stopCommands(migrated)).toEqual(['my-own-linter.sh', `${BIN} stop`]);
    expect(migrated.permissions).toEqual({ allow: ['Bash(npm run:*)'] });
  });
});

// The same ownership rule `harness hooks` follows (#2779): this HUD owns only
// the entries it wrote, so everything else in the user's global settings comes
// back exactly as it was, including groups that are empty or not understood.
describe("settings rewrite — ownership of the user's hook groups", () => {
  it('keeps a matcher group the user left empty', () => {
    const migrated = applySettings({ hooks: { Stop: [{ matcher: '*', hooks: [] }] } }, BIN);
    expect((migrated.hooks as Record<string, unknown[]>).Stop).toEqual([
      { matcher: '*', hooks: [] },
      { hooks: [{ type: 'command', command: `${BIN} stop` }] },
    ]);
  });

  it('keeps groups whose shape it does not understand, exactly as they were', () => {
    const odd = [{ matcher: 'x', note: 'no hooks key' }, 'a string group', { hooks: 'not-a-list' }];
    const migrated = applySettings({ hooks: { SessionStart: odd } }, BIN);
    expect((migrated.hooks as Record<string, unknown[]>).SessionStart).toEqual([
      ...odd,
      { hooks: [{ type: 'command', command: `${BIN} session-start` }] },
    ]);
  });

  it('does not throw on a group whose hooks is not a list, in the plan or the rewrite', () => {
    const settings = { hooks: { Stop: [{ hooks: 'not-a-list' }] } };
    expect(() => buildPlan(settings, BIN)).not.toThrow();
    expect(buildPlan(settings, BIN).added).toContain('Stop');
    expect(() => applySettings(settings, BIN)).not.toThrow();
  });

  it('drops a group only when removing the HUD entry emptied it', () => {
    const migrated = applySettings(
      {
        hooks: {
          Stop: [
            { matcher: 'a', hooks: [{ command: '/Users/x/.claude/hud/hooks/burn-escalation.sh' }] },
            {
              matcher: 'b',
              hooks: [{ command: `${BIN} stop` }, { command: 'my-own-linter.sh' }],
            },
          ],
        },
      },
      BIN
    );
    expect((migrated.hooks as Record<string, unknown[]>).Stop).toEqual([
      { matcher: 'b', hooks: [{ command: 'my-own-linter.sh' }] },
      { hooks: [{ type: 'command', command: `${BIN} stop` }] },
    ]);
  });

  it('keeps events it does not write to untouched, empty ones included', () => {
    const migrated = applySettings({ hooks: { Notification: [], PreToolUse: 'odd' } }, BIN);
    expect(migrated.hooks).toMatchObject({ Notification: [], PreToolUse: 'odd' });
  });

  // null means "nothing here", as it did before the refusal existed.
  it.each([{ hooks: null }, { hooks: { Stop: null } }, { hooks: { SessionStart: null } }])(
    'treats null as absent and installs (%j)',
    (settings) => {
      expect(unmergeableHooks(settings)).toBeNull();
      const migrated = applySettings(settings, BIN);
      const hooks = migrated.hooks as Record<string, unknown[]>;
      expect(hooks.Stop).toEqual([{ hooks: [{ type: 'command', command: `${BIN} stop` }] }]);
      expect(hooks.SessionStart).toEqual([
        { hooks: [{ type: 'command', command: `${BIN} session-start` }] },
      ]);
    }
  );

  it('refuses, rather than replaces, a value it has nowhere to merge into', () => {
    expect(unmergeableHooks({})).toBeNull();
    expect(unmergeableHooks({ hooks: { Stop: [] } })).toBeNull();
    expect(unmergeableHooks({ hooks: [] })).toMatch(/not an object/);
    expect(unmergeableHooks({ hooks: { Stop: { hooks: [] } } })).toMatch(/hooks\.Stop/);
    expect(() => applySettings({ hooks: { SessionStart: 'x' } }, BIN)).toThrow(
      /hooks\.SessionStart/
    );
  });
});

describe('install — writes only the settings file it is given', () => {
  let dir: string;
  let settingsPath: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'burn-install-'));
    settingsPath = path.join(dir, 'settings.json');
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
  });

  it("merges into a valid file, keeping the user's empty group (positive control)", () => {
    writeFileSync(settingsPath, JSON.stringify({ hooks: { Stop: [{ hooks: [] }] } }));
    expect(install(false, settingsPath)).toBe(0);
    const written = JSON.parse(readFileSync(settingsPath, 'utf8'));
    expect(written.hooks.Stop[0]).toEqual({ hooks: [] });
    expect(written.hooks.Stop).toHaveLength(2);
  });

  it('installs into a file whose Stop is null, as main did', () => {
    writeFileSync(settingsPath, JSON.stringify({ hooks: { Stop: null } }));
    expect(install(false, settingsPath)).toBe(0);
    const written = JSON.parse(readFileSync(settingsPath, 'utf8'));
    expect(written.hooks.Stop).toHaveLength(1);
  });

  it('refuses a file whose hook event is not a list and leaves it byte-identical', () => {
    const raw = JSON.stringify({ hooks: { Stop: { hooks: [] } } });
    writeFileSync(settingsPath, raw);
    expect(install(false, settingsPath)).toBe(1);
    expect(readFileSync(settingsPath, 'utf8')).toBe(raw);
  });
});

describe('install — a binary path the shell must not split', () => {
  const SPACED = '/Users/Jane Doe/.npm/lib/burn/dist/bin/burn-hud.mjs';
  const QUOTED = "/Users/o'brien x/burn-hud.mjs";
  const WINDOWS = 'C:\\Users\\jane\\burn\\bin\\burn-hud.mjs';
  // No space: only the `$`/`(`/`)` or the backtick forces the quoting, so
  // widening shellWord's safe set to them lets the shell run the substitution.
  const SUBST = '/opt/$(id)/burn-hud.mjs';
  const BACKTICK = '/opt/`id`/burn-hud.mjs';

  function commandsOf(settings: Record<string, unknown>): string[] {
    const s = settings as {
      statusLine: { command: string };
      hooks: Record<string, { hooks: { command: string }[] }[]>;
    };
    return [
      s.statusLine.command,
      ...Object.values(s.hooks).flatMap((groups) =>
        groups.flatMap((g) => g.hooks.map((h) => h.command))
      ),
    ];
  }

  it.each([SPACED, QUOTED, WINDOWS, SUBST, BACKTICK])(
    'writes %s as one shell word in every command',
    (bin) => {
      const commands = commandsOf(applySettings({}, bin));
      expect(commands).toHaveLength(3);
      for (const command of commands) expect(command.startsWith(`${shellWord(bin)} `)).toBe(true);
      expect(buildPlan({}, bin).statusLine).toBe(commands[0]);
    }
  );

  it('leaves an ordinary path unquoted, so existing installs are unchanged (positive control)', () => {
    expect(shellWord(BIN)).toBe(BIN);
    expect((applySettings({}, BIN).statusLine as { command: string }).command).toBe(`${BIN} line`);
  });

  it('recognises a quoted entry on reinstall, leaving one hook rather than two', () => {
    const twice = applySettings(applySettings({}, SPACED), SPACED);
    expect(commandsOf(twice)).toHaveLength(3);
  });

  // The shell is the reader that matters: split the command the way Claude
  // Code's shell will and check the binary comes back as a single argument.
  it.skipIf(process.platform === 'win32').each([SPACED, QUOTED, WINDOWS, SUBST, BACKTICK])(
    'a POSIX shell reads %s back as one argument',
    (bin) => {
      const command = (applySettings({}, bin).statusLine as { command: string }).command;
      const res = spawnSync('sh', ['-c', `for a in ${command}; do printf '%s\\n' "$a"; done`], {
        encoding: 'utf8',
        timeout: 10_000,
      });
      expect(res.status).toBe(0);
      expect(res.stdout.split('\n').filter(Boolean)).toEqual([bin, 'line']);
    }
  );
});

describe('budget parsing', () => {
  it('reads suffixed magnitudes', () => {
    expect(parseBudget('250M', null)).toBe(250_000_000);
    expect(parseBudget('1.2B', null)).toBe(1_200_000_000);
    expect(parseBudget('800k', null)).toBe(800_000);
    expect(parseBudget('12000', null)).toBe(12_000);
  });

  it('reads a multiplier against the trailing baseline', () => {
    expect(parseBudget('1.5x', 200_000_000)).toBe(300_000_000);
  });

  it('refuses a multiplier with no baseline to multiply', () => {
    // Inventing a ceiling out of no baseline is exactly the fabricated
    // precision the HUD refuses to print.
    expect(parseBudget('1.5x', null)).toBeNull();
  });

  it('refuses input it cannot read', () => {
    expect(parseBudget('lots', null)).toBeNull();
    expect(parseBudget('', null)).toBeNull();
    // parseFloat read each of these as a budget.
    expect(parseBudget('250Mx', null)).toBeNull();
    expect(parseBudget('5abc', null)).toBeNull();
    expect(parseBudget('1e9', null)).toBeNull();
    expect(parseBudget('-250M', null)).toBeNull();
    expect(parseBudget('0', null)).toBeNull();
    expect(parseBudget('1.5xx', 200_000_000)).toBeNull();
    expect(parseBudget('-1x', 200_000_000)).toBeNull();
  });
});
