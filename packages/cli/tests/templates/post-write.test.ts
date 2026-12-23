import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { spawnSync } from 'node:child_process';
import {
  ensureHarnessGitignore,
  ensureComprehensionSearchIgnore,
  applyEcosystemAfterCreate,
} from '../../src/templates/post-write';
import { COMPREHENSION_ROOT } from '@harness-engineering/core';
import { SPAWN_BOUND } from '../e2e/support/spawn-bound';

/** Whether `rg` (ripgrep) is on PATH — the true-repro assertions need it. */
function ripgrepAvailable(): boolean {
  try {
    return spawnSync('rg', ['--version'], { ...SPAWN_BOUND, stdio: 'ignore' }).status === 0;
  } catch {
    return false;
  }
}

describe('ensureHarnessGitignore', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-gitignore-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('creates .harness/.gitignore when it does not exist', () => {
    ensureHarnessGitignore(tmpDir);
    const gitignorePath = path.join(tmpDir, '.harness', '.gitignore');
    expect(fs.existsSync(gitignorePath)).toBe(true);
    const content = fs.readFileSync(gitignorePath, 'utf-8');
    expect(content).toContain('graph/');
    expect(content).toContain('debug/');
    expect(content).toContain('state.json');
    // Event-sourcing runtime state (constants.ts EVENT_LOG_FILE / SNAPSHOT_FILE)
    expect(content).toContain('state.events.jsonl');
    expect(content).toContain('state.snapshot.json');
  });

  it('creates .harness/.gitignore when .harness dir already exists', () => {
    // Simulate an existing project with .harness/ but no .gitignore
    fs.mkdirSync(path.join(tmpDir, '.harness'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, '.harness', 'state.json'), '{}');

    ensureHarnessGitignore(tmpDir);
    const gitignorePath = path.join(tmpDir, '.harness', '.gitignore');
    expect(fs.existsSync(gitignorePath)).toBe(true);
    const content = fs.readFileSync(gitignorePath, 'utf-8');
    expect(content).toContain('state.json');
  });

  it('updates .harness/.gitignore when it already exists with stale content', () => {
    // Simulate an old .gitignore missing newer entries
    fs.mkdirSync(path.join(tmpDir, '.harness'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, '.harness', '.gitignore'), 'graph/\ndebug/\n');

    ensureHarnessGitignore(tmpDir);
    const content = fs.readFileSync(path.join(tmpDir, '.harness', '.gitignore'), 'utf-8');
    // Should now contain all canonical entries, including newer ones
    expect(content).toContain('.install-id');
    expect(content).toContain('.telemetry-notice-shown');
    expect(content).toContain('telemetry.json');
    expect(content).toContain('webhook-queue.sqlite');
    expect(content).toContain('webhook-queue.sqlite-wal');
    expect(content).toContain('webhook-queue.sqlite-shm');
    expect(content).toContain('maintenance/');
    // Runtime-artifact ignores that leaked into working trees before being added here.
    expect(content).toContain('craft/');
    expect(content).toContain('spill/');
    expect(content).toContain('tokens.json*');
  });

  // Issue #360: custom entries added by users must survive MCP restarts.
  it('preserves custom entries when merging into an existing .gitignore', () => {
    fs.mkdirSync(path.join(tmpDir, '.harness'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, '.harness', '.gitignore'),
      'graph/\ndebug/\nknowledge/\nmy-secret-notes.md\n'
    );

    ensureHarnessGitignore(tmpDir);
    const content = fs.readFileSync(path.join(tmpDir, '.harness', '.gitignore'), 'utf-8');
    // Custom entries preserved
    expect(content).toContain('knowledge/');
    expect(content).toContain('my-secret-notes.md');
    // Template entries added
    expect(content).toContain('telemetry.json');
    expect(content).toContain('maintenance/');
    // No duplicate of pre-existing entries
    const graphCount = content.split('\n').filter((l) => l.trim() === 'graph/').length;
    expect(graphCount).toBe(1);
  });

  it('does not modify a .gitignore that already contains all template entries', () => {
    ensureHarnessGitignore(tmpDir);
    const gitignorePath = path.join(tmpDir, '.harness', '.gitignore');
    const before = fs.readFileSync(gitignorePath, 'utf-8');

    ensureHarnessGitignore(tmpDir);
    const after = fs.readFileSync(gitignorePath, 'utf-8');
    expect(after).toBe(before);
  });

  // Issue #270: hooks/ are team-policy code and security/timeline.json is a shared
  // trend ledger — both must be tracked by default. Pin the .gitignore semantics so
  // future edits cannot quietly opt them back out.
  it('does not ignore .harness/hooks/ wholesale (team-policy scripts are tracked)', () => {
    ensureHarnessGitignore(tmpDir);
    const content = fs.readFileSync(path.join(tmpDir, '.harness', '.gitignore'), 'utf-8');
    const lines = content.split(/\r?\n/);
    expect(lines).not.toContain('hooks/');
    expect(lines).not.toContain('hooks');
    expect(lines).not.toContain('hooks/*');
  });

  it('tracks security/timeline.json while ignoring other security/* artifacts', () => {
    ensureHarnessGitignore(tmpDir);
    const content = fs.readFileSync(path.join(tmpDir, '.harness', '.gitignore'), 'utf-8');
    const lines = content.split(/\r?\n/);
    expect(lines).not.toContain('security/');
    expect(lines).toContain('security/*');
    expect(lines).toContain('!security/timeline.json');
  });

  // Runtime-artifact ignores that leaked into working trees (craft-run records,
  // spill/overflow artifacts, and tokens.json variants like tokens.json.disabled)
  // before being added to the surface.
  it('ignores craft/ run records, spill/ artifacts, and all tokens.json* variants', () => {
    ensureHarnessGitignore(tmpDir);
    const content = fs.readFileSync(path.join(tmpDir, '.harness', '.gitignore'), 'utf-8');
    const lines = content.split(/\r?\n/);
    expect(lines).toContain('craft/');
    expect(lines).toContain('spill/');
    expect(lines).toContain('tokens.json*');
  });

  // Issue #2094: core writes regenerated caches under .harness/cache/ (OSV advisories,
  // CI verdicts, LiteLLM pricing, insights impact) in adopter projects too.
  it('ignores the cache/ directory of regenerated tool caches', () => {
    ensureHarnessGitignore(tmpDir);
    const content = fs.readFileSync(path.join(tmpDir, '.harness', '.gitignore'), 'utf-8');
    const lines = content.split(/\r?\n/);
    expect(lines).toContain('cache/');
  });

  // Issue #2474: an existing `.harness/.gitignore` that ignores `.harness/metrics/`
  // as `metrics/*` + `!metrics/<ledger>` (so one tracked ledger stays stageable) got
  // a bare `metrics/` APPENDED on every run, because the merge compared lines by exact
  // text. A directory-suffix rule stops git descending into the directory, so the
  // negation is silently defeated. `metrics/*` already covers `metrics/`.
  it('does not append a bare dir/ rule that shadows an existing dir/* + negation pair (#2474)', () => {
    fs.mkdirSync(path.join(tmpDir, '.harness'), { recursive: true });
    const gitignorePath = path.join(tmpDir, '.harness', '.gitignore');
    // Seed with the full template, then swap in the ledger-preserving pair.
    ensureHarnessGitignore(tmpDir);
    const seeded = fs
      .readFileSync(gitignorePath, 'utf8')
      .split('\n')
      .filter((l) => l.trim() !== 'metrics/' && l.trim() !== 'metrics/*')
      .join('\n')
      .concat('metrics/*\n!metrics/ledger.jsonl\n');
    fs.writeFileSync(gitignorePath, seeded);

    ensureHarnessGitignore(tmpDir);

    expect(fs.readFileSync(gitignorePath, 'utf8')).toBe(seeded);
  });

  it('keeps a negated ledger under an ignored dir stageable after a run (#2474)', () => {
    spawnSync('git', ['init', '-q'], { ...SPAWN_BOUND, cwd: tmpDir });
    fs.mkdirSync(path.join(tmpDir, '.harness'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, '.harness', '.gitignore'),
      'metrics/*\n!metrics/ledger.jsonl\n'
    );

    ensureHarnessGitignore(tmpDir);

    const check = (rel: string) =>
      spawnSync('git', ['check-ignore', '-q', '--no-index', rel], { ...SPAWN_BOUND, cwd: tmpDir })
        .status;
    expect(check('.harness/metrics/ledger.jsonl')).toBe(1); // not ignored
    expect(check('.harness/metrics/adoption.jsonl')).toBe(0); // still ignored
  });

  // Issue #2135: #270 was closed COMPLETED, yet adopters still had `hooks/` and a bare
  // `security/` in their .harness/.gitignore. A directory-suffix rule stops git
  // descending, so the later `!security/timeline.json` re-included nothing; and the
  // merge treated `security/` as already covering `security/*`, so it never healed.
  // These assertions ask git itself (check-ignore), not the file text, because the
  // text looked correct while the behavior was not.
  describe('tracked-by-default set, resolved by git (#2135)', () => {
    const LEGACY = [
      '# Runtime artifacts (generated, ephemeral, session-scoped)',
      'analyses/',
      'graph/',
      'debug/',
      'hooks/',
      'interactions/',
      'security/',
      'sessions/',
      'my-notes.md',
      '',
    ].join('\n');

    /** Whether git ignores `rel` (check-ignore exits 0 = ignored, 1 = not ignored). */
    const ignored = (rel: string): boolean => {
      const r = spawnSync('git', ['check-ignore', '-q', '--no-index', rel], {
        ...SPAWN_BOUND,
        cwd: tmpDir,
      });
      if (r.status !== 0 && r.status !== 1) throw new Error(`check-ignore failed: ${r.stderr}`);
      return r.status === 0;
    };

    beforeEach(() => {
      spawnSync('git', ['init', '-q'], { ...SPAWN_BOUND, cwd: tmpDir });
    });

    it('a freshly initialised project tracks the ledger and hooks, ignores other security files', () => {
      ensureHarnessGitignore(tmpDir);

      expect(ignored('.harness/security/timeline.json')).toBe(false);
      expect(ignored('.harness/hooks/block-no-verify.js')).toBe(false);
      expect(ignored('.harness/hooks/profile.json')).toBe(false);
      // positive controls: the rest of security/ and other runtime dirs stay ignored
      expect(ignored('.harness/security/scan-cache.json')).toBe(true);
      expect(ignored('.harness/graph/graph.json')).toBe(true);
    });

    // Unit 1 review round 3, fix 8: standalone review artifacts are machine-local in an adopter
    // project too, not only in this repository.
    it('ignores standalone review receipts and findings files in a fresh project', () => {
      ensureHarnessGitignore(tmpDir);
      expect(ignored('.harness/reviews/feat-x-abc/receipt.json')).toBe(true);
      expect(ignored('.harness/reviews/feat-x-abc/bug.json')).toBe(true);
      expect(ignored('.harness/sessions/s1/reviews/phase-0/receipt.json')).toBe(true);
      expect(ignored('.harness/security/timeline.json')).toBe(false);
    });
    it('adds the reviews rule to an existing project gitignore that lacks it', () => {
      fs.mkdirSync(path.join(tmpDir, '.harness'), { recursive: true });
      fs.writeFileSync(path.join(tmpDir, '.harness', '.gitignore'), 'graph/\n');
      ensureHarnessGitignore(tmpDir);
      expect(ignored('.harness/reviews/x/receipt.json')).toBe(true);
    });

    it('migrates a legacy bare security/ and hooks/ so the ledger and hooks become trackable', () => {
      fs.mkdirSync(path.join(tmpDir, '.harness'), { recursive: true });
      const gitignorePath = path.join(tmpDir, '.harness', '.gitignore');
      fs.writeFileSync(gitignorePath, LEGACY);
      // precondition: the legacy file really does hide both
      expect(ignored('.harness/security/timeline.json')).toBe(true);
      expect(ignored('.harness/hooks/block-no-verify.js')).toBe(true);

      ensureHarnessGitignore(tmpDir);

      expect(ignored('.harness/security/timeline.json')).toBe(false);
      expect(ignored('.harness/hooks/block-no-verify.js')).toBe(false);
      expect(ignored('.harness/security/scan-cache.json')).toBe(true);
      const lines = fs.readFileSync(gitignorePath, 'utf8').split('\n');
      // user rule preserved, legacy bare rules gone
      expect(lines).toContain('my-notes.md');
      expect(lines).not.toContain('security/');
      expect(lines).not.toContain('hooks/');
    });

    it('heals the half-fixed shape where security/* + negation sit below a bare security/', () => {
      fs.mkdirSync(path.join(tmpDir, '.harness'), { recursive: true });
      const gitignorePath = path.join(tmpDir, '.harness', '.gitignore');
      fs.writeFileSync(gitignorePath, LEGACY + 'security/*\n!security/timeline.json\n');
      expect(ignored('.harness/security/timeline.json')).toBe(true);

      ensureHarnessGitignore(tmpDir);

      expect(ignored('.harness/security/timeline.json')).toBe(false);
      expect(ignored('.harness/security/scan-cache.json')).toBe(true);
      const text = fs.readFileSync(gitignorePath, 'utf8');
      expect(text.split('\n').filter((l) => l === 'security/*')).toHaveLength(1);
      expect(text.split('\n').filter((l) => l === '!security/timeline.json')).toHaveLength(1);
    });

    it('is idempotent once migrated', () => {
      fs.mkdirSync(path.join(tmpDir, '.harness'), { recursive: true });
      const gitignorePath = path.join(tmpDir, '.harness', '.gitignore');
      fs.writeFileSync(gitignorePath, LEGACY);
      ensureHarnessGitignore(tmpDir);
      const once = fs.readFileSync(gitignorePath, 'utf8');
      ensureHarnessGitignore(tmpDir);
      expect(fs.readFileSync(gitignorePath, 'utf8')).toBe(once);
    });
  });

  it('ignores every file under metrics/ for a fresh project without a bare dir rule', () => {
    ensureHarnessGitignore(tmpDir);
    const lines = fs
      .readFileSync(path.join(tmpDir, '.harness', '.gitignore'), 'utf-8')
      .split(/\r?\n/);
    expect(lines).toContain('metrics/*');
    expect(lines).not.toContain('metrics/');
  });
});

