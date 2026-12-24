import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFile, execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPAWN_BOUND } from '../e2e/support/spawn-bound';

/**
 * Two concurrent runs of the `.husky/pre-commit` ci-check gate must each print
 * only their own `ci check` output.
 *
 * The gate used to redirect into the fixed path `/tmp/harness-pre-commit.log`
 * and then `cat` it. Every run on the host shared that file, so with two runs
 * in flight (parallel e2e files, two worktrees committing at once) one run's
 * `>` truncated the other's log and its write landed over the other's at
 * offset 0. The run that `cat`s last then prints its own line followed by the
 * tail of the other's ("arch: ok (stub)\nub)"), and a run can print another
 * worktree's log outright. The block/allow decision was never affected: it
 * reads the producer's exit status, not the log.
 *
 * Like the sibling gate e2e tests, this extracts the REAL gate block from the
 * committed hook and rewrites only the `harness ci check` producer. Two stubs
 * are sequenced through marker files, not sleeps, so the interleaving that
 * garbles a shared log happens on every run:
 *
 *   1. run B's producer has its log open, and signals `b-open`;
 *   2. run A writes its (longer) line, exits 1, and its gate prints its log;
 *   3. only then does run B write its (shorter) line and exit 0, and its gate
 *      prints its log.
 *
 * With a shared file, B's line overwrites the head of A's and B prints the
 * tail of A's. With a per-run file, each prints exactly its own line.
 */

function findRepoRoot(start: string): string {
  let dir = start;
  for (;;) {
    if (fs.existsSync(path.join(dir, 'pnpm-workspace.yaml'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error('Could not locate monorepo root (pnpm-workspace.yaml not found)');
    }
    dir = parent;
  }
}

/** Waits up to ~20s for `$SYNC/<name>`, then gives up so a hang is a failure, not a stall. */
function waitFor(name: string): string {
  return `i=0; while [ ! -f "$SYNC/${name}" ]; do i=$((i+1)); [ $i -gt 400 ] && exit 99; sleep 0.05; done`;
}

const A_LINE = 'x arch: fail (run A) AAAAAAAAAAAAAAAAAAAAAAAA';
const B_LINE = 'arch: ok (run B)';

const PRODUCERS = {
  // A waits until B has its log open, then writes and fails (the blocking path).
  A: `${waitFor('b-open')}; echo "${A_LINE}"; exit 1`,
  // B signals that its log is open, writes only after A's gate has finished
  // (the passing path), and records the gate logs left in TMPDIR by then.
  B: `touch "$SYNC/b-open"; ${waitFor('a-done')}; ls "$TMPDIR" | grep -c harness-pre-commit > "$SYNC/b-logs-seen" || :; echo "${B_LINE}"; exit 0`,
} as const;

function buildGateHook(repoRoot: string, producer: string): string {
  const hookSrc = fs.readFileSync(path.join(repoRoot, '.husky', 'pre-commit'), 'utf-8');
  const lines = hookSrc.split('\n');
  const endIdx = lines.findIndex((l) => l.trim() === 'npx lint-staged');
  if (endIdx === -1) {
    throw new Error('`npx lint-staged` marker not found in .husky/pre-commit');
  }
  const block = lines.slice(0, endIdx).join('\n');
  const rewritten = block.replace(
    /node packages\/cli\/dist\/bin\/harness\.js ci check[^>|]*/,
    // A replacer function, so `$` in the producer is not read as a pattern.
    () => `sh -c '${producer}' `
  );
  if (rewritten === block) {
    throw new Error('ci-check producer line not found/rewritten in .husky/pre-commit');
  }
  return `#!/bin/sh\n${rewritten}\n`;
}

function gitSync(cwd: string, args: string[]): string {
  return execFileSync('git', args, { ...SPAWN_BOUND, cwd, encoding: 'utf-8' });
}

/** A scratch repo whose pre-commit hook is the real gate with `producer` stubbed in. */
function makeRepo(root: string, name: string, producer: string, repoRoot: string): string {
  const cwd = path.join(root, name);
  fs.mkdirSync(cwd);
  gitSync(cwd, ['init', '-q']);
  gitSync(cwd, ['config', 'user.email', 't@example.com']);
  gitSync(cwd, ['config', 'user.name', 'Test']);
  gitSync(cwd, ['config', 'commit.gpgsign', 'false']);
  const hookPath = path.join(cwd, '.git', 'hooks', 'pre-commit');
  fs.writeFileSync(hookPath, buildGateHook(repoRoot, producer));
  fs.chmodSync(hookPath, 0o755);
  // Satisfies the hook's built-CLI guard (#1421), which runs before the producer.
  const cliEntry = path.join(cwd, 'packages', 'cli', 'dist', 'bin', 'harness.js');
  fs.mkdirSync(path.dirname(cliEntry), { recursive: true });
  fs.writeFileSync(cliEntry, '// stub entrypoint\n');
  fs.writeFileSync(path.join(cwd, 'change.txt'), `${name}\n`);
  gitSync(cwd, ['add', 'change.txt']);
  return cwd;
}

interface CommitOutcome {
  ok: boolean;
  output: string;
}

function commitAsync(cwd: string, env: NodeJS.ProcessEnv): Promise<CommitOutcome> {
  return new Promise((resolve) => {
    execFile(
      'git',
      ['commit', '-m', 'change'],
      { cwd, env: { ...process.env, ...env }, timeout: 60_000, killSignal: 'SIGKILL' },
      (err, stdout, stderr) => resolve({ ok: err === null, output: `${stdout}${stderr}` })
    );
  });
}

let root: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'precommit-log-isolation-'));
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

// POSIX-shell hook (husky runs it with `sh -e`); win32 cannot reproduce that shell.
describe.skipIf(process.platform === 'win32')('pre-commit gate log isolation (e2e)', () => {
  it('two concurrent runs each print only their own ci check output', async () => {
    const repoRoot = findRepoRoot(path.dirname(fileURLToPath(import.meta.url)));
    const sync = path.join(root, 'sync');
    const tmp = path.join(root, 'tmp');
    fs.mkdirSync(sync);
    fs.mkdirSync(tmp);
    const repoA = makeRepo(root, 'a', PRODUCERS.A, repoRoot);
    const repoB = makeRepo(root, 'b', PRODUCERS.B, repoRoot);
    const env = { SYNC: sync, TMPDIR: tmp };

    const runB = commitAsync(repoB, env);
    const a = await commitAsync(repoA, env);
    fs.writeFileSync(path.join(sync, 'a-done'), '');
    const b = await runB;

    // The decisions are the producers' own: A blocks, B passes.
    expect(a.ok).toBe(false);
    expect(a.output).toContain('Commit blocked');
    expect(b.ok).toBe(true);

    // Each run printed its own line and nothing of the other's.
    expect(a.output).toContain(A_LINE);
    expect(a.output).not.toContain('run B');
    expect(b.output).toContain(B_LINE);
    expect(b.output).not.toMatch(/AAAA|run A/);

    // The logs are per-run files in TMPDIR: when B looked (after A had exited
    // through the blocking path) only B's own was left, and after both exits
    // none is.
    expect(Number(fs.readFileSync(path.join(sync, 'b-logs-seen'), 'utf-8').trim())).toBe(1);
    expect(fs.readdirSync(tmp).filter((f) => f.startsWith('harness-pre-commit'))).toEqual([]);
  }, 90_000);
});
