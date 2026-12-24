/**
 * #2765 — a craft run must never count a candidate it could not examine as a
 * candidate with nothing to report. Before this, most collectors read each file
 * inside a swallowing `catch` (an unreadable file was skipped, and naming-craft
 * and test-craft still counted it in `filesScanned`), and the TS-parsing ones
 * threw out of the whole run on one unparseable file, losing the advisory for
 * every other file.
 *
 * Every collector now follows security-craft's model (#1925): each unreadable
 * or unparseable candidate is listed in `summary.unanalyzable` with a reason,
 * the run carries on with the rest, and a run that examined none of its
 * candidates abstains (`no-analyzable-files`) instead of reading as clean.
 *
 * The second bad file is an unparseable source for the crafts that parse TS
 * (code, copy, naming, security, test). The others (api, cli-ergonomics, docs,
 * knowledge, spec, design) have no parse step that can fail, so their second
 * bad file is a directory passed as a file, the other way a read fails.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { runApiCraft, collectApiCraftPrompts, finalizeApiCraft } from '../../src/api-craft';
import {
  runCliErgonomicsCraft,
  collectCliErgonomicsCraftPrompts,
  finalizeCliErgonomicsCraft,
} from '../../src/cli-ergonomics-craft';
import { runCodeCraft, collectCodeCraftPrompts, finalizeCodeCraft } from '../../src/code-craft';
import { runCopyCraft, collectCopyCraftPrompts, finalizeCopyCraft } from '../../src/copy-craft';
import { runDocsCraft, collectDocsCraftPrompts, finalizeDocsCraft } from '../../src/docs-craft';
import {
  runKnowledgeCraft,
  collectKnowledgeCraftPrompts,
  finalizeKnowledgeCraft,
} from '../../src/knowledge-craft';
import {
  runNamingCraft,
  collectNamingCraftPrompts,
  finalizeNamingCraft,
} from '../../src/naming-craft';
import {
  runSecurityCraft,
  collectSecurityCraftPrompts,
  finalizeSecurityCraft,
} from '../../src/security-craft';
import { runSpecCraft, collectSpecCraftPrompts, finalizeSpecCraft } from '../../src/spec-craft';
import { runTestCraft, collectTestCraftPrompts, finalizeTestCraft } from '../../src/test-craft';
import { runDesignCraft } from '../../src/mcp/tools/design-craft';
import { MockLlmProvider } from '../../src/shared/craft/llm/provider';
import { MockLlmProvider as DesignMockLlmProvider } from '../../src/design-craft/llm/provider.js';
import {
  craftEmptyResultLine,
  extractCraftFileSync,
  formatCraftUnanalyzable,
  readCraftFile,
  withCraftAbstention,
} from '../../src/shared/craft/scope';
import { CraftSourceParseError } from '../../src/shared/craft/extract/parse-ts';
import { execFileSync } from 'node:child_process';

/** Deep enough to overflow the TS parser's recursion on every platform. */
const UNPARSEABLE = `export const x = ${'('.repeat(50_000)}1${')'.repeat(50_000)};\n`;

const MOCK_RESPONSE = [
  '```json',
  '{"tier":"polish","impact":"small","confidence":"low","message":"mock finding"}',
  '```',
].join('\n');

type BadKind = 'unparseable' | 'directory';

interface Summary {
  abstention?: { reason: string };
  unanalyzable?: Array<{ file: string; reason: string }>;
}
interface Output {
  findings: Array<{ target: { file?: string } }>;
  summary: Summary;
}
interface Collected {
  runId: string;
  pendingPrompts: Array<{ promptId: string }>;
  unanalyzable?: Array<{ file: string; reason: string }>;
  abstention?: { reason: string };
}

interface Case {
  name: string;
  /** Relative path and content of a file the collector critiques. */
  good: [string, string];
  /** Relative path of the unparseable source, or of the directory. */
  bad: string;
  badKind: BadKind;
  /** Relative path of a candidate that does not exist. */
  missing: string;
  run: (root: string, files: string[]) => Promise<Output>;
  collect?: (root: string, files: string[]) => Promise<Collected>;
  finalize?: (
    root: string,
    runId: string,
    responses: Array<{ promptId: string; raw: string }>
  ) => Promise<Output>;
}

const mock = (): MockLlmProvider => new MockLlmProvider();

/** The files a summary lists as not examined, normalised for comparison. */
function unexaminedOf(list: Array<{ file: string }> | undefined): string[] {
  return (list ?? []).map((u) => path.resolve(u.file)).sort();
}