// Issue #1692: committed compiled-comprehension units are TRACKED (so the LLM-free
// serve-time hash gate can read them) but that makes them pollute raw text search —
// `rg <symbol>` doubles hits across the source AND the unit's summary. A repo-root
// `.ignore` excludes the shard tree from ripgrep/fd/ag WITHOUT untracking it.
describe('ensureComprehensionSearchIgnore (issue #1692)', () => {
  let tmpDir: string;
  const pattern = `${COMPREHENSION_ROOT}/`;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-search-ignore-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  /** Lay down a source file + a committed comprehension unit that share a symbol. */
  function seedRepoWithSharedSymbol(symbol: string): { src: string; unit: string } {
    const src = path.join(tmpDir, 'src', 'widget.ts');
    fs.mkdirSync(path.dirname(src), { recursive: true });
    fs.writeFileSync(src, `export function ${symbol}() {\n  return 42;\n}\n`);

    const unit = path.join(tmpDir, COMPREHENSION_ROOT, 'src', '_module.md');
    fs.mkdirSync(path.dirname(unit), { recursive: true });
    fs.writeFileSync(unit, `# src\n\nInterface contract: \`${symbol}\` returns a widget.\n`);
    return { src, unit };
  }

  it('creates a repo-root .ignore excluding the comprehension shard tree', () => {
    ensureComprehensionSearchIgnore(tmpDir);
    const ignorePath = path.join(tmpDir, '.ignore');
    expect(fs.existsSync(ignorePath)).toBe(true);
    const lines = fs.readFileSync(ignorePath, 'utf8').split(/\r?\n/);
    expect(lines).toContain(pattern);
  });

  // The core reproduction. The units live under a HIDDEN dir (`.harness/`), which
  // ripgrep skips by default — but the tracked tree is still reached by `grep -r`,
  // by editor / GitHub code search, and by `rg --hidden`, all of which descend into
  // tracked dotfiles. `rg --hidden` is the faithful stand-in here: a shared symbol
  // matches BOTH files before the fix (pollution) and ONLY the source after it,
  // because `.ignore` filters the tree even when the hidden-file filter is disabled.
  // The unit stays on disk (still committable for the serve-time hash gate).
  (ripgrepAvailable() ? it : it.skip)(
    'hides committed units from ripgrep (--hidden) while keeping them on disk',
    () => {
      const symbol = 'assembleWidgetZZ';
      const { unit } = seedRepoWithSharedSymbol(symbol);

      const rgFiles = (): string[] => {
        const res = spawnSync('rg', ['--hidden', '-l', symbol, '.'], {
          ...SPAWN_BOUND,
          cwd: tmpDir,
          encoding: 'utf8',
        });
        return (res.stdout ?? '')
          .split(/\r?\n/)
          .map((l) => l.replace(/^\.[/\\]/, '').replaceAll('\\', '/'))
          .filter(Boolean)
          .sort();
      };

      // Before the fix: the tracked unit pollutes raw search (both files match).
      const before = rgFiles();
      expect(before).toContain(`${COMPREHENSION_ROOT}/src/_module.md`);
      expect(before).toContain('src/widget.ts');

      ensureComprehensionSearchIgnore(tmpDir);

      // After the fix: only the real source matches; the unit is filtered out.
      const after = rgFiles();
      expect(after).toContain('src/widget.ts');
      expect(after).not.toContain(`${COMPREHENSION_ROOT}/src/_module.md`);

      // The unit is untouched on disk — the fix is search-layer only, never `.gitignore`.
      expect(fs.existsSync(unit)).toBe(true);
    }
  );

  it('does not untrack units via .gitignore (search-layer only)', () => {
    ensureComprehensionSearchIgnore(tmpDir);
    // No root .gitignore is created, and no .harness/.gitignore entry for the tree.
    expect(fs.existsSync(path.join(tmpDir, '.gitignore'))).toBe(false);
  });

  it('appends to an existing .ignore, preserving custom entries, without duplicating', () => {
    const ignorePath = path.join(tmpDir, '.ignore');
    fs.writeFileSync(ignorePath, 'dist/\nmy-scratch-notes/\n');

    ensureComprehensionSearchIgnore(tmpDir);
    ensureComprehensionSearchIgnore(tmpDir); // idempotent — second call is a no-op

    const lines = fs.readFileSync(ignorePath, 'utf8').split(/\r?\n/);
    expect(lines).toContain('dist/');
    expect(lines).toContain('my-scratch-notes/');
    expect(lines.filter((l) => l === pattern)).toHaveLength(1);
  });

  it('is a no-op when the pattern is already present', () => {
    const ignorePath = path.join(tmpDir, '.ignore');
    fs.writeFileSync(ignorePath, `${pattern}\n`);
    const before = fs.readFileSync(ignorePath, 'utf8');

    ensureComprehensionSearchIgnore(tmpDir);
    expect(fs.readFileSync(ignorePath, 'utf8')).toBe(before);
  });
});

describe('applyEcosystemAfterCreate', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-aftercreate-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const CONFIG = 'harness.orchestrator.md';
  function writeConfig(
    dir: string,
    afterCreateLine = "  afterCreate: 'pnpm install --prefer-offline'"
  ) {
    fs.writeFileSync(
      path.join(dir, CONFIG),
      ['---', 'hooks:', afterCreateLine, '  beforeRun: null', '---', ''].join('\n')
    );
  }

  it('rewrites afterCreate to the pnpm install command for a node-pnpm workspace', () => {
    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
    writeConfig(tmpDir);
    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
    expect(res.ecosystem?.id).toBe('node-pnpm');
    expect(res.rewritten).toBe(true);
    expect(res.installCommand).toBe('pnpm install');
    const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
    expect(out).toContain("  afterCreate: 'pnpm install'");
    expect(out).not.toContain('--prefer-offline');
    expect(out).toContain('  beforeRun: null'); // sibling hook untouched
  });

  it('rewrites afterCreate to uv sync for a non-node (uv.lock) workspace', () => {
    fs.writeFileSync(path.join(tmpDir, 'uv.lock'), '');
    writeConfig(tmpDir);
    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
    expect(res.ecosystem?.id).toBe('python-uv');
    expect(res.installCommand).toBe('uv sync');
    const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
    expect(out).toContain("  afterCreate: 'uv sync'");
    expect(out).not.toMatch(/pnpm/);
  });

  it('returns ecosystem null for an unrecognized (empty) workspace and does not rewrite', () => {
    writeConfig(tmpDir); // config present, but no lockfile/manifest markers
    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
    expect(res.ecosystem).toBeNull();
    expect(res.rewritten).toBe(false);
  });

  it('no-ops when the orchestrator config is absent from the write set', () => {
    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
    writeConfig(tmpDir); // file on disk, but NOT passed in writtenFiles
    const res = applyEcosystemAfterCreate(tmpDir, []);
    expect(res.orchestratorConfigWritten).toBe(false);
    expect(res.rewritten).toBe(false);
  });

  it('no-ops without throwing when the afterCreate line is missing/malformed', () => {
    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
    fs.writeFileSync(
      path.join(tmpDir, CONFIG),
      ['---', 'hooks:', '  beforeRun: null', '---', ''].join('\n')
    );
    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
    expect(res.rewritten).toBe(false); // no throw
  });

  it('leaves an empty-value afterCreate line (and its sibling) untouched', () => {
    // An `afterCreate:` line with no value must not match — the separator is
    // `[ \t]`, not `\s`, so the rewrite cannot consume the following newline and
    // delete the next sibling hook line.
    fs.writeFileSync(path.join(tmpDir, 'pnpm-lock.yaml'), '');
    fs.writeFileSync(
      path.join(tmpDir, CONFIG),
      ['---', 'hooks:', '  afterCreate:', '  beforeRun: null', '---', ''].join('\n')
    );
    const res = applyEcosystemAfterCreate(tmpDir, [CONFIG]);
    expect(res.rewritten).toBe(false);
    const out = fs.readFileSync(path.join(tmpDir, CONFIG), 'utf-8');
    expect(out).toContain('  afterCreate:'); // empty-value line preserved
    expect(out).toContain('  beforeRun: null'); // sibling not consumed
  });
});