const CODE_FN = `export function classify(input: string): string {
  if (input.length === 0) return 'empty';
  const parts = input.split(',');
  if (parts.length > 3) {
    return 'many';
  }
  return parts.map((p) => p.trim()).join('|');
}
`;

const CASES: Case[] = [
  {
    name: 'api-craft',
    good: ['src/routes/users.ts', "router.get('/users', (req, res) => res.json([]));\n"],
    bad: 'src/routes/folder.ts',
    badKind: 'directory',
    missing: 'src/routes/missing.ts',
    run: (path, files) => runApiCraft({ path, files, __testProvider: mock() }) as Promise<Output>,
    collect: (path, files) => collectApiCraftPrompts({ path, files }) as Promise<Collected>,
    finalize: (path, runId, responses) =>
      finalizeApiCraft({ path, runId, responses }) as Promise<Output>,
  },
  {
    name: 'cli-ergonomics-craft',
    good: [
      'src/commands/deploy.ts',
      "program.command('deploy').description('Deploy').action(() => {});\n",
    ],
    bad: 'src/commands/folder.ts',
    badKind: 'directory',
    missing: 'src/commands/missing.ts',
    run: (path, files) =>
      runCliErgonomicsCraft({ path, files, __testProvider: mock() }) as Promise<Output>,
    collect: (path, files) =>
      collectCliErgonomicsCraftPrompts({ path, files }) as Promise<Collected>,
    finalize: (path, runId, responses) =>
      finalizeCliErgonomicsCraft({ path, runId, responses }) as Promise<Output>,
  },
  {
    name: 'code-craft',
    good: ['src/classify.ts', CODE_FN],
    bad: 'src/generated.ts',
    badKind: 'unparseable',
    missing: 'src/missing.ts',
    run: (path, files) => runCodeCraft({ path, files, __testProvider: mock() }) as Promise<Output>,
    collect: (path, files) => collectCodeCraftPrompts({ path, files }) as Promise<Collected>,
    finalize: (path, runId, responses) =>
      finalizeCodeCraft({ path, runId, responses }) as Promise<Output>,
  },
  {
    name: 'copy-craft',
    good: ['src/fail.ts', "export function f(): never {\n  throw new Error('failed');\n}\n"],
    bad: 'src/generated.ts',
    badKind: 'unparseable',
    missing: 'src/missing.ts',
    run: (path, files) =>
      runCopyCraft({ path, files, surfaces: ['error'], __testProvider: mock() }) as Promise<Output>,
    collect: (path, files) =>
      collectCopyCraftPrompts({ path, files, surfaces: ['error'] }) as Promise<Collected>,
    finalize: (path, runId, responses) =>
      finalizeCopyCraft({ path, runId, responses }) as Promise<Output>,
  },
  {
    name: 'docs-craft',
    good: ['docs/guide.md', '# Guide\n\nRun the tool, then read the output.\n'],
    bad: 'docs/folder.md',
    badKind: 'directory',
    missing: 'docs/missing.md',
    run: (path, files) => runDocsCraft({ path, files, __testProvider: mock() }) as Promise<Output>,
    collect: (path, files) => collectDocsCraftPrompts({ path, files }) as Promise<Collected>,
    finalize: (path, runId, responses) =>
      finalizeDocsCraft({ path, runId, responses }) as Promise<Output>,
  },
  {
    name: 'knowledge-craft',
    good: ['docs/knowledge/core/topic.md', '# Topic\n\nThe store keeps one record per key.\n'],
    bad: 'docs/knowledge/core/folder.md',
    badKind: 'directory',
    missing: 'docs/knowledge/core/missing.md',
    run: (path, files) =>
      runKnowledgeCraft({ path, files, __testProvider: mock() }) as Promise<Output>,
    collect: (path, files) => collectKnowledgeCraftPrompts({ path, files }) as Promise<Collected>,
    finalize: (path, runId, responses) =>
      finalizeKnowledgeCraft({ path, runId, responses }) as Promise<Output>,
  },
  {
    name: 'naming-craft',
    good: [
      'src/util.ts',
      'export function doIt(x: number): number {\n  const tmp = x * 2;\n  return tmp;\n}\n',
    ],
    bad: 'src/generated.ts',
    badKind: 'unparseable',
    missing: 'src/missing.ts',
    run: (path, files) =>
      runNamingCraft({ path, files, __testProvider: mock() }) as Promise<Output>,
    collect: (path, files) => collectNamingCraftPrompts({ path, files }) as Promise<Collected>,
    finalize: (path, runId, responses) =>
      finalizeNamingCraft({ path, runId, responses }) as Promise<Output>,
  },
  {
    name: 'security-craft',
    good: [
      'src/run.ts',
      "import { spawnSync } from 'node:child_process';\nexport function run(cmd: string): void {\n  spawnSync(cmd, { shell: true });\n}\n",
    ],
    bad: 'src/generated.ts',
    badKind: 'unparseable',
    missing: 'src/missing.ts',
    run: (path, files) =>
      runSecurityCraft({ path, files, __testProvider: mock() }) as Promise<Output>,
    collect: (path, files) => collectSecurityCraftPrompts({ path, files }) as Promise<Collected>,
    finalize: (path, runId, responses) =>
      finalizeSecurityCraft({ path, runId, responses }) as Promise<Output>,
  },
  {
    name: 'spec-craft',
    good: ['docs/changes/x/proposal.md', '# Feature X\n\n## Decisions\n\nVague decision.\n'],
    bad: 'docs/changes/y/proposal.md',
    badKind: 'directory',
    missing: 'docs/changes/z/proposal.md',
    run: (path, files) => runSpecCraft({ path, files, __testProvider: mock() }) as Promise<Output>,
    collect: (path, files) => collectSpecCraftPrompts({ path, files }) as Promise<Collected>,
    finalize: (path, runId, responses) =>
      finalizeSpecCraft({ path, runId, responses }) as Promise<Output>,
  },
  {
    name: 'test-craft',
    good: [
      'src/a.test.ts',
      "import { it, expect } from 'vitest';\nit('adds', () => {\n  expect(1 + 1).toBe(2);\n});\n",
    ],
    bad: 'src/generated.test.ts',
    badKind: 'unparseable',
    missing: 'src/missing.test.ts',
    run: (path, files) => runTestCraft({ path, files, __testProvider: mock() }) as Promise<Output>,
    collect: (path, files) => collectTestCraftPrompts({ path, files }) as Promise<Collected>,
    finalize: (path, runId, responses) =>
      finalizeTestCraft({ path, runId, responses }) as Promise<Output>,
  },
  {
    name: 'design-craft',
    good: [
      'src/Btn.tsx',
      'export function Btn(){return <button className="px-4 py-2">Go</button>;}\n',
    ],
    bad: 'src/Folder.tsx',
    badKind: 'directory',
    missing: 'src/Missing.tsx',
    run: async (path, files) => {
      const res = await runDesignCraft({
        path,
        mode: 'fast',
        phases: ['critique', 'polish'],
        files,
        __testProvider: new DesignMockLlmProvider(),
        __recordMeasurement: false,
      });
      if (!res.ok) throw new Error(res.error.message);
      return res.value as unknown as Output;
    },
  },
];

describe('#2765: every craft collector lists the files it could not examine', () => {
  let tmpDir: string;
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-2765-'));
  });
  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  /** Lay out one good, one bad and one missing candidate; return their absolute paths. */
  function layout(c: Case): { good: string; bad: string; missing: string } {
    const good = path.join(tmpDir, c.good[0]);
    fs.mkdirSync(path.dirname(good), { recursive: true });
    fs.writeFileSync(good, c.good[1]);
    const bad = path.join(tmpDir, c.bad);
    if (c.badKind === 'directory') {
      fs.mkdirSync(bad, { recursive: true });
    } else {
      fs.mkdirSync(path.dirname(bad), { recursive: true });
      fs.writeFileSync(bad, UNPARSEABLE);
    }
    return { good, bad, missing: path.join(tmpDir, c.missing) };
  }

  /** The files a summary lists as not examined, normalised for comparison. */
  function unexamined(list: Summary['unanalyzable']): string[] {
    return (list ?? []).map((u) => path.resolve(u.file)).sort();
  }

  describe.each(CASES)('$name', (c) => {
    it('critiques the good file, lists the unreadable and the unparseable one, and does not read as clean', async () => {
      const { good, bad, missing } = layout(c);
      const out = await c.run(tmpDir, [good, missing, bad]);

      expect(out.findings.length).toBeGreaterThan(0);
      expect(out.findings.every((f) => path.resolve(f.target.file ?? '') === good)).toBe(true);
      expect(unexamined(out.summary.unanalyzable)).toEqual([bad, missing].sort());
      for (const u of out.summary.unanalyzable ?? []) expect(u.reason).not.toBe('');
      const badReason = out.summary.unanalyzable?.find((u) => path.resolve(u.file) === bad);
      expect(badReason?.reason).toMatch(
        c.badKind === 'unparseable' ? /could not parse/ : /EISDIR|directory/i
      );
      expect(out.summary.abstention).toBeUndefined();
    });

    it('abstains when no candidate could be examined', async () => {
      const { bad, missing } = layout(c);
      const out = await c.run(tmpDir, [missing, bad]);
      expect(out.findings).toEqual([]);
      expect(unexamined(out.summary.unanalyzable)).toEqual([bad, missing].sort());
      expect(out.summary.abstention?.reason).toBe('no-analyzable-files');
      expect(craftEmptyResultLine(c.name, out.summary)).toMatch(/^Abstained:/);
    });

    if (c.collect !== undefined && c.finalize !== undefined) {
      it('carries the list through the in-session collect and finalize steps', async () => {
        const { good, bad, missing } = layout(c);
        const collected = await c.collect!(tmpDir, [good, missing, bad]);
        expect(collected.pendingPrompts.length).toBeGreaterThan(0);
        expect(unexamined(collected.unanalyzable)).toEqual([bad, missing].sort());
        expect(collected.abstention).toBeUndefined();

        const out = await c.finalize!(
          tmpDir,
          collected.runId,
          collected.pendingPrompts.map((p) => ({ promptId: p.promptId, raw: MOCK_RESPONSE }))
        );
        expect(out.findings.length).toBeGreaterThan(0);
        expect(unexamined(out.summary.unanalyzable)).toEqual([bad, missing].sort());
        expect(out.summary.abstention).toBeUndefined();
      });
    }
  });
});

describe('#2765: the CLI verdict for a run with unexamined files', () => {
  const unanalyzable = [{ file: '/p/gen.ts', reason: 'could not parse /p/gen.ts: too deep' }];

  it('never prints the plain clean line when a file went unexamined', () => {
    const line = craftEmptyResultLine('naming', { unanalyzable });
    expect(line).not.toBe('No naming findings.');
    expect(line).toMatch(/not a clean result/);
  });

  it('prints the plain clean line only when every candidate was examined', () => {
    expect(craftEmptyResultLine('naming', {})).toBe('No naming findings.');
  });

  it('lists each unexamined file with its reason', () => {
    const lines = formatCraftUnanalyzable(unanalyzable);
    expect(lines[0]).toMatch(/1 file\(s\) could not be read or parsed/);
    expect(lines[1]).toBe('  /p/gen.ts: could not parse /p/gen.ts: too deep');
    expect(formatCraftUnanalyzable(undefined)).toEqual([]);
  });
});

describe('#2765 review: an unreadable file never hides what other surfaces examined', () => {
  let tmpDir: string;
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-2765-git-'));
    const git = (...args: string[]): void => {
      execFileSync('git', args, { cwd: tmpDir, stdio: 'ignore', timeout: 30_000 });
    };
    git('init', '-q');
    git('config', 'user.email', 't@example.com');
    git('config', 'user.name', 'Test');
    git('config', 'commit.gpgsign', 'false');
    fs.writeFileSync(path.join(tmpDir, 'a.txt'), 'a');
    git('add', 'a.txt');
    git('commit', '-q', '-m', 'fix stuff');
  });
  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('copy-craft: a bad source file plus the commit surface is listed, not an abstention', async () => {
    const bad = path.join(tmpDir, 'src', 'generated.ts');
    fs.mkdirSync(path.dirname(bad), { recursive: true });
    fs.writeFileSync(bad, UNPARSEABLE);

    const out = (await runCopyCraft({
      path: tmpDir,
      files: [bad],
      surfaces: ['error', 'commit'],
      __testProvider: mock(),
    })) as unknown as Output;
    expect(out.findings.length).toBeGreaterThan(0);
    expect(unexaminedOf(out.summary.unanalyzable)).toEqual([bad]);
    expect(out.summary.abstention).toBeUndefined();

    const collected = (await collectCopyCraftPrompts({
      path: tmpDir,
      files: [bad],
      surfaces: ['error', 'commit'],
    })) as unknown as Collected;
    expect(collected.pendingPrompts.length).toBeGreaterThan(0);
    expect(unexaminedOf(collected.unanalyzable)).toEqual([bad]);
    expect(collected.abstention).toBeUndefined();
    const finalized = (await finalizeCopyCraft({
      path: tmpDir,
      runId: collected.runId,
      responses: collected.pendingPrompts.map((p) => ({
        promptId: p.promptId,
        raw: MOCK_RESPONSE,
      })),
    })) as unknown as Output;
    expect(finalized.summary.abstention).toBeUndefined();
    expect(unexaminedOf(finalized.summary.unanalyzable)).toEqual([bad]);
  });
});

describe('#2765 review: examined-file counts leave out the unexamined files', () => {
  let tmpDir: string;
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-2765-counts-'));
  });
  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
  function write(rel: string, content: string): string {
    const full = path.join(tmpDir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content);
    return full;
  }
  const respond = (c: Collected): Array<{ promptId: string; raw: string }> =>
    c.pendingPrompts.map((p) => ({ promptId: p.promptId, raw: MOCK_RESPONSE }));

  it('test-craft counts.filesScanned is the files examined, inline and in-session', async () => {
    const good = write(
      'src/a.test.ts',
      "import { it, expect } from 'vitest';\nit('adds', () => {\n  expect(1 + 1).toBe(2);\n});\n"
    );
    const bad = write('src/generated.test.ts', UNPARSEABLE);
    const missing = path.join(tmpDir, 'src', 'missing.test.ts');
    const files = [good, missing, bad];

    const out = await runTestCraft({ path: tmpDir, files, __testProvider: mock() });
    expect(out.summary.counts.filesScanned).toBe(1);

    const collected = (await collectTestCraftPrompts({ path: tmpDir, files })) as Collected;
    const fin = await finalizeTestCraft({
      path: tmpDir,
      runId: collected.runId,
      responses: respond(collected),
    });
    expect(fin.summary.counts.filesScanned).toBe(1);
  });

  it('naming-craft filesScanned and spec-craft docsScanned are the files examined', async () => {
    const good = write(
      'src/util.ts',
      'export function doIt(x: number): number {\n  return x;\n}\n'
    );
    const bad = write('src/generated.ts', UNPARSEABLE);
    const naming = await runNamingCraft({
      path: tmpDir,
      files: [good, path.join(tmpDir, 'src', 'missing.ts'), bad],
      __testProvider: mock(),
    });
    expect(naming.summary.filesScanned).toBe(1);

    const spec = write('docs/changes/x/proposal.md', '# X\n\n## Decisions\n\nVague.\n');
    const specOut = await runSpecCraft({
      path: tmpDir,
      files: [spec, path.join(tmpDir, 'docs', 'changes', 'y', 'proposal.md')],
      __testProvider: mock(),
    });
    expect(specOut.summary.docsScanned).toBe(1);
  });
});

describe('#2765 review: the shared helpers', () => {
  it('extractCraftFileSync lists a parse failure but rethrows an extractor bug', () => {
    const parse = extractCraftFileSync('/p/a.ts', () => {
      throw new CraftSourceParseError('/p/a.ts', new Error('too deep'));
    });
    expect(parse.ok).toBe(false);
    expect(() =>
      extractCraftFileSync('/p/a.ts', () => {
        throw new TypeError('undefined is not a function');
      })
    ).toThrow(TypeError);
  });

  it('readCraftFile lists a filesystem error with its reason', () => {
    const read = readCraftFile(path.join(os.tmpdir(), 'craft-2765-does-not-exist.ts'));
    expect(read.ok).toBe(false);
    if (!read.ok) expect(read.unanalyzable.reason).toMatch(/could not read .*ENOENT/);
  });

  it('counts distinct files: one file listed twice does not exhaust two candidates', () => {
    const twice = [
      { file: '/p/a.ts', reason: 'could not read' },
      { file: '/p/a.ts', reason: 'could not read again' },
    ];
    const out = withCraftAbstention('x-craft', 2, 'files', twice);
    expect(out.abstention).toBeUndefined();
    expect(out.unanalyzable).toEqual([twice[0]]);
  });

  it('a craft with non-file surfaces abstains on unreadable files only when nothing was examined', () => {
    const one = [{ file: '/p/a.ts', reason: 'could not read' }];
    expect(
      withCraftAbstention('copy-craft', 3, 'copy items', one, { sourceFiles: 1 }).abstention
    ).toBeUndefined();
    expect(
      withCraftAbstention('copy-craft', 0, 'copy items', one, { sourceFiles: 1 }).abstention?.reason
    ).toBe('no-analyzable-files');
  });
});

describe('qr4 A-S2: design_craft counts a file named twice as one candidate', () => {
  let tmpDir: string;
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'craft-qr4-design-'));
  });
  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('abstains when the one file in both files and benchmarkTargets is unreadable', async () => {
    const missing = path.join(tmpDir, 'src', 'Missing.tsx');
    const res = await runDesignCraft({
      path: tmpDir,
      mode: 'fast',
      phases: ['critique', 'benchmark'],
      files: [missing],
      benchmarkTargets: [{ file: missing, component: 'Missing' }],
      __testProvider: new DesignMockLlmProvider(),
      __recordMeasurement: false,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.findings).toEqual([]);
    expect(res.value.summary.unanalyzable?.map((u) => u.file)).toEqual([missing]);
    // One distinct file, and it could not be read: nothing was examined.
    expect(res.value.summary.abstention?.reason).toBe('no-analyzable-files');
  });
});
